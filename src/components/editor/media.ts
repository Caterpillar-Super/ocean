import type { MediaAsset } from "./types";
import { uid } from "./utils";

export interface SampleMediaSpec {
  key: string;
  name: string;
  url: string;
  credit: string;
}

/** Demo footage shipped with the workbench so the timeline is usable without uploads. */
export const SAMPLE_MEDIA: SampleMediaSpec[] = [
  {
    key: "bbb",
    name: "示例素材 · 大雄兔",
    url: "/samples/big-buck-bunny.webm",
    credit: "Blender Foundation · CC BY 3.0",
  },
  {
    key: "sintel",
    name: "示例素材 · 辛特尔",
    url: "/samples/sintel.webm",
    credit: "Blender Foundation · CC BY 3.0",
  },
  {
    key: "title",
    name: "示例素材 · 片头字卡",
    url: "/samples/title-card.webm",
    credit: "工作台内置片头",
  },
];

export const VIDEO_ACCEPT = "video/*,.mp4,.webm,.mov,.m4v,.ogv";
export const MAX_UPLOAD_BYTES = 1024 * 1024 * 1024;

const THUMBNAIL_WIDTH = 320;
const THUMBNAIL_HEIGHT = 180;
const PEAK_BUCKETS = 180;
const PEAK_FILE_LIMIT = 60 * 1024 * 1024;

function readVideoMetadata(url: string): Promise<{
  duration: number;
  width: number;
  height: number;
}> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.preload = "metadata";
    video.muted = true;
    video.src = url;

    const cleanup = () => {
      video.removeAttribute("src");
      video.load();
    };

    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error("读取视频超时，请检查文件是否完整。"));
    }, 15000);

    video.onloadedmetadata = () => {
      window.clearTimeout(timer);
      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      const width = video.videoWidth || 0;
      const height = video.videoHeight || 0;
      cleanup();
      if (!duration) {
        reject(new Error("视频时长为 0，无法加入时间轴。"));
        return;
      }
      resolve({ duration, width, height });
    };

    video.onerror = () => {
      window.clearTimeout(timer);
      cleanup();
      reject(new Error("浏览器无法解码这个视频，请换用 MP4 / WebM 格式。"));
    };
  });
}

function seekVideo(video: HTMLVideoElement, time: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const onSeeked = () => {
      video.removeEventListener("seeked", onSeeked);
      resolve();
    };
    video.addEventListener("seeked", onSeeked);
    video.onerror = () => reject(new Error("无法定位视频帧。"));
    video.currentTime = Math.max(0, time);
  });
}

async function createThumbnail(url: string, duration: number): Promise<string | null> {
  const video = document.createElement("video");
  video.preload = "auto";
  video.muted = true;
  video.playsInline = true;
  video.src = url;

  try {
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error("thumbnail timeout")), 15000);
      video.onloadeddata = () => {
        window.clearTimeout(timer);
        resolve();
      };
      video.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error("thumbnail error"));
      };
    });

    const frameTime = Math.min(Math.max(duration * 0.2, 0.1), Math.max(duration - 0.1, 0.1));
    await seekVideo(video, frameTime);

    const canvas = document.createElement("canvas");
    canvas.width = THUMBNAIL_WIDTH;
    canvas.height = THUMBNAIL_HEIGHT;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    const videoWidth = video.videoWidth || THUMBNAIL_WIDTH;
    const videoHeight = video.videoHeight || THUMBNAIL_HEIGHT;
    const scale = Math.max(THUMBNAIL_WIDTH / videoWidth, THUMBNAIL_HEIGHT / videoHeight);
    const drawWidth = videoWidth * scale;
    const drawHeight = videoHeight * scale;
    ctx.drawImage(video, (THUMBNAIL_WIDTH - drawWidth) / 2, (THUMBNAIL_HEIGHT - drawHeight) / 2, drawWidth, drawHeight);
    return canvas.toDataURL("image/jpeg", 0.72);
  } catch {
    return null;
  } finally {
    video.removeAttribute("src");
    video.load();
  }
}

/** Decode the audio track and reduce it to normalised peak buckets for the waveform lane. */
async function createWaveform(url: string, size: number): Promise<number[] | null> {
  if (size > PEAK_FILE_LIMIT) return null;
  const AudioContextCtor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextCtor) return null;

  let context: AudioContext | null = null;
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const buffer = await response.arrayBuffer();
    context = new AudioContextCtor();
    const audioBuffer = await context.decodeAudioData(buffer.slice(0));
    const channel = audioBuffer.getChannelData(0);
    const bucketSize = Math.max(1, Math.floor(channel.length / PEAK_BUCKETS));
    const peaks: number[] = [];
    for (let bucket = 0; bucket < PEAK_BUCKETS; bucket += 1) {
      let sum = 0;
      const start = bucket * bucketSize;
      for (let i = 0; i < bucketSize; i += 1) {
        const sample = channel[start + i] ?? 0;
        sum += sample * sample;
      }
      peaks.push(Math.sqrt(sum / bucketSize));
    }
    const max = Math.max(...peaks, 0.0001);
    return peaks.map((peak) => Math.min(1, Math.round((peak / max) * 100) / 100));
  } catch {
    return null;
  } finally {
    void context?.close();
  }
}

async function buildAsset(input: {
  url: string;
  name: string;
  size: number;
  source: MediaAsset["source"];
  credit?: string;
}): Promise<MediaAsset> {
  const metadata = await readVideoMetadata(input.url);
  const [thumbnail, peaks] = await Promise.all([
    createThumbnail(input.url, metadata.duration),
    createWaveform(input.url, input.size),
  ]);
  return {
    id: uid("asset"),
    name: input.name,
    url: input.url,
    duration: metadata.duration,
    width: metadata.width,
    height: metadata.height,
    size: input.size,
    thumbnail,
    peaks,
    source: input.source,
    credit: input.credit,
  };
}

function assertVideoFile(file: File) {
  const looksLikeVideo = file.type.startsWith("video/") || /\.(mp4|webm|mov|m4v|ogv|avi)$/i.test(file.name);
  if (!looksLikeVideo) {
    throw new Error(`「${file.name}」不是视频文件。`);
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error(`「${file.name}」超过 1 GB，请先压缩。`);
  }
}

export async function createAssetFromFile(file: File): Promise<MediaAsset> {
  assertVideoFile(file);
  const url = URL.createObjectURL(file);
  try {
    return await buildAsset({ url, name: file.name, size: file.size, source: "upload" });
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

export async function loadSampleAssets(
  onProgress?: (loaded: number, total: number, current: string) => void,
): Promise<MediaAsset[]> {
  const assets: MediaAsset[] = [];
  for (let index = 0; index < SAMPLE_MEDIA.length; index += 1) {
    const sample = SAMPLE_MEDIA[index];
    onProgress?.(index, SAMPLE_MEDIA.length, sample.name);
    const response = await fetch(sample.url);
    if (!response.ok) {
      throw new Error("示例素材加载失败，请检查网络后重试。");
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    try {
      const asset = await buildAsset({
        url,
        name: sample.name,
        size: blob.size,
        source: "sample",
        credit: sample.credit,
      });
      assets.push(asset);
    } catch (error) {
      URL.revokeObjectURL(url);
      throw error;
    }
  }
  onProgress?.(SAMPLE_MEDIA.length, SAMPLE_MEDIA.length, "");
  return assets;
}

export function revokeAsset(asset: MediaAsset) {
  if (asset.url.startsWith("blob:")) {
    URL.revokeObjectURL(asset.url);
  }
}
