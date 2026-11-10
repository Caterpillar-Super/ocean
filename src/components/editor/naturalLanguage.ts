import type { ClipSpan, ExportResolution, MediaAsset } from "./types";
import { clamp, formatDuration, formatTimecode, MIN_CLIP_DURATION } from "./utils";

export class CommandError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CommandError";
  }
}

export interface CommandContext {
  clips: ClipSpan[];
  assets: MediaAsset[];
  selectedClipId: string | null;
  playhead: number;
}

export type ParsedCommand =
  | { kind: "import-samples" }
  | { kind: "import-files" }
  | { kind: "trim"; clipId: string; inPoint: number; outPoint: number }
  | { kind: "split"; time: number }
  | { kind: "delete"; clipId: string }
  | { kind: "clear" }
  | { kind: "move"; clipId: string; toIndex: number }
  | { kind: "select"; clipId: string }
  | { kind: "seek"; time: number }
  | { kind: "play" }
  | { kind: "pause" }
  | { kind: "restart" }
  | { kind: "play-from"; time: number }
  | { kind: "seek-clip"; direction: "next" | "prev" }
  | { kind: "volume"; clipId: string; volume: number }
  | { kind: "speed"; clipId: string; speed: number }
  | { kind: "export"; resolution?: ExportResolution }
  | { kind: "undo" }
  | { kind: "redo" }
  | { kind: "info" }
  | { kind: "help" };

export const EXAMPLE_COMMANDS = [
  "导入示例素材",
  "把第一个视频裁到 2 到 6 秒",
  "在第 4 秒分割",
  "把第二个视频移到最后",
  "把第一个视频音量调到 50%",
  "导出 1080P",
];

export const HELP_TEXT = [
  "我能直接在时间轴上执行剪辑指令，例如：",
  "· 导入示例素材 / 导入视频",
  "· 把第一个视频裁到 2 到 6 秒",
  "· 剪掉开头 1 秒 / 只保留前 4 秒",
  "· 在第 4 秒分割 / 把第二段从中间分割",
  "· 删除最后一个片段 / 清空时间轴",
  "· 把第三个视频移到最前面 / 放到第一个后面",
  "· 静音第二个视频 / 音量调到 50%",
  "· 速度调到 1.5 倍",
  "· 播放 / 暂停 / 跳到第 5 秒 / 下一段",
  "· 撤销 / 重做 / 导出 1080P",
  "先「选中第二个视频」，也可以直接说「裁到 3 到 5 秒」。",
].join("\n");

const CN_DIGITS: Record<string, number> = {
  零: 0,
  "〇": 0,
  一: 1,
  二: 2,
  两: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
};

const CN_UNITS: Record<string, number> = {
  十: 10,
  百: 100,
  千: 1000,
};

const CN_NUM = "[零〇一二两三四五六七八九十百千]+";

function normalizeText(input: string): string {
  return input
    .replace(/[０-９]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 0xfee0))
    .replace(/：/g, ":")
    .replace(/％/g, "%")
    .replace(/，/g, ",")
    .replace(/。/g, ".")
    .replace(/\u3000/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function chineseToNumber(text: string): number | null {
  const total = 0;
  let section = 0;
  let number = 0;
  let hasValue = false;
  for (const char of text) {
    if (char in CN_DIGITS) {
      number = CN_DIGITS[char];
      hasValue = true;
    } else if (char in CN_UNITS) {
      hasValue = true;
      const unit = CN_UNITS[char];
      if (number === 0) number = 1;
      section += number * unit;
      number = 0;
    } else {
      return null;
    }
  }
  return hasValue ? total + section + number : null;
}

function parseQuantity(token: string): number | null {
  const trimmed = token.trim();
  if (!trimmed) return null;
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) return Number(trimmed);
  return chineseToNumber(trimmed);
}

/** Parse one time expression such as `3秒`, `0:03.5`, `一分二十秒`. */
export function parseTimeExpression(input: string): number | null {
  const text = normalizeText(input);

  let match = text.match(new RegExp(`(${CN_NUM})\\s*分(?:钟)?\\s*(?:(${CN_NUM})\\s*秒)?`));
  if (match) {
    const minutes = chineseToNumber(match[1]);
    if (minutes !== null) {
      const seconds = match[2] ? chineseToNumber(match[2]) ?? 0 : 0;
      return minutes * 60 + seconds;
    }
  }

  match = text.match(new RegExp(`(${CN_NUM})\\s*(?:秒钟|秒)`));
  if (match) {
    const value = chineseToNumber(match[1]);
    if (value !== null) return value;
  }

  match = text.match(/(\d{1,3})\s*:\s*(\d{1,2}(?:\.\d+)?)/);
  if (match) return Number(match[1]) * 60 + Number(match[2]);

  match = text.match(/(\d+(?:\.\d+)?)\s*分(?:钟)?\s*(?:(\d+(?:\.\d+)?)\s*秒)?/);
  if (match) {
    const seconds = match[2] ? Number(match[2]) : 0;
    return Number(match[1]) * 60 + seconds;
  }

  match = text.match(/(\d+(?:\.\d+)?)\s*(?:毫秒|ms)\b/i);
  if (match) return Number(match[1]) / 1000;

  match = text.match(/(\d+(?:\.\d+)?)\s*(?:秒钟|秒|s\b|sec)/i);
  if (match) return Number(match[1]);

  return null;
}

/** Parse a `2 到 6 秒` / `00:02-00:06` style range. */
export function parseRange(input: string): [number, number] | null {
  const text = normalizeText(input);

  const clockRange = text.match(
    /(\d{1,3}:\d{1,2}(?:\.\d+)?)\s*(?:到|至|~|—|–|－|-)\s*(\d{1,3}:\d{1,2}(?:\.\d+)?)/,
  );
  if (clockRange) {
    const first = parseTimeExpression(clockRange[1]);
    const second = parseTimeExpression(clockRange[2]);
    if (first !== null && second !== null) return [first, second];
  }

  const pattern = new RegExp(
    `(?:第\\s*)?(${CN_NUM}|\\d+(?:\\.\\d+)?)\\s*(?:秒|s)?\\s*(?:到|至|~|—|–|－|-)\\s*(?:第\\s*)?(${CN_NUM}|\\d+(?:\\.\\d+)?)\\s*(?:秒|s)?`,
    "i",
  );
  const match = text.match(pattern);
  if (!match) return null;
  const first = parseQuantity(match[1]);
  const second = parseQuantity(match[2]);
  if (first === null || second === null) return null;
  return [first, second];
}

function parsePercent(input: string): number | null {
  const text = normalizeText(input);
  const numeric = text.match(/(\d+(?:\.\d+)?)\s*%/);
  if (numeric) return clamp(Number(numeric[1]) / 100, 0, 1);
  const chinese = text.match(new RegExp(`百分之\\s*(${CN_NUM})`));
  if (chinese) {
    const value = chineseToNumber(chinese[1]);
    if (value !== null) return clamp(value / 100, 0, 1);
  }
  const chineseNumeric = text.match(/百分之\s*(\d+(?:\.\d+)?)/);
  if (chineseNumeric) return clamp(Number(chineseNumeric[1]) / 100, 0, 1);
  return null;
}

function parseSpeed(input: string): number | null {
  const text = normalizeText(input);
  const match = text.match(new RegExp(`(\\d+(?:\\.\\d+)?|${CN_NUM})\\s*倍`));
  if (match) return parseQuantity(match[1]);
  return null;
}

interface TargetResult {
  clip: ClipSpan;
  explicit: boolean;
}

export function getClipLabel(clip: ClipSpan, assets: MediaAsset[]): string {
  const asset = assets.find((item) => item.id === clip.assetId);
  return asset?.name ?? "片段";
}

function findOrdinal(segment: string): { index: number; raw: string } | null {
  const patterns = [/第\s*([0-9零〇一二两三四五六七八九十百千]+)\s*个/, /(?:视频|片段|剪辑)\s*([0-9]+)/];
  for (const pattern of patterns) {
    const match = segment.match(pattern);
    if (match) {
      const value = parseQuantity(match[1]);
      if (value !== null) return { index: value, raw: match[0] };
    }
  }
  return null;
}

function tryResolveTarget(segment: string, ctx: CommandContext): TargetResult | null {
  const clips = ctx.clips;
  if (clips.length === 0) return null;

  if (/(最后|末尾)(一个)?(的)?(视频|片段|剪辑)?/.test(segment)) {
    return { clip: clips[clips.length - 1], explicit: true };
  }

  if (/(选中的|选中片段|当前|这个|它)/.test(segment)) {
    const selected = clips.find((clip) => clip.id === ctx.selectedClipId);
    if (selected) return { clip: selected, explicit: true };
    const atPlayhead = clips.find((clip) => ctx.playhead >= clip.start && ctx.playhead < clip.end);
    if (atPlayhead) return { clip: atPlayhead, explicit: true };
  }

  const ordinal = findOrdinal(segment);
  if (ordinal) {
    if (ordinal.index < 1 || ordinal.index > clips.length) return null;
    return { clip: clips[ordinal.index - 1], explicit: true };
  }

  for (const asset of ctx.assets) {
    const keywords = asset.name
      .replace(/^示例素材\s*·\s*/, "")
      .split(/[\s·]+/)
      .filter((keyword) => keyword.length >= 2);
    if (keywords.some((keyword) => segment.includes(keyword))) {
      const clip = clips.find((item) => item.assetId === asset.id);
      if (clip) return { clip, explicit: true };
    }
  }

  const selected = clips.find((clip) => clip.id === ctx.selectedClipId);
  if (selected) return { clip: selected, explicit: false };

  const atPlayhead = clips.find((clip) => ctx.playhead >= clip.start && ctx.playhead < clip.end);
  if (atPlayhead) return { clip: atPlayhead, explicit: false };

  return null;
}

function resolveTarget(segment: string, ctx: CommandContext): TargetResult {
  if (ctx.clips.length === 0) {
    throw new CommandError("时间轴上还没有片段。先「导入视频」或「导入示例素材」，再开始剪辑。");
  }
  const target = tryResolveTarget(segment, ctx);
  if (target) return target;

  const ordinal = findOrdinal(segment);
  if (ordinal) {
    throw new CommandError(`时间轴上只有 ${ctx.clips.length} 个片段，找不到第 ${ordinal.index} 个。`);
  }
  throw new CommandError("我看不出要修改哪个片段。试试「选中第二个视频」，或直接说「把第一个视频裁到 2 到 6 秒」。");
}

function ensureValidTrim(clip: ClipSpan, inPoint: number, outPoint: number): ParsedCommand {
  const sourceDuration = clip.sourceDuration;
  const inValue = clamp(inPoint, 0, Math.max(0, sourceDuration - MIN_CLIP_DURATION));
  const outValue = clamp(outPoint, inValue + MIN_CLIP_DURATION, sourceDuration);
  if (!Number.isFinite(inValue) || !Number.isFinite(outValue) || outValue - inValue < MIN_CLIP_DURATION) {
    throw new CommandError(`裁剪后至少要保留 ${MIN_CLIP_DURATION} 秒画面。`);
  }
  if (inPoint < -0.01 || inPoint > sourceDuration + 0.05) {
    throw new CommandError(`这个片段只有 ${formatDuration(sourceDuration)}，起点超出了一点。`);
  }
  if (outPoint > sourceDuration + 0.05) {
    throw new CommandError(`这个片段只有 ${formatDuration(sourceDuration)}，终点超出了一点。`);
  }
  return { kind: "trim", clipId: clip.id, inPoint: inValue, outPoint: outValue };
}

function parseTrim(segment: string, ctx: CommandContext): ParsedCommand {
  const { clip } = resolveTarget(segment, ctx);
  const range = parseRange(segment);
  if (range) {
    return ensureValidTrim(clip, range[0], range[1]);
  }

  const seconds = parseTimeExpression(segment);
  if (seconds === null) {
    throw new CommandError("请说明要裁剪到第几秒，例如「把第一个视频裁到 2 到 6 秒」或「剪掉开头 1 秒」。");
  }

  if (/(保留|留下|只留).*(前|开头)/.test(segment)) {
    return ensureValidTrim(clip, 0, seconds);
  }
  if (/(保留|留下|只留).*(后|最后|末尾)/.test(segment)) {
    return ensureValidTrim(clip, clip.sourceDuration - seconds, clip.sourceDuration);
  }
  if (/(剪掉|去掉|删除|删掉|裁掉|截掉|去掉).*(开头|前|开始)/.test(segment)) {
    return ensureValidTrim(clip, clip.inPoint + seconds, clip.outPoint);
  }
  if (/(剪掉|去掉|删除|删掉|裁掉|截掉|去掉).*(结尾|最后|末尾|后面|结束)/.test(segment)) {
    return ensureValidTrim(clip, clip.inPoint, clip.outPoint - seconds);
  }
  if (/(从|自).*(开始|起)/.test(segment)) {
    return ensureValidTrim(clip, seconds, clip.outPoint);
  }
  if (/(到|至).*(结束|为止)/.test(segment)) {
    return ensureValidTrim(clip, clip.inPoint, seconds);
  }
  if (/(裁成|剪成|裁剪成|裁短到|长度是|变成长度)/.test(segment)) {
    return ensureValidTrim(clip, clip.inPoint, clip.inPoint + seconds);
  }
  // "裁到 5 秒" 默认把出点收到 5 秒（保留 0–5 秒）。
  return ensureValidTrim(clip, 0, seconds);
}

function parseSplit(segment: string, ctx: CommandContext): ParsedCommand {
  const target = tryResolveTarget(segment, ctx);
  const range = parseRange(segment);

  if (/(两半|对半|中间|中点|正中)/.test(segment)) {
    if (!target) resolveTarget(segment, ctx);
    const clip = target!.clip;
    return { kind: "split", time: clip.start + clip.duration / 2 };
  }

  if (!target && ctx.clips.length === 0) {
    throw new CommandError("时间轴上还没有片段，没有内容可以分割。");
  }

  if (range) {
    const clip = target?.clip ?? ctx.clips.find((item) => range[0] >= item.start && range[0] < item.end);
    if (!clip) {
      throw new CommandError(`第 ${range[0].toFixed(1)} 秒不在任何片段上。`);
    }
    return validateSplitTime(clip, range[0], target?.explicit ?? false);
  }

  const seconds = parseTimeExpression(segment);
  if (seconds === null) {
    throw new CommandError("请说明在第几秒分割，例如「在第 4 秒分割」或「把第二段从中间分割」。");
  }

  if (target?.explicit) {
    const clip = target.clip;
    return validateSplitTime(clip, clip.start + seconds, true);
  }

  const clip = ctx.clips.find((item) => seconds >= item.start && seconds < item.end);
  if (!clip) {
    throw new CommandError(`第 ${seconds.toFixed(1)} 秒不在任何片段上。时间轴总长 ${formatTimecode(ctx.clips[ctx.clips.length - 1].end)}。`);
  }
  return validateSplitTime(clip, seconds, false);
}

function validateSplitTime(clip: ClipSpan, time: number, clipRelative: boolean): ParsedCommand {
  const globalTime = clipRelative ? time : time;
  if (globalTime <= clip.start + MIN_CLIP_DURATION || globalTime >= clip.end - MIN_CLIP_DURATION) {
    throw new CommandError("分割点太靠近片段边缘了，往中间挪一点再分割。");
  }
  return { kind: "split", time: globalTime };
}

function parseDelete(segment: string, ctx: CommandContext): ParsedCommand {
  const { clip } = resolveTarget(segment, ctx);
  return { kind: "delete", clipId: clip.id };
}

function parseMove(segment: string, ctx: CommandContext): ParsedCommand {
  const moveVerb = /(移到|移动到|放到|放在|挪到|搬到|排到|调整到|插到|接到|接在)/;
  const verbMatch = moveVerb.exec(segment);
  const targetPhrase = verbMatch ? segment.slice(0, verbMatch.index) : segment;
  const positionPhrase = verbMatch ? segment.slice(verbMatch.index + verbMatch[0].length) : segment;
  const { clip } = resolveTarget(targetPhrase, ctx);
  const total = ctx.clips.length;

  const afterMatch = positionPhrase.match(/(.+?)后面/);
  if (afterMatch) {
    const anchor = tryResolveTarget(afterMatch[1], { ...ctx, selectedClipId: null });
    if (anchor) {
      const fromIndex = ctx.clips.findIndex((item) => item.id === clip.id);
      let toIndex = anchor.clip.index + 1;
      if (fromIndex < anchor.clip.index) toIndex -= 1;
      return { kind: "move", clipId: clip.id, toIndex: clamp(toIndex, 0, total - 1) };
    }
  }

  if (/(最前|开头|第一位|第一个位置|最前面|排第一)/.test(positionPhrase)) {
    return { kind: "move", clipId: clip.id, toIndex: 0 };
  }
  if (/(最后|末尾|最后面|排最后)/.test(positionPhrase)) {
    return { kind: "move", clipId: clip.id, toIndex: total - 1 };
  }

  const positionMatch = positionPhrase.match(new RegExp(`第\\s*([0-9${CN_NUM.slice(1, -1)}]+)\\s*(?:个|位|段)?(?:位置|前面)?`));
  if (positionMatch) {
    const value = parseQuantity(positionMatch[1]);
    if (value !== null && value >= 1) {
      return { kind: "move", clipId: clip.id, toIndex: clamp(value - 1, 0, total - 1) };
    }
  }

  throw new CommandError("要把这个片段移到哪里？可以说「移到最前面」「移到最后」或「移到第二个位置」。");
}

function parseVolume(segment: string, ctx: CommandContext): ParsedCommand {
  const { clip } = resolveTarget(segment, ctx);
  if (/(取消静音|恢复音量|恢复声音|解除静音)/.test(segment)) {
    return { kind: "volume", clipId: clip.id, volume: 1 };
  }
  if (/(静音|无声|mute)/i.test(segment)) {
    return { kind: "volume", clipId: clip.id, volume: 0 };
  }
  const value = parsePercent(segment);
  if (value === null) {
    throw new CommandError("请给一个音量百分比，例如「把第一个视频音量调到 50%」。");
  }
  return { kind: "volume", clipId: clip.id, volume: value };
}

function parseSpeedCommand(segment: string, ctx: CommandContext): ParsedCommand {
  const { clip } = resolveTarget(segment, ctx);
  if (/(正常速度|原速|恢复速度|恢复原速)/.test(segment)) {
    return { kind: "speed", clipId: clip.id, speed: 1 };
  }
  let value = parseSpeed(segment);
  if (value === null) {
    if (/(加速|快放|加快)/.test(segment)) value = 1.5;
    else if (/(减速|慢放|放慢|变慢)/.test(segment)) value = 0.5;
  }
  if (value === null) {
    throw new CommandError("请说明倍速，例如「把第二个视频速度调到 1.5 倍」。");
  }
  const speed = clamp(value, 0.25, 4);
  return { kind: "speed", clipId: clip.id, speed };
}

function parseSeek(segment: string, ctx: CommandContext): ParsedCommand | null {
  const seconds = parseTimeExpression(segment);
  if (seconds === null) return null;

  const total = ctx.clips.length > 0 ? ctx.clips[ctx.clips.length - 1].end : 0;

  const relative = segment.match(/(快进|前进|向前|后退|往回)/);
  if (relative) {
    const forward = /(快进|前进|向前)/.test(relative[1]);
    return { kind: "seek", time: clamp(ctx.playhead + (forward ? seconds : -seconds), 0, total) };
  }

  if (/(跳到|定位到|定位|回到|拖到|跳到第|到第|拖动到|移动到第)/.test(segment)) {
    return { kind: "seek", time: clamp(seconds, 0, total) };
  }
  return null;
}

function parsePlay(segment: string, ctx: CommandContext): ParsedCommand | null {
  const total = ctx.clips.length > 0 ? ctx.clips[ctx.clips.length - 1].end : 0;

  if (/(暂停|停一下|停住|停止播放|不要播)/.test(segment)) {
    return { kind: "pause" };
  }

  if (/(从头|重新|重头)(播放|开始|播)/.test(segment)) {
    return { kind: "restart" };
  }

  if (/(下一(个)?(视频|片段|段))/.test(segment)) {
    return { kind: "seek-clip", direction: "next" };
  }
  if (/(上一(个)?(视频|片段|段))/.test(segment)) {
    return { kind: "seek-clip", direction: "prev" };
  }

  if (!/(播放|播|开始播放|继续|预览)/.test(segment)) return null;

  const target = tryResolveTarget(segment, ctx);
  if (target?.explicit) {
    return { kind: "play-from", time: clamp(target.clip.start, 0, total) };
  }

  const fromMatch = segment.match(/从\s*(?:第)?\s*([^\s,，]+?)\s*(?:秒|开始|处)?\s*(?:播放|开始|播)/);
  if (fromMatch) {
    const seconds = parseTimeExpression(fromMatch[1]);
    if (seconds !== null) return { kind: "play-from", time: clamp(seconds, 0, total) };
  }

  return { kind: "play" };
}

/** Split a chat message into several sequential instructions. */
export function splitInstructions(input: string): string[] {
  return input
    .split(
      /(?:然后|接着|之后|并且|；|;|\n|，再|，(?=(?:把|将|在|删除|选中|静音|取消|导出|导入|添加|跳到|播放|暂停|撤销|重做|清空|剪|裁|分割|移|放|速度|音量|从)))/,
    )
    .map((part) => part.trim())
    .filter(Boolean);
}

/**
 * Translate one Chinese natural-language instruction into a timeline command.
 * Throws CommandError with a user-facing explanation when it cannot be understood.
 */
export function parseCommand(rawSegment: string, ctx: CommandContext): ParsedCommand {
  const segment = normalizeText(rawSegment);
  if (!segment) throw new CommandError("请输入一条剪辑指令。");

  // Timeline information.
  if (/(多长|多久|总时长|时间轴.*(长|时长)|有几个片段|多少片段|片段数量|工程信息|^(信息|状态))/.test(segment)) {
    return { kind: "info" };
  }

  // History / reset.
  if (/(撤销|撤回|undo)/i.test(segment)) return { kind: "undo" };
  if (/(重做|恢复上一步|redo)/i.test(segment)) return { kind: "redo" };
  if (/(清空|全部删除|删除所有|清空时间轴|重置时间轴)/.test(segment)) return { kind: "clear" };

  // Imports.
  if (/(导入|添加|插入|上传|载入).*(示例|样例|demo|sample)/i.test(segment)) {
    return { kind: "import-samples" };
  }
  if (/(导入|添加|插入|上传|载入).*(视频|素材|文件)/.test(segment)) {
    return { kind: "import-files" };
  }

  // Export.
  if (/(导出|渲染|export)/i.test(segment)) {
    const resolution: ExportResolution | undefined = /1080/i.test(segment)
      ? "1080p"
      : /720/i.test(segment) || /高清/.test(segment)
        ? "720p"
        : undefined;
    return { kind: "export", resolution };
  }

  // Help.
  if (/^(帮助|help|示例|指令|怎么用|能做什么)$/i.test(segment) || /(帮助|你能做什么|怎么剪|指令列表|怎么用)/.test(segment)) {
    return { kind: "help" };
  }

  // Split.
  if (/(分割|切成两半|切两半|对半切|分两段|切开)/.test(segment)) {
    return parseSplit(segment, ctx);
  }

  const hasTrimVerb =
    /(裁剪|修剪|裁成|裁到|裁掉|裁切|裁短|剪成|剪到|剪掉|剪去|剪短|保留|留下|只留|去掉|截掉|截取|缩短)/.test(
      segment,
    );
  const trimmedRelative = /(删掉|删除|去掉)/.test(segment) && /(开头|结尾|最后|前|后)/.test(segment) && parseTimeExpression(segment) !== null;
  if (hasTrimVerb || trimmedRelative) {
    return parseTrim(segment, ctx);
  }

  // Delete.
  if (/(删除|移除|删掉)/.test(segment)) {
    return parseDelete(segment, ctx);
  }

  // Move / reorder.
  if (/(移到|移动到|放到|放在|挪到|搬到|排到|调整到|插到|接到|接在)/.test(segment)) {
    return parseMove(segment, ctx);
  }

  // Select.
  if (/(选中|选择|选定)/.test(segment)) {
    return { kind: "select", clipId: resolveTarget(segment, ctx).clip.id };
  }

  // Volume.
  if (/(静音|音量|声音|mute)/i.test(segment)) {
    return parseVolume(segment, ctx);
  }

  // Speed.
  if (/(速度|倍速|快放|慢放|加速|减速|倍)/.test(segment)) {
    return parseSpeedCommand(segment, ctx);
  }

  const seek = parseSeek(segment, ctx);
  if (seek) return seek;

  const playback = parsePlay(segment, ctx);
  if (playback) return playback;

  throw new CommandError(
    "我还听不懂这句话。可以说「导入示例素材」「把第一个视频裁到 2 到 6 秒」「在第 4 秒分割」「导出 1080P」，输入「帮助」查看全部指令。",
  );
}
