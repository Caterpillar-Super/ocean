/**
 * Host-half tests for dsh-session-stats (node:test, no dependencies).
 *
 * Covers:
 *  - pricing: DeepSeek CNY table, peak/idle rule (weekday peak windows,
 *    weekends, statutory holidays), per-message cost math, rounding
 *  - Beijing calendar helpers and the `days` window clamp
 *  - scanner: discovery, zstd + plain JSONL reading, corrupt-file tolerance,
 *    token/cost/message/turn/tool-call aggregation, per-day and per-month
 *    buckets, titles, workspace mapping + dir-name fallback, TTL cache and
 *    early invalidation on file changes
 *  - config: default, atomic persistence, clamping, corrupt-file tolerance
 *  - balance: ledger read, missing/corrupt tolerance
 *  - CPU sampler: /proc parsing, delta percentages, ring buffer, os fallback
 *  - HTTP route dispatch with a mocked ctx/req/res: envelopes, day clamp,
 *    config POST validation/clamping, fence 403, 404/405, health
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'

import {
  DEFAULT_MODEL_PRICING,
  HOLIDAY_VALLEY,
  MODEL_PRICING,
  PRICING_NOTE,
  PRICING_SOURCE,
  PRO_MODEL_PRICING,
  clampNumber,
  estimateCostCny,
  isPeakTime,
  peakRateIndex,
  percentOf,
  priceTableFor,
  round2,
  roundCny,
  roundTo,
} from '../lib/host/pricing.js'
import {
  DAY_MS,
  beijingDayStartMs,
  beijingDayString,
  beijingMonthString,
  beijingParts,
  clampDays,
  isValidDayString,
  listDayStrings,
  shiftDayString,
} from '../lib/host/time.js'
import {
  BALANCE_SOURCE,
  CONFIG_FILE_NAME,
  DEFAULT_MONTHLY_BUDGET_CNY,
  configPath,
  normalizeMonthlyBudget,
  readBalance,
  readBudgetConfig,
  writeBudgetConfig,
} from '../lib/host/config.js'
import {
  createCpuSampler,
  cpuPercentages,
  cpuTimesFromOs,
  parseMeminfo,
  parseProcStat,
} from '../lib/host/cpu.js'
import {
  createSessionScanner,
  decodeWorkspaceDir,
  discoverSessionFiles,
  parseSessionLog,
  resolveDshHome,
  scanOnce,
  workspaceLabelFor,
  zstdAvailable,
} from '../lib/host/scan.js'
import { BASE_PATH, apply, buildOverview, handleRequest } from '../lib/index.js'

const HAS_ZSTD_DECOMPRESS = zstdAvailable()
const HAS_ZSTD_COMPRESS = typeof zlib.zstdCompressSync === 'function'

// ---------------------------------------------------------------------------
// Fixture helpers
// ---------------------------------------------------------------------------

/** Create an isolated DSH home directory under a temp dir. */
function makeDshHome() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-session-stats-test-'))
  const dshHome = path.join(root, '.dsh')
  fs.mkdirSync(dshHome, { recursive: true })
  return {
    root,
    dshHome,
    cleanup() {
      try {
        fs.rmSync(root, { recursive: true, force: true })
      } catch {
        // best effort
      }
    },
  }
}

/** JSONL text from event objects. */
function jsonl(events) {
  return events.map((event) => JSON.stringify(event)).join('\n') + '\n'
}

/** One assistant/message event carrying a usage block. */
function assistantEvent({ at, model = 'deepseek-flash', usage }) {
  return {
    type: 'assistant/message',
    time: at,
    data: {
      usage: {
        inputTokens: 0,
        outputTokens: 0,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        totalTokens: 0,
        ...usage,
      },
      message: { role: 'assistant', source: { kind: 'model', model } },
    },
  }
}

/**
 * Write a session log under `<dshHome>/sessions/<workspaceDir>/<sessionDir>/`.
 * @returns {string} absolute file path
 */
function writeSessionLog(dshHome, workspaceDir, sessionDir, events, options = {}) {
  const dir = path.join(dshHome, 'sessions', workspaceDir, sessionDir)
  fs.mkdirSync(dir, { recursive: true })
  const text = typeof events === 'string' ? events : jsonl(events)
  const compress = options.compress ?? true
  if (options.rawBytes !== undefined) {
    const file = path.join(dir, options.fileName ?? 'session.v4.jsonl.zstd')
    fs.writeFileSync(file, options.rawBytes)
    return file
  }
  if (compress && HAS_ZSTD_COMPRESS) {
    const file = path.join(dir, 'session.v4.jsonl.zstd')
    fs.writeFileSync(file, zlib.zstdCompressSync(Buffer.from(text, 'utf8')))
    return file
  }
  const file = path.join(dir, options.fileName ?? 'session.v4.jsonl')
  fs.writeFileSync(file, text, 'utf8')
  return file
}

/** Write the workspace storage mapping. */
function writeWorkspaceStore(dshHome, workspaces) {
  fs.mkdirSync(path.join(dshHome, 'storages'), { recursive: true })
  const tables = { workspaces: {} }
  for (const [id, workspace] of Object.entries(workspaces)) {
    tables.workspaces[id] = workspace
  }
  fs.writeFileSync(path.join(dshHome, 'storages', 'workspace.json'), JSON.stringify({ unit: { name: 'workspace', version: 2 }, tables }, null, 2))
}

/** Write the optional whale-widget usage ledger. */
function writeUsageLedger(dshHome, payload) {
  fs.writeFileSync(path.join(dshHome, '.dshw-usage.json'), typeof payload === 'string' ? payload : JSON.stringify(payload))
}

/**
 * Build the standard multi-session fixture:
 *  - `session-a` (zstd): 2 assistant msgs (flash), 2 turns, 2 user msgs, 1 tool
 *    call, latest title wins, mapped workspace via workspace.json
 *  - `session-b` (zstd): pro model, header without cwd → decoded dir fallback
 *  - `session-corrupt` (zstd magic + garbage): recorded as an error, skipped
 *  - `session-plain` (plain `.jsonl`): feature-detected uncompressed log
 *
 * All activity is dated "today" (Beijing) so window/month assertions are
 * stable regardless of when the test suite runs.
 */
function makeStandardFixture() {
  const fixture = makeDshHome()
  const { dshHome } = fixture
  const today = beijingDayString(Date.now())
  const dayStart = beijingDayStartMs(today)
  // 10:00 and 13:00 Beijing (peak/idle on weekdays, both inside "today").
  const atPeakish = dayStart + 10 * 60 * 60 * 1000
  const atOther = dayStart + 13 * 60 * 60 * 1000

  const sessionA = [
    { type: 'session', id: 'session-a', createdAt: dayStart + 8 * 60 * 60 * 1000, cwd: '/home/test/project' },
    { type: 'session/title', time: atPeakish, data: { title: '旧标题' } },
    { type: 'session/title', time: atPeakish + 1, data: { title: '新标题' } },
    { type: 'user/message', time: atPeakish + 2, data: { role: 'user', content: [{ type: 'text', text: 'hi' }] } },
    { type: 'turn/start', time: atPeakish + 3, data: { turn: 1 } },
    assistantEvent({
      at: atPeakish + 4,
      usage: { inputTokens: 1000, cacheReadTokens: 2000, cacheWriteTokens: 100, outputTokens: 500, totalTokens: 3600 },
    }),
    { type: 'tool/call', time: atPeakish + 5, data: { name: 'read' } },
    { type: 'user/message', time: atOther + 1, data: { role: 'user', content: [{ type: 'text', text: 'more' }] } },
    { type: 'turn/start', time: atOther + 2, data: { turn: 2 } },
    assistantEvent({
      at: atOther + 3,
      usage: { inputTokens: 4000, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 1000, totalTokens: 5000 },
    }),
    { type: 'turn/end', time: atOther + 4, data: { turn: 2 } },
  ]

  const sessionB = [
    { type: 'session', id: 'session-b', createdAt: dayStart + 9 * 60 * 60 * 1000 },
    { type: 'user/message', time: atOther + 10, data: { role: 'user', content: [] } },
    { type: 'turn/start', time: atOther + 11, data: { turn: 1 } },
    assistantEvent({
      at: atOther + 12,
      model: 'deepseek-v4-pro',
      usage: { inputTokens: 100, cacheReadTokens: 50, cacheWriteTokens: 0, outputTokens: 20, totalTokens: 170 },
    }),
  ]

  writeSessionLog(dshHome, '--home-test-project--', 'session-a', sessionA)
  writeSessionLog(dshHome, '--var-tmp-fallback--', 'session-b', sessionB)
  writeSessionLog(dshHome, '--home-corrupt--', 'session-corrupt', '', {
    rawBytes: Buffer.from([0x28, 0xb5, 0x2f, 0xfd, 0x00, 0x01, 0xff, 0xde, 0xad, 0xbe, 0xef]),
  })
  writeSessionLog(
    dshHome,
    '--home-plain--',
    'session-plain',
    jsonl([
      { type: 'session', id: 'session-plain', createdAt: dayStart + 11 * 60 * 60 * 1000, cwd: '/home/plain' },
      { type: 'user/message', time: atOther + 20, data: { role: 'user', content: [] } },
    ]),
    { compress: false, fileName: 'session.v4.jsonl' },
  )

  writeWorkspaceStore(dshHome, {
    'workspace-uuid-1': {
      path: '/home/test/project',
      title: 'test-project',
      sessionIds: ['session-a'],
    },
  })
  writeUsageLedger(dshHome, { date: today, lastBalance: 8.49, todayUsage: 2.09, history: {} })

  const costA = estimateCostCny({
    model: 'deepseek-flash',
    at: atPeakish + 4,
    usage: { inputTokens: 1000, cacheReadTokens: 2000, outputTokens: 500 },
  }) + estimateCostCny({
    model: 'deepseek-flash',
    at: atOther + 3,
    usage: { inputTokens: 4000, cacheReadTokens: 0, outputTokens: 1000 },
  })
  const costB = estimateCostCny({
    model: 'deepseek-v4-pro',
    at: atOther + 12,
    usage: { inputTokens: 100, cacheReadTokens: 50, outputTokens: 20 },
  })

  return {
    ...fixture,
    today,
    dayStart,
    atPeakish,
    atOther,
    costA,
    costB,
  }
}

/** Mock response that captures status/headers/body. */
function makeResponse() {
  const captured = { status: 0, headers: null, body: '', ended: false }
  return {
    captured,
    writeHead(status, headers) {
      captured.status = status
      captured.headers = headers
    },
    end(chunk) {
      if (chunk !== undefined) captured.body += String(chunk)
      captured.ended = true
    },
  }
}

/** Mock request; `body` (string or object) becomes a streamed request body. */
function makeRequest(options = {}) {
  const req = {
    method: options.method ?? 'GET',
    url: options.url ?? '/',
    headers: options.headers ?? {},
    socket: { remoteAddress: '127.0.0.1' },
  }
  if (options.body !== undefined) {
    const buffer = Buffer.from(typeof options.body === 'string' ? options.body : JSON.stringify(options.body))
    const middle = Math.ceil(buffer.length / 2)
    req[Symbol.asyncIterator] = async function* iterator() {
      if (middle > 0) yield buffer.subarray(0, middle)
      if (buffer.length > middle) yield buffer.subarray(middle)
    }
  }
  return req
}

/**
 * Mock cordis context: records the registered webServer route, runs effects
 * immediately (returning their disposer) and drives the connection fence.
 */
function makeMockContext(options = {}) {
  const routes = []
  const disposers = []
  const ctx = {
    connection: {
      requestRejection() {
        if (typeof options.reject === 'function') return options.reject()
        return options.reject
      },
    },
    webServer: {
      register(route) {
        routes.push(route)
        return () => {}
      },
    },
    effect(callback) {
      const disposer = callback()
      if (typeof disposer === 'function') disposers.push(disposer)
      return disposer
    },
  }
  return {
    ctx,
    routes,
    dispose() {
      for (const disposer of disposers) {
        try {
          disposer()
        } catch {
          // best effort
        }
      }
    },
  }
}

/** Run one request through a registered route handler. */
async function dispatch(routes, options = {}, deps = undefined) {
  const response = makeResponse()
  const request = makeRequest(options)
  if (deps !== undefined) {
    await handleRequest(request, response, deps)
  } else {
    await routes[0].handler(request, response)
  }
  const parsed = response.captured.body === '' ? null : JSON.parse(response.captured.body)
  return { status: response.captured.status, headers: response.captured.headers, body: parsed }
}

/** Run a route request with DSH_HOME pointing at a fixture. */
async function withAppliedPlugin(dshHome, fn, options = {}) {
  const previousHome = process.env.DSH_HOME
  process.env.DSH_HOME = dshHome
  const mock = makeMockContext(options)
  try {
    apply(mock.ctx)
    return await fn(mock)
  } finally {
    mock.dispose()
    if (previousHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previousHome
  }
}

// ---------------------------------------------------------------------------
// Pricing
// ---------------------------------------------------------------------------

test('pricing: DeepSeek CNY table matches the whale-widget constants', () => {
  assert.deepEqual(MODEL_PRICING['deepseek-flash'], { cacheRead: [0.02, 0.04], input: [1, 2], output: [4, 8] })
  assert.deepEqual(MODEL_PRICING['deepseek-v4-pro'], { cacheRead: [0.15, 0.3], input: [4.5, 9], output: [13.5, 27] })
  assert.deepEqual(priceTableFor('deepseek-flash'), DEFAULT_MODEL_PRICING)
  assert.deepEqual(priceTableFor('DEEPSEEK-V4-PRO'), PRO_MODEL_PRICING)
  assert.deepEqual(priceTableFor('deepseek-v4-pro-0711'), PRO_MODEL_PRICING)
  assert.deepEqual(priceTableFor('some-pro-model'), PRO_MODEL_PRICING)
  assert.deepEqual(priceTableFor('unknown-model'), DEFAULT_MODEL_PRICING)
  assert.deepEqual(priceTableFor(undefined), DEFAULT_MODEL_PRICING)
  assert.match(PRICING_SOURCE, /DeepSeek/)
  assert.match(PRICING_NOTE, /估算/)
})

test('pricing: peak windows are Beijing Mon-Fri 09-12 and 14-18, valley otherwise', () => {
  // 2026-11-04 is a Wednesday.
  assert.equal(isPeakTime(Date.UTC(2026, 10, 4, 2, 0, 0)), true) // 10:00 Beijing
  assert.equal(isPeakTime(Date.UTC(2026, 10, 4, 3, 59, 0)), true) // 11:59 Beijing
  assert.equal(isPeakTime(Date.UTC(2026, 10, 4, 4, 0, 0)), false) // 12:00 Beijing (lunch)
  assert.equal(isPeakTime(Date.UTC(2026, 10, 4, 5, 30, 0)), false) // 13:30 Beijing
  assert.equal(isPeakTime(Date.UTC(2026, 10, 4, 6, 0, 0)), true) // 14:00 Beijing
  assert.equal(isPeakTime(Date.UTC(2026, 10, 4, 9, 59, 0)), true) // 17:59 Beijing
  assert.equal(isPeakTime(Date.UTC(2026, 10, 4, 10, 0, 0)), false) // 18:00 Beijing
  // Weekend (2026-11-07 Sat / 2026-11-08 Sun): whole day valley.
  assert.equal(isPeakTime(Date.UTC(2026, 10, 7, 2, 0, 0)), false)
  assert.equal(isPeakTime(Date.UTC(2026, 10, 8, 6, 30, 0)), false)
  // National Day holiday (2026-10-01 Thursday): whole day valley.
  assert.equal(HOLIDAY_VALLEY['2026-10-01'], 1)
  assert.equal(isPeakTime(Date.UTC(2026, 9, 1, 2, 0, 0)), false)
  // Invalid timestamps are valley.
  assert.equal(isPeakTime(Number.NaN), false)
  assert.equal(isPeakTime(undefined), false)
  assert.equal(peakRateIndex(Date.UTC(2026, 10, 4, 2, 0, 0)), 1)
  assert.equal(peakRateIndex(Date.UTC(2026, 10, 4, 5, 0, 0)), 0)
})

test('pricing: per-message cost uses the message timestamp and model rates', () => {
  const peakAt = Date.UTC(2026, 10, 4, 2, 0, 0)
  const idleAt = Date.UTC(2026, 10, 4, 5, 0, 0)
  const million = { inputTokens: 1e6, cacheReadTokens: 1e6, outputTokens: 1e6 }
  // Flash peak: 1 + 0.04 + 8 = 9.04; idle: 1 + 0.02 + 4 = 5.02 (input/miss 2 vs 1)
  assert.equal(roundTo(estimateCostCny({ model: 'deepseek-flash', usage: million, at: peakAt }), 6), 10.04)
  assert.equal(roundTo(estimateCostCny({ model: 'deepseek-flash', usage: million, at: idleAt }), 6), 5.02)
  // Pro peak: 9 + 0.3 + 27 = 36.3
  assert.equal(roundTo(estimateCostCny({ model: 'deepseek-v4-pro', usage: million, at: peakAt }), 6), 36.3)
  // cacheWriteTokens is not billed.
  assert.equal(
    estimateCostCny({ model: 'deepseek-flash', usage: { inputTokens: 1e6, cacheWriteTokens: 1e6 }, at: peakAt }),
    2,
  )
  // Unknown model falls back to Flash; missing usage → 0; non finite → 0.
  assert.equal(estimateCostCny({ model: 'mystery', usage: { inputTokens: 1e6 }, at: peakAt }), 2)
  assert.equal(estimateCostCny({ model: 'deepseek-flash' }), 0)
  assert.equal(estimateCostCny({ model: 'deepseek-flash', usage: { inputTokens: Number.NaN, outputTokens: -5 } }), 0)
})

test('pricing: rounding helpers are stable', () => {
  assert.equal(round2(123.456), 123.46)
  assert.equal(round2(-0.001), 0)
  assert.equal(roundCny(0.123456789), 0.123457)
  assert.equal(roundTo(Number.NaN, 6), 0)
  assert.equal(clampNumber(500, 0, 100), 100)
  assert.equal(clampNumber(Number.NaN, 3, 9), 3)
  assert.equal(percentOf(25, 200), 12.5)
  assert.equal(percentOf(1, 0), 0)
  assert.equal(percentOf(Number.NaN, 10), 0)
})

// ---------------------------------------------------------------------------
// Beijing time helpers
// ---------------------------------------------------------------------------

test('time: Beijing calendar helpers cross the UTC+8 boundary correctly', () => {
  assert.deepEqual(beijingParts(Date.UTC(2026, 10, 4, 16, 30, 0)), {
    year: 2026,
    month: 11,
    day: 5,
    hour: 0,
    minute: 30,
    second: 0,
    dow: 4,
  })
  assert.equal(beijingDayString(Date.UTC(2026, 10, 4, 15, 59, 0)), '2026-11-04')
  assert.equal(beijingDayString(Date.UTC(2026, 10, 4, 16, 0, 0)), '2026-11-05')
  assert.equal(beijingMonthString(Date.UTC(2026, 10, 30, 16, 0, 0)), '2026-12')
  assert.equal(beijingDayStartMs('2026-11-04'), Date.UTC(2026, 10, 3, 16, 0, 0))
  assert.equal(shiftDayString('2026-11-01', -1), '2026-10-31')
  assert.equal(shiftDayString('2026-12-31', 1), '2027-01-01')
  assert.equal(isValidDayString('2026-02-30'), false)
  assert.equal(isValidDayString('not-a-day'), false)
  assert.equal(beijingDayStartMs('bad'), null)
})

test('time: day windows are continuous, inclusive and clamped', () => {
  const days = listDayStrings('2026-11-04', '2026-11-10')
  assert.deepEqual(days, ['2026-11-04', '2026-11-05', '2026-11-06', '2026-11-07', '2026-11-08', '2026-11-09', '2026-11-10'])
  assert.deepEqual(listDayStrings('2026-11-10', '2026-11-04'), [])
  assert.equal(listDayStrings('2026-11-04', '2026-11-10', 3).length, 3)
  assert.equal(DAY_MS, 86400000)
  assert.equal(clampDays(undefined), 30)
  assert.equal(clampDays(null), 30)
  assert.equal(clampDays('abc'), 30)
  assert.equal(clampDays(0), 1)
  assert.equal(clampDays('-7'), 1)
  assert.equal(clampDays(1000), 90)
  assert.equal(clampDays('7'), 7)
  assert.equal(clampDays('7.9'), 7)
})

// ---------------------------------------------------------------------------
// Config + balance
// ---------------------------------------------------------------------------

test('config: default budget when no config file exists', () => {
  const fixture = makeDshHome()
  try {
    assert.deepEqual(readBudgetConfig(fixture.dshHome), { monthlyBudgetCny: DEFAULT_MONTHLY_BUDGET_CNY, currency: 'CNY' })
  } finally {
    fixture.cleanup()
  }
})

test('config: persisted budget is clamped, rounded and read back', () => {
  const fixture = makeDshHome()
  try {
    assert.deepEqual(writeBudgetConfig(fixture.dshHome, 123.456), { monthlyBudgetCny: 123.46, currency: 'CNY' })
    const file = configPath(fixture.dshHome)
    assert.ok(fs.existsSync(file))
    assert.ok(file.endsWith(path.join('session-stats', CONFIG_FILE_NAME)))
    assert.deepEqual(readBudgetConfig(fixture.dshHome), { monthlyBudgetCny: 123.46, currency: 'CNY' })
    // Clamp both ends.
    assert.equal(writeBudgetConfig(fixture.dshHome, -5).monthlyBudgetCny, 0)
    assert.equal(writeBudgetConfig(fixture.dshHome, 1e9).monthlyBudgetCny, 100000)
    assert.equal(normalizeMonthlyBudget(50.005), 50.01)
    // Corrupt config file falls back to the default instead of throwing.
    fs.writeFileSync(file, '{ not json', 'utf8')
    assert.equal(readBudgetConfig(fixture.dshHome).monthlyBudgetCny, DEFAULT_MONTHLY_BUDGET_CNY)
    // A hand-edited numeric string is tolerated (and clamped/rounded).
    fs.writeFileSync(file, JSON.stringify({ monthlyBudgetCny: '12.345' }), 'utf8')
    assert.equal(readBudgetConfig(fixture.dshHome).monthlyBudgetCny, 12.35)
  } finally {
    fixture.cleanup()
  }
})

test('balance: whale-widget ledger read, tolerant of missing/corrupt files', () => {
  const fixture = makeDshHome()
  try {
    assert.equal(readBalance(fixture.dshHome), null)
    writeUsageLedger(fixture.dshHome, { date: '2026-11-10', lastBalance: 8.486, todayUsage: 2.09, history: {} })
    assert.deepEqual(readBalance(fixture.dshHome), {
      cny: 8.49,
      updatedAt: beijingDayStartMs('2026-11-10'),
      source: BALANCE_SOURCE,
    })
    fs.writeFileSync(path.join(fixture.dshHome, '.dshw-usage.json'), '{broken')
    assert.equal(readBalance(fixture.dshHome), null)
    writeUsageLedger(fixture.dshHome, { date: '2026-11-10', lastBalance: '7.5' })
    assert.equal(readBalance(fixture.dshHome).cny, 7.5)
    fs.writeFileSync(path.join(fixture.dshHome, '.dshw-usage.json'), JSON.stringify({ date: '2026-11-10' }))
    assert.equal(readBalance(fixture.dshHome), null)
  } finally {
    fixture.cleanup()
  }
})

// ---------------------------------------------------------------------------
// Scanner
// ---------------------------------------------------------------------------

test('scan: workspace dir decode + label heuristics', () => {
  assert.equal(decodeWorkspaceDir('--home-tzh315-project--'), '/home/tzh315/project')
  assert.equal(decodeWorkspaceDir('--home--'), '/home')
  assert.equal(decodeWorkspaceDir('plain'), '/plain')
  assert.equal(workspaceLabelFor('/home/tzh315/.dsh/state/superagent'), 'state/superagent')
  assert.equal(workspaceLabelFor('/home'), 'home')
  assert.equal(workspaceLabelFor(''), '未知工作区')
  assert.equal(workspaceLabelFor('C:\\Users\\test\\project'), 'test/project')
})

test('scan: real fixture aggregates tokens, cost, messages, titles and workspaces', () => {
  const fixture = makeStandardFixture()
  try {
    const raw = scanOnce({ dshHome: fixture.dshHome })
    assert.equal(raw.files, 4, 'all discovered log files are reported')
    assert.equal(raw.sessions.length, 3, 'valid sessions only')
    assert.equal(raw.errors.length, 1)
    assert.match(raw.errors[0], /session-corrupt|zstd/i)

    const totals = raw.totals
    assert.equal(totals.sessions, 3)
    assert.deepEqual(totals.tokens, { input: 5100, cacheRead: 2050, cacheWrite: 100, output: 1520, total: 8670 })
    assert.equal(totals.userMessages, 4)
    assert.equal(totals.toolCalls, 1)
    assert.equal(totals.activeDays, 1)
    assert.equal(totals.costCny, roundCny(fixture.costA + fixture.costB))

    const sessionA = raw.sessions.find((session) => session.id === 'session-a')
    assert.ok(sessionA)
    assert.equal(sessionA.title, '新标题', 'latest session/title wins')
    assert.equal(sessionA.workspace, '/home/test/project', 'workspace.json join wins')
    assert.equal(sessionA.workspaceLabel, 'test/project')
    assert.equal(sessionA.turns, 2)
    assert.equal(sessionA.userMessages, 2)
    assert.equal(sessionA.assistantMessages, 2)
    assert.equal(sessionA.toolCalls, 1)
    assert.deepEqual(sessionA.tokens, { input: 5000, cacheRead: 2000, cacheWrite: 100, output: 1500, total: 8500 })
    assert.equal(sessionA.costCny, roundCny(fixture.costA))
    assert.deepEqual(sessionA.models, ['deepseek-flash'])
    assert.equal(sessionA.daily.length, 1)
    assert.equal(sessionA.daily[0].day, fixture.today)
    assert.equal(sessionA.daily[0].tokens, 8500)
    assert.equal(sessionA.daily[0].messages, 2)
    assert.equal(sessionA.firstActivityAt, fixture.dayStart + 8 * 60 * 60 * 1000)
    assert.equal(sessionA.directory, path.join(fixture.dshHome, 'sessions', '--home-test-project--', 'session-a'))

    const sessionB = raw.sessions.find((session) => session.id === 'session-b')
    assert.ok(sessionB)
    assert.equal(sessionB.title, '')
    assert.equal(sessionB.workspace, '/var/tmp/fallback', 'dir-name decode fallback')
    assert.equal(sessionB.workspaceLabel, 'tmp/fallback')
    assert.deepEqual(sessionB.models, ['deepseek-v4-pro'])
    assert.equal(sessionB.costCny, roundCny(fixture.costB))
    assert.equal(sessionB.tokens.total, 170)

    const sessionPlain = raw.sessions.find((session) => session.id === 'session-plain')
    assert.ok(sessionPlain)
    assert.equal(sessionPlain.workspace, '/home/plain')
    assert.equal(sessionPlain.tokens.total, 0)

    // Sorted by last activity desc.
    const lastTimes = raw.sessions.map((session) => session.lastActivityAt ?? 0)
    assert.deepEqual(lastTimes, [...lastTimes].sort((left, right) => right - left))

    // Timeline day bucket (today) and monthly bucket.
    const todayBucket = raw.days.get(fixture.today)
    assert.ok(todayBucket)
    assert.deepEqual(todayBucket.tokens, { input: 5100, cacheRead: 2050, output: 1520, total: 8670 })
    assert.equal(todayBucket.messages, 3)
    assert.equal(todayBucket.sessions.size, 3)
    assert.equal(todayBucket.costCny, roundCny(fixture.costA + fixture.costB))
    const monthBucket = raw.months.get(beijingMonthString(Date.now()))
    assert.ok(monthBucket)
    assert.equal(monthBucket.tokens, 8670)
    assert.equal(monthBucket.messages, 3)
    assert.equal(monthBucket.costCny, roundCny(fixture.costA + fixture.costB))

    const flashModel = raw.models.find((entry) => entry.model === 'deepseek-flash')
    const proModel = raw.models.find((entry) => entry.model === 'deepseek-v4-pro')
    assert.ok(flashModel)
    assert.ok(proModel)
    assert.equal(flashModel.tokens, 8500)
    assert.equal(proModel.tokens, 170)
    assert.equal(flashModel.messages, 2)
  } finally {
    fixture.cleanup()
  }
})

test('scan: parseSessionLog handles partial lines and repeated titles', () => {
  const text =
    jsonl([
      { type: 'session', id: 'session-x', createdAt: 1000, cwd: '/home/x' },
      { type: 'session/title', data: { title: 'first' } },
      { type: 'assistant/message', time: 2000, data: { usage: { inputTokens: 10, outputTokens: 5 }, message: { source: { model: 'deepseek-flash' } } } },
      { type: 'session/title', data: { title: 'second' } },
    ]) + '{"type":"assistant/message","data":{broken'
  const parsed = parseSessionLog(text, { sessionDir: 'session-x', workspaceDir: '--home-x--', dirPath: '/x' })
  assert.equal(parsed.id, 'session-x')
  assert.equal(parsed.title, 'second')
  assert.equal(parsed.assistantMessages, 1)
  assert.deepEqual(parsed.tokens, { input: 10, cacheRead: 0, cacheWrite: 0, output: 5, total: 15 })
  // Session creation counts as the first activity; the invalid trailing line
  // is ignored rather than failing the whole session.
  assert.equal(parsed.firstActivityAt, 1000)
  assert.equal(parsed.lastActivityAt, 2000)
})

test('scan: missing sessions directory yields an empty, non-error scan', () => {
  const fixture = makeDshHome()
  try {
    const discovery = discoverSessionFiles(fixture.dshHome)
    assert.equal(discovery.missing, true)
    assert.deepEqual(discovery.files, [])
    const raw = scanOnce({ dshHome: fixture.dshHome })
    assert.equal(raw.files, 0)
    assert.equal(raw.sessions.length, 0)
    assert.deepEqual(raw.errors, [])
    assert.equal(raw.totals.sessions, 0)
    assert.equal(raw.totals.tokens.total, 0)
    assert.equal(raw.totals.costCny, 0)
  } finally {
    fixture.cleanup()
  }
})

test('scan: 15s TTL cache reuses results and invalidates on file changes', () => {
  const fixture = makeStandardFixture()
  try {
    const scanner = createSessionScanner({ dshHome: fixture.dshHome, cacheTtlMs: 15000 })
    const first = scanner.scan()
    const second = scanner.scan()
    assert.equal(second, first, 'cache hit returns the same result object')

    // Append one assistant message: size/mtime signature changes → early rescan.
    const logEntry = discoverSessionFiles(fixture.dshHome).files.find((entry) => entry.sessionDir === 'session-a')
    assert.ok(logEntry)
    const file = logEntry.file
    const extra = assistantEvent({
      at: fixture.atOther + 100,
      usage: { inputTokens: 700, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 300 },
    })
    const original = HAS_ZSTD_COMPRESS ? zlib.zstdDecompressSync(fs.readFileSync(file)).toString('utf8') : fs.readFileSync(file, 'utf8')
    if (HAS_ZSTD_COMPRESS) {
      fs.writeFileSync(file, zlib.zstdCompressSync(Buffer.from(`${original}${JSON.stringify(extra)}\n`, 'utf8')))
    } else {
      fs.writeFileSync(file, `${original}${JSON.stringify(extra)}\n`, 'utf8')
    }
    const third = scanner.scan()
    assert.notEqual(third, first)
    assert.equal(third.sessions.find((session) => session.id === 'session-a').tokens.total, 9500)
    assert.ok(third.scannedAt >= first.scannedAt)
  } finally {
    fixture.cleanup()
  }
})

test('scan: TTL expiry forces a rescan even when files are unchanged', () => {
  const fixture = makeStandardFixture()
  try {
    let fakeNow = 1_000_000
    const scanner = createSessionScanner({ dshHome: fixture.dshHome, cacheTtlMs: 100, now: () => fakeNow })
    const first = scanner.scan()
    assert.equal(first.scannedAt, 1_000_000)
    fakeNow += 50
    assert.equal(scanner.scan(), first, 'inside TTL → cached')
    fakeNow += 100
    const rescanned = scanner.scan()
    assert.notEqual(rescanned, first, 'TTL expired → rescan')
    assert.equal(rescanned.scannedAt, 1_000_150)
    assert.equal(scanner.status().sessionFiles, 4)
  } finally {
    fixture.cleanup()
  }
})

// ---------------------------------------------------------------------------
// CPU sampler
// ---------------------------------------------------------------------------

const PROC_STAT_BASE = [
  'cpu  100 0 50 850 0 0 0 0 0 0',
  'cpu0 50 0 25 425 0 0 0 0 0 0',
  'cpu1 50 0 25 425 0 0 0 0 0 0',
  '',
].join('\n')

const PROC_STAT_NEXT = [
  'cpu  200 0 100 1700 0 0 0 0 0 0',
  'cpu0 100 0 50 850 0 0 0 0 0 0',
  'cpu1 100 0 50 850 0 0 0 0 0 0',
  '',
].join('\n')

const PROC_MEMINFO = ['MemTotal:        1000 kB', 'MemFree:          300 kB', 'MemAvailable:     400 kB', ''].join('\n')

test('cpu: /proc/stat and /proc/meminfo parsers', () => {
  const parsed = parseProcStat(PROC_STAT_BASE)
  assert.equal(parsed.total, 1000)
  assert.equal(parsed.idle, 850)
  assert.equal(parsed.user, 100)
  assert.equal(parsed.system, 50)
  assert.equal(parsed.cores.length, 2)
  assert.deepEqual(parsed.cores[1], { total: 500, idle: 425, user: 50, system: 25 })
  assert.deepEqual(parseProcStat(''), { total: 0, idle: 0, user: 0, system: 0, cores: [] })
  const memory = parseMeminfo(PROC_MEMINFO)
  assert.equal(memory.totalBytes, 1000 * 1024)
  assert.equal(memory.availableBytes, 400 * 1024)
  assert.deepEqual(parseMeminfo('garbage'), { totalBytes: 0, availableBytes: 0 })
})

test('cpu: delta percentages and 60-entry ring buffer with fixture proc files', () => {
  const fixtures = new Map([
    ['/proc/stat', PROC_STAT_BASE],
    ['/proc/meminfo', PROC_MEMINFO],
  ])
  let fakeNow = 5_000_000
  const sampler = createCpuSampler({
    intervalMs: 2000,
    historyLimit: 60,
    readFile: (file) => {
      if (!fixtures.has(file)) throw new Error(`ENOENT: ${file}`)
      return fixtures.get(file)
    },
    now: () => fakeNow,
  })
  try {
    const primed = sampler.sample()
    assert.equal(primed.cpu.usagePct, 0, 'first sample has no delta yet')
    assert.equal(primed.history.length, 1)

    fakeNow += 2000
    fixtures.set('/proc/stat', PROC_STAT_NEXT)
    const snapshot = sampler.sample()
    assert.equal(snapshot.cpu.usagePct, 15)
    assert.equal(snapshot.cpu.userPct, 10)
    assert.equal(snapshot.cpu.systemPct, 5)
    assert.equal(snapshot.cpu.idlePct, 85)
    assert.deepEqual(snapshot.cpu.perCore, [15, 15])
    assert.equal(snapshot.memory.totalBytes, 1024000)
    assert.equal(snapshot.memory.usedBytes, 614400)
    assert.equal(snapshot.memory.freeBytes, 409600)
    assert.equal(snapshot.memory.usedPct, 60)
    assert.equal(snapshot.history.length, 2)
    assert.deepEqual(snapshot.history.map((entry) => entry.t), [5_000_000, 5_002_000])
    assert.equal(snapshot.intervalMs, 2000)
    assert.ok(Number.isFinite(snapshot.process.cpuPct))
    assert.ok(snapshot.process.rssBytes > 0)
    assert.equal(snapshot.host.cpus, os.cpus().length)

    // Ring buffer caps at 60, oldest→newest order preserved.
    for (let index = 0; index < 80; index += 1) {
      fakeNow += 2000
      sampler.sample()
    }
    assert.equal(sampler.getHistory().length, 60)
    assert.equal(sampler.snapshot().history.length, 60)
    assert.equal(sampler.getHistory()[59].t, fakeNow)
  } finally {
    sampler.stop()
  }
})

test('cpu: graceful degradation when /proc is unreadable', () => {
  const sampler = createCpuSampler({
    intervalMs: 100,
    readFile: () => {
      throw new Error('ENOENT: no /proc here')
    },
  })
  try {
    sampler.start()
    assert.equal(sampler.isRunning(), true)
    const snapshot = sampler.sample()
    assert.ok(snapshot.cpu.usagePct >= 0 && snapshot.cpu.usagePct <= 100)
    assert.ok(snapshot.cpu.userPct >= 0 && snapshot.cpu.userPct <= 100)
    assert.ok(snapshot.cpu.idlePct >= 0 && snapshot.cpu.idlePct <= 100)
    assert.equal(snapshot.cpu.perCore.length, os.cpus().length)
    assert.ok(snapshot.memory.totalBytes > 0)
    assert.ok(snapshot.memory.usedPct >= 0 && snapshot.memory.usedPct <= 100)
    assert.ok(snapshot.history.length >= 2)
    assert.ok(Number.isFinite(snapshot.process.heapUsedBytes))
  } finally {
    sampler.stop()
  }
  // fallback helper never throws and always answers with a percent
  const times = cpuTimesFromOs()
  assert.ok(times.cores.length >= 1)
  assert.ok(cpuPercentages(times, times).usagePct >= 0)
})

// ---------------------------------------------------------------------------
// HTTP routes through the real plugin entry + mocked cordis context
// ---------------------------------------------------------------------------

test('routes: fences every request with the connection service', async () => {
  const fixture = makeStandardFixture()
  try {
    await withAppliedPlugin(fixture.dshHome, async (mock) => {
      const response = await dispatch(mock.routes, { url: `${BASE_PATH}/overview?days=7` })
      assert.equal(response.status, 403)
      assert.deepEqual(response.body, { ok: false, error: { code: 'forbidden', message: '请求未通过连接鉴权' } })
    }, { reject: { code: 'forbidden' } })

    // A throwing requestRejection also fails closed with 403.
    await withAppliedPlugin(fixture.dshHome, async (mock) => {
      const response = await dispatch(mock.routes, { url: `${BASE_PATH}/config` })
      assert.equal(response.status, 403)
    }, {
      reject: () => {
        throw new Error('boom')
      },
    })
  } finally {
    fixture.cleanup()
  }
})

test('routes: GET overview returns the exact Overview shape with real fixture data', async () => {
  const fixture = makeStandardFixture()
  try {
    await withAppliedPlugin(fixture.dshHome, async (mock) => {
      assert.equal(mock.routes.length, 1)
      assert.equal(mock.routes[0].kind, 'prefix')
      assert.equal(mock.routes[0].path, BASE_PATH)

      const response = await dispatch(mock.routes, { url: `${BASE_PATH}/overview?days=7` })
      assert.equal(response.status, 200)
      assert.equal(response.body.ok, true)
      const overview = response.body.value

      assert.equal(overview.rangeDays, 7)
      assert.equal(overview.timeline.length, 7)
      assert.equal(overview.timeline[6].day, beijingDayString(Date.now()))
      assert.equal(overview.windowStart, beijingDayStartMs(shiftDayString(beijingDayString(Date.now()), -6)))
      assert.equal(overview.generatedAt > 0, true)

      assert.deepEqual(overview.totals.tokens, { input: 5100, cacheRead: 2050, cacheWrite: 100, output: 1520, total: 8670 })
      assert.equal(overview.totals.sessions, 3)
      assert.equal(overview.totals.costCny, roundCny(fixture.costA + fixture.costB))
      assert.equal(overview.totals.activeDays, 1)
      assert.equal(overview.totals.userMessages, 4)
      assert.equal(overview.totals.toolCalls, 1)

      assert.equal(overview.sessions.length, 3)
      // Sorted by lastActivityAt desc: session-plain logged the latest event.
      assert.equal(overview.sessions[0].id, 'session-plain')
      const lastTimes = overview.sessions.map((session) => session.lastActivityAt ?? 0)
      assert.deepEqual(lastTimes, [...lastTimes].sort((left, right) => right - left))
      const overviewSessionA = overview.sessions.find((session) => session.id === 'session-a')
      assert.equal(overviewSessionA.title, '新标题')
      assert.ok(Array.isArray(overviewSessionA.daily))

      assert.equal(overview.models.length, 2)
      assert.equal(overview.models[0].tokens >= overview.models[1].tokens, true)

      assert.equal(overview.budget.monthlyBudgetCny, DEFAULT_MONTHLY_BUDGET_CNY)
      assert.equal(overview.budget.month, beijingMonthString(Date.now()))
      assert.equal(overview.budget.monthSpentCny, roundCny(fixture.costA + fixture.costB))
      assert.equal(overview.budget.monthTokens, 8670)
      assert.equal(
        overview.budget.remainingCny,
        roundCny(DEFAULT_MONTHLY_BUDGET_CNY - roundCny(fixture.costA + fixture.costB)),
      )
      assert.ok(overview.budget.usedPct >= 0 && overview.budget.usedPct <= 100)

      assert.deepEqual(overview.balance, {
        cny: 8.49,
        updatedAt: beijingDayStartMs(fixture.today),
        source: BALANCE_SOURCE,
      })
      assert.equal(overview.scan.sessionFiles, 4)
      assert.equal(overview.scan.errors.length, 1)
      assert.ok(overview.scan.scannedAt > 0)
      assert.ok(overview.scan.durationMs >= 0)
      assert.equal(overview.pricing.source, PRICING_SOURCE)
      assert.equal(overview.pricing.note, PRICING_NOTE)

      // Today's timeline bucket carries the fixture tokens.
      const todayBucket = overview.timeline[overview.timeline.length - 1]
      assert.deepEqual(todayBucket.tokens, { input: 5100, cacheRead: 2050, output: 1520, total: 8670 })
      assert.equal(todayBucket.messages, 3)
      assert.equal(todayBucket.sessions, 3)

      // Envelope must be JSON-safe (no Sets / undefined leaking into JSON).
      assert.equal(JSON.stringify(overview).includes('null,"sessions"'), false)
      assert.equal(typeof overview.scan.errors[0], 'string')
    })
  } finally {
    fixture.cleanup()
  }
})

test('routes: overview day clamp (default 30, 1..90)', async () => {
  const fixture = makeStandardFixture()
  try {
    await withAppliedPlugin(fixture.dshHome, async (mock) => {
      const cases = [
        ['', 30],
        ['?days=7', 7],
        ['?days=0', 1],
        ['?days=-3', 1],
        ['?days=1000', 90],
        ['?days=abc', 30],
        ['?days=14', 14],
      ]
      for (const [query, expectedDays] of cases) {
        const response = await dispatch(mock.routes, { url: `${BASE_PATH}/overview${query}` })
        assert.equal(response.status, 200)
        assert.equal(response.body.value.rangeDays, expectedDays, `days clamp for "${query}"`)
        assert.equal(response.body.value.timeline.length, expectedDays)
      }
    })
  } finally {
    fixture.cleanup()
  }
})

test('routes: GET cpu returns the exact CpuSnapshot shape', async () => {
  const fixture = makeStandardFixture()
  try {
    await withAppliedPlugin(fixture.dshHome, async (mock) => {
      const response = await dispatch(mock.routes, { url: `${BASE_PATH}/cpu` })
      assert.equal(response.status, 200)
      assert.equal(response.body.ok, true)
      const snapshot = response.body.value
      assert.equal(typeof snapshot.sampledAt, 'number')
      assert.equal(snapshot.intervalMs, 2000)
      assert.equal(snapshot.host.cpus, os.cpus().length)
      assert.equal(typeof snapshot.host.model, 'string')
      assert.equal(snapshot.host.loadavg.length, 3)
      assert.ok(snapshot.cpu.usagePct >= 0 && snapshot.cpu.usagePct <= 100)
      assert.ok(snapshot.cpu.userPct >= 0 && snapshot.cpu.userPct <= 100)
      assert.ok(snapshot.cpu.systemPct >= 0 && snapshot.cpu.systemPct <= 100)
      assert.ok(snapshot.cpu.idlePct >= 0 && snapshot.cpu.idlePct <= 100)
      assert.equal(snapshot.cpu.perCore.length, os.cpus().length)
      assert.ok(snapshot.memory.totalBytes > 0)
      assert.ok(snapshot.memory.usedPct >= 0 && snapshot.memory.usedPct <= 100)
      assert.ok(Array.isArray(snapshot.history))
      assert.ok(snapshot.history.length >= 1)
      assert.equal(snapshot.process.pid, process.pid)
      assert.ok(snapshot.process.rssBytes > 0)
      assert.ok(Number.isFinite(snapshot.process.cpuPct))
    })
  } finally {
    fixture.cleanup()
  }
})

test('routes: GET/POST config validates and clamps the budget', async () => {
  const fixture = makeStandardFixture()
  try {
    await withAppliedPlugin(fixture.dshHome, async (mock) => {
      const initial = await dispatch(mock.routes, { url: `${BASE_PATH}/config` })
      assert.equal(initial.status, 200)
      assert.deepEqual(initial.body, { ok: true, value: { monthlyBudgetCny: DEFAULT_MONTHLY_BUDGET_CNY, currency: 'CNY' } })

      const saved = await dispatch(mock.routes, {
        method: 'POST',
        url: `${BASE_PATH}/config`,
        body: { monthlyBudgetCny: 123.456 },
      })
      assert.equal(saved.status, 200)
      assert.deepEqual(saved.body, { ok: true, value: { monthlyBudgetCny: 123.46, currency: 'CNY' } })
      assert.ok(fs.existsSync(configPath(fixture.dshHome)))

      const readBack = await dispatch(mock.routes, { url: `${BASE_PATH}/config` })
      assert.deepEqual(readBack.body.value, { monthlyBudgetCny: 123.46, currency: 'CNY' })

      // Clamping (valid numbers, out-of-range values).
      for (const [input, expected] of [[-5, 0], [1e9, 100000], [0, 0]]) {
        const clamped = await dispatch(mock.routes, {
          method: 'POST',
          url: `${BASE_PATH}/config`,
          body: { monthlyBudgetCny: input },
        })
        assert.equal(clamped.status, 200)
        assert.equal(clamped.body.value.monthlyBudgetCny, expected)
      }

      // Invalid bodies → 400 bad-request envelope.
      const invalidBodies = [
        { body: { monthlyBudgetCny: '50' } },
        { body: { monthlyBudgetCny: null } },
        { body: {} },
        { body: '{not json' },
        { body: '' },
      ]
      for (const invalid of invalidBodies) {
        const response = await dispatch(mock.routes, { method: 'POST', url: `${BASE_PATH}/config`, ...invalid })
        assert.equal(response.status, 400)
        assert.equal(response.body.ok, false)
        assert.equal(response.body.error.code, 'bad-request')
      }
    })
  } finally {
    fixture.cleanup()
  }
})

test('routes: health, unknown paths, wrong methods', async () => {
  const fixture = makeStandardFixture()
  try {
    await withAppliedPlugin(fixture.dshHome, async (mock) => {
      const before = await dispatch(mock.routes, { url: `${BASE_PATH}/health` })
      assert.equal(before.status, 200)
      assert.equal(before.body.ok, true)
      assert.equal(before.body.value.sessionsScanned, 4)
      assert.equal(before.body.value.lastScanAt, null)
      assert.equal(before.body.value.dshHome, fixture.dshHome)

      await dispatch(mock.routes, { url: `${BASE_PATH}/overview` })
      const after = await dispatch(mock.routes, { url: `${BASE_PATH}/health` })
      assert.equal(after.body.value.sessionsScanned, 4)
      assert.ok(after.body.value.lastScanAt > 0)

      const missing = await dispatch(mock.routes, { url: `${BASE_PATH}/nope` })
      assert.equal(missing.status, 404)
      assert.equal(missing.body.error.code, 'not-found')

      const wrongMethod = await dispatch(mock.routes, { method: 'POST', url: `${BASE_PATH}/overview` })
      assert.equal(wrongMethod.status, 405)
      assert.equal(wrongMethod.body.error.code, 'method-not-allowed')

      const wrongConfigMethod = await dispatch(mock.routes, { method: 'DELETE', url: `${BASE_PATH}/config` })
      assert.equal(wrongConfigMethod.status, 405)
    })
  } finally {
    fixture.cleanup()
  }
})

test('routes: empty DSH home still answers with a valid zeroed overview', async () => {
  const fixture = makeDshHome()
  try {
    await withAppliedPlugin(fixture.dshHome, async (mock) => {
      const response = await dispatch(mock.routes, { url: `${BASE_PATH}/overview?days=14` })
      assert.equal(response.status, 200)
      const overview = response.body.value
      assert.equal(overview.totals.sessions, 0)
      assert.equal(overview.totals.tokens.total, 0)
      assert.equal(overview.totals.activeDays, 0)
      assert.equal(overview.balance, null)
      assert.equal(overview.scan.sessionFiles, 0)
      assert.deepEqual(overview.scan.errors, [])
      assert.equal(overview.timeline.length, 14)
      assert.equal(overview.timeline.every((bucket) => bucket.tokens.total === 0), true)
      assert.equal(overview.budget.usedPct, 0)
    })
  } finally {
    fixture.cleanup()
  }
})

test('routes: handleRequest never throws on a hostile request', async () => {
  const fixture = makeDshHome()
  try {
    const scanner = createSessionScanner({ dshHome: fixture.dshHome })
    const cpu = createCpuSampler({ readFile: () => { throw new Error('no proc') } })
    const deps = { dshHome: fixture.dshHome, scanner, cpu, fence: () => true, now: () => Date.now() }
    try {
      // req.url that URL() cannot parse without a base is handled; here make it
      // a value whose string conversion throws.
      const req = {
        method: 'GET',
        get url() {
          throw new Error('hostile url getter')
        },
        headers: {},
        socket: {},
      }
      const response = makeResponse()
      await handleRequest(req, response, deps)
      // The hostile accessor is caught inside the handler and answered with a
      // 400 envelope — the handler itself never throws.
      assert.equal(response.captured.status, 400)
      assert.equal(JSON.parse(response.captured.body).ok, false)
    } finally {
      cpu.stop()
    }
  } finally {
    fixture.cleanup()
  }
})

test('routes: exported buildOverview is reusable without the plugin fiber', () => {
  const fixture = makeStandardFixture()
  try {
    const scanner = createSessionScanner({ dshHome: fixture.dshHome })
    const now = () => Date.now()
    const overview = buildOverview({
      scanner,
      dshHome: fixture.dshHome,
      days: 3,
      now,
      config: { monthlyBudgetCny: 10, currency: 'CNY' },
    })
    assert.equal(overview.rangeDays, 3)
    assert.equal(overview.timeline.length, 3)
    assert.equal(overview.budget.monthlyBudgetCny, 10)
    assert.equal(overview.totals.sessions, 3)
    assert.equal(resolveDshHome({ DSH_HOME: '/tmp/custom-dsh' }), path.resolve('/tmp/custom-dsh'))
  } finally {
    fixture.cleanup()
  }
})
