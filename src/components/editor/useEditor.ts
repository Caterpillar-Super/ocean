"use client";

import { useCallback, useMemo, useReducer } from "react";
import type { Clip, ClipSpan, MediaAsset } from "./types";
import { clamp, createClip, getClipSpans, getTotalDuration, MIN_CLIP_DURATION } from "./utils";

interface Snapshot {
  clips: Clip[];
  selectedClipId: string | null;
}

interface EditorState {
  clips: Clip[];
  selectedClipId: string | null;
  past: Snapshot[];
  future: Snapshot[];
}

type EditorAction =
  | { type: "add-clips"; clips: Clip[] }
  | { type: "remove"; clipId: string }
  | { type: "split"; time: number }
  | { type: "trim"; clipId: string; inPoint: number; outPoint: number }
  | { type: "move"; clipId: string; toIndex: number }
  | { type: "select"; clipId: string | null }
  | { type: "volume"; clipId: string; volume: number }
  | { type: "speed"; clipId: string; speed: number }
  | { type: "clear" }
  | { type: "begin-gesture" }
  | { type: "undo" }
  | { type: "redo" };

const HISTORY_LIMIT = 100;

const initialState: EditorState = {
  clips: [],
  selectedClipId: null,
  past: [],
  future: [],
};

function snapshot(state: EditorState): Snapshot {
  return { clips: state.clips, selectedClipId: state.selectedClipId };
}

function withHistory(state: EditorState, next: Partial<EditorState>): EditorState {
  return {
    ...state,
    ...next,
    past: [...state.past.slice(-(HISTORY_LIMIT - 1)), snapshot(state)],
    future: [],
  };
}

function clampTrim(clip: Clip, inPoint: number, outPoint: number): Clip {
  const inValue = clamp(inPoint, 0, Math.max(0, clip.outPoint - MIN_CLIP_DURATION));
  const outValue = clamp(outPoint, inValue + MIN_CLIP_DURATION, Number.MAX_SAFE_INTEGER);
  return { ...clip, inPoint: inValue, outPoint: Math.max(outValue, inValue + MIN_CLIP_DURATION) };
}

function reducer(state: EditorState, action: EditorAction): EditorState {
  switch (action.type) {
    case "add-clips": {
      if (action.clips.length === 0) return state;
      return withHistory(state, {
        clips: [...state.clips, ...action.clips],
        selectedClipId: action.clips[0].id,
      });
    }
    case "remove": {
      if (!state.clips.some((clip) => clip.id === action.clipId)) return state;
      return withHistory(state, {
        clips: state.clips.filter((clip) => clip.id !== action.clipId),
        selectedClipId: state.selectedClipId === action.clipId ? null : state.selectedClipId,
      });
    }
    case "split": {
      const spans = getClipSpans(state.clips, new Map());
      const span = spans.find((item) => action.time > item.start && action.time < item.end);
      if (!span) return state;
      const localTime = action.time - span.start;
      const sourceTime = span.inPoint + localTime * span.speed;
      if (sourceTime < span.inPoint + MIN_CLIP_DURATION || sourceTime > span.outPoint - MIN_CLIP_DURATION) {
        return state;
      }
      const left: Clip = { ...span, outPoint: sourceTime };
      const right: Clip = {
        ...span,
        id: `clip-${Math.random().toString(36).slice(2, 10)}`,
        inPoint: sourceTime,
      };
      const nextClips: Clip[] = [];
      for (const clip of state.clips) {
        if (clip.id === span.id) {
          nextClips.push(left, right);
        } else {
          nextClips.push(clip);
        }
      }
      return withHistory(state, { clips: nextClips, selectedClipId: right.id });
    }
    case "trim": {
      const target = state.clips.find((clip) => clip.id === action.clipId);
      if (!target) return state;
      const nextClip = clampTrim(target, action.inPoint, action.outPoint);
      if (nextClip.inPoint === target.inPoint && nextClip.outPoint === target.outPoint) return state;
      return {
        ...state,
        clips: state.clips.map((clip) => (clip.id === action.clipId ? nextClip : clip)),
      };
    }
    case "move": {
      const fromIndex = state.clips.findIndex((clip) => clip.id === action.clipId);
      if (fromIndex === -1) return state;
      const toIndex = clamp(Math.round(action.toIndex), 0, state.clips.length - 1);
      if (toIndex === fromIndex) return state;
      const nextClips = [...state.clips];
      const [moved] = nextClips.splice(fromIndex, 1);
      nextClips.splice(toIndex, 0, moved);
      return withHistory(state, { clips: nextClips });
    }
    case "select":
      return { ...state, selectedClipId: action.clipId };
    case "volume": {
      const target = state.clips.find((clip) => clip.id === action.clipId);
      if (!target) return state;
      return withHistory(state, {
        clips: state.clips.map((clip) =>
          clip.id === action.clipId ? { ...clip, volume: clamp(action.volume, 0, 1) } : clip,
        ),
      });
    }
    case "speed": {
      const target = state.clips.find((clip) => clip.id === action.clipId);
      if (!target) return state;
      return withHistory(state, {
        clips: state.clips.map((clip) =>
          clip.id === action.clipId ? { ...clip, speed: clamp(action.speed, 0.25, 4) } : clip,
        ),
      });
    }
    case "clear": {
      if (state.clips.length === 0) return state;
      return withHistory(state, { clips: [], selectedClipId: null });
    }
    case "begin-gesture":
      return { ...state, past: [...state.past.slice(-(HISTORY_LIMIT - 1)), snapshot(state)], future: [] };
    case "undo": {
      const previous = state.past[state.past.length - 1];
      if (!previous) return state;
      return {
        ...state,
        clips: previous.clips,
        selectedClipId: previous.selectedClipId,
        past: state.past.slice(0, -1),
        future: [snapshot(state), ...state.future].slice(0, HISTORY_LIMIT),
      };
    }
    case "redo": {
      const next = state.future[0];
      if (!next) return state;
      return {
        ...state,
        clips: next.clips,
        selectedClipId: next.selectedClipId,
        past: [...state.past, snapshot(state)],
        future: state.future.slice(1),
      };
    }
    default:
      return state;
  }
}

export interface EditorController {
  clips: Clip[];
  spans: ClipSpan[];
  totalDuration: number;
  selectedClipId: string | null;
  selectedSpan: ClipSpan | null;
  canUndo: boolean;
  canRedo: boolean;
  addAssetClips: (assets: MediaAsset[]) => Clip[];
  removeClip: (clipId: string) => void;
  splitAt: (time: number) => boolean;
  trimClip: (clipId: string, inPoint: number, outPoint: number) => void;
  moveClip: (clipId: string, toIndex: number) => void;
  selectClip: (clipId: string | null) => void;
  setClipVolume: (clipId: string, volume: number) => void;
  setClipSpeed: (clipId: string, speed: number) => void;
  clearTimeline: () => void;
  beginGesture: () => void;
  undo: () => void;
  redo: () => void;
}

export function useEditor(assets: MediaAsset[]): EditorController {
  const [state, dispatch] = useReducer(reducer, initialState);

  const assetsMap = useMemo(() => new Map(assets.map((asset) => [asset.id, asset])), [assets]);
  const spans = useMemo(() => getClipSpans(state.clips, assetsMap), [state.clips, assetsMap]);
  const totalDuration = useMemo(() => getTotalDuration(spans), [spans]);
  const selectedSpan = useMemo(
    () => spans.find((span) => span.id === state.selectedClipId) ?? null,
    [spans, state.selectedClipId],
  );

  const addAssetClips = useCallback((newAssets: MediaAsset[]) => {
    const clips = newAssets.filter((asset) => asset.duration > 0).map((asset) => createClip(asset));
    if (clips.length > 0) dispatch({ type: "add-clips", clips });
    return clips;
  }, []);

  const removeClip = useCallback((clipId: string) => dispatch({ type: "remove", clipId }), []);

  const splitAt = useCallback(
    (time: number) => {
      const span = spans.find((item) => time > item.start && time < item.end);
      if (!span) return false;
      if (time - span.start < MIN_CLIP_DURATION || span.end - time < MIN_CLIP_DURATION) return false;
      dispatch({ type: "split", time });
      return true;
    },
    [spans],
  );

  const trimClip = useCallback(
    (clipId: string, inPoint: number, outPoint: number) => dispatch({ type: "trim", clipId, inPoint, outPoint }),
    [],
  );

  const moveClip = useCallback(
    (clipId: string, toIndex: number) => dispatch({ type: "move", clipId, toIndex }),
    [],
  );

  const selectClip = useCallback((clipId: string | null) => dispatch({ type: "select", clipId }), []);
  const setClipVolume = useCallback(
    (clipId: string, volume: number) => dispatch({ type: "volume", clipId, volume }),
    [],
  );
  const setClipSpeed = useCallback((clipId: string, speed: number) => dispatch({ type: "speed", clipId, speed }), []);
  const clearTimeline = useCallback(() => dispatch({ type: "clear" }), []);
  const beginGesture = useCallback(() => dispatch({ type: "begin-gesture" }), []);
  const undo = useCallback(() => dispatch({ type: "undo" }), []);
  const redo = useCallback(() => dispatch({ type: "redo" }), []);

  return {
    clips: state.clips,
    spans,
    totalDuration,
    selectedClipId: state.selectedClipId,
    selectedSpan,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    addAssetClips,
    removeClip,
    splitAt,
    trimClip,
    moveClip,
    selectClip,
    setClipVolume,
    setClipSpeed,
    clearTimeline,
    beginGesture,
    undo,
    redo,
  };
}
