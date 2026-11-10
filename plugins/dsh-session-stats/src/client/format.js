/**
 * Number / date formatting helpers for the session-stats dashboard.
 *
 * Deliberately dependency-free and defensive: the API is authored by the host
 * half, but the client must never crash the whole page because one optional
 * field (balance, pricing note, per-core array) is missing or null.
 */

const BEIJING_TZ = 'Asia/Shanghai'
const DAY_FORMATTERS = new Map()

/** Coerce anything to a finite number (missing -> 0). */
export function toNumber(value) {
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(n) ? n : 0
}

/** Clamp a number into [min, max]. */
export function clamp(value, min, max) {
  const n = toNumber(value)
  return n < min ? min : n > max ? max : n
}

/** 1234567 -> "1,234,567". */
export function formatInt(value) {
  const n = Math.round(toNumber(value))
  try {
    return new Intl.NumberFormat('en-US').format(n)
  } catch {
    return String(n)
  }
}

/**
 * Compact token counts for dense cards: 1234 -> "1.2K", 67000000 -> "67.0M".
 * Keeps one decimal (the SPEC's 67.0M example) and grows to B / T.
 */
export function formatCompact(value) {
  const n = toNumber(value)
  const abs = Math.abs(n)
  if (abs < 1000) return String(Math.round(n))
  if (abs < 1e6) return `${(n / 1e3).toFixed(1)}K`
  if (abs < 1e9) return `${(n / 1e6).toFixed(1)}M`
  if (abs < 1e12) return `${(n / 1e9).toFixed(1)}B`
  return `${(n / 1e12).toFixed(1)}T`
}

/** 4.9134 -> "¥4.91"; 1234.5 -> "¥1,234.50"; very small positive -> "< ¥0.01". */
export function formatCny(value, digits = 2) {
  const n = toNumber(value)
  if (n > 0 && n < 0.01) return '< ¥0.01'
  const d = Math.abs(n) >= 100 ? 2 : digits
  const sign = n < 0 ? '-' : ''
  const abs = Math.abs(n)
  const text = abs >= 1000
    ? abs.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })
    : abs.toFixed(d)
  return `${sign}¥${text}`
}

/** 42.123 -> "42.1%" (digits default 1). */
export function formatPct(value, digits = 1) {
  return `${clamp(toNumber(value), 0, Number.MAX_SAFE_INTEGER).toFixed(digits)}%`
}

/** Bytes -> "1.4 GB" (binary units, one decimal). */
export function formatBytes(value) {
  const n = Math.max(0, toNumber(value))
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let idx = 0
  let rest = n
  while (rest >= 1024 && idx < units.length - 1) {
    rest /= 1024
    idx += 1
  }
  const text = idx === 0 ? String(Math.round(rest)) : rest.toFixed(1)
  return `${text} ${units[idx]}`
}

/** Short elapsed durations for the scan footer: "340ms", "1.2s", "1m 3s". */
export function formatElapsed(ms) {
  const n = Math.max(0, toNumber(ms))
  if (n < 1000) return `${Math.round(n)}ms`
  if (n < 60000) return `${(n / 1000).toFixed(1)}s`
  const minutes = Math.floor(n / 60000)
  const seconds = Math.round((n % 60000) / 1000)
  return seconds === 0 ? `${minutes}m` : `${minutes}m ${seconds}s`
}

/** Uptime seconds -> "3 天 4 小时" / "5 小时 7 分" / "42 分". */
export function formatUptime(value) {
  const total = Math.max(0, Math.floor(toNumber(value)))
  const days = Math.floor(total / 86400)
  const hours = Math.floor((total % 86400) / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  if (days > 0) return `${days} 天 ${hours} 小时`
  if (hours > 0) return `${hours} 小时 ${minutes} 分`
  return `${minutes} 分`
}

function dayFormatter() {
  let formatter = DAY_FORMATTERS.get(BEIJING_TZ)
  if (formatter === undefined) {
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: BEIJING_TZ,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
    DAY_FORMATTERS.set(BEIJING_TZ, formatter)
  }
  return formatter
}

/** Epoch ms -> Beijing calendar day "YYYY-MM-DD" ("" for null/invalid). */
export function beijingDay(ts) {
  const n = toNumber(ts)
  if (n <= 0) return ''
  try {
    const parts = dayFormatter().formatToParts(new Date(n))
    const pick = (type) => parts.find((part) => part.type === type)?.value ?? ''
    return `${pick('year')}-${pick('month')}-${pick('day')}`
  } catch {
    const d = new Date(n)
    if (Number.isNaN(d.getTime())) return ''
    const pad = (v) => String(v).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  }
}

/** Today in Beijing, "YYYY-MM-DD". */
export function todayBeijing() {
  return beijingDay(Date.now())
}

/** "2026-11-04" -> "11-04". Returns the input when it cannot be parsed. */
export function formatDayShort(day) {
  if (typeof day !== 'string') return ''
  const match = /^\d{4}-(\d{2}-\d{2})$/.exec(day)
  return match === null ? day : match[1]
}

/** "2026-11-04" -> "11月4日" (tooltips). */
export function formatDayLabel(day) {
  if (typeof day !== 'string') return ''
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day)
  if (match === null) return day
  return `${Number(match[2])} 月 ${Number(match[3])} 日`
}

/** Epoch ms -> "2026-11-04 21:33" (local time). "—" when empty. */
export function formatDateTime(ts) {
  const n = toNumber(ts)
  if (n <= 0) return '—'
  const d = new Date(n)
  if (Number.isNaN(d.getTime())) return '—'
  const pad = (v) => String(v).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** Epoch ms -> "21:33:05" (local clock, CPU sample time). */
export function formatClock(ts) {
  const n = toNumber(ts)
  if (n <= 0) return '—'
  const d = new Date(n)
  if (Number.isNaN(d.getTime())) return '—'
  const pad = (v) => String(v).padStart(2, '0')
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

/** Epoch ms -> Chinese relative time: 刚刚 / N 分钟前 / N 小时前 / N 天前 / date. */
export function formatRelative(ts) {
  const n = toNumber(ts)
  if (n <= 0) return '—'
  const diff = Date.now() - n
  if (diff < 0 || diff < 60 * 1000) return '刚刚'
  if (diff < 60 * 60 * 1000) return `${Math.floor(diff / 60000)} 分钟前`
  if (diff < 24 * 60 * 60 * 1000) return `${Math.floor(diff / 3600000)} 小时前`
  if (diff < 30 * 24 * 60 * 60 * 1000) return `${Math.floor(diff / 86400000)} 天前`
  return formatDateTime(n).slice(0, 10)
}

/** "2026-11" -> "2026 年 11 月". */
export function formatMonth(month) {
  if (typeof month !== 'string') return '本月'
  const match = /^(\d{4})-(\d{2})$/.exec(month)
  return match === null ? month : `${Number(match[1])} 年 ${Number(match[2])} 月`
}

/** Balance updatedAt may be epoch ms (host contract) or a date string (ledger). */
export function formatBalanceDate(value) {
  if (typeof value === 'string' && value.trim() !== '') return value
  if (typeof value === 'number' && value > 0) {
    const text = formatDateTime(value)
    return text === '—' ? '' : text.slice(0, 10)
  }
  return ''
}

/** Token total with the client-side fallback used across cards (total, else sum). */
export function tokensTotal(tokens) {
  const t = tokens ?? {}
  const direct = toNumber(t.total)
  if (direct > 0) return direct
  return toNumber(t.input) + toNumber(t.cacheRead) + toNumber(t.output)
}
