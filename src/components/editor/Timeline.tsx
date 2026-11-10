"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MediaAsset, ClipSpan } from "./types";
import { clamp, formatDuration, formatTimecode, MIN_CLIP_DURATION } from "./utils";
import {
  RedoIcon,
  ScissorsIcon,
  SplitIcon,
  TrashIcon,
  UndoIcon,
  ZoomInIcon,
  ZoomOutIcon,
} from "./icons";

interface TimelineProps {
  spans: ClipSpan[];
  assets: Map<string, MediaAsset>;
  selectedClipId: string | null;
  playhead: number;
  totalDuration: number;
  canUndo: boolean;
  canRedo: boolean;
  canSplit: boolean;
  onScrub: (time: number) => void;
  onSelect: (clipId: string | null) => void;
  onSplit: () => void;
  onDelete: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onTrim: (clipId: string, inPoint: number, outPoint: number) => void;
  onBeginGesture: () => void;
  onMoveClip: (clipId: string, toIndex: number) => void;
}

type TrimGesture = {
  kind: "trim-left" | "trim-right";
  clipId: string;
  startX: number;
  origIn: number;
  origOut: number;
  speed: number;
  sourceDuration: number;
};

type MoveGesture = {
  kind: "move";
  clipId: string;
  startX: number;
  fromIndex: number;
  moved: boolean;
};

const RULER_HEIGHT = 24;
const VIDEO_LANE_HEIGHT = 66;
const AUDIO_LANE_HEIGHT = 42;

function chooseStep(pxPerSecond: number): number {
  const candidates = [1, 2, 5, 10, 15, 30, 60, 120, 300];
  for (const candidate of candidates) {
    if (candidate * pxPerSecond >= 64) return candidate;
  }
  return 600;
}

function Waveform({
  peaks,
  inPoint,
  outPoint,
  sourceDuration,
  color,
}: {
  peaks: number[];
  inPoint: number;
  outPoint: number;
  sourceDuration: number;
  color: string;
}) {
  const bars = useMemo(() => {
    if (peaks.length === 0 || sourceDuration <= 0) return [];
    const start = Math.floor((inPoint / sourceDuration) * peaks.length);
    const end = Math.max(start + 1, Math.ceil((outPoint / sourceDuration) * peaks.length));
    const slice = peaks.slice(start, end);
    return slice.filter((_, index) => index % 2 === 0);
  }, [peaks, inPoint, outPoint, sourceDuration]);

  if (bars.length === 0) {
    return <div className="h-1/2 w-full rounded-sm bg-white/[0.04]" />;
  }

  return (
    <div className="flex h-full w-full items-center gap-[1px] overflow-hidden px-1">
      {bars.map((peak, index) => (
        <span
          key={index}
          className="flex-1 rounded-full"
          style={{
            height: `${Math.max(8, Math.round(peak * 88))}%`,
            backgroundColor: color,
          }}
        />
      ))}
    </div>
  );
}

export default function Timeline({
  spans,
  assets,
  selectedClipId,
  playhead,
  totalDuration,
  canUndo,
  canRedo,
  canSplit,
  onScrub,
  onSelect,
  onSplit,
  onDelete,
  onUndo,
  onRedo,
  onTrim,
  onBeginGesture,
  onMoveClip,
}: TimelineProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [pxPerSecond, setPxPerSecond] = useState(86);
  const [containerWidth, setContainerWidth] = useState(900);
  const [dragPreview, setDragPreview] = useState<{ index: number } | null>(null);
  const gestureRef = useRef<TrimGesture | MoveGesture | null>(null);

  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) setContainerWidth(entry.contentRect.width);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Keep the playhead in view during playback, without fighting manual scrolling.
  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    const position = playhead * pxPerSecond;
    const viewLeft = element.scrollLeft;
    const viewWidth = element.clientWidth;
    if (position < viewLeft + 24 || position > viewLeft + viewWidth - 72) {
      element.scrollLeft = Math.max(0, position - viewWidth * 0.32);
    }
  }, [playhead, pxPerSecond]);

  const contentWidth = Math.max(totalDuration * pxPerSecond + 200, containerWidth - 2);

  const step = chooseStep(pxPerSecond);
  const tickCount = Math.ceil(contentWidth / (step * pxPerSecond)) + 1;
  const ticks = useMemo(
    () => Array.from({ length: Math.max(0, Math.min(tickCount, 400)) }, (_, index) => index * step),
    [tickCount, step],
  );

  const timeFromClientX = useCallback(
    (clientX: number) => {
      const element = contentRef.current;
      if (!element) return 0;
      const rect = element.getBoundingClientRect();
      return clamp((clientX - rect.left) / pxPerSecond, 0, Math.max(0, totalDuration));
    },
    [pxPerSecond, totalDuration],
  );

  const startScrub = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const target = event.target as HTMLElement;
    if (target.closest("[data-clip-block]")) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    onScrub(timeFromClientX(event.clientX));
  };

  const handleScrubMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    onScrub(timeFromClientX(event.clientX));
  };

  const endScrub = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const beginTrim = (event: React.PointerEvent<HTMLElement>, span: ClipSpan, side: "left" | "right") => {
    event.stopPropagation();
    event.preventDefault();
    (event.target as HTMLElement).setPointerCapture(event.pointerId);
    gestureRef.current = {
      kind: side === "left" ? "trim-left" : "trim-right",
      clipId: span.id,
      startX: event.clientX,
      origIn: span.inPoint,
      origOut: span.outPoint,
      speed: span.speed,
      sourceDuration: span.sourceDuration,
    };
    onBeginGesture();
  };

  const handleTrimMove = (event: React.PointerEvent<HTMLElement>) => {
    const gesture = gestureRef.current;
    if (!gesture || (gesture.kind !== "trim-left" && gesture.kind !== "trim-right")) return;
    const deltaSource = ((event.clientX - gesture.startX) / pxPerSecond) * gesture.speed;
    const minSource = MIN_CLIP_DURATION * gesture.speed;
    if (gesture.kind === "trim-left") {
      const nextIn = clamp(gesture.origIn + deltaSource, 0, gesture.origOut - minSource);
      onTrim(gesture.clipId, nextIn, gesture.origOut);
    } else {
      const nextOut = clamp(
        gesture.origOut + deltaSource,
        gesture.origIn + minSource,
        Math.max(gesture.sourceDuration, gesture.origIn + minSource),
      );
      onTrim(gesture.clipId, gesture.origIn, nextOut);
    }
  };

  const endTrim = (event: React.PointerEvent<HTMLElement>) => {
    const target = event.target as HTMLElement;
    if (target.hasPointerCapture(event.pointerId)) target.releasePointerCapture(event.pointerId);
    gestureRef.current = null;
  };

  const beginMove = (event: React.PointerEvent<HTMLElement>, span: ClipSpan) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    (event.target as HTMLElement).setPointerCapture(event.pointerId);
    gestureRef.current = {
      kind: "move",
      clipId: span.id,
      startX: event.clientX,
      fromIndex: span.index,
      moved: false,
    };
    onSelect(span.id);
  };

  const insertionIndexAt = useCallback(
    (clientX: number) => {
      const time = timeFromClientX(clientX);
      let index = spans.length;
      for (const span of spans) {
        if (time < span.start + span.duration / 2) {
          index = span.index;
          break;
        }
      }
      return index;
    },
    [spans, timeFromClientX],
  );

  const handleMoveMove = (event: React.PointerEvent<HTMLElement>) => {
    const gesture = gestureRef.current;
    if (!gesture || gesture.kind !== "move") return;
    const delta = Math.abs(event.clientX - gesture.startX);
    if (!gesture.moved && delta < 5) return;
    gesture.moved = true;
    const index = insertionIndexAt(event.clientX);
    setDragPreview({ index });
    onSelect(gesture.clipId);
  };

  const endMove = (event: React.PointerEvent<HTMLElement>) => {
    const gesture = gestureRef.current;
    const target = event.target as HTMLElement;
    if (target.hasPointerCapture(event.pointerId)) target.releasePointerCapture(event.pointerId);
    if (!gesture || gesture.kind !== "move") return;
    if (gesture.moved) {
      const insertIndex = insertionIndexAt(event.clientX);
      const toIndex = insertIndex > gesture.fromIndex ? insertIndex - 1 : insertIndex;
      if (toIndex !== gesture.fromIndex) {
        onBeginGesture();
        onMoveClip(gesture.clipId, clamp(toIndex, 0, spans.length - 1));
      }
    }
    gestureRef.current = null;
    setDragPreview(null);
  };

  const zoomBy = (factor: number) => {
    setPxPerSecond((current) => clamp(Math.round(current * factor), 18, 420));
  };

  const fitToWindow = () => {
    if (totalDuration <= 0) return;
    setPxPerSecond(clamp((containerWidth - 60) / totalDuration, 18, 420));
    if (scrollRef.current) scrollRef.current.scrollLeft = 0;
  };

  const clipColor = (asset: MediaAsset | undefined) => {
    if (!asset) return "hsl(220 12% 26%)";
    let hash = 0;
    for (const char of asset.name) hash = (hash * 31 + char.charCodeAt(0)) % 360;
    return `hsl(${hash} 28% 30%)`;
  };

  return (
    <section className="flex h-[188px] shrink-0 flex-col border-t border-white/[0.07] bg-[#0b0e13]">
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-white/[0.05] px-3">
        <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-zinc-500">时间轴</span>
        <span className="hidden text-[10px] tabular-nums text-zinc-600 sm:inline">
          {spans.length} 段 · {formatTimecode(totalDuration)}
        </span>

        <div className="ml-2 flex items-center gap-0.5 border-l border-white/[0.06] pl-2">
          <button
            type="button"
            onClick={onSplit}
            disabled={!canSplit}
            title="在播放头处分割（S）"
            className="inline-flex h-7 items-center gap-1.5 rounded px-2 text-[11px] text-zinc-400 transition-colors hover:bg-white/[0.05] hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-30"
          >
            <ScissorsIcon size={14} />
            分割
          </button>
          <button
            type="button"
            onClick={onDelete}
            disabled={!selectedClipId}
            title="删除选中的片段（Delete）"
            className="inline-flex h-7 items-center gap-1.5 rounded px-2 text-[11px] text-zinc-400 transition-colors hover:bg-white/[0.05] hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-30"
          >
            <TrashIcon size={14} />
            删除
          </button>
          <span className="mx-1 h-4 w-px bg-white/[0.06]" />
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title="撤销（Ctrl+Z）"
            aria-label="撤销"
            className="grid size-7 place-items-center rounded text-zinc-400 transition-colors hover:bg-white/[0.05] hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-30"
          >
            <UndoIcon size={14} />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            title="重做（Ctrl+Shift+Z）"
            aria-label="重做"
            className="grid size-7 place-items-center rounded text-zinc-400 transition-colors hover:bg-white/[0.05] hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-30"
          >
            <RedoIcon size={14} />
          </button>
        </div>

        <div className="ml-auto flex items-center gap-2">
          <span className="tabular-nums text-[11px] text-zinc-100">{formatTimecode(playhead)}</span>
          <span className="h-3 w-px bg-white/[0.08]" />
          <button
            type="button"
            onClick={() => zoomBy(1 / 1.35)}
            className="grid size-6 place-items-center rounded text-zinc-500 hover:bg-white/[0.05] hover:text-zinc-200"
            aria-label="缩小时间轴"
            title="缩小"
          >
            <ZoomOutIcon size={14} />
          </button>
          <input
            type="range"
            min={18}
            max={420}
            step={1}
            value={pxPerSecond}
            onChange={(event) => setPxPerSecond(Number(event.target.value))}
            aria-label="时间轴缩放"
            className="h-1 w-20 cursor-pointer appearance-none rounded-full bg-white/10 accent-amber-500 [&::-webkit-slider-thumb]:size-2.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-zinc-300"
          />
          <button
            type="button"
            onClick={() => zoomBy(1.35)}
            className="grid size-6 place-items-center rounded text-zinc-500 hover:bg-white/[0.05] hover:text-zinc-200"
            aria-label="放大时间轴"
            title="放大"
          >
            <ZoomInIcon size={14} />
          </button>
          <button
            type="button"
            onClick={fitToWindow}
            className="rounded px-1.5 py-0.5 text-[10px] text-zinc-500 transition-colors hover:bg-white/[0.05] hover:text-zinc-200"
            title="适应窗口"
          >
            适应
          </button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        <div className="flex w-[104px] shrink-0 flex-col border-r border-white/[0.05]">
          <div className="shrink-0" style={{ height: RULER_HEIGHT }} />
          <div
            className="flex shrink-0 items-center gap-1.5 border-t border-white/[0.04] px-3 text-[10px] text-zinc-500"
            style={{ height: VIDEO_LANE_HEIGHT }}
          >
            <SplitIcon size={12} className="text-zinc-600" />
            V1
          </div>
          <div
            className="flex shrink-0 items-center gap-1.5 border-t border-white/[0.04] px-3 text-[10px] text-zinc-500"
            style={{ height: AUDIO_LANE_HEIGHT }}
          >
            <span className="h-[1px] w-2.5 rounded bg-zinc-700" />
            A1
          </div>
        </div>

        <div ref={scrollRef} className="relative min-w-0 flex-1 overflow-x-auto overflow-y-hidden">
          <div ref={contentRef} className="relative h-full" style={{ width: contentWidth }}>
            <div
              className="relative shrink-0 cursor-text border-b border-white/[0.04] bg-[#0d1015]"
              style={{ height: RULER_HEIGHT }}
              onPointerDown={startScrub}
              onPointerMove={handleScrubMove}
              onPointerUp={endScrub}
              onPointerCancel={endScrub}
              role="slider"
              aria-label="时间轴播放头"
              aria-valuemin={0}
              aria-valuemax={Math.round(totalDuration * 10) / 10}
              aria-valuenow={Math.round(playhead * 10) / 10}
              tabIndex={0}
            >
              {ticks.map((time) => (
                <div
                  key={time}
                  className="absolute top-0 h-full border-l border-white/[0.08]"
                  style={{ left: time * pxPerSecond }}
                >
                  <span className="absolute left-1 top-1 font-mono text-[9px] tabular-nums text-zinc-600">
                    {formatTimecode(time, false)}
                  </span>
                </div>
              ))}
            </div>

            <div
              className="relative border-b border-white/[0.04] bg-[#0a0d11]"
              style={{ height: VIDEO_LANE_HEIGHT }}
              onPointerDown={(event) => {
                if ((event.target as HTMLElement).closest("[data-clip-block]")) return;
                onSelect(null);
                onScrub(timeFromClientX(event.clientX));
              }}
            >
              {spans.length === 0 && (
                <p className="absolute inset-0 grid place-items-center text-[11px] text-zinc-600">
                  导入视频后，片段会出现在这里 · 拖动两端裁剪，拖动片段调整顺序
                </p>
              )}
              {spans.map((span) => {
                const asset = assets.get(span.assetId);
                const selected = span.id === selectedClipId;
                const width = Math.max(span.duration * pxPerSecond, 10);
                return (
                  <div
                    key={span.id}
                    data-clip-block
                    onPointerDown={(event) => beginMove(event, span)}
                    onPointerMove={handleMoveMove}
                    onPointerUp={endMove}
                    onPointerCancel={endMove}
                    onClick={(event) => {
                      event.stopPropagation();
                      onSelect(span.id);
                    }}
                    className={`group absolute top-1.5 bottom-1.5 overflow-hidden rounded-md border ${
                      selected
                        ? "border-amber-400/80 shadow-[0_0_0_1px_rgba(245,158,11,0.25)]"
                        : "border-white/[0.12] hover:border-white/30"
                    }`}
                    style={{ left: span.start * pxPerSecond + 1, width }}
                    title={`${asset?.name ?? "片段"} · ${formatDuration(span.duration)}`}
                  >
                    <div
                      className="absolute inset-0"
                      style={{ backgroundColor: clipColor(asset) }}
                    >
                      {asset?.thumbnail && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={asset.thumbnail}
                          alt=""
                          draggable={false}
                          className="h-full w-full object-cover opacity-60"
                        />
                      )}
                    </div>
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between gap-1 px-1.5 pr-2.5 pb-1">
                      <span className="truncate text-[10px] font-medium text-zinc-100">
                        {asset?.name ?? "片段"}
                      </span>
                      <span className="shrink-0 font-mono text-[9px] tabular-nums text-zinc-400">
                        {formatDuration(span.duration)}
                      </span>
                    </div>
                    {span.speed !== 1 && (
                      <span className="absolute left-1 top-1 rounded bg-black/60 px-1 text-[9px] tabular-nums text-amber-300">
                        {span.speed}×
                      </span>
                    )}
                    {span.volume === 0 && (
                      <span className="absolute right-1 top-1 rounded bg-black/60 px-1 text-[9px] text-zinc-400">
                        静音
                      </span>
                    )}
                    <span
                      role="slider"
                      aria-label="裁剪片段左边缘"
                      aria-valuemin={0}
                      aria-valuemax={Math.round(span.sourceDuration)}
                      aria-valuenow={Math.round(span.inPoint * 10) / 10}
                      tabIndex={0}
                      onPointerDown={(event) => beginTrim(event, span, "left")}
                      onPointerMove={handleTrimMove}
                      onPointerUp={endTrim}
                      onPointerCancel={endTrim}
                      onClick={(event) => event.stopPropagation()}
                      className={`absolute inset-y-0 left-0 z-10 flex w-2.5 cursor-col-resize items-center justify-center bg-amber-400/80 transition-opacity ${
                        selected ? "opacity-100" : "opacity-0 group-hover:opacity-80"
                      }`}
                    >
                      <span className="h-4 w-[2px] rounded bg-[#0b0d12]/70" />
                    </span>
                    <span
                      role="slider"
                      aria-label="裁剪片段右边缘"
                      aria-valuemin={0}
                      aria-valuemax={Math.round(span.sourceDuration)}
                      aria-valuenow={Math.round(span.outPoint * 10) / 10}
                      tabIndex={0}
                      onPointerDown={(event) => beginTrim(event, span, "right")}
                      onPointerMove={handleTrimMove}
                      onPointerUp={endTrim}
                      onPointerCancel={endTrim}
                      onClick={(event) => event.stopPropagation()}
                      className={`absolute inset-y-0 right-0 z-10 flex w-2.5 cursor-col-resize items-center justify-center bg-amber-400/80 transition-opacity ${
                        selected ? "opacity-100" : "opacity-0 group-hover:opacity-80"
                      }`}
                    >
                      <span className="h-4 w-[2px] rounded bg-[#0b0d12]/70" />
                    </span>
                  </div>
                );
              })}

              {dragPreview && (
                <div
                  className="pointer-events-none absolute inset-y-0 z-20 w-[2px] bg-amber-400"
                  style={{
                    left:
                      (dragPreview.index >= spans.length
                        ? totalDuration
                        : spans[dragPreview.index]?.start ?? totalDuration) * pxPerSecond,
                  }}
                />
              )}
            </div>

            <div
              className="relative bg-[#080b0f]"
              style={{ height: AUDIO_LANE_HEIGHT }}
              onPointerDown={(event) => {
                if ((event.target as HTMLElement).closest("[data-clip-block]")) return;
                onSelect(null);
                onScrub(timeFromClientX(event.clientX));
              }}
            >
              {spans.map((span) => {
                const asset = assets.get(span.assetId);
                const selected = span.id === selectedClipId;
                const width = Math.max(span.duration * pxPerSecond, 10);
                return (
                  <div
                    key={`audio-${span.id}`}
                    data-clip-block
                    onClick={() => onSelect(span.id)}
                    className={`absolute top-1 bottom-1 overflow-hidden rounded-sm border ${
                      selected ? "border-amber-400/60 bg-amber-400/[0.08]" : "border-white/[0.06] bg-white/[0.02]"
                    }`}
                    style={{ left: span.start * pxPerSecond + 1, width }}
                  >
                    {asset?.peaks ? (
                      <Waveform
                        peaks={asset.peaks}
                        inPoint={span.inPoint}
                        outPoint={span.outPoint}
                        sourceDuration={span.sourceDuration}
                        color={selected ? "rgba(245,158,11,0.65)" : "rgba(161,161,170,0.35)"}
                      />
                    ) : (
                      <div className="grid h-full place-items-center text-[9px] text-zinc-700">无音频波形</div>
                    )}
                  </div>
                );
              })}
            </div>

            <div
              className="pointer-events-none absolute top-0 z-30 w-[1.5px] bg-amber-400"
              style={{ left: playhead * pxPerSecond, height: "100%" }}
            >
              <span className="absolute -left-[5px] top-0 h-2.5 w-3 rounded-b-[3px] bg-amber-400" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
