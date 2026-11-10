/**
 * Read-only scanner for local DSH session logs.
 *
 * Layout (DSH 0.1.x): `<DSH_HOME>/sessions/<workspace-dir>/<session-dir>/session.v4.jsonl.zstd`
 * — a zstd-compressed JSONL event log. This module decompresses it with
 * `node:zlib.zstdDecompressSync` (Node >= 22.15), never writes anything, and
 * tolerates corrupt / partially written logs by recording the failure and
 * skipping the file.
 *
 * Everything the dashboard needs is aggregated here in one pass:
 * token counts, estimated CNY cost (per message, by its own timestamp),
 * per-day buckets, per-session daily buckets, monthly spend, model breakdown,
 * titles, workspace labels, turns/messages/tool calls, first/last activity.
 *
 * A process-wide scan cache with a 15 s TTL is invalidated early when the set
 * of session-log files or their size/mtime changes (a cheap `readdir`+`stat`
 * signature), so polling clients do not re-decompress logs on every request.
 */

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'
import { estimateCostCny, roundCny } from './pricing.js'
import { beijingDayString, beijingMonthString } from './time.js'

/** Candidate session-log file names, in priority order. */
export const SESSION_LOG_CANDIDATES = Object.freeze([
  'session.v4.jsonl.zstd',
  'session.v4.jsonl.zst',
  'session.v4.jsonl',
])

/** zstd magic number, little endian. */
const ZSTD_MAGIC = [0x28, 0xb5, 0x2f, 0xfd]

/** Default scan-cache TTL from the SPEC. */
export const DEFAULT_CACHE_TTL_MS = 15000

/** Maximum number of scan errors echoed by the API (keeps the envelope bounded). */
export const MAX_REPORTED_ERRORS = 50

/** Resolve DSH home: explicit `$DSH_HOME`, else `~/.dsh`. */
export function resolveDshHome(env = process.env) {
  const raw = typeof env?.DSH_HOME === 'string' ? env.DSH_HOME.trim() : ''
  if (raw !== '') return path.resolve(raw)
  try {
    return path.join(os.homedir(), '.dsh')
  } catch {
    return '.dsh'
  }
}

/** Whether this Node build offers zstd decompression (node:zlib >= 22.15). */
export function zstdAvailable() {
  return typeof zlib.zstdDecompressSync === 'function'
}

/** Short, privacy-safe error code for a filesystem error. */
function errorCode(error) {
  if (error && typeof error === 'object' && typeof error.code === 'string') return error.code
  return 'error'
}

/** Coerce a token-count field to a safe non-negative number. */
function count(value) {
  const n = Number(value)
  if (!Number.isFinite(n) || n <= 0) return 0
  return Math.round(n)
}

/** Zeroed TokenCounts. */
function emptyTokens() {
  return { input: 0, cacheRead: 0, cacheWrite: 0, output: 0, total: 0 }
}

/** Finalize a TokenCounts object (total = input + cacheRead + output). */
function finalizeTokens(tokens) {
  const result = {
    input: count(tokens.input),
    cacheRead: count(tokens.cacheRead),
    cacheWrite: count(tokens.cacheWrite),
    output: count(tokens.output),
    total: 0,
  }
  result.total = result.input + result.cacheRead + result.output
  return result
}

/** Add one message's token counts into an accumulating TokenCounts object. */
function addTokens(target, usage) {
  target.input += count(usage?.inputTokens)
  target.cacheRead += count(usage?.cacheReadTokens)
  target.cacheWrite += count(usage?.cacheWriteTokens)
  target.output += count(usage?.outputTokens)
}

/**
 * List every session log file under `<dshHome>/sessions`.
 * Never throws: unreadable directories become entries in `errors`.
 *
 * @param {string} dshHome
 * @returns {{
 *   root: string,
 *   files: Array<{file:string,name:string,size:number,mtimeMs:number,workspaceDir:string,sessionDir:string,dirPath:string}>,
 *   errors: string[],
 *   missing: boolean,
 * }}
 */
export function discoverSessionFiles(dshHome) {
  const root = path.join(String(dshHome ?? ''), 'sessions')
  const files = []
  const errors = []
  let workspaceEntries
  try {
    workspaceEntries = fs.readdirSync(root, { withFileTypes: true })
  } catch {
    // No sessions directory yet: an empty (not error) dataset.
    return { root, files, errors, missing: true }
  }
  for (const workspaceEntry of workspaceEntries) {
    if (!workspaceEntry.isDirectory()) continue
    const workspaceDir = workspaceEntry.name
    const workspacePath = path.join(root, workspaceDir)
    let sessionEntries
    try {
      sessionEntries = fs.readdirSync(workspacePath, { withFileTypes: true })
    } catch (error) {
      errors.push(`${workspaceDir}: 无法读取工作区目录 (${errorCode(error)})`)
      continue
    }
    for (const sessionEntry of sessionEntries) {
      if (!sessionEntry.isDirectory()) continue
      const dirPath = path.join(workspacePath, sessionEntry.name)
      for (const candidate of SESSION_LOG_CANDIDATES) {
        const file = path.join(dirPath, candidate)
        let stat
        try {
          stat = fs.statSync(file)
        } catch {
          continue
        }
        if (!stat.isFile()) continue
        files.push({
          file,
          name: candidate,
          size: stat.size,
          mtimeMs: stat.mtimeMs,
          workspaceDir,
          sessionDir: sessionEntry.name,
          dirPath,
        })
        break
      }
    }
  }
  files.sort((left, right) => (left.file < right.file ? -1 : left.file > right.file ? 1 : 0))
  return { root, files, errors, missing: false }
}

/**
 * Cheap change-detection signature of a discovered file list.
 * @param {Array<{file:string,size:number,mtimeMs:number}>} files
 * @returns {string}
 */
export function signatureOfFiles(files) {
  let signature = ''
  for (const file of files) signature += `${file.file}\u0000${file.size}\u0000${file.mtimeMs}\u0001`
  return signature
}

/**
 * Read the workspace index from `<DSH_HOME>/storages/workspace.json`,
 * flattening `tables.workspaces` (a map keyed by workspace id) into a
 * sessionId → {path,title} map. Missing/corrupt file → empty map.
 *
 * @param {string} dshHome
 * @returns {{bySession: Map<string, {path:string,title:string}>}}
 */
export function readWorkspaceIndex(dshHome) {
  const bySession = new Map()
  try {
    const raw = fs.readFileSync(path.join(String(dshHome ?? ''), 'storages', 'workspace.json'), 'utf8')
    const parsed = JSON.parse(raw)
    const workspaces = parsed?.tables?.workspaces
    if (workspaces === null || typeof workspaces !== 'object') return { bySession }
    const entries = Array.isArray(workspaces) ? workspaces : Object.values(workspaces)
    for (const workspace of entries) {
      if (workspace === null || typeof workspace !== 'object') continue
      const workspacePath = typeof workspace.path === 'string' ? workspace.path : ''
      const title = typeof workspace.title === 'string' ? workspace.title : ''
      if (!Array.isArray(workspace.sessionIds)) continue
      for (const sessionId of workspace.sessionIds) {
        if (typeof sessionId !== 'string' || sessionId === '') continue
        bySession.set(sessionId, { path: workspacePath, title })
      }
    }
  } catch {
    // Missing or corrupt workspace storage: fall back to decoded dir names.
  }
  return { bySession }
}

/**
 * Decode a session workspace directory name into a path, per the SPEC
 * heuristic: strip leading/trailing `--`, replace `-` with `/`.
 * This is lossy for hyphenated path segments — callers prefer the session
 * header `cwd` / workspace store when available and only fall back to this.
 *
 * @param {unknown} dirName
 * @returns {string}
 */
export function decodeWorkspaceDir(dirName) {
  const name = String(dirName ?? '').trim()
  if (name === '') return ''
  const stripped = name.replace(/^-+/, '').replace(/-+$/, '')
  if (stripped === '') return ''
  const decoded = `/${stripped.replace(/-/g, '/')}`.replace(/\/+/g, '/')
  return decoded
}

/**
 * Short display label for a workspace path: last two path segments.
 * @param {unknown} workspacePath
 * @returns {string}
 */
export function workspaceLabelFor(workspacePath) {
  const raw = String(workspacePath ?? '').trim()
  if (raw === '') return '未知工作区'
  const segments = raw.split(/[\\/]+/).filter((segment) => segment !== '')
  if (segments.length === 0) return '未知工作区'
  return segments.slice(-2).join('/')
}

/**
 * Read + decode one session log. Never throws.
 * A file is treated as zstd when its content starts with the zstd magic (the
 * extension is advisory); files without the magic are parsed as plain JSONL.
 *
 * @param {{file:string}} entry
 * @returns {{text:string, error:null} | {text:null, error:string}}
 */
export function readSessionLog(entry) {
  let buffer
  try {
    buffer = fs.readFileSync(entry.file)
  } catch (error) {
    return { text: null, error: `无法读取会话日志 (${errorCode(error)})` }
  }
  if (buffer.length === 0) return { text: '', error: null }
  const isZstd =
    buffer.length >= 4 &&
    buffer[0] === ZSTD_MAGIC[0] &&
    buffer[1] === ZSTD_MAGIC[1] &&
    buffer[2] === ZSTD_MAGIC[2] &&
    buffer[3] === ZSTD_MAGIC[3]
  if (!isZstd) return { text: buffer.toString('utf8'), error: null }
  if (!zstdAvailable()) {
    return { text: null, error: '当前 Node 不支持 zstd 解压（需要 Node >= 22.15）' }
  }
  try {
    return { text: zlib.zstdDecompressSync(buffer).toString('utf8'), error: null }
  } catch (error) {
    return { text: null, error: `zstd 解压失败 (${errorCode(error)})` }
  }
}

/** Coerce an epoch-ms value into a finite positive number or null. */
function timestampOf(value) {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? n : null
}

/**
 * Aggregate one session log's text.
 *
 * Token totals follow the local whale-widget ledger methodology:
 * `total = inputTokens + cacheReadTokens + outputTokens` (reasoning tokens are
 * already inside outputTokens; cacheWrite is kept for display but not billed).
 *
 * @param {string} text decompressed JSONL contents
 * @param {{sessionDir:string, workspaceDir:string, dirPath:string}} meta
 * @returns {object} internal session aggregate
 */
export function parseSessionLog(text, meta) {
  const tokens = emptyTokens()
  const dayMap = new Map()
  const monthMap = new Map()
  const modelMap = new Map()
  const activityDays = new Set()

  let id = typeof meta?.sessionDir === 'string' && meta.sessionDir !== '' ? meta.sessionDir : 'unknown'
  let cwd = ''
  let title = ''
  let createdAt = null
  let firstActivityAt = null
  let lastActivityAt = null
  let turns = 0
  let userMessages = 0
  let assistantMessages = 0
  let toolCalls = 0
  let costCny = 0

  const noteActivity = (at) => {
    if (firstActivityAt === null || at < firstActivityAt) firstActivityAt = at
    if (lastActivityAt === null || at > lastActivityAt) lastActivityAt = at
    const day = beijingDayString(at)
    if (day !== null) activityDays.add(day)
  }

  for (const line of String(text ?? '').split('\n')) {
    if (line === '') continue
    let event
    try {
      event = JSON.parse(line)
    } catch {
      // Partial last line while DSH is still appending, or a corrupt line.
      continue
    }
    if (event === null || typeof event !== 'object') continue
    const at = timestampOf(event.time)
    if (at !== null) noteActivity(at)
    switch (event.type) {
      case 'session': {
        if (typeof event.id === 'string' && event.id !== '') id = event.id
        if (typeof event.cwd === 'string' && event.cwd !== '') cwd = event.cwd
        const headerCreatedAt = timestampOf(event.createdAt)
        if (headerCreatedAt !== null) {
          createdAt = headerCreatedAt
          noteActivity(headerCreatedAt)
        }
        break
      }
      case 'session/title': {
        const nextTitle = event.data?.title
        if (typeof nextTitle === 'string' && nextTitle.trim() !== '') title = nextTitle.trim()
        break
      }
      case 'user/message': {
        userMessages += 1
        break
      }
      case 'tool/call': {
        toolCalls += 1
        break
      }
      case 'turn/start': {
        turns += 1
        break
      }
      case 'assistant/message': {
        const usage = event.data?.usage
        if (usage === null || typeof usage !== 'object') break
        assistantMessages += 1
        addTokens(tokens, usage)
        const messageAt = at ?? createdAt ?? 0
        const model = typeof event.data?.message?.source?.model === 'string' && event.data.message.source.model !== '' ? event.data.message.source.model : 'unknown'
        const messageCost = estimateCostCny({ model, usage, at: messageAt })
        costCny += messageCost
        const day = beijingDayString(messageAt)
        if (day !== null) {
          const bucket = dayMap.get(day) ?? { day, tokens: { input: 0, cacheRead: 0, output: 0, total: 0 }, costCny: 0, messages: 0 }
          bucket.tokens.input += count(usage.inputTokens)
          bucket.tokens.cacheRead += count(usage.cacheReadTokens)
          bucket.tokens.output += count(usage.outputTokens)
          bucket.tokens.total = bucket.tokens.input + bucket.tokens.cacheRead + bucket.tokens.output
          bucket.costCny += messageCost
          bucket.messages += 1
          dayMap.set(day, bucket)
          const month = beijingMonthString(messageAt)
          if (month !== null) {
            const monthBucket = monthMap.get(month) ?? { month, tokens: 0, costCny: 0, messages: 0 }
            monthBucket.tokens += count(usage.inputTokens) + count(usage.cacheReadTokens) + count(usage.outputTokens)
            monthBucket.costCny += messageCost
            monthBucket.messages += 1
            monthMap.set(month, monthBucket)
          }
        }
        const modelEntry = modelMap.get(model) ?? { model, tokens: 0, costCny: 0, messages: 0 }
        modelEntry.tokens += count(usage.inputTokens) + count(usage.cacheReadTokens) + count(usage.outputTokens)
        modelEntry.costCny += messageCost
        modelEntry.messages += 1
        modelMap.set(model, modelEntry)
        break
      }
      default:
        break
    }
  }

  const finalizedTokens = finalizeTokens(tokens)
  if (createdAt === null && firstActivityAt !== null) createdAt = firstActivityAt
  return {
    id,
    cwd,
    title,
    createdAt,
    firstActivityAt,
    lastActivityAt,
    turns,
    userMessages,
    assistantMessages,
    toolCalls,
    tokens: finalizedTokens,
    costCny,
    models: [...modelMap.values()].sort((left, right) => right.tokens - left.tokens).map((entry) => entry.model),
    modelsAgg: [...modelMap.values()],
    daily: [...dayMap.values()].sort((left, right) => (left.day < right.day ? -1 : 1)),
    monthly: [...monthMap.values()].sort((left, right) => (left.month < right.month ? -1 : 1)),
    activeDays: [...activityDays].sort(),
  }
}

/** Zeroed totals block. */
function emptyTotals() {
  return {
    sessions: 0,
    tokens: emptyTokens(),
    costCny: 0,
    userMessages: 0,
    toolCalls: 0,
    activeDays: 0,
  }
}

/**
 * One full scan pass (no cache). Exported so tests and health checks can run
 * it against a fixture DSH home.
 *
 * @param {{dshHome?:string, now?:() => number, discovery?: ReturnType<typeof discoverSessionFiles>}} [options]
 * @returns {{
 *   dshHome: string,
 *   sessions: object[],
 *   totals: object,
 *   days: Map<string, object>,
 *   months: Map<string, object>,
 *   models: object[],
 *   files: number,
 *   errors: string[],
 *   scannedAt: number,
 *   durationMs: number,
 *   signature: string,
 * }}
 */
export function scanOnce(options = {}) {
  const dshHome = typeof options.dshHome === 'string' && options.dshHome !== '' ? options.dshHome : resolveDshHome()
  const now = typeof options.now === 'function' ? options.now : () => Date.now()
  const startedAt = now()
  const discovery = options.discovery ?? discoverSessionFiles(dshHome)
  const workspaceIndex = readWorkspaceIndex(dshHome)

  const errors = [...discovery.errors]
  const sessions = []
  const totals = emptyTotals()
  const days = new Map()
  const months = new Map()
  const models = new Map()
  const allActiveDays = new Set()

  /** Ensure a timeline day bucket exists for a day string. */
  const ensureDay = (day) => {
    let bucket = days.get(day)
    if (bucket === undefined) {
      bucket = {
        day,
        tokens: { input: 0, cacheRead: 0, output: 0, total: 0 },
        costCny: 0,
        messages: 0,
        sessions: new Set(),
      }
      days.set(day, bucket)
    }
    return bucket
  }

  for (const entry of discovery.files) {
    const read = readSessionLog(entry)
    if (read.error !== null) {
      errors.push(`${entry.workspaceDir}/${entry.sessionDir}: ${read.error}`)
      continue
    }
    let parsed
    try {
      parsed = parseSessionLog(read.text, entry)
    } catch (error) {
      errors.push(`${entry.workspaceDir}/${entry.sessionDir}: 解析失败 (${errorCode(error)})`)
      continue
    }
    const workspaceMatch = workspaceIndex.bySession.get(parsed.id)
    const workspacePath = workspaceMatch?.path || parsed.cwd || decodeWorkspaceDir(entry.workspaceDir)
    const workspaceLabel = workspaceLabelFor(workspacePath)
    const session = {
      id: parsed.id,
      directory: entry.dirPath,
      workspace: workspacePath,
      workspaceLabel,
      title: parsed.title,
      createdAt: parsed.createdAt,
      firstActivityAt: parsed.firstActivityAt,
      lastActivityAt: parsed.lastActivityAt,
      turns: parsed.turns,
      userMessages: parsed.userMessages,
      assistantMessages: parsed.assistantMessages,
      toolCalls: parsed.toolCalls,
      tokens: parsed.tokens,
      costCny: roundCny(parsed.costCny),
      models: parsed.models,
      daily: parsed.daily.map((bucket) => ({
        day: bucket.day,
        tokens: count(bucket.tokens.total),
        costCny: roundCny(bucket.costCny),
        messages: bucket.messages,
      })),
    }
    sessions.push(session)

    // Whole-run totals (all time, not window filtered).
    const totalsTokens = totals.tokens
    totalsTokens.input += session.tokens.input
    totalsTokens.cacheRead += session.tokens.cacheRead
    totalsTokens.cacheWrite += session.tokens.cacheWrite
    totalsTokens.output += session.tokens.output
    totals.costCny += parsed.costCny
    totals.userMessages += session.userMessages
    totals.toolCalls += session.toolCalls
    for (const day of parsed.activeDays) allActiveDays.add(day)

    // Per-day buckets: activity for the "sessions active" count, assistant
    // messages for tokens/cost/messages.
    for (const day of parsed.activeDays) ensureDay(day).sessions.add(parsed.id)
    for (const bucket of parsed.daily) {
      const dayBucket = ensureDay(bucket.day)
      dayBucket.tokens.input += bucket.tokens.input
      dayBucket.tokens.cacheRead += bucket.tokens.cacheRead
      dayBucket.tokens.output += bucket.tokens.output
      dayBucket.tokens.total = dayBucket.tokens.input + dayBucket.tokens.cacheRead + dayBucket.tokens.output
      dayBucket.costCny += bucket.costCny
      dayBucket.messages += bucket.messages
    }

    for (const bucket of parsed.monthly) {
      let monthBucket = months.get(bucket.month)
      if (monthBucket === undefined) {
        monthBucket = { month: bucket.month, tokens: 0, costCny: 0, messages: 0 }
        months.set(bucket.month, monthBucket)
      }
      monthBucket.tokens += count(bucket.tokens)
      monthBucket.costCny += bucket.costCny
      monthBucket.messages += bucket.messages
    }

    for (const modelEntry of parsed.modelsAgg) {
      let aggregate = models.get(modelEntry.model)
      if (aggregate === undefined) {
        aggregate = { model: modelEntry.model, tokens: 0, costCny: 0, messages: 0 }
        models.set(modelEntry.model, aggregate)
      }
      aggregate.tokens += count(modelEntry.tokens)
      aggregate.costCny += modelEntry.costCny
      aggregate.messages += modelEntry.messages
    }
  }

  totals.tokens = finalizeTokens(totals.tokens)
  totals.sessions = sessions.length
  totals.costCny = roundCny(totals.costCny)
  totals.activeDays = allActiveDays.size

  // Round the aggregated cost values once, so every exposed number honours the
  // SPEC's max-6-decimals contract (the raw accumulation stays full precision).
  for (const bucket of days.values()) bucket.costCny = roundCny(bucket.costCny)
  for (const bucket of months.values()) bucket.costCny = roundCny(bucket.costCny)

  sessions.sort((left, right) => {
    const leftAt = left.lastActivityAt ?? left.createdAt ?? 0
    const rightAt = right.lastActivityAt ?? right.createdAt ?? 0
    if (rightAt !== leftAt) return rightAt - leftAt
    return left.id < right.id ? -1 : left.id > right.id ? 1 : 0
  })

  return {
    dshHome,
    root: discovery.root,
    sessions,
    totals,
    days,
    months,
    models: [...models.values()].map((entry) => ({ ...entry, costCny: roundCny(entry.costCny) })),
    files: discovery.files.length,
    errors: errors.slice(0, MAX_REPORTED_ERRORS),
    scannedAt: now(),
    durationMs: Math.max(0, now() - startedAt),
    signature: signatureOfFiles(discovery.files),
  }
}

/**
 * Create the cached scanner used by the plugin entry. `scan()` returns the
 * cached result while the file signature is unchanged and the TTL has not
 * expired; a changed signature triggers an immediate rescan.
 *
 * @param {{dshHome?:string, cacheTtlMs?:number, now?:() => number}} [options]
 */
export function createSessionScanner(options = {}) {
  const dshHome = typeof options.dshHome === 'string' && options.dshHome !== '' ? options.dshHome : resolveDshHome()
  const cacheTtlMs = Number.isFinite(Number(options.cacheTtlMs)) && Number(options.cacheTtlMs) >= 0 ? Math.trunc(Number(options.cacheTtlMs)) : DEFAULT_CACHE_TTL_MS
  const now = typeof options.now === 'function' ? options.now : () => Date.now()
  let cache = null

  /**
   * Scan (or reuse the cache).
   * @param {{force?:boolean}} [scanOptions]
   * @returns {ReturnType<typeof scanOnce>}
   */
  function scan(scanOptions = {}) {
    const startedAt = now()
    const discovery = discoverSessionFiles(dshHome)
    const signature = signatureOfFiles(discovery.files)
    if (scanOptions.force !== true && cache !== null && cache.signature === signature && startedAt - cache.scannedAt < cacheTtlMs) {
      return cache
    }
    const result = scanOnce({ dshHome, now, discovery })
    result.durationMs = Math.max(result.durationMs, 0)
    cache = result
    return result
  }

  /** Cheap status for the /health route. */
  function status() {
    if (cache !== null) {
      return { sessionFiles: cache.files, lastScanAt: cache.scannedAt, errors: cache.errors.length }
    }
    const discovery = discoverSessionFiles(dshHome)
    return { sessionFiles: discovery.files.length, lastScanAt: null, errors: discovery.errors.length }
  }

  /** Drop the cached result (tests). */
  function invalidate() {
    cache = null
  }

  return {
    scan,
    status,
    invalidate,
    dshHome,
    getCached: () => cache,
  }
}
