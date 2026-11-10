"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ChatMessage, ExportResolution, ExportResult, MediaAsset } from "./types";
import { createAssetFromFile, loadSampleAssets, VIDEO_ACCEPT } from "./media";
import { useEditor } from "./useEditor";
import { usePlayback } from "./usePlayback";
import {
  CommandError,
  HELP_TEXT,
  parseCommand,
  splitInstructions,
  type CommandContext,
  type ParsedCommand,
} from "./naturalLanguage";
import { formatDuration, formatTimecode, MIN_CLIP_DURATION, uid } from "./utils";
import TopBar from "./TopBar";
import MediaBin from "./MediaBin";
import Preview from "./Preview";
import Timeline from "./Timeline";
import ChatPanel from "./ChatPanel";
import ExportDialog from "./ExportDialog";

interface LiveState {
  spans: ReturnType<typeof useEditor>["spans"];
  assets: MediaAsset[];
  selectedClipId: string | null;
  playhead: number;
}

export default function Workbench() {
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const assetsMap = useMemo(() => new Map(assets.map((asset) => [asset.id, asset])), [assets]);
  const editor = useEditor(assets);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const playback = usePlayback(videoRef, editor.spans, assetsMap);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatBusy, setChatBusy] = useState(false);
  const [mediaBusyLabel, setMediaBusyLabel] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportResolution, setExportResolution] = useState<ExportResolution | undefined>(undefined);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const promptHandledRef = useRef(false);

  const liveRef = useRef<LiveState>({ spans: [], assets: [], selectedClipId: null, playhead: 0 });
  useLayoutEffect(() => {
    liveRef.current = {
      spans: editor.spans,
      assets,
      selectedClipId: editor.selectedClipId,
      playhead: playback.playhead,
    };
  }, [editor.spans, editor.selectedClipId, assets, playback.playhead]);

  const busyRef = useRef(false);
  useEffect(() => {
    busyRef.current = chatBusy || mediaBusyLabel !== null;
  }, [chatBusy, mediaBusyLabel]);

  const pushMessage = useCallback((role: ChatMessage["role"], text: string) => {
    setMessages((current) => [...current, { id: uid("msg"), role, text, createdAt: Date.now() }]);
  }, []);

  const assetNameForClip = useCallback((clipId: string) => {
    const live = liveRef.current;
    const span = live.spans.find((item) => item.id === clipId);
    if (!span) return "片段";
    return live.assets.find((asset) => asset.id === span.assetId)?.name ?? "片段";
  }, []);

  const importFiles = useCallback(
    async (files: File[]): Promise<MediaAsset[]> => {
      if (files.length === 0) return [];
      const added: MediaAsset[] = [];
      for (let index = 0; index < files.length; index += 1) {
        setMediaBusyLabel(`正在读取 ${files[index].name}（${index + 1}/${files.length}）`);
        try {
          const asset = await createAssetFromFile(files[index]);
          added.push(asset);
          setAssets((current) => [...current, asset]);
          editor.addAssetClips([asset]);
        } catch (error) {
          pushMessage("system", error instanceof Error ? error.message : "无法读取这个视频文件。");
        }
      }
      setMediaBusyLabel(null);
      if (added.length > 0) {
        pushMessage(
          "assistant",
          `已导入 ${added.length} 个视频并加入时间轴：${added.map((asset) => asset.name).join("、")}。可以继续上传，或用自然语言「把第一个视频裁到 2 到 6 秒」。`,
        );
      }
      return added;
    },
    [editor, pushMessage],
  );

  const importSamples = useCallback(async (announce = true): Promise<MediaAsset[]> => {
    setMediaBusyLabel("正在载入示例素材…");
    try {
      const samples = await loadSampleAssets((loaded, total, current) => {
        setMediaBusyLabel(`正在载入示例素材 ${Math.min(loaded + 1, total)}/${total}${current ? ` · ${current}` : ""}`);
      });
      setAssets((current) => [...current, ...samples]);
      editor.addAssetClips(samples);
      if (announce) {
        pushMessage(
          "assistant",
          `已导入 ${samples.length} 个示例素材并加入时间轴。拖动片段两端可以裁剪，拖动片段可以调整顺序。`,
        );
      }
      return samples;
    } catch (error) {
      pushMessage("system", error instanceof Error ? error.message : "示例素材加载失败。");
      return [];
    } finally {
      setMediaBusyLabel(null);
    }
  }, [editor, pushMessage]);

  const openExport = useCallback((resolution?: ExportResolution) => {
    setExportResolution(resolution);
    setExportOpen(true);
  }, []);

  const handleSplit = useCallback(() => {
    const time = playback.playhead;
    if (!editor.splitAt(time)) {
      pushMessage("system", "这个位置不能分割：请把播放头放在片段中间（两侧各留至少 0.2 秒）。");
    }
  }, [editor, playback.playhead, pushMessage]);

  const executeCommand = useCallback(
    async (command: ParsedCommand): Promise<string> => {
      switch (command.kind) {
        case "import-samples": {
          const added = await importSamples(false);
          return added.length > 0
            ? `已导入 ${added.length} 个示例素材并加入时间轴。拖动片段两端可以裁剪，拖动片段可以调整顺序。`
            : "没有导入示例素材。";
        }
        case "import-files":
          fileInputRef.current?.click();
          return "已打开文件选择框，选择视频后会自动加入时间轴。";
        case "trim": {
          const name = assetNameForClip(command.clipId);
          editor.trimClip(command.clipId, command.inPoint, command.outPoint);
          return `已把「${name}」裁剪到 ${formatTimecode(command.inPoint)} – ${formatTimecode(command.outPoint)}（时长 ${formatDuration(
            (command.outPoint - command.inPoint) /
              (liveRef.current.spans.find((span) => span.id === command.clipId)?.speed ?? 1),
          )}）。`;
        }
        case "split": {
          if (!editor.splitAt(command.time)) return `无法在 ${formatTimecode(command.time)} 处分割。`;
          return `已在 ${formatTimecode(command.time)} 处分割。`;
        }
        case "delete": {
          const name = assetNameForClip(command.clipId);
          editor.removeClip(command.clipId);
          return `已删除「${name}」。`;
        }
        case "clear":
          editor.clearTimeline();
          playback.pause();
          return "时间轴已清空（Ctrl+Z 可撤销）。";
        case "move": {
          const name = assetNameForClip(command.clipId);
          editor.moveClip(command.clipId, command.toIndex);
          return `已把「${name}」移到第 ${command.toIndex + 1} 位。`;
        }
        case "select":
          editor.selectClip(command.clipId);
          return `已选中「${assetNameForClip(command.clipId)}」。`;
        case "seek":
          playback.seek(command.time);
          return `播放头已跳到 ${formatTimecode(command.time)}。`;
        case "play":
          playback.play();
          return "开始播放。";
        case "pause":
          playback.pause();
          return "已暂停。";
        case "restart":
          playback.restart();
          return "从头播放。";
        case "play-from":
          playback.seek(command.time);
          playback.play();
          return `从 ${formatTimecode(command.time)} 开始播放。`;
        case "seek-clip":
          playback.jumpToClip(command.direction === "next" ? 1 : -1);
          return command.direction === "next" ? "已跳到下一段。" : "已跳到上一段。";
        case "volume": {
          editor.setClipVolume(command.clipId, command.volume);
          if (command.volume === 0) return `已静音「${assetNameForClip(command.clipId)}」。`;
          return `已把「${assetNameForClip(command.clipId)}」音量调到 ${Math.round(command.volume * 100)}%。`;
        }
        case "speed": {
          editor.setClipSpeed(command.clipId, command.speed);
          return `已把「${assetNameForClip(command.clipId)}」速度设为 ${command.speed} 倍。`;
        }
        case "export":
          openExport(command.resolution);
          return "已打开导出设置，确认分辨率后点击「开始导出」。";
        case "undo":
          if (!editor.canUndo) return "没有可以撤销的操作。";
          editor.undo();
          return "已撤销上一步。";
        case "redo":
          if (!editor.canRedo) return "没有可以重做的操作。";
          editor.redo();
          return "已重做。";
        case "info": {
          const live = liveRef.current;
          const selected = live.selectedClipId
            ? live.assets.find(
                (asset) =>
                  asset.id === live.spans.find((span) => span.id === live.selectedClipId)?.assetId,
              )
            : null;
          return [
            `时间轴共 ${live.spans.length} 个片段，总时长 ${formatTimecode(live.spans[live.spans.length - 1]?.end ?? 0)}。`,
            selected ? `当前选中：「${selected.name}」。` : "当前没有选中的片段。",
          ].join("\n");
        }
        case "help":
          return HELP_TEXT;
        default:
          return "";
      }
    },
    [assetNameForClip, editor, importSamples, openExport, playback],
  );

  const runInstruction = useCallback(
    async (text: string) => {
      const value = text.trim();
      if (!value) return;
      pushMessage("user", value);
      setChatBusy(true);
      const replies: string[] = [];
      let errorText: string | null = null;

      for (const segment of splitInstructions(value)) {
        try {
          const live = liveRef.current;
          const context: CommandContext = {
            clips: live.spans,
            assets: live.assets,
            selectedClipId: live.selectedClipId,
            playhead: live.playhead,
          };
          const command = parseCommand(segment, context);
          const reply = await executeCommand(command);
          if (reply) replies.push(reply);
          // Yield to React so the next instruction sees the updated timeline.
          await new Promise<void>((resolve) => {
            window.requestAnimationFrame(() => resolve());
          });
        } catch (error) {
          if (error instanceof CommandError) errorText = error.message;
          else if (error instanceof DOMException && error.name === "AbortError") errorText = "操作已取消。";
          else errorText = error instanceof Error ? `执行失败：${error.message}` : "执行失败，请重试。";
          break;
        }
      }

      if (replies.length > 0) pushMessage("assistant", replies.join("\n"));
      if (errorText) pushMessage("system", errorText);
      setChatBusy(false);
    },
    [executeCommand, pushMessage],
  );

  // Enter the workbench from the site conversation with a prefilled instruction.
  useEffect(() => {
    if (promptHandledRef.current) return;
    promptHandledRef.current = true;
    const params = new URLSearchParams(window.location.search);
    const prompt = params.get("prompt");
    if (!prompt) return;
    const timer = window.setTimeout(() => {
      void runInstruction(prompt);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [runInstruction]);

  // Seek to the start when the timeline first gets content.
  const previousClipCount = useRef(0);
  useEffect(() => {
    if (previousClipCount.current === 0 && editor.spans.length > 0) {
      playback.seek(0);
    }
    previousClipCount.current = editor.spans.length;
  }, [editor.spans.length, playback]);

  const canSplit = editor.spans.some(
    (span) =>
      playback.playhead > span.start + MIN_CLIP_DURATION && playback.playhead < span.end - MIN_CLIP_DURATION,
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
      if (event.code === "Space") {
        event.preventDefault();
        playback.toggle();
        return;
      }
      if (event.key === "s" || event.key === "S") {
        event.preventDefault();
        handleSplit();
        return;
      }
      if (event.key === "Delete" || event.key === "Backspace") {
        if (editor.selectedClipId) {
          event.preventDefault();
          editor.removeClip(editor.selectedClipId);
        }
        return;
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        playback.step(-1);
        return;
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        playback.step(1);
        return;
      }
      if (event.key === "Home") {
        event.preventDefault();
        playback.seek(0);
        return;
      }
      if (event.key === "End") {
        event.preventDefault();
        playback.seek(editor.totalDuration);
        return;
      }
      const modifier = event.metaKey || event.ctrlKey;
      if (modifier && (event.key === "z" || event.key === "Z")) {
        event.preventDefault();
        if (event.shiftKey) editor.redo();
        else editor.undo();
        return;
      }
      if (modifier && (event.key === "y" || event.key === "Y")) {
        event.preventDefault();
        editor.redo();
        return;
      }
      if (modifier && (event.key === "e" || event.key === "E")) {
        event.preventDefault();
        openExport();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editor, handleSplit, openExport, playback]);

  const handleExportCompleted = useCallback(
    (result: ExportResult) => {
      pushMessage(
        "assistant",
        `导出完成：${result.fileName}（${(result.blob.size / (1024 * 1024)).toFixed(1)} MB，${
          result.withAudio ? "含音频" : "仅画面"
        }）。`,
      );
    },
    [pushMessage],
  );

  const selectedInfo = useMemo(() => {
    const span = editor.selectedSpan;
    if (!span) return "未选中片段 · 空格播放，S 分割，Delete 删除";
    const asset = assetsMap.get(span.assetId);
    return `已选中「${asset?.name ?? "片段"}」· ${formatDuration(span.duration)} · 入点 ${formatTimecode(
      span.inPoint,
    )} · 出点 ${formatTimecode(span.outPoint)}`;
  }, [assetsMap, editor.selectedSpan]);

  return (
    <div className="flex h-dvh w-full min-w-0 flex-col overflow-hidden bg-[#0b0d12] text-zinc-200">
      <TopBar
        spans={editor.spans}
        importingSamples={Boolean(mediaBusyLabel?.includes("示例"))}
        onImportSamples={() => {
          if (busyRef.current) return;
          void importSamples();
        }}
        onRequestUpload={() => fileInputRef.current?.click()}
        onExport={() => openExport()}
      />

      <div className="flex min-h-0 flex-1">
        <MediaBin
          assets={assets}
          busyLabel={mediaBusyLabel}
          onFiles={(files) => {
            void importFiles(files);
          }}
          onAddAsset={(asset) => {
            editor.addAssetClips([asset]);
            pushMessage("assistant", `已把「${asset.name}」加入时间轴。`);
          }}
          onImportSamples={() => {
            if (busyRef.current) return;
            void importSamples();
          }}
          onRequestUpload={() => fileInputRef.current?.click()}
        />

        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <Preview
            videoRef={videoRef}
            spans={editor.spans}
            assets={assetsMap}
            activeSpan={playback.activeSpan}
            playhead={playback.playhead}
            playing={playback.playing}
            totalDuration={playback.totalDuration}
            masterVolume={playback.masterVolume}
            onTogglePlay={playback.toggle}
            onSeek={playback.seek}
            onRestart={playback.restart}
            onJumpClip={playback.jumpToClip}
            onSetVolume={playback.setMasterVolume}
            onRequestUpload={() => fileInputRef.current?.click()}
          />
          <Timeline
            spans={editor.spans}
            assets={assetsMap}
            selectedClipId={editor.selectedClipId}
            playhead={playback.playhead}
            totalDuration={editor.totalDuration}
            canUndo={editor.canUndo}
            canRedo={editor.canRedo}
            canSplit={canSplit}
            onScrub={playback.seek}
            onSelect={editor.selectClip}
            onSplit={handleSplit}
            onDelete={() => {
              if (editor.selectedClipId) editor.removeClip(editor.selectedClipId);
            }}
            onUndo={editor.undo}
            onRedo={editor.redo}
            onTrim={editor.trimClip}
            onBeginGesture={editor.beginGesture}
            onMoveClip={editor.moveClip}
          />
        </div>

        <ChatPanel messages={messages} busy={chatBusy || Boolean(mediaBusyLabel)} onSend={runInstruction} />
      </div>

      <footer className="flex h-7 shrink-0 items-center justify-between border-t border-white/[0.06] bg-[#0d1015] px-3 text-[10px] text-zinc-600">
        <span className="truncate">{selectedInfo}</span>
        <span className="hidden shrink-0 items-center gap-3 md:flex">
          <span>空格 播放/暂停</span>
          <span>S 分割</span>
          <span>←/→ 逐帧</span>
          <span>Ctrl+Z 撤销</span>
          <span>Ctrl+E 导出</span>
        </span>
      </footer>

      {exportOpen && (
        <ExportDialog
          spans={editor.spans}
          assets={assetsMap}
          initialResolution={exportResolution}
          onClose={() => setExportOpen(false)}
          onCompleted={handleExportCompleted}
        />
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept={VIDEO_ACCEPT}
        multiple
        className="hidden"
        onChange={(event) => {
          const files = event.target.files ? Array.from(event.target.files) : [];
          event.target.value = "";
          void importFiles(files);
        }}
      />
    </div>
  );
}
