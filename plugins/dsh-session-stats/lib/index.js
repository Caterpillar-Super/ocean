/**
 * dsh-session-stats — host half (DSH Web GUI plugin).
 *
 * Exposes the read-only local session analytics API consumed by the dashboard
 * client:
 *   GET  /api/session-stats/overview?days=N   → Overview envelope
 *   GET  /api/session-stats/cpu               → CpuSnapshot envelope
 *   GET  /api/session-stats/config            → { monthlyBudgetCny, currency }
 *   POST /api/session-stats/config            → saved config (clamped budget)
 *   GET  /api/session-stats/health            → liveness / scan status
 *
 * Every route is fenced through the native Connection service
 * (`ctx.connection.requestRejection(req) === undefined`) because the
 * `/api/session-stats` prefix is longer than the official `/api` gateway
 * route (webServer longest-prefix matching), exactly like dsh-power-xc and
 * dsh-better-sidebar. All responses are `{ok:true,value}` /
 * `{ok:false,error:{code,message}}` JSON and no handler ever throws.
 *
 * The plugin is plain ESM with node: builtins only (no build step, no runtime
 * npm dependencies). The only file it writes is
 * `<DSH_HOME>/session-stats/config.json`; everything else it reads from
 * DSH_HOME is read-only.
 *
 * @module dsh-session-stats
 */

import { createCpuSampler } from './host/cpu.js'
import { createSessionScanner, resolveDshHome } from './host/scan.js'
// Side-effect-free imports of the read helpers: config.js is the only module
// allowed to write, and only the budget config file.
import {
  MAX_MONTHLY_BUDGET_CNY,
  MIN_MONTHLY_BUDGET_CNY,
  readBalance,
  readBudgetConfig,
  writeBudgetConfig,
} from './host/config.js'
import { PRICING_NOTE, PRICING_SOURCE, round2, roundCny } from './host/pricing.js'
import {
  beijingDayString,
  beijingDayStartMs,
  beijingMonthString,
  clampDays,
  listDayStrings,
  shiftDayString,
} from './host/time.js'

/** Plugin id used by the DSH plugin loader. */
export const name = 'dsh-session-stats'

/** Services required before mounting: HTTP routes + native request admission. */
export const inject = ['webServer', 'connection']

/** Route prefix; longer than `/api` so webServer longest-prefix matching wins. */
export const BASE_PATH = '/api/session-stats'

/** Upper bound of accepted JSON request bodies (budget POSTs are tiny). */
const MAX_BODY_BYTES = 64 * 1024

/** Error raised for malformed/oversized request bodies (mapped to HTTP 400). */
class HttpBodyError extends Error {}

/** Message of an unknown thrown value, without ever throwing. */
function messageOf(error) {
  if (error instanceof Error) return error.message
  try {
    return String(error)
  } catch {
    return 'unknown error'
  }
}

/** Write one JSON response; a lost socket is swallowed (never throws). */
function writeJson(res, status, payload) {
  try {
    res.writeHead(status, {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    })
    res.end(JSON.stringify(payload))
  } catch {
    // Response already committed / client disconnected: nothing to do.
  }
}

/** Success envelope `{ok:true,value}`. */
function sendOk(res, value) {
  writeJson(res, 200, { ok: true, value })
}

/** Failure envelope `{ok:false,error:{code,message}}`. */
function sendError(res, status, code, message) {
  writeJson(res, status, { ok: false, error: { code, message } })
}

/** Read a bounded JSON request body. */
async function readJsonBody(req) {
  if (req === null || typeof req !== 'object' || typeof req[Symbol.asyncIterator] !== 'function') {
    throw new HttpBodyError('请求体不可读')
  }
  const chunks = []
  let total = 0
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    total += buffer.length
    if (total > MAX_BODY_BYTES) throw new HttpBodyError('请求体过大')
    chunks.push(buffer)
  }
  const text = Buffer.concat(chunks).toString('utf8').trim()
  if (text === '') throw new HttpBodyError('请求体为空')
  try {
    return JSON.parse(text)
  } catch {
    throw new HttpBodyError('请求体不是合法 JSON')
  }
}

/** Zeroed timeline token block (SPEC timeline shape has no cacheWrite). */
function emptyTimelineTokens() {
  return { input: 0, cacheRead: 0, output: 0, total: 0 }
}

/**
 * Build the Overview payload from one cached scan.
 *
 * `totals` is all-time (the dashboard headline is the real local total); the
 * `timeline` covers the requested Beijing-day window ending today, with zero
 * days included so the chart is continuous. Monthly budget spend counts only
 * assistant messages whose own timestamp falls in the current Beijing month.
 *
 * @param {{
 *   scanner: ReturnType<typeof createSessionScanner>,
 *   dshHome: string,
 *   days?: number|string|null,
 *   now?: () => number,
 *   config?: {monthlyBudgetCny:number, currency:'CNY'},
 * }} deps
 * @returns {object} Overview (SPEC data contract)
 */
export function buildOverview(deps) {
  const now = typeof deps?.now === 'function' ? deps.now : () => Date.now()
  const raw = deps.scanner.scan()
  const rangeDays = clampDays(deps.days)
  const nowMs = now()
  const today = beijingDayString(nowMs) ?? beijingDayString(Date.now())
  const startDay = shiftDayString(today, -(rangeDays - 1)) ?? today
  const windowStart = beijingDayStartMs(startDay) ?? nowMs
  const config = deps.config ?? readBudgetConfig(deps.dshHome)

  const timeline = listDayStrings(startDay, today, 400).map((day) => {
    const bucket = raw.days.get(day)
    const tokens = emptyTimelineTokens()
    if (bucket !== undefined) {
      tokens.input = bucket.tokens.input
      tokens.cacheRead = bucket.tokens.cacheRead
      tokens.output = bucket.tokens.output
      tokens.total = bucket.tokens.total
    }
    return {
      day,
      tokens,
      costCny: roundCny(bucket?.costCny ?? 0),
      messages: bucket?.messages ?? 0,
      sessions: bucket?.sessions instanceof Set ? bucket.sessions.size : 0,
    }
  })

  const month = beijingMonthString(nowMs) ?? ''
  const monthBucket = raw.months.get(month)
  const monthSpentCny = roundCny(monthBucket?.costCny ?? 0)
  const monthTokens = monthBucket?.tokens ?? 0
  const monthlyBudgetCny = config.monthlyBudgetCny
  const rawUsedPct = monthlyBudgetCny > 0 ? (monthSpentCny / monthlyBudgetCny) * 100 : monthSpentCny > 0 ? Number.POSITIVE_INFINITY : 0
  const usedPct = round2(Math.min(100, Math.max(0, rawUsedPct)))
  const budget = {
    monthlyBudgetCny,
    month,
    monthSpentCny,
    monthTokens,
    remainingCny: roundCny(monthlyBudgetCny - monthSpentCny),
    usedPct,
  }

  const totals = raw.totals
  const models = [...raw.models]
    .map((entry) => ({ model: entry.model, tokens: entry.tokens, costCny: roundCny(entry.costCny), messages: entry.messages }))
    .sort((left, right) => right.tokens - left.tokens)

  return {
    generatedAt: nowMs,
    rangeDays,
    windowStart,
    totals: {
      sessions: totals.sessions,
      tokens: { ...totals.tokens },
      costCny: roundCny(totals.costCny),
      userMessages: totals.userMessages,
      toolCalls: totals.toolCalls,
      activeDays: totals.activeDays,
    },
    timeline,
    sessions: raw.sessions,
    models,
    budget,
    balance: readBalance(deps.dshHome),
    scan: {
      sessionFiles: raw.files,
      scannedAt: raw.scannedAt,
      durationMs: raw.durationMs,
      errors: raw.errors.slice(),
    },
    pricing: { source: PRICING_SOURCE, note: PRICING_NOTE },
  }
}

/** Whether a method is a read method accepted for GET routes. */
function isReadMethod(method) {
  return method === 'GET' || method === 'HEAD'
}

/** 405 response for a known route reached with the wrong method. */
function sendMethodNotAllowed(res) {
  sendError(res, 405, 'method-not-allowed', '该接口不支持此请求方法')
}

/**
 * Dispatch one HTTP request against the session-stats API. Exported so tests
 * can drive it directly; the plugin registers it on the webServer prefix.
 *
 * @param {import('node:http').IncomingMessage} req
 * @param {import('node:http').ServerResponse} res
 * @param {{
 *   scanner: ReturnType<typeof createSessionScanner>,
 *   cpu: ReturnType<typeof createCpuSampler>,
 *   dshHome: string,
 *   fence?: (req: unknown) => boolean,
 *   now?: () => number,
 * }} deps
 */
export async function handleRequest(req, res, deps) {
  try {
    let admitted = true
    if (typeof deps?.fence === 'function') {
      try {
        admitted = deps.fence(req) === true
      } catch {
        admitted = false
      }
    }
    if (!admitted) {
      sendError(res, 403, 'forbidden', '请求未通过连接鉴权')
      return
    }

    let url
    try {
      url = new URL(String(req?.url ?? '/'), 'http://dsh.local')
    } catch {
      sendError(res, 400, 'bad-request', '请求路径无效')
      return
    }
    const pathname = url.pathname.replace(/\/+$/, '') || '/'
    let subpath = null
    if (pathname === BASE_PATH) subpath = '/'
    else if (pathname.startsWith(`${BASE_PATH}/`)) subpath = pathname.slice(BASE_PATH.length)
    if (subpath === null) {
      sendError(res, 404, 'not-found', '未知接口')
      return
    }

    const method = String(req?.method ?? 'GET').toUpperCase()

    if (subpath === '/overview') {
      if (!isReadMethod(method)) {
        sendMethodNotAllowed(res)
        return
      }
      const config = readBudgetConfig(deps.dshHome)
      sendOk(
        res,
        buildOverview({
          scanner: deps.scanner,
          dshHome: deps.dshHome,
          days: url.searchParams.get('days'),
          now: deps.now,
          config,
        }),
      )
      return
    }

    if (subpath === '/cpu') {
      if (!isReadMethod(method)) {
        sendMethodNotAllowed(res)
        return
      }
      sendOk(res, deps.cpu.snapshot())
      return
    }

    if (subpath === '/config') {
      if (isReadMethod(method)) {
        sendOk(res, readBudgetConfig(deps.dshHome))
        return
      }
      if (method === 'POST') {
        let payload
        try {
          payload = await readJsonBody(req)
        } catch (error) {
          if (error instanceof HttpBodyError) {
            sendError(res, 400, 'bad-request', error.message)
            return
          }
          throw error
        }
        const requested = payload?.monthlyBudgetCny
        if (typeof requested !== 'number' || !Number.isFinite(requested)) {
          sendError(
            res,
            400,
            'bad-request',
            `monthlyBudgetCny 必须是 ${MIN_MONTHLY_BUDGET_CNY}–${MAX_MONTHLY_BUDGET_CNY} 之间的数字`,
          )
          return
        }
        const saved = writeBudgetConfig(deps.dshHome, requested)
        sendOk(res, saved)
        return
      }
      sendMethodNotAllowed(res)
      return
    }

    if (subpath === '/health') {
      if (!isReadMethod(method)) {
        sendMethodNotAllowed(res)
        return
      }
      const status = deps.scanner.status()
      sendOk(res, {
        sessionsScanned: status.sessionFiles,
        lastScanAt: status.lastScanAt,
        dshHome: deps.dshHome,
      })
      return
    }

    sendError(res, 404, 'not-found', '未知接口')
  } catch (error) {
    sendError(res, 500, 'internal', `会话统计服务内部错误：${messageOf(error)}`)
  }
}

/**
 * Plugin entry (cordis `apply`).
 *
 * Route registration and the CPU sampler both live inside `ctx.effect(...)` so
 * they are disposed with the plugin fiber (the sampler interval must never
 * outlive an unmounted plugin).
 *
 * @param {object} ctx cordis plugin context with `webServer` + `connection`
 */
export function apply(ctx) {
  const dshHome = resolveDshHome()
  const scanner = createSessionScanner({ dshHome })
  const cpu = createCpuSampler()
  // Native admission is the single source of truth: the connection service
  // knows deployment trust and browser authentication. Anything but
  // `undefined` (or a throw) is a rejection.
  const fence = (req) => {
    try {
      return ctx.connection.requestRejection(req) === undefined
    } catch {
      return false
    }
  }
  const deps = {
    dshHome,
    scanner,
    cpu,
    fence,
    now: () => Date.now(),
  }
  ctx.effect(
    () =>
      ctx.webServer.register({
        kind: 'prefix',
        path: BASE_PATH,
        handler: (req, res) => handleRequest(req, res, deps),
      }),
    'dsh-session-stats: http routes',
  )
  ctx.effect(() => {
    cpu.start()
    return () => cpu.stop()
  }, 'dsh-session-stats: cpu sampler')
}
