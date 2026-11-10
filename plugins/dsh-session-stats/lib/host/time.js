/**
 * Beijing (Asia/Shanghai, UTC+8) calendar helpers used by the session-stats
 * host half.
 *
 * DeepSeek prices change at Beijing wall-clock hours, monthly budgets are
 * calendar-month based and the dashboard groups by Beijing days, so all
 * calendar math in this plugin goes through these helpers. Beijing time has
 * no DST, so a constant +08:00 offset and fixed 24h days are exact.
 *
 * This module imports nothing (node: builtins only, actually zero imports) so
 * it stays trivially testable.
 */

/** Fixed Asia/Shanghai offset from UTC, in milliseconds. */
export const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000

/** Milliseconds in one day (Beijing has no DST). */
export const DAY_MS = 24 * 60 * 60 * 1000

const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/

/** Pad a component to 2 digits. */
function pad2(value) {
  return String(value).padStart(2, '0')
}

/**
 * Break an epoch-ms instant into Beijing calendar parts.
 * @param {number} ms epoch milliseconds
 * @returns {{year:number,month:number,day:number,hour:number,minute:number,second:number,dow:number}|null}
 *   `dow` follows JS: 0 = Sunday … 6 = Saturday. `null` for non-finite input.
 */
export function beijingParts(ms) {
  const n = Number(ms)
  if (!Number.isFinite(n)) return null
  const date = new Date(n + BEIJING_OFFSET_MS)
  if (Number.isNaN(date.getTime())) return null
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
    hour: date.getUTCHours(),
    minute: date.getUTCMinutes(),
    second: date.getUTCSeconds(),
    dow: date.getUTCDay(),
  }
}

/**
 * Beijing calendar day of an instant as `YYYY-MM-DD`.
 * @param {number} ms epoch milliseconds
 * @returns {string|null} day string, or null for invalid input
 */
export function beijingDayString(ms) {
  const parts = beijingParts(ms)
  if (parts === null) return null
  return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`
}

/**
 * Beijing calendar month of an instant as `YYYY-MM`.
 * @param {number} ms epoch milliseconds
 * @returns {string|null} month string, or null for invalid input
 */
export function beijingMonthString(ms) {
  const parts = beijingParts(ms)
  if (parts === null) return null
  return `${parts.year}-${pad2(parts.month)}`
}

/**
 * Whether a string is a valid `YYYY-MM-DD` calendar day.
 * @param {unknown} value
 * @returns {boolean}
 */
export function isValidDayString(value) {
  if (typeof value !== 'string') return false
  const match = DAY_RE.exec(value.trim())
  if (match === null) return false
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return false
  const probe = new Date(Date.UTC(year, month - 1, day))
  return probe.getUTCFullYear() === year && probe.getUTCMonth() === month - 1 && probe.getUTCDate() === day
}

/**
 * Epoch ms of Beijing midnight that starts a `YYYY-MM-DD` day.
 * @param {string} dayString
 * @returns {number|null} epoch ms, or null when the string is not a valid day
 */
export function beijingDayStartMs(dayString) {
  if (!isValidDayString(dayString)) return null
  const [year, month, day] = dayString.trim().split('-').map(Number)
  return Date.UTC(year, month - 1, day) - BEIJING_OFFSET_MS
}

/**
 * Shift a `YYYY-MM-DD` day string by a number of days (negative goes back).
 * @param {string} dayString
 * @param {number} deltaDays
 * @returns {string|null}
 */
export function shiftDayString(dayString, deltaDays) {
  const start = beijingDayStartMs(dayString)
  if (start === null) return null
  const delta = Number(deltaDays)
  if (!Number.isFinite(delta)) return null
  return beijingDayString(start + Math.trunc(delta) * DAY_MS)
}

/**
 * Inclusive list of `YYYY-MM-DD` day strings from `startDay` to `endDay`.
 * Returns [] for invalid or inverted ranges and caps the list at `maxDays`
 * so a corrupt range can never produce an unbounded array.
 * @param {string} startDay
 * @param {string} endDay
 * @param {number} [maxDays]
 * @returns {string[]}
 */
export function listDayStrings(startDay, endDay, maxDays = 400) {
  const start = beijingDayStartMs(startDay)
  const end = beijingDayStartMs(endDay)
  if (start === null || end === null || end < start) return []
  const limit = Number.isFinite(Number(maxDays)) ? Math.max(1, Math.trunc(Number(maxDays))) : 400
  const days = []
  for (let cursor = start; cursor <= end && days.length < limit; cursor += DAY_MS) {
    days.push(beijingDayString(cursor))
  }
  return days
}

/**
 * Clamp a user-supplied `days` window to the API contract (1..90, default 30).
 * @param {unknown} value raw value from a query string / number
 * @param {{min?:number,max?:number,defaultValue?:number}} [bounds]
 * @returns {number} integer day count
 */
export function clampDays(value, bounds = {}) {
  const min = Number.isFinite(bounds.min) ? Math.trunc(bounds.min) : 1
  const max = Number.isFinite(bounds.max) ? Math.trunc(bounds.max) : 90
  const defaultValue = Number.isFinite(bounds.defaultValue) ? Math.trunc(bounds.defaultValue) : 30
  if (value === null || value === undefined || value === '') return defaultValue
  const n = Number(value)
  if (!Number.isFinite(n)) return defaultValue
  return Math.min(max, Math.max(min, Math.trunc(n)))
}
