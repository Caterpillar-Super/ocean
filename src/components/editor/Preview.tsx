"use client";

import { useState } from "react";
import type { RefObject } from "react";
import type { ClipSpan, MediaAsset } from "./types";
import { formatTimecode } from "./utils";
import {
  FilmIcon,
  MuteIcon,
  PauseIcon,
  PlayIcon,
  SkipEndIcon,
  SkipStartIcon,
  StepBackIcon,
  StepForwardIcon,
  UploadIcon,
  VolumeIcon,
} from "./icons";

interface PreviewProps {
  videoRef: RefObject<HTMLVideoElement | null>;
  spans: ClipSpan[];
  assets: Map<string, MediaAsset>;
  activeSpan: ClipSpan | null;
  playhead: number;
  playing: boolean;
  totalDuration: number;
  masterVolume: number;
  onTogglePlay: () => void;
  onSeek: (time: number) => void;
  onRestart: () => void;
  onJumpClip: (direction: 1 | -1) => void;
  onSetVolume: (volume: number) => void;
  onRequestUpload: () => void;
}

function TransportButton({
  label,
  onClick,
  children,
  disabled,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className="grid size-8 place-items-center rounded-md text-zinc-400 transition-colors hover:bg-white/[0.06] hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-30"
    >
      {children}
    </button>
  );
}

export default function Preview({
  videoRef,
  spans,
  assets,
  activeSpan,
  playhead,
  playing,
  totalDuration,
  masterVolume,
  onTogglePlay,
  onSeek,
  onRestart,
  onJumpClip,
  onSetVolume,
  onRequestUpload,
}: PreviewProps) {
  const [lastVolume, setLastVolume] = useState(0.8);
  const activeAsset = activeSpan ? assets.get(activeSpan.assetId) : null;
  const hasClips = spans.length > 0;

  const toggleMute = () => {
    if (masterVolume > 0) {
      setLastVolume(masterVolume);
      onSetVolume(0);
    } else {
      onSetVolume(lastVolume || 0.8);
    }
  };

  return (
    <section className="flex min-h-0 flex-1 flex-col bg-[#07090d]">
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-white/[0.05] px-4">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-zinc-500">预览器</span>
          {activeAsset && (
            <span className="flex max-w-[320px] items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 text-[10px] text-zinc-400">
              <span className="size-1.5 rounded-full bg-amber-400" />
              <span className="truncate">
                第 {activeSpan ? activeSpan.index + 1 : 1}/{spans.length} 段 · {activeAsset.name}
              </span>
            </span>
          )}
        </div>
        <div className="flex items-center gap-3 text-[10px] tabular-nums text-zinc-600">
          <span className="hidden sm:inline">预览 16:9</span>
          <span>导出 1080P · 30fps</span>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 items-center justify-center p-3 lg:p-4">
        <div className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-lg border border-white/[0.06] bg-black shadow-[0_20px_60px_-20px_rgba(0,0,0,0.9)]">
          <video
            ref={videoRef}
            playsInline
            preload="auto"
            className={`h-full w-full object-contain ${hasClips ? "" : "invisible"}`}
          />

          {!hasClips && (
            <div className="flex flex-col items-center gap-3 px-6 text-center">
              <span className="grid size-12 place-items-center rounded-full border border-white/10 bg-white/[0.03] text-zinc-500">
                <FilmIcon size={22} />
              </span>
              <div>
                <p className="text-sm text-zinc-300">上传视频，开始剪辑</p>
                <p className="mt-1 text-[11px] leading-relaxed text-zinc-600">
                  支持一次导入多个视频，自动排入下方时间轴。
                  <br />
                  也可以先点「示例素材」快速试剪。
                </p>
              </div>
              <button
                type="button"
                onClick={onRequestUpload}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-amber-400/40 bg-amber-400/[0.08] px-3 text-xs text-amber-300 transition-colors hover:bg-amber-400/[0.14]"
              >
                <UploadIcon size={14} />
                选择视频
              </button>
            </div>
          )}

          {hasClips && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between bg-gradient-to-t from-black/70 to-transparent px-3 pb-2 pt-8">
              <span className="rounded bg-black/50 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-zinc-300">
                {formatTimecode(playhead)}
              </span>
              <span className="text-[10px] text-zinc-400">{activeAsset?.name}</span>
            </div>
          )}
        </div>
      </div>

      <div className="shrink-0 border-t border-white/[0.05] bg-[#0b0e13] px-4 pb-3 pt-2">
        <input
          type="range"
          min={0}
          max={Math.max(totalDuration, 0.01)}
          step={0.01}
          value={Math.min(playhead, totalDuration)}
          onChange={(event) => onSeek(Number(event.target.value))}
          aria-label="播放进度"
          className="h-1 w-full cursor-pointer appearance-none rounded-full bg-white/10 accent-amber-500 [&::-webkit-slider-thumb]:size-2.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-amber-400"
        />

        <div className="mt-2 flex items-center gap-3">
          <div className="flex w-[132px] items-baseline gap-1.5 tabular-nums">
            <span data-testid="current-time" className="text-lg leading-none text-zinc-100">{formatTimecode(playhead)}</span>
            <span data-testid="total-time" className="text-[11px] text-zinc-600">/ {formatTimecode(totalDuration)}</span>
          </div>

          <div className="flex flex-1 items-center justify-center gap-1">
            <TransportButton label="回到开头（Home）" onClick={onRestart} disabled={!hasClips}>
              <SkipStartIcon size={16} />
            </TransportButton>
            <TransportButton label="上一段" onClick={() => onJumpClip(-1)} disabled={!hasClips}>
              <StepBackIcon size={16} />
            </TransportButton>
            <button
              type="button"
              onClick={onTogglePlay}
              disabled={!hasClips}
              aria-label={playing ? "暂停（空格）" : "播放（空格）"}
              title={playing ? "暂停（空格）" : "播放（空格）"}
              className="mx-1 grid size-9 place-items-center rounded-full bg-zinc-100 text-[#0b0d12] transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-30"
            >
              {playing ? <PauseIcon size={16} /> : <PlayIcon size={16} />}
            </button>
            <TransportButton label="下一段" onClick={() => onJumpClip(1)} disabled={!hasClips}>
              <StepForwardIcon size={16} />
            </TransportButton>
            <TransportButton label="跳到结尾（End）" onClick={() => onSeek(totalDuration)} disabled={!hasClips}>
              <SkipEndIcon size={16} />
            </TransportButton>
          </div>

          <div className="flex w-[132px] items-center justify-end gap-2">
            <button
              type="button"
              onClick={toggleMute}
              className="text-zinc-500 transition-colors hover:text-zinc-200"
              aria-label={masterVolume > 0 ? "静音" : "取消静音"}
              title={masterVolume > 0 ? "静音" : "取消静音"}
            >
              {masterVolume > 0 ? <VolumeIcon size={15} /> : <MuteIcon size={15} />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={masterVolume}
              onChange={(event) => onSetVolume(Number(event.target.value))}
              aria-label="预览音量"
              className="h-1 w-16 cursor-pointer appearance-none rounded-full bg-white/10 accent-amber-500 [&::-webkit-slider-thumb]:size-2.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-zinc-300"
            />
            <span className="w-7 text-right text-[10px] tabular-nums text-zinc-500">
              {Math.round(masterVolume * 100)}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
