import type { Clip, ClipSpan, MediaAsset } from "./types";

export const MIN_CLIP_DURATION = 0.2;

export function uid(prefix = "id"): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

export function clamp(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/** `00:07.4` – the timecode format used across the workbench. */
export function formatTimecode(seconds: number, withTenths = true): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const rounded = withTenths ? Math.round(safe * 10) / 10 : safe;
  const minutes = Math.floor(rounded / 60);
  const wholeSeconds = Math.floor(rounded % 60);
  const base = `${String(minutes).padStart(2, "0")}:${String(wholeSeconds).padStart(2, "0")}`;
  if (!withTenths) return base;
  return `${base}.${Math.round((rounded - Math.floor(rounded)) * 10) % 10}`;
}

/** `7.4s` – compact duration label for clip badges. */
export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  if (safe < 10) return `${safe.toFixed(1)}s`;
  const minutes = Math.floor(safe / 60);
  const rest = safe % 60;
  if (minutes === 0) return `${safe.toFixed(1)}s`;
  return `${minutes}:${rest.toFixed(1).padStart(4, "0")}`;
}

export function formatBytes(bytes: number): string {
  if (!bytes) return "—";
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Place clips back to back and resolve their timeline positions. */
export function getClipSpans(clips: Clip[], assets: Map<string, MediaAsset>): ClipSpan[] {
  let cursor = 0;
  const spans: ClipSpan[] = [];
  clips.forEach((clip, index) => {
    const speed = clip.speed > 0 ? clip.speed : 1;
    const duration = Math.max(0, clip.outPoint - clip.inPoint) / speed;
    spans.push({
      ...clip,
      index,
      start: cursor,
      end: cursor + duration,
      duration,
      sourceDuration: assets.get(clip.assetId)?.duration ?? clip.outPoint,
    });
    cursor += duration;
  });
  return spans;
}

export function getTotalDuration(spans: ClipSpan[]): number {
  if (spans.length === 0) return 0;
  return spans[spans.length - 1].end;
}

/** The clip playing at a given timeline time (the end of one clip belongs to the next). */
export function getSpanAtTime(spans: ClipSpan[], time: number): ClipSpan | null {
  if (spans.length === 0) return null;
  if (time >= getTotalDuration(spans)) return spans[spans.length - 1];
  return spans.find((span) => time >= span.start && time < span.end) ?? spans[0];
}

export function clipDuration(clip: Pick<Clip, "inPoint" | "outPoint" | "speed">): number {
  return Math.max(0, clip.outPoint - clip.inPoint) / (clip.speed > 0 ? clip.speed : 1);
}

export function percent(value: number): string {
  return `${Math.round(value * 100)}%`;
}

/** Build a full-length clip for a freshly imported asset. */
export function createClip(asset: MediaAsset): Clip {
  return {
    id: uid("clip"),
    assetId: asset.id,
    inPoint: 0,
    outPoint: asset.duration,
    speed: 1,
    volume: 1,
  };
}
