"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ClipSpan, ExportResolution, ExportResult, MediaAsset } from "./types";
import { buildExportFileName, downloadBlob, exportTimeline } from "./export";
import { formatBytes, formatTimecode } from "./utils";
import { CheckIcon, CloseIcon, DownloadIcon, FilmIcon } from "./icons";

interface ExportDialogProps {
  spans: ClipSpan[];
  assets: Map<string, MediaAsset>;
  initialResolution?: ExportResolution;
  onClose: () => void;
  onCompleted: (result: ExportResult) => void;
}

type ExportStatus = "idle" | "running" | "done" | "error";

const RESOLUTIONS: Record<ExportResolution, { width: number; height: number; label: string; hint: string }> = {
  "720p": { width: 1280, height: 720, label: "720P", hint: "1280 × 720" },
  "1080p": { width: 1920, height: 1080, label: "1080P", hint: "1920 × 1080" },
};

export default function ExportDialog({
  spans,
  assets,
  initialResolution,
  onClose,
  onCompleted,
}: ExportDialogProps) {
  const [resolution, setResolution] = useState<ExportResolution>(initialResolution ?? "1080p");
  const [status, setStatus] = useState<ExportStatus>("idle");
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ExportResult | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const totalDuration = spans.length > 0 ? spans[spans.length - 1].end : 0;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && status !== "running") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [status, onClose]);

  const startExport = useCallback(async () => {
    if (spans.length === 0) return;
    const settings = RESOLUTIONS[resolution];
    const controller = new AbortController();
    abortRef.current = controller;
    setStatus("running");
    setError(null);
    setResult(null);
    setProgress(0);
    setStage("准备素材");
    try {
      const outcome = await exportTimeline(spans, assets, {
        width: settings.width,
        height: settings.height,
        fps: 30,
        signal: controller.signal,
        onProgress: (value, label) => {
          setProgress(value);
          setStage(label);
        },
      });
      const exportResult: ExportResult = {
        blob: outcome.blob,
        fileName: buildExportFileName(),
        withAudio: outcome.withAudio,
        width: settings.width,
        height: settings.height,
      };
      downloadBlob(exportResult.blob, exportResult.fileName);
      setResult(exportResult);
      setStatus("done");
      onCompleted(exportResult);
    } catch (caught) {
      if (controller.signal.aborted) {
        setStatus("idle");
        setProgress(0);
        setStage("");
        return;
      }
      setError(caught instanceof Error ? caught.message : "导出失败，请重试。");
      setStatus("error");
    } finally {
      abortRef.current = null;
    }
  }, [assets, onCompleted, resolution, spans]);

  const cancelRunning = () => {
    abortRef.current?.abort();
  };

  const settings = RESOLUTIONS[resolution];

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-[2px]"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && status !== "running") onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-dialog-title"
        className="w-full max-w-[460px] rounded-xl border border-white/[0.09] bg-[#0f131a] p-5 shadow-2xl"
      >
        <div className="flex items-start justify-between">
          <div>
            <h2 id="export-dialog-title" className="text-sm font-medium text-zinc-100">
              导出视频
            </h2>
            <p className="mt-1 text-[11px] text-zinc-500">
              在浏览器内实时渲染 · WebM（VP9 + Opus）· {formatTimecode(totalDuration)} · 约 {Math.ceil(totalDuration)} 秒
            </p>
          </div>
          <button
            type="button"
            onClick={status === "running" ? cancelRunning : onClose}
            className="grid size-7 place-items-center rounded-md text-zinc-500 transition-colors hover:bg-white/[0.06] hover:text-zinc-200"
            aria-label={status === "running" ? "取消导出" : "关闭"}
          >
            <CloseIcon size={15} />
          </button>
        </div>

        {status === "idle" && (
          <>
            <div className="mt-4">
              <p className="text-[11px] text-zinc-500">分辨率</p>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                {(Object.keys(RESOLUTIONS) as ExportResolution[]).map((key) => {
                  const option = RESOLUTIONS[key];
                  const active = resolution === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setResolution(key)}
                      className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                        active
                          ? "border-amber-400/60 bg-amber-400/[0.07]"
                          : "border-white/[0.08] bg-white/[0.02] hover:border-white/20"
                      }`}
                    >
                      <span className={`block text-xs ${active ? "text-amber-300" : "text-zinc-300"}`}>
                        {option.label}
                      </span>
                      <span className="mt-0.5 block text-[10px] tabular-nums text-zinc-600">{option.hint}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <p className="mt-3 rounded-md border border-white/[0.06] bg-white/[0.02] px-2.5 py-2 text-[10px] leading-relaxed text-zinc-500">
              导出为 WebM，可在 Chrome、Edge、Firefox 中直接播放，也可上传到支持 WebM 的平台。导出过程按时间轴时长实时进行，
              请不要切换标签页。
            </p>
            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="h-8 rounded-md border border-white/10 px-3 text-xs text-zinc-400 transition-colors hover:border-white/25 hover:text-zinc-200"
              >
                取消
              </button>
              <button
                type="button"
                onClick={startExport}
                disabled={spans.length === 0}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-amber-500 px-3.5 text-xs font-medium text-[#0b0d12] transition-colors hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <DownloadIcon size={14} />
                开始导出
              </button>
            </div>
          </>
        )}

        {status === "running" && (
          <div className="mt-5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-zinc-400">{stage || "正在导出…"}</span>
              <span className="tabular-nums text-zinc-300">{Math.round(progress * 100)}%</span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
              <div
                className="h-full rounded-full bg-amber-400 transition-[width] duration-150"
                style={{ width: `${Math.max(2, progress * 100)}%` }}
              />
            </div>
            <p className="mt-3 text-[10px] leading-relaxed text-zinc-600">
              正在实时渲染 {settings.label} 画面并录制音频，请保持此标签页处于前台。
            </p>
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={cancelRunning}
                className="h-8 rounded-md border border-white/10 px-3 text-xs text-zinc-400 transition-colors hover:border-white/25 hover:text-zinc-200"
              >
                取消导出
              </button>
            </div>
          </div>
        )}

        {status === "done" && result && (
          <div className="mt-5">
            <div className="flex items-center gap-2 rounded-lg border border-emerald-400/20 bg-emerald-400/[0.06] px-3 py-2.5">
              <span className="grid size-7 place-items-center rounded-full bg-emerald-400/15 text-emerald-300">
                <CheckIcon size={15} />
              </span>
              <div className="min-w-0">
                <p className="text-xs text-emerald-200">导出完成，已开始下载</p>
                <p className="mt-0.5 truncate text-[10px] tabular-nums text-emerald-200/60">
                  {result.fileName} · {formatBytes(result.blob.size)} · {result.withAudio ? "含音频" : "仅画面"}
                </p>
              </div>
            </div>
            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => downloadBlob(result.blob, result.fileName)}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-white/10 px-3 text-xs text-zinc-300 transition-colors hover:border-white/25 hover:text-white"
              >
                <DownloadIcon size={14} />
                再次下载
              </button>
              <button
                type="button"
                onClick={onClose}
                className="h-8 rounded-md bg-amber-500 px-3.5 text-xs font-medium text-[#0b0d12] transition-colors hover:bg-amber-400"
              >
                完成
              </button>
            </div>
          </div>
        )}

        {status === "error" && (
          <div className="mt-5">
            <div className="flex items-start gap-2 rounded-lg border border-red-400/25 bg-red-400/[0.06] px-3 py-2.5">
              <span className="mt-0.5 text-red-300">
                <FilmIcon size={15} />
              </span>
              <div className="min-w-0">
                <p className="text-xs text-red-200">导出失败</p>
                <p className="mt-0.5 text-[10px] leading-relaxed text-red-200/70">{error}</p>
              </div>
            </div>
            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="h-8 rounded-md border border-white/10 px-3 text-xs text-zinc-400 transition-colors hover:border-white/25 hover:text-zinc-200"
              >
                关闭
              </button>
              <button
                type="button"
                onClick={startExport}
                className="h-8 rounded-md bg-amber-500 px-3.5 text-xs font-medium text-[#0b0d12] transition-colors hover:bg-amber-400"
              >
                重试
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
