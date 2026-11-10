"use client";

import { useEffect, useRef, useState } from "react";
import type { ChatMessage } from "./types";
import { EXAMPLE_COMMANDS, HELP_TEXT } from "./naturalLanguage";
import { HelpIcon, SendIcon, SparkleIcon } from "./icons";

interface ChatPanelProps {
  messages: ChatMessage[];
  busy: boolean;
  onSend: (text: string) => void;
}

export default function ChatPanel({ messages, busy, onSend }: ChatPanelProps) {
  const [draft, setDraft] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const element = scrollRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [messages, busy]);

  const submit = (text: string) => {
    const value = text.trim();
    if (!value || busy) return;
    onSend(value);
    setDraft("");
    textareaRef.current?.focus();
  };

  return (
    <aside className="flex w-[352px] shrink-0 flex-col border-l border-white/[0.07] bg-[#0d1015] max-lg:w-[320px]">
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-white/[0.05] px-3">
        <SparkleIcon size={14} className="text-amber-400" />
        <span className="text-xs font-medium text-zinc-300">剪辑会话</span>
        <span className="rounded-full border border-amber-400/25 bg-amber-400/[0.07] px-1.5 py-0.5 text-[9px] text-amber-300/90">
          自然语言
        </span>
        <button
          type="button"
          onClick={() => submit("帮助")}
          className="ml-auto grid size-6 place-items-center rounded text-zinc-500 transition-colors hover:bg-white/[0.06] hover:text-zinc-200"
          aria-label="查看指令帮助"
          title="查看指令帮助"
        >
          <HelpIcon size={14} />
        </button>
      </div>

      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
        <div className="mb-3 flex gap-2">
          <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-md bg-amber-400/10 text-amber-400">
            <SparkleIcon size={13} />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] text-zinc-400">
              描述你想怎么剪，我会直接操作时间轴。例如「导入示例素材，然后把第一个视频裁到 2 到 6 秒」。
            </p>
          </div>
        </div>

        <div className="mb-4 flex flex-wrap gap-1.5 pl-8">
          {EXAMPLE_COMMANDS.map((command) => (
            <button
              key={command}
              type="button"
              disabled={busy}
              onClick={() => submit(command)}
              className="rounded-full border border-white/[0.08] bg-white/[0.02] px-2 py-1 text-[10px] text-zinc-400 transition-colors hover:border-amber-400/40 hover:text-amber-200 disabled:opacity-40"
            >
              {command}
            </button>
          ))}
        </div>

        <div className="space-y-3">
          {messages.map((message) => {
            if (message.role === "user") {
              return (
                <div key={message.id} className="flex justify-end">
                  <p className="max-w-[86%] whitespace-pre-wrap rounded-lg rounded-tr-sm bg-amber-400/[0.12] px-3 py-2 text-[12px] leading-relaxed text-amber-50">
                    {message.text}
                  </p>
                </div>
              );
            }
            if (message.role === "system") {
              return (
                <div key={message.id} className="flex justify-start">
                  <p className="max-w-[92%] whitespace-pre-wrap rounded-lg rounded-tl-sm border border-red-400/20 bg-red-400/[0.06] px-3 py-2 text-[12px] leading-relaxed text-red-200/90">
                    {message.text}
                  </p>
                </div>
              );
            }
            return (
              <div key={message.id} className="flex gap-2">
                <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-md bg-white/[0.05] text-zinc-400">
                  <SparkleIcon size={13} />
                </span>
                <p className="min-w-0 max-w-[90%] whitespace-pre-wrap rounded-lg rounded-tl-sm border border-white/[0.06] bg-white/[0.03] px-3 py-2 text-[12px] leading-relaxed text-zinc-300">
                  {message.text}
                </p>
              </div>
            );
          })}

          {busy && (
            <div className="flex items-center gap-2 pl-8 text-[11px] text-zinc-500">
              <span className="size-3 animate-spin rounded-full border border-zinc-500 border-t-transparent" />
              正在执行…
            </div>
          )}
        </div>
      </div>

      <form
        className="shrink-0 border-t border-white/[0.06] p-2.5"
        onSubmit={(event) => {
          event.preventDefault();
          submit(draft);
        }}
      >
        <div className="rounded-lg border border-white/[0.09] bg-[#0a0d12] focus-within:border-amber-400/40">
          <textarea
            ref={textareaRef}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                submit(draft);
              }
            }}
            rows={2}
            placeholder="例如：把第二个视频裁到 3 到 8 秒，然后导出 1080P"
            className="block w-full resize-none bg-transparent px-2.5 py-2 text-[12px] leading-relaxed text-zinc-200 outline-none placeholder:text-zinc-600"
            aria-label="剪辑指令输入框"
          />
          <div className="flex items-center justify-between px-2 pb-1.5">
            <span className="text-[9px] text-zinc-600">Enter 发送 · Shift+Enter 换行</span>
            <button
              type="submit"
              disabled={busy || draft.trim().length === 0}
              className="grid size-7 place-items-center rounded-md bg-amber-500 text-[#0b0d12] transition-colors hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-white/[0.06] disabled:text-zinc-600"
              aria-label="发送指令"
              title="发送指令"
            >
              <SendIcon size={13} />
            </button>
          </div>
        </div>
        <p className="mt-1 px-1 text-[9px] leading-relaxed text-zinc-600">
          以「帮助」查看指令列表；所有素材与导出都在本机浏览器内完成。
        </p>
        <span className="sr-only">{HELP_TEXT}</span>
      </form>
    </aside>
  );
}
