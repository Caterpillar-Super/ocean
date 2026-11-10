"use client";

import Link from "next/link";
import { PlayIcon, ChevronLeftIcon, DownloadIcon, UploadIcon, SparkleIcon } from "./icons";
import type { ClipSpan } from "./types";
import { formatTimecode } from "./utils";

interface TopBarProps {
  spans: ClipSpan[];
  importingSamples: boolean;
  onImportSamples: () => void;
  onRequestUpload: () => void;
  onExport: () => void;
}

export default function TopBar({ spans, importingSamples, onImportSamples, onRequestUpload, onExport }: TopBarProps) {
  const total = spans.length > 0 ? spans[spans.length - 1].end : 0;

  return (
    <header className="flex h-14 shrink-0 items-center gap-4 border-b border-white/[0.07] bg-[#0d1015] px-4">
      <div className="flex min-w-0 items-center gap-3">
        <Link
          href="/"
          className="grid size-8 place-items-center rounded-md border border-white/10 text-zinc-400 transition-colors hover:border-white/20 hover:text-zinc-100"
          aria-label="返回网站首页"
          title="返回网站首页"
        >
          <ChevronLeftIcon size={16} />
        </Link>
        <div className="flex items-center gap-2">
          <span className="grid size-7 place-items-center rounded-md bg-amber-500 text-[#0b0d12]">
            <PlayIcon size={13} />
          </span>
          <span className="text-[13px] font-semibold tracking-[0.16em] text-zinc-100">OCEAN CUT</span>
        </div>
        <span className="hidden h-5 w-px bg-white/10 sm:block" />
        <span className="hidden text-xs text-zinc-400 sm:block">视频编辑工作台</span>
        <span className="hidden items-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.03] px-2 py-0.5 text-[11px] text-zinc-400 lg:flex">
          <span className="size-1.5 rounded-full bg-emerald-400" />
          本地处理，素材不出浏览器
        </span>
      </div>

      <div className="ml-auto flex items-center gap-2">
        <span className="mr-1 hidden text-[11px] tabular-nums text-zinc-500 md:block">
          {spans.length} 个片段 · {formatTimecode(total)}
        </span>
        <button
          type="button"
          onClick={onImportSamples}
          disabled={importingSamples}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-white/10 px-3 text-xs text-zinc-300 transition-colors hover:border-white/25 hover:text-white disabled:cursor-wait disabled:opacity-60"
        >
          {importingSamples ? (
            <span className="size-3.5 animate-spin rounded-full border border-zinc-400 border-t-transparent" />
          ) : (
            <SparkleIcon size={14} />
          )}
          <span className="hidden sm:inline">{importingSamples ? "载入中…" : "示例素材"}</span>
        </button>
        <button
          type="button"
          onClick={onRequestUpload}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-white/10 px-3 text-xs text-zinc-300 transition-colors hover:border-white/25 hover:text-white"
        >
          <UploadIcon size={14} />
          <span className="hidden sm:inline">上传视频</span>
        </button>
        <button
          type="button"
          onClick={onExport}
          className="inline-flex h-8 items-center gap-1.5 rounded-md bg-amber-500 px-3.5 text-xs font-medium text-[#0b0d12] transition-colors hover:bg-amber-400"
        >
          <DownloadIcon size={14} />
          导出视频
        </button>
      </div>
    </header>
  );
}
