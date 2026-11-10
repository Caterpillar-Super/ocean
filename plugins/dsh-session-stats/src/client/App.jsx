/**
 * dsh-session-stats — dashboard page.
 *
 * A full main-column page registered under the `main` slot key
 * `dsh-session-stats`. It talks to the plugin's own host routes (same-origin,
 * cookie auth) and renders the real local session statistics:
 *
 *   header → KPI cards → token timeline (hand-written SVG) → session table → CPU
 *
 * No external libraries: React only (the shell provides it), all charts SVG/CSS.
 */
import React from 'react'
import {
  beijingDay,
  clamp,
  formatBalanceDate,
  formatBytes,
  formatClock,
  formatCny,
  formatCompact,
  formatDateTime,
  formatDayLabel,
  formatDayShort,
  formatElapsed,
  formatInt,
  formatMonth,
  formatPct,
  formatRelative,
  formatUptime,
  toNumber,
  todayBeijing,
  tokensTotal,
} from './format.js'

const OVERVIEW_INTERVAL_MS = 15000
const CPU_INTERVAL_MS = 2000
const RANGE_OPTIONS = [7, 14, 30]
const TABLE_PREVIEW_ROWS = 12
const MAX_CORES = 64
const GAUGE_RADIUS = 44
const GAUGE_CIRCUMFERENCE = 2 * Math.PI * GAUGE_RADIUS

const OVERVIEW_URL = '/api/session-stats/overview'
const CPU_URL = '/api/session-stats/cpu'
const CONFIG_URL = '/api/session-stats/config'

/* ── tiny inline icons (currentColor, aria-hidden) ─────────────────────── */

function IconBase({ size = 14, children, ...rest }) {
  return React.createElement(
    'svg',
    {
      width: size,
      height: size,
      viewBox: '0 0 16 16',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 1.4,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      'aria-hidden': 'true',
      focusable: 'false',
      ...rest,
    },
    children,
  )
}

function IconTokens({ size }) {
  return React.createElement(IconBase, { size }, [
    React.createElement('rect', { key: '1', x: 2, y: 8.5, width: 3, height: 5.5, rx: 1, fill: 'currentColor', stroke: 'none' }),
    React.createElement('rect', { key: '2', x: 6.5, y: 5, width: 3, height: 9, rx: 1, fill: 'currentColor', stroke: 'none', fillOpacity: 0.75 }),
    React.createElement('rect', { key: '3', x: 11, y: 2, width: 3, height: 12, rx: 1, fill: 'currentColor', stroke: 'none', fillOpacity: 0.5 }),
  ])
}

function IconSessions({ size }) {
  return React.createElement(IconBase, { size }, [
    React.createElement('rect', { key: '1', x: 2, y: 2.75, width: 12, height: 10.5, rx: 2.5 }),
    React.createElement('path', { key: '2', d: 'M4.5 6.25h7M4.5 9.5h4.5' }),
  ])
}

function IconCost({ size }) {
  return React.createElement(IconBase, { size }, [
    React.createElement('circle', { key: '1', cx: 8, cy: 8, r: 5.75 }),
    React.createElement('path', { key: '2', d: 'M9.75 5.9c-.4-.55-1.05-.85-1.8-.85-1 0-1.75.55-1.75 1.35 0 .8.65 1.2 1.85 1.45 1.1.25 1.7.6 1.7 1.4 0 .85-.8 1.4-1.85 1.4-.8 0-1.5-.3-1.95-.85M8 4.35v7.3' }),
  ])
}

function IconWallet({ size }) {
  return React.createElement(IconBase, { size }, [
    React.createElement('path', { key: '1', d: 'M2.25 5V4.25c0-.7.55-1.25 1.25-1.25h7.5c.7 0 1.25.55 1.25 1.25V5' }),
    React.createElement('rect', { key: '2', x: 2.25, y: 4.75, width: 11.5, height: 8, rx: 1.75 }),
    React.createElement('path', { key: '3', d: 'M10.75 8.75h.01' }),
  ])
}

function IconRefresh({ size }) {
  return React.createElement(IconBase, { size }, [
    React.createElement('path', { key: '1', d: 'M13.25 8a5.25 5.25 0 1 1-1.55-3.7' }),
    React.createElement('path', { key: '2', d: 'M13.5 2.75v3.1h-3.1' }),
  ])
}

function IconArrowLeft({ size }) {
  return React.createElement(IconBase, { size }, React.createElement('path', { d: 'M12.75 8H3.5m0 0 3.6-3.6M3.5 8l3.6 3.6' }))
}

function IconChevronRight({ size, className }) {
  return React.createElement(
    IconBase,
    { size, className, strokeWidth: 1.6 },
    React.createElement('path', { d: 'M6.25 3.25 10.75 8l-4.5 4.75' }),
  )
}

function IconCpu({ size }) {
  return React.createElement(IconBase, { size }, [
    React.createElement('rect', { key: '1', x: 3.75, y: 3.75, width: 8.5, height: 8.5, rx: 1.5 }),
    React.createElement('rect', { key: '2', x: 6.25, y: 6.25, width: 3.5, height: 3.5, rx: 0.75 }),
    React.createElement('path', { key: '3', d: 'M6 1.75v2M10 1.75v2M6 12.25v2M10 12.25v2M1.75 6h2M1.75 10h2M12.25 6h2M12.25 10h2' }),
  ])
}

function IconAlert({ size = 16 }) {
  return React.createElement(IconBase, { size }, [
    React.createElement('circle', { key: '1', cx: 8, cy: 8, r: 6 }),
    React.createElement('path', { key: '2', d: 'M8 4.9v4M8 11.15h.01' }),
  ])
}

function IconEmpty({ size = 30 }) {
  return React.createElement(
    IconBase,
    { size, strokeWidth: 1.1 },
    [
      React.createElement('rect', { key: '1', x: 2.5, y: 2.5, width: 11, height: 11, rx: 2.5 }),
      React.createElement('path', { key: '2', d: 'M5.5 10.5v-2M8 10.5V6.5M10.5 10.5V8' }),
    ],
  )
}

/* ── HTTP helpers (envelope { ok, value } / { ok:false, error }) ─────────── */

async function readJson(url, options) {
  const response = await fetch(url, { credentials: 'same-origin', ...options })
  let payload = null
  try {
    payload = await response.json()
  } catch {
    payload = null
  }
  if (!response.ok) {
    const message = payload?.error?.message
    throw new Error(typeof message === 'string' && message !== '' ? message : `请求失败（HTTP ${response.status}）`)
  }
  if (payload === null || payload.ok !== true) {
    const message = payload?.error?.message
    throw new Error(typeof message === 'string' && message !== '' ? message : '响应格式异常')
  }
  return payload.value
}

function writeJson(url, body) {
  return readJson(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
}

function messageOf(error) {
  if (error instanceof Error && error.message !== '') return error.message
  if (typeof error === 'string' && error !== '') return error
  return '未知错误'
}

/* ── data hooks ─────────────────────────────────────────────────────────── */

/**
 * Poll the overview every 15 s while mounted. `nonce` is the manual-refresh
 * trigger (and also bumps refresh of the CPU snapshot). Errors keep the last
 * good snapshot and surface as a banner; only a first-load failure stalls the page.
 */
function useOverview(days, nonce) {
  const [state, setState] = React.useState({ status: 'loading', data: null, error: null })
  const [refreshing, setRefreshing] = React.useState(false)

  React.useEffect(() => {
    let alive = true
    let controller = null
    const manual = nonce > 0

    const run = async (isManual) => {
      if (controller !== null) controller.abort()
      const mine = new AbortController()
      controller = mine
      if (isManual) setRefreshing(true)
      try {
        const value = await readJson(`${OVERVIEW_URL}?days=${days}`, { signal: mine.signal })
        if (!alive) return
        setState((prev) => ({ status: 'ready', data: value ?? prev.data, error: null }))
      } catch (error) {
        if (!alive || mine.signal.aborted) return
        const message = messageOf(error)
        setState((prev) => (prev.data === null ? { status: 'error', data: null, error: message } : { ...prev, error: message }))
      } finally {
        if (alive && isManual) setRefreshing(false)
      }
    }

    setState((prev) => (prev.data === null ? { status: 'loading', data: null, error: null } : prev))
    run(manual)

    const timer = window.setInterval(() => {
      if (typeof document === 'undefined' || !document.hidden) run(false)
    }, OVERVIEW_INTERVAL_MS)
    const onVisibility = () => {
      if (typeof document === 'undefined' || !document.hidden) run(false)
    }
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility)

    return () => {
      alive = false
      window.clearInterval(timer)
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility)
      if (controller !== null) controller.abort()
    }
  }, [days, nonce])

  return { state, refreshing }
}

/** Poll the CPU snapshot every 2 s while mounted; keeps the last data on failure. */
function useCpu(nonce) {
  const [state, setState] = React.useState({ data: null, error: null })

  React.useEffect(() => {
    let alive = true
    let controller = null

    const run = async () => {
      if (controller !== null) controller.abort()
      const mine = new AbortController()
      controller = mine
      try {
        const value = await readJson(CPU_URL, { signal: mine.signal })
        if (!alive) return
        setState({ data: value ?? null, error: null })
      } catch (error) {
        if (!alive || mine.signal.aborted) return
        setState((prev) => ({ data: prev.data, error: messageOf(error) }))
      }
    }

    run()
    const timer = window.setInterval(() => {
      if (typeof document === 'undefined' || !document.hidden) run()
    }, CPU_INTERVAL_MS)
    const onVisibility = () => {
      if (typeof document === 'undefined' || !document.hidden) run()
    }
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility)

    return () => {
      alive = false
      window.clearInterval(timer)
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility)
      if (controller !== null) controller.abort()
    }
  }, [nonce])

  return state
}

/** Measure an element's inline width (chart + sparkline); fallback when unsupported. */
function useElementWidth(ref, fallback) {
  const [width, setWidth] = React.useState(fallback)
  React.useEffect(() => {
    const element = ref.current
    if (element === null || typeof ResizeObserver === 'undefined') return undefined
    const observer = new ResizeObserver(() => {
      const next = element.clientWidth
      if (next <= 0) return
      setWidth((prev) => (Math.abs(prev - next) < 0.5 ? prev : next))
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref])
  return width
}

/* ── math helpers for the hand-drawn charts ────────────────────────────── */

function niceStep(value) {
  const n = Math.max(Math.abs(value), 1e-9)
  const exponent = Math.floor(Math.log10(n))
  const base = Math.pow(10, exponent)
  const fraction = n / base
  const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10
  return nice * base
}

function niceScale(maxValue, tickCount) {
  const dataMax = Math.max(0, maxValue)
  const step = niceStep(Math.max(dataMax, 1e-9) / Math.max(1, tickCount))
  const max = Math.max(step, Math.ceil(dataMax / step - 1e-9) * step)
  return { max, step }
}

function tickValues(scale, includeZero) {
  const values = []
  const count = Math.round(scale.max / scale.step)
  for (let i = includeZero ? 0 : 1; i <= count; i += 1) values.push(i * scale.step)
  return values
}

function levelOf(pct, warn, hot) {
  return pct >= hot ? 'hot' : pct >= warn ? 'warn' : 'ok'
}

/* ── page ──────────────────────────────────────────────────────────────── */

export function DashboardPage(props) {
  const backToConversation = typeof props?.backToConversation === 'function' ? props.backToConversation : null
  const [days, setDays] = React.useState(30)
  const [nonce, setNonce] = React.useState(0)
  const overview = useOverview(days, nonce)
  const cpu = useCpu(nonce)
  const data = overview.state.data
  const hasData = data !== null
  const empty = hasData && toNumber(data?.totals?.sessions) === 0

  const refresh = React.useCallback(() => setNonce((value) => value + 1), [])

  return React.createElement(
    'div',
    { className: 'dss-page' },
    React.createElement(
      'div',
      { className: 'dss-inner' },
      React.createElement(PageHeader, {
        days,
        onDaysChange: setDays,
        onRefresh: refresh,
        refreshing: overview.refreshing,
        onBack: backToConversation,
        scan: data?.scan ?? null,
      }),

      hasData && overview.state.error !== null
        ? React.createElement(StaleBanner, { message: overview.state.error, onRetry: refresh })
        : null,

      !hasData
        ? overview.state.status === 'error'
          ? React.createElement(ErrorState, { message: overview.state.error ?? '读取失败', onRetry: refresh })
          : React.createElement(LoadingState, null)
        : null,

      empty ? React.createElement(EmptyState, { scan: data.scan ?? null }) : null,

      hasData && !empty
        ? React.createElement(KpiCards, { data, onBudgetSaved: refresh })
        : null,

      hasData && !empty
        ? React.createElement(TokenTimeline, {
            timeline: data.timeline ?? [],
            rangeDays: days,
            models: data.models ?? [],
            pricing: data.pricing ?? null,
          })
        : null,

      hasData && !empty ? React.createElement(SessionsTable, { sessions: data.sessions ?? [] }) : null,

      React.createElement(CpuSection, { snapshot: cpu.data, error: cpu.error }),

      hasData ? React.createElement(PageFooter, { data }) : null,
    ),
  )
}

/* ── header ────────────────────────────────────────────────────────────── */

function PageHeader({ days, onDaysChange, onRefresh, refreshing, onBack, scan }) {
  return React.createElement(
    'header',
    { className: 'dss-header' },
    React.createElement(
      'div',
      { className: 'dss-title-group' },
      React.createElement('h1', { className: 'dss-title' }, '会话统计'),
      React.createElement(
        'p',
        { className: 'dss-subtitle' },
        '本机真实会话数据 · 只读分析',
        scan !== null && toNumber(scan.sessionFiles) > 0
          ? React.createElement(
              React.Fragment,
              null,
              React.createElement('span', { className: 'dss-dot' }, '·'),
              `已扫描 ${formatInt(scan.sessionFiles)} 个会话文件`,
            )
          : null,
      ),
    ),
    React.createElement(
      'div',
      { className: 'dss-header-actions' },
      React.createElement(
        'div',
        { className: 'dss-segmented', role: 'group', 'aria-label': '统计区间' },
        RANGE_OPTIONS.map((option) =>
          React.createElement(
            'button',
            {
              key: option,
              type: 'button',
              className: 'dss-seg',
              'aria-pressed': days === option,
              onClick: () => onDaysChange(option),
            },
            `${option} 天`,
          ),
        ),
      ),
      React.createElement(
        'button',
        {
          type: 'button',
          className: 'dss-btn',
          onClick: onRefresh,
          disabled: refreshing === true,
          title: '重新扫描会话日志并刷新',
        },
        React.createElement('span', { className: refreshing === true ? 'dss-spin' : undefined }, React.createElement(IconRefresh, { size: 13 })),
        '刷新',
      ),
      onBack !== null
        ? React.createElement(
            'button',
            { type: 'button', className: 'dss-btn dss-btn--ghost', onClick: onBack, title: '返回会话视图' },
            React.createElement(IconArrowLeft, { size: 13 }),
            '返回会话',
          )
        : null,
    ),
  )
}

/* ── states ────────────────────────────────────────────────────────────── */

function StaleBanner({ message, onRetry }) {
  return React.createElement(
    'div',
    { className: 'dss-notice dss-notice--error', role: 'status' },
    React.createElement(IconAlert, { size: 15 }),
    React.createElement(
      'div',
      { className: 'dss-notice-body' },
      React.createElement('strong', null, '刷新失败，当前展示上次数据'),
      message,
    ),
    React.createElement('button', { type: 'button', className: 'dss-btn', onClick: onRetry }, '重试'),
  )
}

function ErrorState({ message, onRetry }) {
  return React.createElement(
    'div',
    { className: 'dss-card dss-notice dss-notice--error', role: 'alert' },
    React.createElement(IconAlert, { size: 17 }),
    React.createElement(
      'div',
      { className: 'dss-notice-body' },
      React.createElement('strong', null, '无法读取会话统计'),
      React.createElement('span', null, message),
      React.createElement(
        'div',
        { className: 'dss-notice-actions' },
        React.createElement('button', { type: 'button', className: 'dss-btn dss-btn--primary', onClick: onRetry }, '重新加载'),
        React.createElement('span', { className: 'dss-muted' }, '请确认 DSH Web 服务正在运行，且该插件已启用。'),
      ),
    ),
  )
}

function EmptyState({ scan }) {
  const errors = Array.isArray(scan?.errors) ? scan.errors : []
  return React.createElement(
    'div',
    { className: 'dss-card dss-empty' },
    React.createElement(IconEmpty, { size: 30 }),
    React.createElement('h2', { className: 'dss-empty-title' }, '还没有可统计的会话'),
    React.createElement(
      'p',
      { className: 'dss-empty-hint' },
      '尚未在本机 DSH 会话目录中发现会话日志。开始使用 DSH 对话后，这里会自动汇总 token 消耗、成本与会话明细。',
    ),
    React.createElement(
      'p',
      { className: 'dss-empty-hint' },
      '查找位置：',
      React.createElement('code', null, '~/.dsh/sessions/*/*/session.v4.jsonl.zstd'),
    ),
    errors.length > 0
      ? React.createElement(
          'p',
          { className: 'dss-empty-hint', title: errors.join('\n') },
          `扫描期间有 ${errors.length} 个文件读取失败，已跳过。`,
        )
      : null,
  )
}

function LoadingState() {
  const card = (key) =>
    React.createElement(
      'div',
      { key, className: 'dss-card dss-skeleton-card' },
      React.createElement('div', { className: 'dss-skeleton dss-skeleton-line', style: { width: '42%' } }),
      React.createElement('div', { className: 'dss-skeleton dss-skeleton-line', style: { width: '68%', height: 26 } }),
      React.createElement('div', { className: 'dss-skeleton dss-skeleton-line', style: { width: '85%' } }),
    )
  return React.createElement(
    React.Fragment,
    null,
    React.createElement(
      'div',
      { className: 'dss-kpis' },
      [0, 1, 2, 3].map((index) => card(`kpi-${index}`)),
    ),
    React.createElement(
      'div',
      { className: 'dss-card dss-skeleton-card' },
      React.createElement('div', { className: 'dss-skeleton dss-skeleton-line', style: { width: '22%' } }),
      React.createElement('div', { className: 'dss-skeleton dss-skeleton-line', style: { height: 168, borderRadius: 10 } }),
    ),
    React.createElement(
      'div',
      { className: 'dss-loading-text' },
      React.createElement(IconRefresh, { size: 14 }),
      '正在读取本机会话日志…',
    ),
  )
}

/* ── KPI cards ─────────────────────────────────────────────────────────── */

function KpiCards({ data, onBudgetSaved }) {
  const totals = data?.totals ?? {}
  const tokens = totals.tokens ?? {}
  const sessions = Array.isArray(data?.sessions) ? data.sessions : []
  const total = tokensTotal(tokens)
  const cacheRead = toNumber(tokens.cacheRead)
  const cacheShare = total > 0 ? (cacheRead / total) * 100 : 0
  const activeDays = Math.max(0, toNumber(totals.activeDays))
  const cost = toNumber(totals.costCny)
  const avgCost = activeDays > 0 ? cost / activeDays : 0
  const today = todayBeijing()
  const todayActive = sessions.filter((session) => beijingDay(session?.lastActivityAt) === today).length
  const lastActive = sessions.reduce((max, session) => Math.max(max, toNumber(session?.lastActivityAt)), 0)
  const budget = data?.budget ?? {}
  const balance = data?.balance ?? null
  const pricing = data?.pricing ?? null

  return React.createElement(
    'div',
    { className: 'dss-kpis' },
    React.createElement(
      'div',
      { className: 'dss-card dss-kpi' },
      React.createElement('div', { className: 'dss-kpi-label' }, React.createElement(IconTokens, { size: 14 }), React.createElement('span', null, '总 token 消耗')),
      React.createElement(
        'div',
        { className: 'dss-kpi-value' },
        formatCompact(total),
        React.createElement('small', null, 'tokens'),
      ),
      React.createElement(
        'div',
        { className: 'dss-kpi-sub' },
        `输入 ${formatCompact(tokens.input)} · 缓存 ${formatCompact(cacheRead)} · 输出 ${formatCompact(tokens.output)}`,
      ),
      React.createElement('div', { className: 'dss-kpi-sub dss-kpi-sub--tight' }, `缓存命中占比 ${formatPct(cacheShare, 1)}`),
    ),

    React.createElement(
      'div',
      { className: 'dss-card dss-kpi' },
      React.createElement('div', { className: 'dss-kpi-label' }, React.createElement(IconSessions, { size: 14 }), React.createElement('span', null, '会话数量')),
      React.createElement(
        'div',
        { className: 'dss-kpi-value' },
        formatInt(totals.sessions),
        React.createElement('small', null, '个会话'),
      ),
      React.createElement('div', { className: 'dss-kpi-sub' }, `今日活跃 ${formatInt(todayActive)} 个 · 覆盖 ${formatInt(activeDays)} 个活跃日`),
      React.createElement('div', { className: 'dss-kpi-sub dss-kpi-sub--tight' }, `最近活跃 ${lastActive > 0 ? formatRelative(lastActive) : '—'}`),
    ),

    React.createElement(
      'div',
      { className: 'dss-card dss-kpi' },
      React.createElement('div', { className: 'dss-kpi-label' }, React.createElement(IconCost, { size: 14 }), React.createElement('span', null, '估算成本')),
      React.createElement(
        'div',
        { className: 'dss-kpi-value' },
        formatCny(cost),
        React.createElement('small', null, '估算'),
      ),
      React.createElement(
        'div',
        { className: 'dss-kpi-sub', title: pricing?.note ?? undefined },
        '按 DeepSeek 官方价目估算',
      ),
      React.createElement(
        'div',
        { className: 'dss-kpi-sub dss-kpi-sub--tight' },
        `覆盖 ${formatInt(activeDays)} 个活跃日 · 日均 ${formatCny(avgCost)}`,
      ),
    ),

    React.createElement(BudgetCard, { budget, balance, onSaved: onBudgetSaved }),
  )
}

function BudgetCard({ budget, balance, onSaved }) {
  const monthlyBudget = Math.max(0, toNumber(budget?.monthlyBudgetCny))
  const monthSpent = Math.max(0, toNumber(budget?.monthSpentCny))
  const remaining = toNumber(budget?.remainingCny)
  const usedPct = clamp(toNumber(budget?.usedPct), 0, 100)
  const hasBudget = monthlyBudget > 0
  const level = levelOf(usedPct, 80, 100)
  const balanceDate = formatBalanceDate(balance?.updatedAt)
  const [editing, setEditing] = React.useState(false)
  const [draft, setDraft] = React.useState('')
  const [saving, setSaving] = React.useState(false)
  const [feedback, setFeedback] = React.useState(null)
  const feedbackTimer = React.useRef(null)

  React.useEffect(
    () => () => {
      if (feedbackTimer.current !== null) window.clearTimeout(feedbackTimer.current)
    },
    [],
  )

  const flash = (kind, text) => {
    setFeedback({ kind, text })
    if (feedbackTimer.current !== null) window.clearTimeout(feedbackTimer.current)
    feedbackTimer.current = window.setTimeout(() => setFeedback(null), 3600)
  }

  const startEdit = () => {
    setDraft(hasBudget ? String(monthlyBudget) : '')
    setFeedback(null)
    setEditing(true)
  }

  const cancelEdit = () => {
    setEditing(false)
    setFeedback(null)
  }

  const save = async () => {
    const value = Number(draft)
    if (!Number.isFinite(value) || value < 0 || value > 100000) {
      flash('error', '请输入 0–100000 之间的金额')
      return
    }
    setSaving(true)
    setFeedback(null)
    try {
      await writeJson(CONFIG_URL, { monthlyBudgetCny: Math.round(value * 100) / 100 })
      setSaving(false)
      setEditing(false)
      flash('ok', `已保存预算 ${formatCny(value)}`)
      onSaved?.()
    } catch (error) {
      setSaving(false)
      flash('error', `保存失败：${messageOf(error)}`)
    }
  }

  const onKeyDown = (event) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      save()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      cancelEdit()
    }
  }

  return React.createElement(
    'div',
    { className: 'dss-card dss-kpi' },
    React.createElement('div', { className: 'dss-kpi-label' }, React.createElement(IconWallet, { size: 14 }), React.createElement('span', null, '本月预算')),
    React.createElement(
      'div',
      { className: 'dss-kpi-value' },
      formatCny(monthSpent),
      React.createElement('small', null, hasBudget ? `/ ${formatCny(monthlyBudget)}` : '未设预算'),
    ),
    hasBudget
      ? React.createElement(
          'div',
          { className: 'dss-progress', 'data-level': level },
          React.createElement('i', { style: { width: `${usedPct}%` } }),
        )
      : null,
    React.createElement(
      'div',
      { className: 'dss-kpi-sub' },
      hasBudget
        ? `${formatMonth(budget?.month)} · 已用 ${formatPct(usedPct, 1)} · 剩余 ${formatCny(Math.max(0, remaining))}`
        : `${formatMonth(budget?.month)} · 已消耗，设置预算后可跟踪进度`,
    ),
    balance !== null && toNumber(balance?.cny) !== 0
      ? React.createElement(
          'div',
          { className: 'dss-balance', title: balance?.source ?? '账户余额' },
          `账户余额 ${formatCny(balance?.cny)}`,
          balanceDate !== '' ? React.createElement(React.Fragment, null, ` · ${balanceDate}`) : null,
        )
      : null,
    React.createElement(
      'div',
      { className: 'dss-kpi-foot' },
      editing
        ? React.createElement(
            'div',
            { className: 'dss-budget-edit' },
            React.createElement('input', {
              className: 'dss-input',
              type: 'number',
              min: 0,
              max: 100000,
              step: 0.01,
              value: draft,
              'aria-label': '月度预算（人民币）',
              placeholder: '预算金额',
              onChange: (event) => setDraft(event.target.value),
              onKeyDown,
              autoFocus: true,
            }),
            React.createElement(
              'button',
              { type: 'button', className: 'dss-btn dss-btn--primary', onClick: save, disabled: saving === true },
              saving === true ? '保存中…' : '保存',
            ),
            React.createElement('button', { type: 'button', className: 'dss-btn dss-btn--ghost', onClick: cancelEdit, disabled: saving === true }, '取消'),
          )
        : React.createElement(
            'div',
            { className: 'dss-budget-edit' },
            React.createElement(
              'button',
              { type: 'button', className: 'dss-link-btn', onClick: startEdit },
              hasBudget ? '调整预算' : '设置月度预算',
            ),
            feedback !== null
              ? React.createElement('span', { className: 'dss-feedback', 'data-kind': feedback.kind }, feedback.text)
              : null,
          ),
    ),
  )
}

/* ── token timeline (hand-written SVG) ─────────────────────────────────── */

function TokenTimeline({ timeline, rangeDays, models, pricing }) {
  const wrapRef = React.useRef(null)
  const width = useElementWidth(wrapRef, 920)
  const [hoverIndex, setHoverIndex] = React.useState(null)
  const chartHeight = width < 560 ? 196 : 236
  const padding = { top: 16, right: 46, bottom: 26, left: 46 }
  const innerWidth = Math.max(40, width - padding.left - padding.right)
  const innerHeight = chartHeight - padding.top - padding.bottom

  const series = (Array.isArray(timeline) ? timeline : []).map((bucket) => {
    const tokens = bucket?.tokens ?? {}
    const input = toNumber(tokens.input)
    const cache = toNumber(tokens.cacheRead)
    const output = toNumber(tokens.output)
    const total = tokensTotal({ ...tokens, input, cacheRead: cache, output })
    return {
      day: typeof bucket?.day === 'string' ? bucket.day : '',
      input,
      cache,
      output,
      stackTotal: input + cache + output,
      cost: toNumber(bucket?.costCny),
      messages: toNumber(bucket?.messages),
      sessions: toNumber(bucket?.sessions),
      total,
    }
  })
  const rangeTokens = series.reduce((sum, item) => sum + item.stackTotal, 0)
  const rangeCost = series.reduce((sum, item) => sum + item.cost, 0)
  const stackedMax = series.reduce((max, item) => Math.max(max, item.stackTotal), 0)
  const costMax = series.reduce((max, item) => Math.max(max, item.cost), 0)
  const tokenScale = niceScale(stackedMax, 4)
  const costScale = niceScale(costMax, 3)
  const tokenTicks = tickValues(tokenScale, true)
  const costTicks = tickValues(costScale, false)
  const band = innerWidth / Math.max(1, series.length)
  const barWidth = Math.max(2, Math.min(24, band * 0.62))
  const xOf = (index) => padding.left + band * (index + 0.5)
  const yOfTokens = (value) => padding.top + innerHeight - (value / tokenScale.max) * innerHeight
  const yOfCost = (value) => padding.top + innerHeight - (value / costScale.max) * innerHeight
  const labelStep = Math.max(1, Math.ceil(series.length / Math.max(2, Math.floor(innerWidth / 72))))
  const hovered = hoverIndex !== null && series[hoverIndex] !== undefined ? series[hoverIndex] : null
  const tooltipLeft = hoverIndex !== null && width > 0
    ? clamp(xOf(hoverIndex), Math.min(126, width / 2), Math.max(Math.min(126, width / 2), width - 126))
    : 0
  const costPoints = series.map((item, index) => `${xOf(index).toFixed(2)},${yOfCost(item.cost).toFixed(2)}`).join(' ')
  const rangeLabel = `近 ${rangeDays} 天`

  const barSegments = (item, index) => {
    let accumulated = 0
    const segments = []
    const add = (value, className) => {
      if (value <= 0) return
      const yBottom = yOfTokens(accumulated)
      accumulated += value
      const yTop = yOfTokens(accumulated)
      const height = Math.max(0.6, yBottom - yTop)
      segments.push(
        React.createElement('rect', {
          key: className,
          className,
          x: xOf(index) - barWidth / 2,
          y: yTop,
          width: barWidth,
          height,
          rx: Math.min(2, height / 2),
        }),
      )
    }
    add(item.input, 'dss-bar-input')
    add(item.cache, 'dss-bar-cache')
    add(item.output, 'dss-bar-output')
    return segments
  }

  return React.createElement(
    'section',
    { className: 'dss-card dss-section' },
    React.createElement(
      'div',
      { className: 'dss-section-head' },
      React.createElement(
        'div',
        { className: 'dss-section-title' },
        React.createElement('h2', null, 'Token 消耗时间线'),
        React.createElement('span', null, `${rangeLabel} · 每日堆叠 token 与估算成本`),
      ),
      React.createElement(
        'div',
        { className: 'dss-section-meta' },
        models.length > 0
          ? React.createElement(
              'div',
              { className: 'dss-chips' },
              models.slice(0, 3).map((model) =>
                React.createElement('span', { key: model?.model ?? 'model', className: 'dss-chip', title: `${formatCompact(model?.tokens)} tokens · ${formatCny(model?.costCny)}` }, model?.model ?? 'unknown'),
              ),
            )
          : null,
        React.createElement(
          'span',
          null,
          `合计 ${formatCompact(rangeTokens)} tokens · ${formatCny(rangeCost)}`,
        ),
      ),
    ),

    React.createElement(
      'div',
      { className: 'dss-chart', ref: wrapRef },
      React.createElement(
        'svg',
        {
          className: 'dss-chart-svg',
          width,
          height: chartHeight,
          viewBox: `0 0 ${width} ${chartHeight}`,
          role: 'img',
          'aria-label': `${rangeLabel}每日 token 消耗与成本`,
          'data-hover': hoverIndex !== null ? 'true' : 'false',
          onMouseLeave: () => setHoverIndex(null),
        },
        // horizontal grid + token axis
        tokenTicks.map((tick) =>
          React.createElement(
            'g',
            { key: `grid-${tick}` },
            React.createElement('line', {
              className: 'dss-grid',
              x1: padding.left,
              x2: width - padding.right,
              y1: yOfTokens(tick),
              y2: yOfTokens(tick),
            }),
            React.createElement(
              'text',
              { className: 'dss-axis', x: padding.left - 7, y: yOfTokens(tick) + 3, textAnchor: 'end' },
              formatCompact(tick),
            ),
          ),
        ),
        // right axis: estimated cost per day
        costTicks.map((tick) =>
          React.createElement(
            'text',
            {
              key: `cost-${tick}`,
              className: 'dss-axis dss-axis--right',
              x: width - padding.right + 7,
              y: yOfCost(tick) + 3,
              textAnchor: 'start',
            },
            `¥${tick < 0.01 ? tick.toFixed(3) : tick.toFixed(2)}`,
          ),
        ),
        // cost line
        series.length > 0
          ? React.createElement('polyline', { className: 'dss-cost-line', points: costPoints })
          : null,
        // stacked daily bars
        series.map((item, index) =>
          React.createElement('g', { key: item.day || `day-${index}`, className: 'dss-series', 'data-hover': hoverIndex === index ? 'true' : 'false' }, barSegments(item, index)),
        ),
        // cost marker on hover
        hovered !== null
          ? React.createElement('circle', { className: 'dss-cost-dot', cx: xOf(hoverIndex), cy: yOfCost(hovered.cost), r: 2.8 })
          : null,
        // day axis labels (always keep the last day labelled, even off-step;
        // drop the periodic label just before it so the last two never collide)
        series.map((item, index) =>
          index === series.length - 1 || (index % labelStep === 0 && series.length - 1 - index >= 2)
            ? React.createElement(
                'text',
                { key: `label-${item.day || index}`, className: 'dss-axis', x: xOf(index), y: chartHeight - 8, textAnchor: 'middle' },
                formatDayShort(item.day),
              )
            : null,
        ),
        // hover hit areas
        series.map((item, index) =>
          React.createElement('rect', {
            key: `hit-${item.day || index}`,
            className: 'dss-hover-cell',
            x: padding.left + band * index,
            y: padding.top,
            width: band,
            height: innerHeight,
            onMouseEnter: () => setHoverIndex(index),
            onMouseDown: () => setHoverIndex(index),
          }),
        ),
      ),
      series.length === 0
        ? React.createElement('div', { className: 'dss-chart-empty' }, '暂无数据')
        : rangeTokens === 0
          ? React.createElement('div', { className: 'dss-chart-empty' }, '该区间内暂无 token 消耗')
          : null,
      hovered !== null
        ? React.createElement(
            'div',
            { className: 'dss-tooltip', style: { left: `${tooltipLeft}px` }, role: 'status' },
            React.createElement(
              'div',
              { className: 'dss-tooltip-day' },
              formatDayLabel(hovered.day),
              React.createElement('span', null, `${formatInt(hovered.sessions)} 个会话`),
            ),
            React.createElement(
              'div',
              { className: 'dss-tooltip-row' },
              React.createElement('span', { className: 'dss-tooltip-key' }, React.createElement('i', { className: 'dss-swatch dss-swatch--input' }), '输入'),
              React.createElement('b', null, formatCompact(hovered.input)),
            ),
            React.createElement(
              'div',
              { className: 'dss-tooltip-row' },
              React.createElement('span', { className: 'dss-tooltip-key' }, React.createElement('i', { className: 'dss-swatch dss-swatch--cache' }), '缓存'),
              React.createElement('b', null, formatCompact(hovered.cache)),
            ),
            React.createElement(
              'div',
              { className: 'dss-tooltip-row' },
              React.createElement('span', { className: 'dss-tooltip-key' }, React.createElement('i', { className: 'dss-swatch dss-swatch--output' }), '输出'),
              React.createElement('b', null, formatCompact(hovered.output)),
            ),
            React.createElement(
              'div',
              { className: 'dss-tooltip-row dss-tooltip-cost' },
              React.createElement('span', null, '估算成本'),
              React.createElement('b', null, formatCny(hovered.cost)),
            ),
          )
        : null,
    ),

    React.createElement(
      'div',
      { className: 'dss-legend' },
      React.createElement('span', { className: 'dss-legend-item' }, React.createElement('i', { className: 'dss-swatch dss-swatch--input' }), '输入'),
      React.createElement('span', { className: 'dss-legend-item' }, React.createElement('i', { className: 'dss-swatch dss-swatch--cache' }), '缓存读取'),
      React.createElement('span', { className: 'dss-legend-item' }, React.createElement('i', { className: 'dss-swatch dss-swatch--output' }), '输出'),
      React.createElement(
        'span',
        { className: 'dss-legend-item', title: pricing?.note ?? undefined },
        React.createElement('i', { className: 'dss-swatch dss-swatch--cost' }),
        '估算成本（右轴）',
      ),
      React.createElement('span', { className: 'dss-legend-value' }, `峰值 ${formatCompact(stackedMax)} tokens/日`),
    ),
  )
}

/* ── sessions table ────────────────────────────────────────────────────── */

const SORT_COLUMNS = [
  { key: 'lastActivityAt', label: '最近活跃' },
  { key: 'tokens', label: 'Token' },
  { key: 'costCny', label: '成本' },
]

function sortValue(session, key) {
  if (key === 'tokens') return tokensTotal(session?.tokens)
  return toNumber(session?.[key])
}

function SessionsTable({ sessions }) {
  const [sort, setSort] = React.useState({ key: 'lastActivityAt', direction: 'desc' })
  const [expandedId, setExpandedId] = React.useState(null)
  const [showAll, setShowAll] = React.useState(false)
  const list = Array.isArray(sessions) ? sessions : []

  const sorted = React.useMemo(() => {
    const copy = list.slice()
    const factor = sort.direction === 'asc' ? 1 : -1
    copy.sort((a, b) => {
      const diff = sortValue(a, sort.key) - sortValue(b, sort.key)
      if (diff !== 0) return diff * factor
      return toNumber(b?.lastActivityAt) - toNumber(a?.lastActivityAt)
    })
    return copy
  }, [list, sort])

  const visible = showAll ? sorted : sorted.slice(0, TABLE_PREVIEW_ROWS)

  const toggleSort = (key) => {
    setSort((prev) => (prev.key === key ? { key, direction: prev.direction === 'desc' ? 'asc' : 'desc' } : { key, direction: 'desc' }))
  }

  const toggleRow = (id) => setExpandedId((prev) => (prev === id ? null : id))

  if (list.length === 0) {
    return React.createElement(
      'section',
      { className: 'dss-card dss-empty' },
      React.createElement(IconEmpty, { size: 26 }),
      React.createElement('h2', { className: 'dss-empty-title' }, '暂无会话明细'),
      React.createElement('p', { className: 'dss-empty-hint' }, '当前统计区间内没有可展示的会话。'),
    )
  }

  return React.createElement(
    'section',
    { className: 'dss-card dss-section' },
    React.createElement(
      'div',
      { className: 'dss-section-head' },
      React.createElement(
        'div',
        { className: 'dss-section-title' },
        React.createElement('h2', null, '各会话用量'),
        React.createElement('span', null, `共 ${formatInt(list.length)} 个会话 · 点击行展开明细`),
      ),
      React.createElement(
        'div',
        { className: 'dss-section-meta' },
        React.createElement('span', null, `按${SORT_COLUMNS.find((column) => column.key === sort.key)?.label ?? ''}${sort.direction === 'desc' ? '降序' : '升序'}`),
      ),
    ),
    React.createElement(
      'div',
      { className: 'dss-table-wrap' },
      React.createElement(
        'table',
        { className: 'dss-table' },
        React.createElement(
          'thead',
          null,
          React.createElement(
            'tr',
            null,
            React.createElement('th', { scope: 'col' }, '会话'),
            React.createElement('th', { scope: 'col' }, '消息'),
            SORT_COLUMNS.map((column) =>
              React.createElement(
                'th',
                { key: column.key, scope: 'col', className: column.key === 'lastActivityAt' ? undefined : 'dss-th-right' },
                React.createElement(
                  'button',
                  {
                    type: 'button',
                    className: 'dss-th-sort',
                    'data-active': sort.key === column.key,
                    'aria-label': `按${column.label}排序`,
                    onClick: () => toggleSort(column.key),
                  },
                  column.label,
                  React.createElement(
                    'span',
                    { className: 'dss-sort-icon', 'aria-hidden': 'true' },
                    sort.key === column.key ? (sort.direction === 'desc' ? '↓' : '↑') : '↕',
                  ),
                ),
              ),
            ),
          ),
        ),
        React.createElement(
          'tbody',
          null,
          visible.map((session) => {
            const id = session?.id ?? session?.directory ?? 'session'
            const open = expandedId === id
            const total = tokensTotal(session?.tokens)
            return React.createElement(
              React.Fragment,
              { key: id },
              React.createElement(
                'tr',
                {
                  className: 'dss-row',
                  'data-open': open,
                  tabIndex: 0,
                  'aria-expanded': open,
                  onClick: () => toggleRow(id),
                  onKeyDown: (event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      toggleRow(id)
                    }
                  },
                },
                React.createElement(
                  'td',
                  null,
                  React.createElement(
                    'div',
                    { className: 'dss-cell-session' },
                    React.createElement(IconChevronRight, { size: 12, className: 'dss-chevron' }),
                    React.createElement(
                      'div',
                      { className: 'dss-session-name' },
                      React.createElement('span', { className: 'dss-session-title', title: session?.title ?? '' }, session?.title || '未命名会话'),
                      React.createElement(
                        'span',
                        { className: 'dss-session-ws', title: session?.workspace ?? '' },
                        session?.workspaceLabel || session?.workspace || '未知工作区',
                      ),
                    ),
                  ),
                ),
                React.createElement(
                  'td',
                  { className: 'dss-num' },
                  `${formatInt(session?.userMessages)} / ${formatInt(session?.assistantMessages)}`,
                ),
                React.createElement('td', { className: 'dss-num dss-td-right', title: `${formatInt(total)} tokens` }, formatCompact(total)),
                React.createElement('td', { className: 'dss-num dss-td-right' }, formatCny(session?.costCny)),
                React.createElement(
                  'td',
                  { className: 'dss-num', title: formatDateTime(session?.lastActivityAt) },
                  formatRelative(session?.lastActivityAt),
                ),
              ),
              open ? React.createElement(SessionDetailRow, { session, columnCount: 5 }) : null,
            )
          }),
        ),
      ),
    ),
    React.createElement(
      'div',
      { className: 'dss-table-foot' },
      React.createElement(
        'span',
        null,
        list.length > TABLE_PREVIEW_ROWS && !showAll
          ? `显示最近 ${TABLE_PREVIEW_ROWS} 个会话`
          : `已显示 ${formatInt(visible.length)} 个会话`,
      ),
      list.length > TABLE_PREVIEW_ROWS
        ? React.createElement(
            'button',
            { type: 'button', className: 'dss-btn dss-btn--ghost', onClick: () => setShowAll((value) => !value) },
            showAll ? '收起' : `显示全部 ${formatInt(list.length)} 个`,
          )
        : null,
    ),
  )
}

function SessionDetailRow({ session, columnCount }) {
  const tokens = session?.tokens ?? {}
  const daily = Array.isArray(session?.daily) ? session.daily : []
  const models = Array.isArray(session?.models) ? session.models : []
  const startedAt = toNumber(session?.firstActivityAt) || toNumber(session?.createdAt)
  const total = tokensTotal(tokens)
  const detailBlock = (label, value, title) =>
    React.createElement(
      'div',
      { className: 'dss-detail-block' },
      React.createElement('span', { className: 'dss-detail-label' }, label),
      React.createElement('span', { className: 'dss-detail-value', title: title ?? undefined }, value),
    )

  return React.createElement(
    'tr',
    { className: 'dss-detail' },
    React.createElement(
      'td',
      { colSpan: columnCount },
      React.createElement(
        'div',
        { className: 'dss-detail-body' },
        React.createElement(
          'div',
          { className: 'dss-detail-grid' },
          detailBlock(
            'Token 明细',
            `输入 ${formatCompact(tokens.input)} · 缓存 ${formatCompact(tokens.cacheRead)} · 输出 ${formatCompact(tokens.output)} · 合计 ${formatCompact(total)}`,
            `${formatInt(total)} tokens`,
          ),
          detailBlock(
            '交互',
            `用户 ${formatInt(session?.userMessages)} · 助手 ${formatInt(session?.assistantMessages)} · 轮次 ${formatInt(session?.turns)} · 工具调用 ${formatInt(session?.toolCalls)}`,
          ),
          detailBlock(
            '活跃区间',
            `${startedAt > 0 ? formatDateTime(startedAt) : '—'} 至 ${toNumber(session?.lastActivityAt) > 0 ? formatDateTime(session?.lastActivityAt) : '—'}`,
          ),
          detailBlock('模型', models.length > 0 ? models.join(' · ') : '—'),
          detailBlock('成本', formatCny(session?.costCny), '按消息自身时间戳的峰值/闲时价目估算'),
          React.createElement(
            'div',
            { className: 'dss-detail-block dss-detail-block--wide' },
            React.createElement('span', { className: 'dss-detail-label' }, '会话目录'),
            React.createElement('span', { className: 'dss-detail-value', title: session?.directory ?? '' }, session?.directory || '—'),
          ),
        ),
        React.createElement(
          'div',
          { className: 'dss-detail-daily' },
          React.createElement('span', { className: 'dss-detail-label' }, `每日用量${daily.length > 0 ? `（近 ${Math.min(daily.length, 21)} 天）` : ''}`),
          React.createElement(MiniBars, { daily }),
        ),
      ),
    ),
  )
}

function MiniBars({ daily }) {
  const rows = (Array.isArray(daily) ? daily : []).filter((row) => row !== null && typeof row === 'object' && typeof row.day === 'string').slice(-21)
  if (rows.length === 0) return React.createElement('span', { className: 'dss-muted' }, '暂无每日明细')
  const max = rows.reduce((value, row) => Math.max(value, toNumber(row.tokens)), 1)
  return React.createElement(
    'div',
    { className: 'dss-mini', role: 'img', 'aria-label': '该会话每日 token 用量' },
    rows.map((row) => {
      const tokens = toNumber(row.tokens)
      return React.createElement('span', {
        key: row.day,
        className: 'dss-mini-bar',
        style: { height: `${Math.max(2, (tokens / max) * 100)}%`, opacity: tokens > 0 ? 0.85 : 0.3 },
        title: `${row.day} · ${formatInt(tokens)} tokens · ${formatCny(row.costCny)} · ${formatInt(row.messages)} 条消息`,
      })
    }),
  )
}

/* ── CPU / memory monitoring ───────────────────────────────────────────── */

function CpuSection({ snapshot, error }) {
  const data = snapshot ?? null
  if (data === null) {
    return React.createElement(
      'section',
      { className: 'dss-card dss-section' },
      React.createElement(
        'div',
        { className: 'dss-section-head' },
        React.createElement(
          'div',
          { className: 'dss-section-title' },
          React.createElement('h2', null, 'CPU 监测'),
          React.createElement('span', null, '每 2 秒刷新'),
        ),
      ),
      error !== null
        ? React.createElement(
            'div',
            { className: 'dss-notice dss-notice--error' },
            React.createElement(IconAlert, { size: 15 }),
            React.createElement('div', { className: 'dss-notice-body' }, React.createElement('strong', null, '无法读取系统状态'), error),
          )
        : React.createElement(
            'div',
            { className: 'dss-loading-text' },
            React.createElement(IconRefresh, { size: 14 }),
            '正在读取系统状态…',
          ),
    )
  }

  const cpu = data.cpu ?? {}
  const host = data.host ?? {}
  const memory = data.memory ?? {}
  const processInfo = data.process ?? {}
  const history = Array.isArray(data.history) ? data.history : []
  const perCore = Array.isArray(cpu.perCore) ? cpu.perCore : []
  const usage = clamp(toNumber(cpu.usagePct), 0, 100)
  const level = levelOf(usage, 60, 85)
  const memoryPct = clamp(toNumber(memory.usedPct), 0, 100)
  const memoryLevel = levelOf(memoryPct, 75, 90)
  const loadavg = Array.isArray(host.loadavg) ? host.loadavg : [0, 0, 0]
  const cores = perCore.slice(0, MAX_CORES)
  const hiddenCores = Math.max(0, perCore.length - cores.length)
  const dashOffset = GAUGE_CIRCUMFERENCE * (1 - usage / 100)

  return React.createElement(
    'section',
    { className: 'dss-card dss-section' },
    React.createElement(
      'div',
      { className: 'dss-section-head' },
      React.createElement(
        'div',
        { className: 'dss-section-title' },
        React.createElement('h2', null, 'CPU 监测'),
        React.createElement('span', null, `每 2 秒刷新 · 采样 ${formatClock(data.sampledAt)}`),
      ),
      React.createElement(
        'div',
        { className: 'dss-section-meta' },
        React.createElement(
          'span',
          { className: 'dss-badge', 'data-kind': error !== null ? 'error' : 'live' },
          React.createElement('i', { className: 'dss-live-dot' }),
          error !== null ? '刷新异常' : '实时',
        ),
        React.createElement('span', null, `间隔 ${formatElapsed(data.intervalMs)}`),
        React.createElement('span', null, `${formatInt(host.cpus)} 核`),
      ),
    ),
    error !== null
      ? React.createElement(
          'div',
          { className: 'dss-notice dss-notice--error' },
          React.createElement(IconAlert, { size: 15 }),
          React.createElement('div', { className: 'dss-notice-body' }, React.createElement('strong', null, '刷新失败，展示上次采样'), error),
        )
      : null,
    React.createElement(
      'div',
      { className: 'dss-cpu-grid' },
      React.createElement(
        'div',
        { className: 'dss-gauge' },
        React.createElement(
          'div',
          { className: 'dss-gauge-ring', 'data-level': level },
          React.createElement(
            'svg',
            { viewBox: '0 0 102 102', 'aria-hidden': 'true' },
            React.createElement('circle', { className: 'dss-gauge-track', cx: 51, cy: 51, r: GAUGE_RADIUS }),
            React.createElement('circle', {
              className: 'dss-gauge-fill',
              cx: 51,
              cy: 51,
              r: GAUGE_RADIUS,
              strokeDasharray: GAUGE_CIRCUMFERENCE,
              strokeDashoffset: dashOffset,
            }),
          ),
          React.createElement(
            'div',
            { className: 'dss-gauge-center' },
            React.createElement('span', { className: 'dss-gauge-value' }, usage.toFixed(0), React.createElement('small', null, '%')),
            React.createElement('span', { className: 'dss-gauge-label' }, 'CPU 使用率'),
          ),
        ),
        React.createElement(
          'div',
          { className: 'dss-gauge-stats' },
          React.createElement(
            'div',
            { className: 'dss-stat-row' },
            React.createElement('span', null, '用户 / 系统'),
            React.createElement('b', null, `${formatPct(cpu.userPct, 1)} / ${formatPct(cpu.systemPct, 1)}`),
          ),
          React.createElement(
            'div',
            { className: 'dss-stat-row' },
            React.createElement('span', null, '空闲'),
            React.createElement('b', null, formatPct(cpu.idlePct, 1)),
          ),
          React.createElement(
            'div',
            { className: 'dss-stat-row' },
            React.createElement('span', null, '负载 1 / 5 / 15'),
            React.createElement('b', null, loadavg.map((value) => toNumber(value).toFixed(2)).join(' / ')),
          ),
          React.createElement(
            'div',
            { className: 'dss-stat-row' },
            React.createElement('span', null, '运行时长'),
            React.createElement('b', null, formatUptime(host.uptimeSec)),
          ),
          React.createElement(
            'div',
            { className: 'dss-stat-row', title: host.model ?? undefined },
            React.createElement('span', null, '处理器'),
            React.createElement('b', null, host.model || `${formatInt(host.cpus)} 核`),
          ),
        ),
      ),
      React.createElement(
        'div',
        { className: 'dss-cores' },
        React.createElement(
          'div',
          { className: 'dss-cores-head' },
          React.createElement('span', null, '各核心使用率'),
          React.createElement('span', null, hiddenCores > 0 ? `${formatInt(cores.length)} / ${formatInt(perCore.length)} 核` : `${formatInt(perCore.length)} 核`),
        ),
        React.createElement(
          'div',
          { className: 'dss-core-grid' },
          cores.map((value, index) =>
            React.createElement(
              'div',
              { key: `core-${index}`, className: 'dss-core', 'data-level': levelOf(toNumber(value), 60, 85), title: `核心 ${index} · ${formatPct(value, 0)}` },
              React.createElement('span', { className: 'dss-core-bar' }, React.createElement('i', { style: { height: `${clamp(toNumber(value), 2, 100)}%` } })),
              React.createElement('small', null, String(index)),
            ),
          ),
        ),
        React.createElement(
          'div',
          { className: 'dss-memory' },
          React.createElement(
            'div',
            { className: 'dss-stat-row' },
            React.createElement('span', null, '内存'),
            React.createElement('b', null, `${formatBytes(memory.usedBytes)} / ${formatBytes(memory.totalBytes)} · ${formatPct(memoryPct, 0)}`),
          ),
          React.createElement(
            'div',
            { className: 'dss-progress', 'data-level': memoryLevel },
            React.createElement('i', { style: { width: `${memoryPct}%` } }),
          ),
        ),
      ),
    ),
    React.createElement(
      'div',
      { className: 'dss-cpu-bottom' },
      React.createElement(
        'div',
        { className: 'dss-spark-wrap' },
        React.createElement(
          'div',
          { className: 'dss-spark-head' },
          React.createElement('span', null, `近 ${formatInt(history.length)} 次采样`),
          React.createElement('span', null, 'CPU 使用率 / 内存占用 · 0–100%'),
        ),
        React.createElement(Sparkline, { history }),
      ),
      React.createElement(
        'div',
        { className: 'dss-proc' },
        React.createElement('div', { className: 'dss-proc-title' }, `DSH 进程${processInfo.pid ? ` · PID ${processInfo.pid}` : ''}`),
        React.createElement(
          'div',
          { className: 'dss-stat-row' },
          React.createElement('span', null, 'CPU'),
          React.createElement('b', null, formatPct(processInfo.cpuPct, 1)),
        ),
        React.createElement(
          'div',
          { className: 'dss-stat-row' },
          React.createElement('span', null, 'RSS'),
          React.createElement('b', null, formatBytes(processInfo.rssBytes)),
        ),
        React.createElement(
          'div',
          { className: 'dss-stat-row' },
          React.createElement('span', null, '堆内存'),
          React.createElement('b', null, formatBytes(processInfo.heapUsedBytes)),
        ),
        React.createElement(
          'div',
          { className: 'dss-stat-row' },
          React.createElement('span', null, '进程运行'),
          React.createElement('b', null, formatUptime(processInfo.uptimeSec)),
        ),
      ),
    ),
  )
}

function Sparkline({ history }) {
  const wrapRef = React.useRef(null)
  const width = useElementWidth(wrapRef, 480)
  const height = 58
  const padding = 4
  const points = history.filter((sample) => sample !== null && typeof sample === 'object')
  if (points.length < 2) {
    return React.createElement(
      'div',
      { className: 'dss-spark-wrap', ref: wrapRef },
      React.createElement('div', { className: 'dss-spark-empty' }, '采样中…'),
    )
  }
  const innerWidth = Math.max(10, width - padding * 2)
  const innerHeight = height - padding * 2
  const xOf = (index) => padding + (index / (points.length - 1)) * innerWidth
  const yOf = (value) => padding + (1 - clamp(toNumber(value), 0, 100) / 100) * innerHeight
  const usagePoints = points.map((sample, index) => `${xOf(index).toFixed(2)},${yOf(sample.usagePct).toFixed(2)}`)
  const memoryPoints = points.map((sample, index) => `${xOf(index).toFixed(2)},${yOf(sample.memUsedPct).toFixed(2)}`)
  const areaPath = `M${xOf(0).toFixed(2)},${(height - padding).toFixed(2)} L${usagePoints.join(' L')} L${xOf(points.length - 1).toFixed(2)},${(height - padding).toFixed(2)} Z`

  return React.createElement(
    'div',
    { className: 'dss-spark-wrap', ref: wrapRef },
    React.createElement(
      'svg',
      { className: 'dss-spark', width, height, viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': 'CPU 使用率与内存占用历史曲线' },
      React.createElement('path', { className: 'dss-spark-area', d: areaPath }),
      React.createElement('polyline', { className: 'dss-spark-mem', points: memoryPoints.join(' ') }),
      React.createElement('polyline', { className: 'dss-spark-line', points: usagePoints.join(' ') }),
    ),
  )
}

/* ── footer ────────────────────────────────────────────────────────────── */

function PageFooter({ data }) {
  const scan = data?.scan ?? {}
  const pricing = data?.pricing ?? {}
  const balance = data?.balance ?? null
  const errors = Array.isArray(scan.errors) ? scan.errors : []
  return React.createElement(
    'footer',
    { className: 'dss-footer' },
    React.createElement('span', null, '数据仅在本机聚合，不上传'),
    React.createElement('span', { className: 'dss-sep' }, '·'),
    React.createElement('span', null, `扫描 ${formatInt(scan.sessionFiles)} 个会话文件`),
    React.createElement('span', null, `耗时 ${formatElapsed(scan.durationMs)}`),
    React.createElement('span', null, `生成于 ${formatClock(data?.generatedAt)}`),
    errors.length > 0 ? React.createElement('span', { title: errors.join('\n') }, `${formatInt(errors.length)} 个文件读取失败`) : null,
    React.createElement(
      'span',
      { title: pricing?.note ?? undefined },
      `成本按 DeepSeek 官方价目估算${pricing?.source ? ` · ${pricing.source}` : ''}`,
    ),
    balance !== null
      ? React.createElement('span', { title: balance?.source ?? undefined }, '余额来自本地用量账本')
      : null,
  )
}
