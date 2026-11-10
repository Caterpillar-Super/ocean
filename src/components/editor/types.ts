export type AssetSource = "upload" | "sample";

/** One imported video file, kept in the browser as an object URL. */
export interface MediaAsset {
  id: string;
  name: string;
  url: string;
  /** Source duration in seconds. */
  duration: number;
  width: number;
  height: number;
  /** File size in bytes (0 for demo samples when unknown). */
  size: number;
  /** Small JPEG data URL used in the media bin and timeline. */
  thumbnail: string | null;
  /** Normalised audio peak buckets (0..1), used to draw waveforms. */
  peaks: number[] | null;
  source: AssetSource;
  credit?: string;
}

/** A clip placed on the magnetic timeline. All values are in source seconds. */
export interface Clip {
  id: string;
  assetId: string;
  inPoint: number;
  outPoint: number;
  speed: number;
  volume: number;
}

/** A clip resolved against the timeline: starts, ends and lengths in timeline seconds. */
export interface ClipSpan extends Clip {
  index: number;
  start: number;
  end: number;
  /** Playback length in timeline seconds, already accounting for speed. */
  duration: number;
  /** Source duration of the backing asset, used to clamp trims. */
  sourceDuration: number;
}

export interface EditorSnapshot {
  clips: Clip[];
  selectedClipId: string | null;
}

export type ChatRole = "user" | "assistant" | "system";

export interface ChatMessage {
  id: string;
  role: ChatRole;
  text: string;
  createdAt: number;
}

export type ExportResolution = "720p" | "1080p";

export interface ExportResult {
  blob: Blob;
  fileName: string;
  withAudio: boolean;
  width: number;
  height: number;
}
