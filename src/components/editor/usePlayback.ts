"use client";

/* eslint-disable react-hooks/set-state-in-effect -- This hook synchronises the playhead state with the <video> element; the effects are the external-system boundary. */

import { useCallback, useEffect, useRef, useState } from "react";
import type { ClipSpan, MediaAsset } from "./types";
import { clamp, getSpanAtTime, getTotalDuration } from "./utils";

export interface PlaybackController {
  playhead: number;
  playing: boolean;
  totalDuration: number;
  activeSpan: ClipSpan | null;
  masterVolume: number;
  setMasterVolume: (volume: number) => void;
  play: () => void;
  pause: () => void;
  toggle: () => void;
  seek: (time: number) => void;
  restart: () => void;
  step: (direction: 1 | -1) => void;
  jumpToClip: (direction: 1 | -1) => void;
}

export function usePlayback(
  videoRef: React.RefObject<HTMLVideoElement | null>,
  spans: ClipSpan[],
  assets: Map<string, MediaAsset>,
): PlaybackController {
  const [playhead, setPlayhead] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [masterVolume, setMasterVolumeState] = useState(0.8);

  const playheadRef = useRef(0);
  const playingRef = useRef(false);
  const activeIdRef = useRef<string | null>(null);
  const loadTokenRef = useRef(0);
  const masterVolumeRef = useRef(0.8);
  const spansRef = useRef(spans);
  const assetsRef = useRef(assets);

  useEffect(() => {
    spansRef.current = spans;
  }, [spans]);
  useEffect(() => {
    assetsRef.current = assets;
  }, [assets]);

  const setPlayheadValue = useCallback((time: number) => {
    playheadRef.current = time;
    setPlayhead(time);
  }, []);

  const setPlayingValue = useCallback((value: boolean) => {
    playingRef.current = value;
    setPlaying(value);
  }, []);

  /** Point the <video> element at the right source frame, optionally starting playback. */
  const loadSpan = useCallback(
    async (span: ClipSpan, targetTime: number, shouldPlay: boolean) => {
      const video = videoRef.current;
      const asset = assetsRef.current.get(span.assetId);
      if (!video || !asset) return;

      const token = ++loadTokenRef.current;
      activeIdRef.current = span.id;
      const sourceTime = clamp(span.inPoint + (targetTime - span.start) * span.speed, span.inPoint, span.outPoint);

      const apply = () => {
        if (token !== loadTokenRef.current || !videoRef.current) return;
        const element = videoRef.current;
        try {
          element.currentTime = sourceTime;
        } catch {
          // Seek errors are non-fatal; the next tick re-syncs.
        }
        element.playbackRate = Math.max(0.25, Math.min(4, span.speed));
        element.volume = clamp(masterVolumeRef.current * span.volume, 0, 1);
        if (shouldPlay) {
          void element.play().catch(() => {
            if (token === loadTokenRef.current) setPlayingValue(false);
          });
        } else {
          element.pause();
        }
      };

      if (video.getAttribute("src") !== asset.url) {
        video.setAttribute("src", asset.url);
        video.load();
        const onReady = () => {
          video.removeEventListener("loadedmetadata", onReady);
          apply();
        };
        video.addEventListener("loadedmetadata", onReady);
        window.setTimeout(() => {
          video.removeEventListener("loadedmetadata", onReady);
          if (token === loadTokenRef.current && video.readyState >= 1) apply();
        }, 8000);
      } else if (video.readyState >= 1) {
        apply();
      } else {
        const onReady = () => {
          video.removeEventListener("loadedmetadata", onReady);
          apply();
        };
        video.addEventListener("loadedmetadata", onReady);
      }
    },
    [videoRef, setPlayingValue],
  );

  // Advance the playhead while the source video element is playing.
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const tick = () => {
      const video = videoRef.current;
      const currentSpans = spansRef.current;
      if (!playingRef.current || !video) return;
      const span = currentSpans.find((item) => item.id === activeIdRef.current) ?? null;
      const total = getTotalDuration(currentSpans);

      if (!span) {
        setPlayingValue(false);
        return;
      }

      if (video.readyState >= 2 && !video.seeking) {
        if (video.currentTime >= span.outPoint - 0.04 || video.ended) {
          const index = currentSpans.findIndex((item) => item.id === span.id);
          const next = currentSpans[index + 1];
          if (next) {
            setPlayheadValue(next.start);
            void loadSpan(next, next.start, true);
          } else {
            video.pause();
            setPlayheadValue(total);
            setPlayingValue(false);
            return;
          }
        } else {
          const time = clamp(
            span.start + (video.currentTime - span.inPoint) / Math.max(0.01, span.speed),
            span.start,
            span.end,
          );
          setPlayheadValue(time);
        }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, loadSpan, setPlayheadValue, setPlayingValue, videoRef]);

  // Re-sync when the timeline structure changes (trim, split, reorder, delete).
  const structureKey = spans
    .map((span) => `${span.id}:${span.assetId}:${span.inPoint.toFixed(3)}:${span.outPoint.toFixed(3)}:${span.speed}`)
    .join("|");

  useEffect(() => {
    if (spans.length === 0) {
      activeIdRef.current = null;
      const video = videoRef.current;
      if (video) {
        video.pause();
        video.removeAttribute("src");
        video.load();
      }
      setPlayheadValue(0);
      setPlayingValue(false);
      return;
    }
    const total = getTotalDuration(spans);
    const time = clamp(playheadRef.current, 0, Math.max(0, total - 0.001));
    setPlayheadValue(time);
    const span = getSpanAtTime(spans, time);
    if (span) void loadSpan(span, time, playingRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [structureKey]);

  const play = useCallback(() => {
    const currentSpans = spansRef.current;
    if (currentSpans.length === 0) return;
    const total = getTotalDuration(currentSpans);
    let time = playheadRef.current;
    if (time >= total - 0.05) {
      time = 0;
      setPlayheadValue(0);
    }
    setPlayingValue(true);
    const span = getSpanAtTime(currentSpans, time);
    if (span) void loadSpan(span, time, true);
  }, [loadSpan, setPlayheadValue, setPlayingValue]);

  const pause = useCallback(() => {
    videoRef.current?.pause();
    setPlayingValue(false);
  }, [setPlayingValue, videoRef]);

  const toggle = useCallback(() => {
    if (playingRef.current) pause();
    else play();
  }, [pause, play]);

  const seek = useCallback(
    (time: number) => {
      const currentSpans = spansRef.current;
      const total = getTotalDuration(currentSpans);
      const nextTime = clamp(time, 0, total);
      setPlayheadValue(nextTime);
      const span = getSpanAtTime(currentSpans, nextTime);
      if (span) void loadSpan(span, nextTime, playingRef.current);
    },
    [loadSpan, setPlayheadValue],
  );

  const restart = useCallback(() => {
    setPlayheadValue(0);
    setPlayingValue(true);
    const span = getSpanAtTime(spansRef.current, 0);
    if (span) void loadSpan(span, 0, true);
  }, [loadSpan, setPlayheadValue, setPlayingValue]);

  const step = useCallback(
    (direction: 1 | -1) => {
      pause();
      seek(playheadRef.current + direction / 30);
    },
    [pause, seek],
  );

  const jumpToClip = useCallback(
    (direction: 1 | -1) => {
      const currentSpans = spansRef.current;
      if (currentSpans.length === 0) return;
      const index = currentSpans.findIndex(
        (span) => playheadRef.current >= span.start && playheadRef.current < span.end,
      );
      const currentIndex = index === -1 ? currentSpans.length - 1 : index;
      const targetIndex = clamp(currentIndex + direction, 0, currentSpans.length - 1);
      seek(currentSpans[targetIndex].start);
    },
    [seek],
  );

  const setMasterVolume = useCallback(
    (volume: number) => {
      const next = clamp(volume, 0, 1);
      masterVolumeRef.current = next;
      setMasterVolumeState(next);
      const video = videoRef.current;
      const span = spansRef.current.find((item) => item.id === activeIdRef.current);
      if (video && span) video.volume = clamp(next * span.volume, 0, 1);
    },
    [videoRef],
  );

  const activeSpan = spans.length
    ? spans.find((span) => playhead >= span.start && playhead < span.end) ?? spans[spans.length - 1]
    : null;

  return {
    playhead,
    playing,
    totalDuration: getTotalDuration(spans),
    activeSpan,
    masterVolume,
    setMasterVolume,
    play,
    pause,
    toggle,
    seek,
    restart,
    step,
    jumpToClip,
  };
}
