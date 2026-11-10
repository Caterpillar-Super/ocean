/**
 * DeepSeek CNY pricing + peak/valley (峰谷) rule, plus the cost estimator used
 * by the session scanner.
 *
 * Price table (CNY per 1M tokens) is copied from the local whale-widget plugin
 * (`dsh-whale-widget/lib/index.js`), which tracks the same DeepSeek account:
 *   - DeepSeek Flash: cache hit [idle 0.02, peak 0.04], input miss [1, 2],
 *     output [4, 8] (prices dropped to these values on 2026-09-10).
 *   - DeepSeek V4 Pro: hit [0.15, 0.3], miss [4.5, 9.0], out [13.5, 27.0]
 *     (Pro is 3x Flash; the reported 2026-09-14 Pro→Flash routing change was
 *     cancelled, so no date-based downgrade is applied).
 *
 * Peak rule (official 2026-09-19 wording): Beijing time Monday–Friday,
 * 09:00–12:00 and 14:00–18:00, EXCLUDING Chinese statutory holidays (whole
 * day is valley then). Weekends are always valley. `HOLIDAY_VALLEY` below is
 * the 2026 State Council list (holiday days are valley for the whole day;
 * make-up workdays all fall on weekends, which are valley anyway, so they
 * need no entry). A new year's list must be added once it is published.
 *
 * Cost is an ESTIMATE: it applies the rate chosen by each assistant message's
 * own timestamp and never bills `cacheWriteTokens` separately (reasoning
 * tokens are already inside `outputTokens`) — matching the whale-widget
 * ledger methodology for the same account.
 */

import { beijingDayString, beijingParts } from './time.js'

/** Peak windows in Beijing wall-clock hours, [startHour, endHourExclusive]. */
export const PEAK_HOURS = [
  [9, 12],
  [14, 18],
]

/**
 * 2026 Chinese statutory holiday days (Beijing). Whole day is valley pricing.
 * Source: 国务院办公厅关于 2026 年部分节假日安排的通知 (国办发明电〔2025〕7 号),
 * plus DeepSeek's "excluding Chinese statutory holidays" billing footnote.
 * @type {Readonly<Record<string, 1>>}
 */
export const HOLIDAY_VALLEY = Object.freeze({
  '2026-01-01': 1, '2026-01-02': 1, '2026-01-03': 1, // 元旦
  '2026-02-15': 1, '2026-02-16': 1, '2026-02-17': 1, '2026-02-18': 1, // 春节 2/15–2/23
  '2026-02-19': 1, '2026-02-20': 1, '2026-02-21': 1, '2026-02-22': 1, '2026-02-23': 1,
  '2026-04-04': 1, '2026-04-05': 1, '2026-04-06': 1, // 清明
  '2026-05-01': 1, '2026-05-02': 1, '2026-05-03': 1, '2026-05-04': 1, '2026-05-05': 1, // 劳动节
  '2026-06-19': 1, '2026-06-20': 1, '2026-06-21': 1, // 端午
  '2026-09-25': 1, '2026-09-26': 1, '2026-09-27': 1, // 中秋
  '2026-10-01': 1, '2026-10-02': 1, '2026-10-03': 1, '2026-10-04': 1, // 国庆 10/1–10/7
  '2026-10-05': 1, '2026-10-06': 1, '2026-10-07': 1,
})

/** Human readable price table source shown by the dashboard. */
export const PRICING_SOURCE = 'DeepSeek 官方价目（人民币 / 百万 tokens，2026-09-10 降价后）'

/** Human readable estimate disclaimer shown by the dashboard. */
export const PRICING_NOTE =
  '估算值：按每条 assistant 消息自身时间戳套用峰谷价；高峰为北京时间周一至周五 09:00–12:00、14:00–18:00，' +
  '周末与法定节假日按空闲价；cacheWrite 不单独计费，推理 token 已包含在 output 中。'

/**
 * DeepSeek model price table. `[idle, peak]` arrays, CNY per 1M tokens.
 * `cacheRead` = cache-hit price, `input` = cache-miss input, `output` = output.
 */
export const MODEL_PRICING = Object.freeze({
  'deepseek-v4-pro': { cacheRead: [0.15, 0.3], input: [4.5, 9.0], output: [13.5, 27.0] },
  'deepseek-v4-flash-vision-exp': { cacheRead: [0.02, 0.04], input: [1, 2], output: [4, 8] },
  'deepseek-v4-flash': { cacheRead: [0.02, 0.04], input: [1, 2], output: [4, 8] },
  'deepseek-flash': { cacheRead: [0.02, 0.04], input: [1, 2], output: [4, 8] },
})

/** Price table for the fallback model (anything unknown → Flash pricing). */
export const DEFAULT_MODEL_PRICING = MODEL_PRICING['deepseek-flash']

/** Price table for the Pro model. */
export const PRO_MODEL_PRICING = MODEL_PRICING['deepseek-v4-pro']

/**
 * Resolve the price table of a model string. Longest known model key wins
 * (so `deepseek-v4-pro` is not mistaken for a flash model), then a generic
 * `pro` substring check per the SPEC, then Flash as the default.
 * @param {unknown} model
 * @returns {{cacheRead:[number,number],input:[number,number],output:[number,number]}}
 */
export function priceTableFor(model) {
  const name = String(model ?? '')
    .trim()
    .toLowerCase()
  if (name === '') return DEFAULT_MODEL_PRICING
  if (Object.prototype.hasOwnProperty.call(MODEL_PRICING, name)) return MODEL_PRICING[name]
  // Longest key first so 'deepseek-v4-pro' matches before a generic 'pro' rule.
  const keys = Object.keys(MODEL_PRICING).sort((a, b) => b.length - a.length)
  for (const key of keys) {
    if (name.includes(key)) return MODEL_PRICING[key]
  }
  if (name.includes('pro')) return PRO_MODEL_PRICING
  return DEFAULT_MODEL_PRICING
}

/**
 * Whether an instant falls in a DeepSeek peak-pricing window (Beijing time).
 * Invalid timestamps are treated as idle (safe for estimates).
 * @param {unknown} at epoch milliseconds
 * @returns {boolean}
 */
export function isPeakTime(at) {
  const parts = beijingParts(at)
  if (parts === null) return false
  if (parts.dow === 0 || parts.dow === 6) return false // Sat/Sun are always valley
  if (HOLIDAY_VALLEY[beijingDayString(at)]) return false // statutory holidays are valley
  for (const [start, end] of PEAK_HOURS) {
    if (parts.hour >= start && parts.hour < end) return true
  }
  return false
}

/**
 * Index into a `[idle, peak]` price pair for an instant.
 * @param {unknown} at epoch milliseconds
 * @returns {0|1} 0 = idle/valley, 1 = peak
 */
export function peakRateIndex(at) {
  return isPeakTime(at) ? 1 : 0
}

/**
 * Estimated CNY cost of one assistant model step / message.
 *
 * `cost = cacheRead/1e6 * hit + input/1e6 * miss + output/1e6 * out`, with the
 * rate pair selected by the message's own timestamp. `cacheWriteTokens` is
 * intentionally not billed (see the module header).
 *
 * @param {{model?:unknown, usage?:{inputTokens?:number, cacheReadTokens?:number, outputTokens?:number}, at?:number}} message
 * @returns {number} cost in CNY (unrounded; callers round for output)
 */
export function estimateCostCny(message) {
  const usage = message?.usage
  if (usage === null || typeof usage !== 'object') return 0
  const prices = priceTableFor(message?.model)
  const rate = peakRateIndex(message?.at)
  const input = toNonNegative(usage.inputTokens)
  const cacheRead = toNonNegative(usage.cacheReadTokens)
  const output = toNonNegative(usage.outputTokens)
  return (
    (cacheRead / 1e6) * prices.cacheRead[rate] +
    (input / 1e6) * prices.input[rate] +
    (output / 1e6) * prices.output[rate]
  )
}

/** Coerce a token-count field to a finite non-negative number. */
function toNonNegative(value) {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? n : 0
}

/**
 * Round to a fixed number of decimals while never producing -0 or NaN.
 * @param {unknown} value
 * @param {number} decimals
 * @returns {number}
 */
export function roundTo(value, decimals) {
  const n = Number(value)
  if (!Number.isFinite(n)) return 0
  const factor = 10 ** Math.max(0, Math.trunc(decimals))
  const rounded = Math.round(n * factor) / factor
  return Object.is(rounded, -0) ? 0 : rounded
}

/** Round a CNY amount to the SPEC's max-6-decimals contract. */
export function roundCny(value) {
  return roundTo(value, 6)
}

/** Round to 2 decimals (budget, percentages). */
export function round2(value) {
  return roundTo(value, 2)
}

/**
 * Clamp a numeric value into [min, max]; non-finite falls back to `min`.
 * @param {unknown} value
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
export function clampNumber(value, min, max) {
  const n = Number(value)
  if (!Number.isFinite(n)) return min
  return Math.min(max, Math.max(min, n))
}

/**
 * Percent of a part within a whole, clamped to 0..100, rounded to 2 decimals.
 * @param {unknown} part
 * @param {unknown} whole
 * @returns {number}
 */
export function percentOf(part, whole) {
  const p = Number(part)
  const w = Number(whole)
  if (!Number.isFinite(p) || !Number.isFinite(w) || w <= 0) return 0
  return round2(clampNumber((p / w) * 100, 0, 100))
}
