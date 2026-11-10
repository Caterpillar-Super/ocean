/**
 * dsh-session-stats — client entry.
 *
 * Registered by the DSH Web shell through `window.__ModuleLoader__.load` (see
 * scripts/build.mjs). Two slots:
 *
 *   sidebar.panellist  → PanelIcon row 「会话统计」
 *   main (keyed)       → DashboardPage, opened by clicking the row
 *
 * The page gets `backToConversation` through the slot `inject` face, bound to
 * the host layout service.
 */
import React from 'react'
import { DashboardPage } from './App.jsx'
import { CSS } from './styles.js'

const PANEL_ID = 'dsh-session-stats'
const STYLE_ID = 'dsh-session-stats-style'

/** Sidebar glyph: a three-bar chart, drawn in currentColor so the row themes itself. */
export function PanelIcon(props) {
  const size = typeof props?.size === 'number' && props.size > 0 ? props.size : 16
  return React.createElement(
    'svg',
    {
      width: size,
      height: size,
      viewBox: '0 0 16 16',
      fill: 'none',
      'aria-hidden': 'true',
      focusable: 'false',
      'data-dss-panel-icon': 'true',
    },
    React.createElement('rect', { x: 2, y: 8.75, width: 3, height: 4.5, rx: 1, fill: 'currentColor' }),
    React.createElement('rect', { x: 6.5, y: 5.75, width: 3, height: 7.5, rx: 1, fill: 'currentColor', fillOpacity: 0.76 }),
    React.createElement('rect', { x: 11, y: 2.75, width: 3, height: 10.5, rx: 1, fill: 'currentColor', fillOpacity: 0.5 }),
    React.createElement('path', {
      d: 'M2.6 14.25h10.8',
      stroke: 'currentColor',
      strokeWidth: 1.1,
      strokeLinecap: 'round',
      opacity: 0.4,
    }),
  )
}

/** Client services this plugin depends on. */
export const inject = ['slots', 'layout']

/**
 * Register the sidebar row + the main page and keep the dashboard styles alive
 * for exactly as long as the plugin fiber lives.
 */
export function apply(ctx) {
  ctx.effect(() => {
    if (typeof document === 'undefined') return () => {}
    // Re-injecting on reload: drop a stale tag first so the newest CSS wins.
    document.getElementById(STYLE_ID)?.remove()
    const style = document.createElement('style')
    style.id = STYLE_ID
    style.textContent = CSS
    document.head.appendChild(style)
    return () => {
      style.remove()
    }
  }, 'dsh-session-stats: dashboard styles')

  /** Hand the centre column back to the conversation. Layout is soft-probed. */
  const backToConversation = () => {
    let layout = null
    try {
      layout = ctx.get('layout')
    } catch {
      layout = null
    }
    if (layout === null || typeof layout !== 'object') return
    if (typeof layout.selectPanel !== 'function') return
    try {
      layout.selectPanel(null)
    } catch {
      // The shell may be tearing down; navigation is best-effort.
    }
  }

  ctx.slots.inject('sidebar.panellist', () =>
    ctx.slots.register(
      {
        name: 'sidebar.panellist',
        id: PANEL_ID,
        order: 5,
        label: () => '会话统计',
      },
      PanelIcon,
    ),
  )

  ctx.slots.inject('main', () =>
    ctx.slots.register(
      {
        name: 'main',
        key: PANEL_ID,
        inject: () => ({ backToConversation }),
      },
      DashboardPage,
    ),
  )
}
