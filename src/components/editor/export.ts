"use client";

import type { ClipSpan, MediaAsset } from "./types";
import { clamp } from "./utils";

export interface ExportOptions {
  width: number;
  height: number;
  fps: number;
  onProgress?: (progress: number, stage: string) => void;
  signal?: AbortSignal;
}

export interface ExportOutcome {
  blob: Blob;
  mimeType: string;
  withAudio: boolean;
}

const MIME_CANDIDATES = [
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm;codecs=vp9",
  "video/webm;codecs=vp8",
  "video/webm",
];

function pickMimeType(): string {
  if (typeof MediaRecorder === "undefined") {
    throw new Error("当前浏览器不支持视频导出，请使用 Chrome、Edge 或 Firefox。");
  }
  for (const candidate of MIME_CANDIDATES) {
    if (MediaRecorder.isTypeSupported(candidate)) return candidate;
  }
  return "video/webm";
}

function waitForEvent(target: HTMLMediaElement, event: string, timeout = 12000): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      target.removeEventListener(event, onEvent);
      reject(new Error(`视频加载超时（${event}）。`));
    }, timeout);
    const onEvent = () => {
      window.clearTimeout(timer);
      target.removeEventListener(event, onEvent);
      resolve();
    };
    target.addEventListener(event, onEvent);
  });
}

async function loadSource(video: HTMLVideoElement, url: string): Promise<void> {
  if (video.getAttribute("src") === url && video.readyState >= 2) return;
  video.setAttribute("src", url);
  video.load();
  await waitForEvent(video, "loadeddata");
}

function seekElement(video: HTMLVideoElement, time: number): Promise<void> {
  if (Math.abs(video.currentTime - time) < 0.02) return Promise.resolve();
  const seeked = waitForEvent(video, "seeked");
  video.currentTime = time;
  return seeked;
}

function drawFrame(ctx: CanvasRenderingContext2D, video: HTMLVideoElement, width: number, height: number) {
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, width, height);
  const sourceWidth = video.videoWidth || width;
  const sourceHeight = video.videoHeight || height;
  if (!sourceWidth || !sourceHeight) return;
  const scale = Math.min(width / sourceWidth, height / sourceHeight);
  const drawWidth = sourceWidth * scale;
  const drawHeight = sourceHeight * scale;
  ctx.drawImage(video, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight);
}

async function prepareSpan(
  video: HTMLVideoElement,
  span: ClipSpan,
  asset: MediaAsset,
): Promise<void> {
  await loadSource(video, asset.url);
  video.playbackRate = span.speed;
  video.volume = span.volume;
  await seekElement(video, clamp(span.inPoint, 0, Math.max(0, asset.duration - 0.05)));
}

/**
 * Renders the magnetic timeline into a WebM file, in real time, using canvas capture
 * plus the decoded audio track. No server or ffmpeg binary is required.
 */
export async function exportTimeline(
  spans: ClipSpan[],
  assets: Map<string, MediaAsset>,
  options: ExportOptions,
): Promise<ExportOutcome> {
  if (spans.length === 0) throw new Error("时间轴上还没有片段，先导入视频吧。");

  const { width, height, fps } = options;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("浏览器无法创建导出画布。");

  const video = document.createElement("video");
  video.playsInline = true;
  video.preload = "auto";
  video.muted = false;

  let audioContext: AudioContext | null = null;
  let audioTrack: MediaStreamTrack | null = null;
  try {
    const AudioContextCtor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioContextCtor) {
      audioContext = new AudioContextCtor();
      await audioContext.resume();
      const source = audioContext.createMediaElementSource(video);
      const destination = audioContext.createMediaStreamDestination();
      source.connect(destination);
      audioTrack = destination.stream.getAudioTracks()[0] ?? null;
    }
  } catch {
    audioContext = null;
    audioTrack = null;
  }

  const stream = canvas.captureStream(fps);
  if (audioTrack) stream.addTrack(audioTrack);

  const mimeType = pickMimeType();
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: Math.round(width * height * fps * 0.12),
  });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) chunks.push(event.data);
  };
  const stopped = new Promise<void>((resolve, reject) => {
    recorder.onstop = () => resolve();
    recorder.onerror = () => reject(new Error("导出录制失败，请重试。"));
  });

  const totalDuration = spans[spans.length - 1].end;
  const abortError = new DOMException("已取消导出", "AbortError");
  const throwIfAborted = () => {
    if (options.signal?.aborted) throw abortError;
  };

  try {
    const firstSpan = spans[0];
    const firstAsset = assets.get(firstSpan.assetId);
    if (!firstAsset) throw new Error("导出失败：找不到素材。");
    options.onProgress?.(0, "准备素材");
    await prepareSpan(video, firstSpan, firstAsset);
    drawFrame(ctx, video, width, height);

    recorder.start(250);
    for (let index = 0; index < spans.length; index += 1) {
      const span = spans[index];
      const asset = assets.get(span.assetId);
      if (!asset) continue;
      throwIfAborted();
      if (index > 0) await prepareSpan(video, span, asset);
      options.onProgress?.(clamp(span.start / totalDuration, 0, 1), `导出第 ${index + 1}/${spans.length} 段`);
      await video.play().catch(() => {
        throw new Error("浏览器阻止了导出播放，请再次点击开始导出。");
      });
      await new Promise<void>((resolve, reject) => {
        const step = () => {
          if (options.signal?.aborted) {
            video.pause();
            reject(abortError);
            return;
          }
          drawFrame(ctx, video, width, height);
          const timelineTime = span.start + Math.max(0, (video.currentTime - span.inPoint) / span.speed);
          options.onProgress?.(clamp(timelineTime / totalDuration, 0, 1), `导出第 ${index + 1}/${spans.length} 段`);
          if (video.currentTime >= span.outPoint - 0.03 || video.ended) {
            video.pause();
            resolve();
            return;
          }
          requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });
    }
    throwIfAborted();
    options.onProgress?.(1, "封装文件");
    await new Promise((resolve) => window.setTimeout(resolve, 260));
    recorder.stop();
    await stopped;
  } catch (error) {
    try {
      if (recorder.state !== "inactive") recorder.stop();
    } catch {
      // ignore
    }
    throw error;
  } finally {
    stream.getTracks().forEach((track) => track.stop());
    if (audioContext) void audioContext.close();
    video.removeAttribute("src");
    video.load();
  }

  if (chunks.length === 0) throw new Error("没有录到画面，请重试。");
  return {
    blob: new Blob(chunks, { type: mimeType }),
    mimeType,
    withAudio: Boolean(audioTrack),
  };
}

export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export function buildExportFileName(date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `ocean-cut-${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}.webm`;
}
