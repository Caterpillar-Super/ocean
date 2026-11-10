/**
 * Persistent plugin configuration + read-only account balance.
 *
 * The ONLY file this plugin ever writes is `<DSH_HOME>/session-stats/config.json`
 * (monthly budget). Everything else under DSH_HOME is opened read-only.
 *
 * Balance is read opportunistically from the dsh-whale-widget local ledger
 * `<DSH_HOME>/.dshw-usage.json`; a missing/corrupt ledger must never break the
 * overview — it simply yields `null`.
 */

import fs from 'node:fs'
import path from 'node:path'
import { beijingDayStartMs, isValidDayString } from './time.js'
import { clampNumber, round2 } from './pricing.js'

/** Directory (under DSH_HOME) holding this plugin's own state. */
export const CONFIG_DIR_NAME = 'session-stats'

/** File name of the persisted plugin config. */
export const CONFIG_FILE_NAME = 'config.json'

/** Budget default used when no config has been written yet (CNY per month). */
export const DEFAULT_MONTHLY_BUDGET_CNY = 50

/** Minimum accepted monthly budget (CNY). */
export const MIN_MONTHLY_BUDGET_CNY = 0

/** Maximum accepted monthly budget (CNY). */
export const MAX_MONTHLY_BUDGET_CNY = 100000

/** Balance ledger file written by the dsh-whale-widget plugin. */
export const USAGE_LEDGER_FILE = '.dshw-usage.json'

/** Attribution string returned with the balance value. */
export const BALANCE_SOURCE = 'dsh-whale-widget 本地用量账本'

/** Absolute directory for this plugin's state. */
export function configDir(dshHome) {
  return path.join(String(dshHome ?? ''), CONFIG_DIR_NAME)
}

/** Absolute path of the persisted config file. */
export function configPath(dshHome) {
  return path.join(configDir(dshHome), CONFIG_FILE_NAME)
}

/**
 * Normalize a validated numeric budget: clamp to [0, 100000], round to 2 dp.
 * @param {number} value finite number
 * @returns {number}
 */
export function normalizeMonthlyBudget(value) {
  return round2(clampNumber(value, MIN_MONTHLY_BUDGET_CNY, MAX_MONTHLY_BUDGET_CNY))
}

/**
 * Read the persisted budget config. Missing or corrupt config falls back to
 * the defaults (never throws).
 * @param {string} dshHome
 * @returns {{monthlyBudgetCny:number, currency:'CNY'}}
 */
export function readBudgetConfig(dshHome) {
  try {
    const raw = fs.readFileSync(configPath(dshHome), 'utf8')
    const parsed = JSON.parse(raw)
    const budget = parsed?.monthlyBudgetCny
    // Be lenient on hand-edited files (numeric strings) but never trust junk.
    const numeric = typeof budget === 'number' ? budget : typeof budget === 'string' && budget.trim() !== '' ? Number(budget) : Number.NaN
    if (Number.isFinite(numeric)) {
      return { monthlyBudgetCny: normalizeMonthlyBudget(numeric), currency: 'CNY' }
    }
  } catch {
    // Missing file is the normal first-run state; corrupt JSON is tolerated.
  }
  return { monthlyBudgetCny: DEFAULT_MONTHLY_BUDGET_CNY, currency: 'CNY' }
}

/**
 * Persist the monthly budget. Creates `<DSH_HOME>/session-stats/` when needed,
 * writes atomically (temp file + rename) with owner-only permissions, and
 * returns the saved config. Throws only on real filesystem failures — the HTTP
 * handler turns that into an error envelope.
 * @param {string} dshHome
 * @param {number} monthlyBudgetCny already validated finite number
 * @returns {{monthlyBudgetCny:number, currency:'CNY'}}
 */
export function writeBudgetConfig(dshHome, monthlyBudgetCny) {
  const value = normalizeMonthlyBudget(monthlyBudgetCny)
  const dir = configDir(dshHome)
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
  const file = configPath(dshHome)
  const tmp = path.join(dir, `.${CONFIG_FILE_NAME}.${process.pid}.${Date.now()}.tmp`)
  const payload = {
    monthlyBudgetCny: value,
    currency: 'CNY',
    updatedAt: new Date().toISOString(),
  }
  try {
    fs.writeFileSync(tmp, `${JSON.stringify(payload, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 })
    fs.renameSync(tmp, file)
  } catch (error) {
    try {
      fs.unlinkSync(tmp)
    } catch {
      // nothing to clean up
    }
    throw error
  }
  return { monthlyBudgetCny: value, currency: 'CNY' }
}

/**
 * Read the optional account balance from the whale-widget ledger (read-only).
 * @param {string} dshHome
 * @returns {{cny:number, updatedAt:number|null, source:string}|null}
 */
export function readBalance(dshHome) {
  try {
    const raw = fs.readFileSync(path.join(String(dshHome ?? ''), USAGE_LEDGER_FILE), 'utf8')
    const parsed = JSON.parse(raw)
    if (parsed === null || typeof parsed !== 'object') return null
    const candidates = [parsed.lastBalance, parsed.balance]
    let cny = null
    for (const candidate of candidates) {
      const numeric = typeof candidate === 'number' ? candidate : typeof candidate === 'string' && candidate.trim() !== '' ? Number(candidate) : Number.NaN
      if (Number.isFinite(numeric)) {
        cny = round2(numeric)
        break
      }
    }
    if (cny === null) return null
    let updatedAt = null
    if (typeof parsed.date === 'string' && isValidDayString(parsed.date)) {
      updatedAt = beijingDayStartMs(parsed.date)
    }
    return { cny, updatedAt, source: BALANCE_SOURCE }
  } catch {
    return null
  }
}
