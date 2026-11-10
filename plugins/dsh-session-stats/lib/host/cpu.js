/**
 * Host CPU / memory / process sampler for the session-stats dashboard.
 *
 * Reads `/proc/stat` (all `cpu` lines) and `/proc/meminfo`
 * (MemTotal/MemAvailable), plus `os.cpus()`, `os.loadavg()`,
 * `process.cpuUsage()` and `process.memoryUsage()`. Percentages are computed
 * from deltas between samples; the first sample after activation reports 0
 * (no interval yet). A 60-entry ring buffer is sampled every 2 s from plugin
 * activation.
 *
 * Graceful degradation: when `/proc` cannot be read, CPU usage comes from
 * `os.cpus()` cumulative times and memory from `os.totalmem()/os.freemem()`.
 * No code path in this module throws out of `sample()` / `snapshot()`.
 */

import fs from 'node:fs'
import os from 'node:os'

/** Default sampling interval (ms) — the client polls one sample behind it. */
export const DEFAULT_INTERVAL_MS = 2000

/** Default ring-buffer length (SPEC: last 60 samples). */
export const DEFAULT_HISTORY_LIMIT = 60

/** Path of the Linux proc CPU stat file. */
export const PROC_STAT_PATH = '/proc/stat'

/** Path of the Linux proc memory info file. */
export const PROC_MEMINFO_PATH = '/proc/meminfo'

/** Read a proc file as UTF-8 (the default injectable reader). */
function defaultReadFile(filePath) {
  return fs.readFileSync(filePath, 'utf8')
}

/** Round to 2 decimals, mapping non-finite to 0. */
function r2(value) {
  const n = Number(value)
  if (!Number.isFinite(n)) return 0
  const rounded = Math.round(n * 100) / 100
  return Object.is(rounded, -0) ? 0 : rounded
}

/** Clamp a percentage into [0, 100] and round it. */
function pct(value) {
  const n = Number(value)
  if (!Number.isFinite(n)) return 0
  return r2(Math.min(100, Math.max(0, n)))
}

/** A zeroed CPU-times aggregate. */
function emptyCpuTimes() {
  return { total: 0, idle: 0, user: 0, system: 0, cores: [] }
}

/**
 * Parse `/proc/stat` CPU lines into cumulative jiffy totals. Only the first 8
 * columns are used (user nice system idle iowait irq softirq steal); guest
 * time is already accounted inside user/nice and would double count.
 * @param {string} text contents of /proc/stat
 * @returns {{total:number,idle:number,user:number,system:number,cores:Array<{total:number,idle:number,user:number,system:number}>}}
 */
export function parseProcStat(text) {
  const aggregate = emptyCpuTimes()
  if (typeof text !== 'string' || text === '') return aggregate
  const coreMap = new Map()
  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim()
    if (!line.startsWith('cpu')) continue
    const match = /^cpu(\d*)\s+(.*)$/.exec(line)
    if (match === null) continue
    const values = match[2]
      .trim()
      .split(/\s+/)
      .map((part) => {
        const n = Number(part)
        return Number.isFinite(n) ? n : 0
      })
    const user = (values[0] ?? 0) + (values[1] ?? 0) // user + nice
    const system = (values[2] ?? 0) + (values[5] ?? 0) + (values[6] ?? 0) + (values[7] ?? 0) // system + irq + softirq + steal
    const idle = (values[3] ?? 0) + (values[4] ?? 0) // idle + iowait
    const entry = { total: user + system + idle, idle, user, system }
    if (match[1] === '') {
      aggregate.total = entry.total
      aggregate.idle = entry.idle
      aggregate.user = entry.user
      aggregate.system = entry.system
    } else {
      coreMap.set(Number(match[1]), entry)
    }
  }
  aggregate.cores = [...coreMap.entries()].sort((a, b) => a[0] - b[0]).map(([, entry]) => entry)
  return aggregate
}

/**
 * Parse `/proc/meminfo` MemTotal/MemAvailable into bytes.
 * @param {string} text contents of /proc/meminfo
 * @returns {{totalBytes:number, availableBytes:number}}
 */
export function parseMeminfo(text) {
  const fields = new Map()
  if (typeof text === 'string') {
    for (const rawLine of text.split('\n')) {
      const match = /^([A-Za-z_]+):\s+(\d+)\s*kB\s*$/.exec(rawLine.trim())
      if (match === null) continue
      fields.set(match[1], Number(match[2]) * 1024)
    }
  }
  const totalBytes = fields.get('MemTotal') ?? 0
  const availableBytes = fields.get('MemAvailable') ?? fields.get('MemFree') ?? 0
  return { totalBytes, availableBytes }
}

/**
 * CPU-times aggregate from `os.cpus()` (cumulative milliseconds per core).
 * Used as the `/proc` fallback.
 * @returns {{total:number,idle:number,user:number,system:number,cores:Array<{total:number,idle:number,user:number,system:number}>}}
 */
export function cpuTimesFromOs() {
  let cpus = []
  try {
    cpus = os.cpus()
  } catch {
    cpus = []
  }
  const cores = []
  let total = 0
  let idle = 0
  let user = 0
  let system = 0
  for (const cpu of cpus) {
    const times = cpu?.times ?? {}
    const coreUser = (times.user ?? 0) + (times.nice ?? 0)
    const coreSystem = (times.sys ?? 0) + (times.irq ?? 0)
    const coreIdle = times.idle ?? 0
    const entry = { total: coreUser + coreSystem + coreIdle, idle: coreIdle, user: coreUser, system: coreSystem }
    cores.push(entry)
    total += entry.total
    idle += entry.idle
    user += entry.user
    system += entry.system
  }
  return { total, idle, user, system, cores }
}

/**
 * Percentages from two cumulative CPU-times snapshots.
 * @param {{total:number,idle:number,user:number,system:number,cores:Array}} prev
 * @param {{total:number,idle:number,user:number,system:number,cores:Array}} cur
 * @returns {{usagePct:number,userPct:number,systemPct:number,idlePct:number,perCore:number[]}}
 */
export function cpuPercentages(prev, cur) {
  const delta = (prevTimes, curTimes) => {
    const total = Number(curTimes?.total ?? 0) - Number(prevTimes?.total ?? 0)
    if (!(total > 0)) return null
    const idle = Math.max(0, Number(curTimes?.idle ?? 0) - Number(prevTimes?.idle ?? 0))
    const user = Math.max(0, Number(curTimes?.user ?? 0) - Number(prevTimes?.user ?? 0))
    const system = Math.max(0, Number(curTimes?.system ?? 0) - Number(prevTimes?.system ?? 0))
    return {
      total,
      idlePct: pct((idle / total) * 100),
      userPct: pct((user / total) * 100),
      systemPct: pct((system / total) * 100),
      usagePct: pct(100 - (idle / total) * 100),
    }
  }
  const overall = delta(prev, cur) ?? { usagePct: 0, userPct: 0, systemPct: 0, idlePct: 100 }
  const prevCores = Array.isArray(prev?.cores) ? prev.cores : []
  const curCores = Array.isArray(cur?.cores) ? cur.cores : []
  const perCore = []
  const coreCount = Math.min(prevCores.length, curCores.length)
  for (let index = 0; index < coreCount; index += 1) {
    const core = delta(prevCores[index], curCores[index])
    perCore.push(core === null ? 0 : core.usagePct)
  }
  return {
    usagePct: overall.usagePct,
    userPct: overall.userPct,
    systemPct: overall.systemPct,
    idlePct: overall.idlePct,
    perCore,
  }
}

/** Zeroed CPU percentage block. */
function emptyCpuPercentages(coreCount = 0) {
  return {
    usagePct: 0,
    userPct: 0,
    systemPct: 0,
    idlePct: 100,
    perCore: new Array(Math.max(0, coreCount)).fill(0),
  }
}

/** CPU core count from the OS (never throws). */
function osCoreCount() {
  try {
    const cpus = os.cpus()
    return Array.isArray(cpus) && cpus.length > 0 ? cpus.length : 1
  } catch {
    return 1
  }
}

/** CPU model string from the OS (never throws). */
function osCpuModel() {
  try {
    const cpus = os.cpus()
    return typeof cpus?.[0]?.model === 'string' ? cpus[0].model : 'unknown'
  } catch {
    return 'unknown'
  }
}

/** loadavg array, rounded, always length 3, never throws. */
function safeLoadavg() {
  try {
    const load = os.loadavg()
    if (Array.isArray(load) && load.length >= 1) {
      return [r2(load[0]), r2(load[1] ?? 0), r2(load[2] ?? 0)]
    }
  } catch {
    // fall through
  }
  return [0, 0, 0]
}

/** OS uptime in seconds, rounded; never throws. */
function safeUptime() {
  try {
    return r2(os.uptime())
  } catch {
    return 0
  }
}

/** Process uptime in seconds, rounded; never throws. */
function safeProcessUptime() {
  try {
    return r2(process.uptime())
  } catch {
    return 0
  }
}

/** Process memory usage snapshot; never throws. */
function safeMemoryUsage() {
  try {
    return process.memoryUsage()
  } catch {
    return { rss: 0, heapUsed: 0 }
  }
}

/** Process CPU usage snapshot; never throws. */
function safeCpuUsage() {
  try {
    return process.cpuUsage()
  } catch {
    return { user: 0, system: 0 }
  }
}

/**
 * Create the sampler. `start()` samples immediately (one priming sample with
 * 0% usage) and then every `intervalMs`; `snapshot()` returns the latest
 * CpuSnapshot-shaped object at any time. Injectable `readFile` / `now` keep it
 * testable without touching the real proc filesystem.
 *
 * @param {{
 *   intervalMs?: number,
 *   historyLimit?: number,
 *   readFile?: (path: string) => string,
 *   now?: () => number,
 *   useProc?: boolean,
 * }} [options]
 * @returns {{
 *   start: () => void,
 *   stop: () => void,
 *   sample: () => object,
 *   snapshot: () => object,
 *   getHistory: () => Array<{t:number,usagePct:number,memUsedPct:number}>,
 *   isRunning: () => boolean,
 * }}
 */
export function createCpuSampler(options = {}) {
  const intervalMs = Number.isFinite(Number(options.intervalMs)) && Number(options.intervalMs) > 0 ? Math.trunc(Number(options.intervalMs)) : DEFAULT_INTERVAL_MS
  const historyLimit = Number.isFinite(Number(options.historyLimit)) && Number(options.historyLimit) > 0 ? Math.trunc(Number(options.historyLimit)) : DEFAULT_HISTORY_LIMIT
  const readFile = typeof options.readFile === 'function' ? options.readFile : defaultReadFile
  const now = typeof options.now === 'function' ? options.now : () => Date.now()
  const useProc = options.useProc !== false

  let timer = null
  let latest = null
  let lastState = null
  const history = []

  /** Read one cumulative CPU-times snapshot, falling back to os.cpus(). */
  function readCpuTimes() {
    if (useProc) {
      try {
        return parseProcStat(readFile(PROC_STAT_PATH))
      } catch {
        // fall through to os.cpus()
      }
    }
    return cpuTimesFromOs()
  }

  /** Read one memory snapshot, falling back to os.totalmem()/os.freemem(). */
  function readMemory() {
    if (useProc) {
      try {
        const parsed = parseMeminfo(readFile(PROC_MEMINFO_PATH))
        if (parsed.totalBytes > 0) {
          return { totalBytes: parsed.totalBytes, usedBytes: Math.max(0, parsed.totalBytes - parsed.availableBytes) }
        }
      } catch {
        // fall through to os metrics
      }
    }
    try {
      const totalBytes = os.totalmem()
      const usedBytes = Math.max(0, totalBytes - os.freemem())
      return { totalBytes, usedBytes }
    } catch {
      return { totalBytes: 0, usedBytes: 0 }
    }
  }

  /** Read an atomic state snapshot (CPU times + memory + process counters). */
  function readState() {
    return {
      at: now(),
      times: readCpuTimes(),
      memory: readMemory(),
      procCpu: safeCpuUsage(),
      procMem: safeMemoryUsage(),
    }
  }

  /** Memory used percentage, rounded. */
  function memUsedPctOf(memory) {
    const total = Number(memory?.totalBytes ?? 0)
    if (!(total > 0)) return 0
    return pct((Number(memory?.usedBytes ?? 0) / total) * 100)
  }

  /** Plain CpuSnapshot from one state + its percentage blocks. */
  function buildSnapshot(state, cpu, memory, procCpuPct) {
    const totalBytes = Math.max(0, Number(state.memory?.totalBytes ?? 0))
    const usedBytes = Math.min(totalBytes, Math.max(0, Number(state.memory?.usedBytes ?? 0)))
    const procMem = state.procMem ?? {}
    return {
      sampledAt: state.at,
      intervalMs,
      host: {
        cpus: osCoreCount(),
        model: osCpuModel(),
        loadavg: safeLoadavg(),
        uptimeSec: safeUptime(),
      },
      cpu: {
        usagePct: cpu.usagePct,
        userPct: cpu.userPct,
        systemPct: cpu.systemPct,
        idlePct: cpu.idlePct,
        perCore: Array.isArray(cpu.perCore) ? cpu.perCore.slice() : [],
      },
      memory: {
        totalBytes,
        usedBytes,
        freeBytes: Math.max(0, totalBytes - usedBytes),
        usedPct: memUsedPctOf(state.memory),
      },
      history: history.map((entry) => ({ t: entry.t, usagePct: entry.usagePct, memUsedPct: entry.memUsedPct })),
      process: {
        pid: process.pid,
        cpuPct: r2(procCpuPct),
        rssBytes: Math.max(0, Number(procMem.rss ?? 0)),
        heapUsedBytes: Math.max(0, Number(procMem.heapUsed ?? 0)),
        uptimeSec: safeProcessUptime(),
      },
    }
  }

  /** Push one entry into the bounded ring buffer. */
  function pushHistory(entry) {
    history.push(entry)
    while (history.length > historyLimit) history.shift()
  }

  /**
   * Take one sample. Safe to call directly (tests) or from the interval timer.
   * @returns {object} the latest CpuSnapshot
   */
  function sample() {
    try {
      const state = readState()
      const previous = lastState
      lastState = state
      if (previous === null) {
        // Priming sample: no interval elapsed yet, report zeros.
        const coreCount = state.times.cores.length > 0 ? state.times.cores.length : osCoreCount()
        const cpu = emptyCpuPercentages(coreCount)
        const memUsedPct = memUsedPctOf(state.memory)
        pushHistory({ t: state.at, usagePct: cpu.usagePct, memUsedPct })
        latest = buildSnapshot(state, cpu, state.memory, 0)
        return latest
      }
      const cpu = cpuPercentages(previous.times, state.times)
      const memUsedPct = memUsedPctOf(state.memory)
      pushHistory({ t: state.at, usagePct: cpu.usagePct, memUsedPct })
      const deltaMs = Math.max(1, state.at - previous.at)
      const procDeltaUs =
        Math.max(0, Number(state.procCpu?.user ?? 0) - Number(previous.procCpu?.user ?? 0)) +
        Math.max(0, Number(state.procCpu?.system ?? 0) - Number(previous.procCpu?.system ?? 0))
      const procCpuPct = (procDeltaUs / (deltaMs * 1000)) * 100
      latest = buildSnapshot(state, cpu, state.memory, procCpuPct)
      return latest
    } catch {
      // Never throw out of the sampler: fall back to a zeroed snapshot.
      const state = {
        at: now(),
        times: emptyCpuTimes(),
        memory: { totalBytes: 0, usedBytes: 0 },
        procCpu: { user: 0, system: 0 },
        procMem: { rss: 0, heapUsed: 0 },
      }
      latest = buildSnapshot(state, emptyCpuPercentages(0), state.memory, 0)
      return latest
    }
  }

  /** Start sampling every `intervalMs`; idempotent. */
  function start() {
    if (timer !== null) return
    sample()
    timer = setInterval(() => {
      sample()
    }, intervalMs)
    // Never keep a process alive (or a test runner from exiting) just for stats.
    if (typeof timer?.unref === 'function') timer.unref()
  }

  /** Stop the interval timer; idempotent. */
  function stop() {
    if (timer === null) return
    clearInterval(timer)
    timer = null
  }

  /** Latest snapshot; reads one if the sampler never ran. */
  function snapshot() {
    if (latest !== null) return latest
    try {
      const state = readState()
      const coreCount = state.times.cores.length > 0 ? state.times.cores.length : osCoreCount()
      return buildSnapshot(state, emptyCpuPercentages(coreCount), state.memory, 0)
    } catch {
      return buildSnapshot(
        { at: now(), memory: { totalBytes: 0, usedBytes: 0 }, procMem: { rss: 0, heapUsed: 0 } },
        emptyCpuPercentages(0),
        { totalBytes: 0, usedBytes: 0 },
        0,
      )
    }
  }

  return {
    start,
    stop,
    sample,
    snapshot,
    getHistory: () => history.map((entry) => ({ ...entry })),
    isRunning: () => timer !== null,
    intervalMs,
    historyLimit,
  }
}
