"use client";

import { useState } from "react";
import type { MediaAsset } from "./types";
import { formatBytes, formatDuration } from "./utils";
import { FilmIcon, PlusIcon, SparkleIcon, UploadIcon } from "./icons";

interface MediaBinProps {
  assets: MediaAsset[];
  busyLabel: string | null;
  onFiles: (files: File[]) => void;
  onAddAsset: (asset: MediaAsset) => void;
  onImportSamples: () => void;
  onRequestUpload: () => void;
}

export default function MediaBin({
  assets,
  busyLabel,
  onFiles,
  onAddAsset,
  onImportSamples,
  onRequestUpload,
}: MediaBinProps) {
  const [dragActive, setDragActive] = useState(false);

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    onFiles(Array.from(fileList));
  };

  return (
    <aside className="flex w-[248px] shrink-0 flex-col border-r border-white/[0.07] bg-[#0d1015]">
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-white/[0.05] px-3">
        <div className="flex items-center gap-2">
          <FilmIcon size={14} className="text-zinc-500" />
          <span className="text-xs font-medium text-zinc-300">媒体库</span>
          <span className="rounded-full bg-white/[0.06] px-1.5 py-0.5 text-[10px] tabular-nums text-zinc-400">
            {assets.length}
          </span>
        </div>
        <button
          type="button"
          onClick={onRequestUpload}
          className="grid size-6 place-items-center rounded text-zinc-400 transition-colors hover:bg-white/[0.06] hover:text-zinc-100"
          aria-label="上传视频"
          title="上传视频"
        >
          <UploadIcon size={14} />
        </button>
      </div>

      <div className="p-3">
        <div
          role="button"
          tabIndex={0}
          onClick={onRequestUpload}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") onRequestUpload();
          }}
          onDragOver={(event) => {
            event.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragActive(false);
            handleFiles(event.dataTransfer.files);
          }}
          className={`flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed px-3 py-5 text-center transition-colors ${
            dragActive
              ? "border-amber-400/70 bg-amber-400/[0.06]"
              : "border-white/[0.12] bg-white/[0.015] hover:border-white/25"
          }`}
        >
          <UploadIcon size={18} className="text-zinc-500" />
          <p className="text-[11px] leading-relaxed text-zinc-400">
            拖拽视频到这里
            <br />
            或<span className="text-amber-400"> 点击上传</span>（可多选）
          </p>
          <p className="text-[10px] text-zinc-600">MP4 · WebM · MOV</p>
        </div>
        <button
          type="button"
          onClick={onImportSamples}
          disabled={Boolean(busyLabel)}
          className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-md border border-white/[0.08] py-1.5 text-[11px] text-zinc-400 transition-colors hover:border-white/20 hover:text-zinc-200 disabled:cursor-wait disabled:opacity-50"
        >
          <SparkleIcon size={12} />
          导入示例素材
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        {busyLabel && (
          <div className="mb-2 flex items-center gap-2 rounded-md border border-white/[0.06] bg-white/[0.02] px-2.5 py-2 text-[11px] text-zinc-400">
            <span className="size-3 animate-spin rounded-full border border-zinc-500 border-t-transparent" />
            <span className="truncate">{busyLabel}</span>
          </div>
        )}

        {assets.length === 0 && !busyLabel && (
          <p className="px-1 pt-2 text-[11px] leading-relaxed text-zinc-600">
            还没有素材。上传视频后，点击素材右侧的
            <span className="mx-1 inline-grid size-4 place-items-center rounded bg-white/[0.08] text-zinc-300">+</span>
            加入时间轴。
          </p>
        )}

        <ul className="space-y-1.5">
          {assets.map((asset) => (
            <li key={asset.id}>
              <div className="group flex items-center gap-2 rounded-md border border-transparent p-1.5 transition-colors hover:border-white/[0.08] hover:bg-white/[0.03]">
                <div className="relative h-9 w-14 shrink-0 overflow-hidden rounded bg-black/60">
                  {asset.thumbnail ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={asset.thumbnail} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <div className="grid h-full w-full place-items-center text-zinc-600">
                      <FilmIcon size={14} />
                    </div>
                  )}
                  <span className="absolute bottom-0.5 right-0.5 rounded bg-black/70 px-1 text-[9px] tabular-nums text-zinc-300">
                    {formatDuration(asset.duration)}
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[11px] text-zinc-300" title={asset.name}>
                    {asset.name}
                  </p>
                  <p className="truncate text-[10px] text-zinc-600">
                    {asset.width > 0 ? `${asset.width}×${asset.height}` : "视频"} · {formatBytes(asset.size)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onAddAsset(asset)}
                  className="grid size-6 shrink-0 place-items-center rounded border border-white/10 text-zinc-400 opacity-0 transition-all hover:border-amber-400/60 hover:text-amber-300 group-hover:opacity-100 focus:opacity-100"
                  aria-label={`把 ${asset.name} 加入时间轴`}
                  title="加入时间轴"
                >
                  <PlusIcon size={13} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <p className="shrink-0 border-t border-white/[0.05] px-3 py-2 text-[10px] leading-relaxed text-zinc-600">
        示例素材：Blender Foundation · CC BY 3.0。导入的素材只保存在本机浏览器中。
      </p>

    </aside>
  );
}
