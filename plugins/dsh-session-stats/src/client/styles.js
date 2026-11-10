/**
 * Styles for the session-stats dashboard.
 *
 * One inline <style> element is injected by apply() in index.jsx. Every colour
 * comes from a host design token (`--dsw-alias-*`, `--dsw-radius-*`,
 * `--dsw-shadow-*`) so light and dark themes are inherited automatically — never
 * hardcode a palette here. Class prefix: `dss-`.
 */
export const CSS = `
/* ── page shell ─────────────────────────────────────────────────────────── */
.dss-page{box-sizing:border-box;width:100%;height:100%;min-height:0;overflow-y:auto;overflow-x:hidden;
  background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);
  font-family:var(--dsw-font-family,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif);
  font-size:13px;line-height:1.5;container-type:inline-size}
[data-platform=darwin] .dss-page{padding-top:var(--dsh-frame-top-clearance,0px)}
.dss-inner{box-sizing:border-box;width:100%;max-width:1100px;margin:0 auto;padding:20px clamp(14px,2.4vw,28px) 44px;
  display:flex;flex-direction:column;gap:14px}
.dss-page *,.dss-page *::before,.dss-page *::after{box-sizing:border-box}
.dss-num{font-variant-numeric:tabular-nums;white-space:nowrap}
.dss-muted{color:var(--dsw-alias-label-tertiary)}
.dss-page :focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px;border-radius:6px}

/* ── header ─────────────────────────────────────────────────────────────── */
.dss-header{display:flex;align-items:flex-start;justify-content:space-between;gap:14px 20px;flex-wrap:wrap;padding:2px 0 2px}
.dss-title-group{display:flex;flex-direction:column;gap:3px;min-width:0}
.dss-title{margin:0;font-size:20px;line-height:28px;font-weight:600;letter-spacing:.2px}
.dss-subtitle{margin:0;font-size:12.5px;line-height:19px;color:var(--dsw-alias-label-secondary)}
.dss-subtitle .dss-dot{margin:0 6px;color:var(--dsw-alias-label-tertiary)}
.dss-header-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.dss-segmented{display:inline-flex;align-items:center;gap:2px;padding:2px;border-radius:10px;
  background:var(--dsw-alias-bg-module-platform);border:.5px solid var(--dsw-alias-border-l1)}
.dss-seg{height:26px;padding:0 10px;border:0;border-radius:8px;background:none;color:var(--dsw-alias-label-secondary);
  font:inherit;font-size:12.5px;line-height:26px;cursor:pointer;font-variant-numeric:tabular-nums;transition:background-color .15s ease,color .15s ease}
.dss-seg:hover{color:var(--dsw-alias-label-primary)}
.dss-seg[aria-pressed=true]{background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);
  box-shadow:var(--dsw-shadow-lv1);font-weight:500}
.dss-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:30px;padding:0 12px;
  border:.5px solid var(--dsw-alias-border-l2);border-radius:9px;background:none;color:var(--dsw-alias-label-primary);
  font:inherit;font-size:12.5px;line-height:1;cursor:pointer;transition:background-color .15s ease,border-color .15s ease,color .15s ease}
.dss-btn:hover{background:var(--dsw-alias-interactive-bg-hover)}
.dss-btn:disabled{opacity:.55;cursor:default}
.dss-btn--ghost{border-color:transparent;color:var(--dsw-alias-label-secondary);padding:0 8px}
.dss-btn--ghost:hover{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-interactive-bg-hover)}
.dss-btn--primary{background:var(--dsw-alias-label-primary);color:var(--dsw-alias-bg-base);border-color:transparent}
.dss-btn--primary:hover{background:var(--dsw-alias-label-primary);opacity:.88}
.dss-btn svg{flex:none}
.dss-spin{animation:dss-rotate .9s linear infinite}
@keyframes dss-rotate{to{transform:rotate(360deg)}}

/* ── cards / sections ───────────────────────────────────────────────────── */
.dss-card{background:var(--dsw-alias-bg-layer-1);border:.5px solid var(--dsw-alias-border-l1);border-radius:14px}
.dss-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
.dss-kpi{display:flex;flex-direction:column;gap:6px;min-width:0;padding:14px 16px 13px}
.dss-kpi-label{display:flex;align-items:center;gap:6px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);min-width:0}
.dss-kpi-label svg{flex:none;opacity:.9}
.dss-kpi-label span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dss-kpi-value{display:flex;align-items:baseline;gap:5px;min-width:0;font-size:26px;line-height:32px;font-weight:600;
  letter-spacing:-.4px;font-variant-numeric:tabular-nums}
.dss-kpi-value small{font-size:12.5px;font-weight:500;line-height:18px;letter-spacing:0;color:var(--dsw-alias-label-secondary);white-space:nowrap}
.dss-kpi-sub{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums;
  overflow-wrap:anywhere;min-width:0}
.dss-kpi-sub b{font-weight:600;color:var(--dsw-alias-label-secondary)}
.dss-kpi-sub--tight{margin-top:-1px}
.dss-kpi-foot{margin-top:auto;padding-top:2px}
.dss-section{display:flex;flex-direction:column;gap:12px;min-width:0;padding:14px 16px 16px}
.dss-section-head{display:flex;align-items:center;justify-content:space-between;gap:8px 14px;flex-wrap:wrap;min-width:0}
.dss-section-title{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;min-width:0}
.dss-section-title h2{margin:0;font-size:14.5px;line-height:22px;font-weight:600;letter-spacing:.1px}
.dss-section-title span{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}
.dss-section-meta{display:flex;align-items:center;gap:6px 10px;flex-wrap:wrap;font-size:12px;color:var(--dsw-alias-label-tertiary);
  font-variant-numeric:tabular-nums;min-width:0}
.dss-chips{display:inline-flex;align-items:center;gap:5px;flex-wrap:wrap;min-width:0}
.dss-chip{display:inline-flex;align-items:center;height:20px;padding:0 8px;border-radius:99px;
  background:var(--dsw-alias-bg-module-platform);color:var(--dsw-alias-label-secondary);
  font-size:11px;line-height:20px;white-space:nowrap;max-width:180px;overflow:hidden;text-overflow:ellipsis}

/* ── progress ───────────────────────────────────────────────────────────── */
.dss-progress{position:relative;width:100%;height:6px;border-radius:99px;overflow:hidden;background:var(--dsw-alias-bg-module-platform)}
.dss-progress>i{display:block;height:100%;border-radius:inherit;background:var(--dsw-alias-state-business-primary);
  transition:width .35s ease}
.dss-progress[data-level=warn]>i{background:var(--dsw-alias-state-warn-primary)}
.dss-progress[data-level=hot]>i{background:var(--dsw-alias-state-error-primary)}

/* ── budget editor ──────────────────────────────────────────────────────── */
.dss-budget-edit{display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0}
.dss-input{height:27px;width:96px;flex:none;padding:0 8px;border:.5px solid var(--dsw-alias-border-l2);border-radius:8px;
  background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;
  font-variant-numeric:tabular-nums;outline:none}
.dss-input:focus{border-color:var(--dsw-alias-interactive-border-focus,var(--dsw-alias-state-business-primary))}
.dss-feedback{font-size:11.5px;line-height:17px;overflow-wrap:anywhere;min-width:0}
.dss-feedback[data-kind=ok]{color:var(--dsw-alias-state-success-primary)}
.dss-feedback[data-kind=error]{color:var(--dsw-alias-state-error-primary)}
.dss-link-btn{padding:0;border:0;background:none;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;
  line-height:18px;cursor:pointer;text-decoration:underline;text-underline-offset:2px;white-space:nowrap}
.dss-link-btn:hover{color:var(--dsw-alias-label-primary)}
.dss-balance{display:flex;align-items:center;gap:5px;min-width:0;color:var(--dsw-alias-label-tertiary);
  font-size:11.5px;line-height:17px;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}

/* ── token timeline chart ───────────────────────────────────────────────── */
.dss-chart{position:relative;width:100%;min-width:0}
.dss-chart-svg{display:block;width:100%;height:auto;overflow:visible}
.dss-grid{stroke:var(--dsw-alias-border-l1);stroke-width:1;shape-rendering:crispEdges}
.dss-axis{font-size:10px;fill:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}
.dss-axis--right{fill:var(--dsw-alias-label-tertiary)}
.dss-bar-input{fill:var(--dsw-alias-state-business-primary)}
.dss-bar-cache{fill:var(--dsw-alias-state-success-primary);fill-opacity:.82}
.dss-bar-output{fill:var(--dsw-alias-state-warn-primary);fill-opacity:.9}
.dss-cost-line{fill:none;stroke:var(--dsw-alias-label-primary);stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round;
  stroke-dasharray:4 3}
.dss-cost-dot{fill:var(--dsw-alias-label-primary);stroke:var(--dsw-alias-bg-layer-1);stroke-width:1.5}
.dss-hover-cell{fill:transparent;cursor:crosshair}
.dss-series{transition:opacity .12s ease}
.dss-chart-svg[data-hover=true] .dss-series{opacity:.45}
.dss-chart-svg[data-hover=true] .dss-series[data-hover=true]{opacity:1}
.dss-chart-empty{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;
  color:var(--dsw-alias-label-tertiary);font-size:12.5px}
.dss-tooltip{position:absolute;top:2px;z-index:3;min-width:150px;max-width:240px;padding:8px 10px;border-radius:10px;
  background:var(--dsw-alias-bg-layer-2);border:.5px solid var(--dsw-alias-border-l2);box-shadow:var(--dsw-shadow-lv2);
  color:var(--dsw-alias-label-primary);font-size:11.5px;line-height:17px;font-variant-numeric:tabular-nums;
  pointer-events:none;transform:translateX(-50%)}
.dss-tooltip-day{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin-bottom:4px;
  font-size:12px;line-height:17px;font-weight:600;color:var(--dsw-alias-label-primary)}
.dss-tooltip-day span{font-weight:400;font-size:10.5px;color:var(--dsw-alias-label-tertiary);white-space:nowrap}
.dss-tooltip-row{display:flex;align-items:center;justify-content:space-between;gap:14px;color:var(--dsw-alias-label-secondary)}
.dss-tooltip-row b{font-weight:600;color:var(--dsw-alias-label-primary)}
.dss-tooltip-key{display:inline-flex;align-items:center;gap:5px}
.dss-tooltip-cost{margin-top:4px;padding-top:4px;border-top:.5px solid var(--dsw-alias-border-l1)}
.dss-legend{display:flex;align-items:center;gap:6px 14px;flex-wrap:wrap;font-size:12px;line-height:18px;
  color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.dss-legend-item{display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
.dss-legend-value{margin-left:auto;color:var(--dsw-alias-label-tertiary)}
.dss-swatch{width:9px;height:9px;border-radius:2px;flex:none;display:inline-block}
.dss-swatch--input{background:var(--dsw-alias-state-business-primary)}
.dss-swatch--cache{background:var(--dsw-alias-state-success-primary);opacity:.82}
.dss-swatch--output{background:var(--dsw-alias-state-warn-primary)}
.dss-swatch--cost{width:14px;height:0;border-radius:0;border-top:1.5px dashed var(--dsw-alias-label-primary)}

/* ── sessions table ─────────────────────────────────────────────────────── */
.dss-table-wrap{width:100%;overflow-x:auto;border-radius:10px}
.dss-table{width:100%;min-width:660px;border-collapse:separate;border-spacing:0;font-size:12.5px;line-height:18px}
.dss-table th{padding:6px 10px;text-align:left;white-space:nowrap;font-weight:500;font-size:11.5px;line-height:16px;
  color:var(--dsw-alias-label-tertiary);border-bottom:.5px solid var(--dsw-alias-border-l1)}
.dss-table th.dss-th-right,.dss-table td.dss-td-right{text-align:right}
.dss-table td{padding:9px 10px;border-bottom:.5px solid var(--dsw-alias-border-l1);vertical-align:middle}
.dss-table tbody tr:last-child td{border-bottom:0}
.dss-th-sort{display:inline-flex;align-items:center;gap:3px;padding:0;border:0;background:none;color:inherit;
  font:inherit;font-size:11.5px;line-height:16px;cursor:pointer}
.dss-th-sort:hover{color:var(--dsw-alias-label-primary)}
.dss-th-sort[data-active=true]{color:var(--dsw-alias-label-primary)}
.dss-sort-icon{font-size:9px;line-height:1;color:var(--dsw-alias-label-tertiary)}
.dss-th-sort[data-active=true] .dss-sort-icon{color:var(--dsw-alias-label-primary)}
.dss-row{cursor:pointer;transition:background-color .12s ease}
.dss-row:hover td{background:var(--dsw-alias-interactive-bg-hover)}
.dss-row[data-open=true] td{background:var(--dsw-alias-interactive-bg-active)}
.dss-row:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-2px}
.dss-cell-session{display:flex;align-items:center;gap:8px;min-width:0;max-width:380px}
.dss-chevron{flex:none;color:var(--dsw-alias-label-tertiary);transition:transform .16s ease}
.dss-row[data-open=true] .dss-chevron{transform:rotate(90deg)}
.dss-session-name{display:flex;flex-direction:column;gap:0;min-width:0}
.dss-session-title{font-weight:500;color:var(--dsw-alias-label-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dss-session-ws{font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);overflow:hidden;
  text-overflow:ellipsis;white-space:nowrap}
.dss-detail td{padding:0;background:var(--dsw-alias-bg-module-platform);border-bottom:.5px solid var(--dsw-alias-border-l1)}
.dss-detail-body{display:flex;flex-direction:column;gap:12px;padding:13px 16px 15px}
.dss-detail-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px 20px}
.dss-detail-block{display:flex;flex-direction:column;gap:2px;min-width:0}
.dss-detail-block--wide{grid-column:1/-1}
.dss-detail-label{font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary)}
.dss-detail-value{font-size:12.5px;line-height:19px;color:var(--dsw-alias-label-primary);font-variant-numeric:tabular-nums;
  overflow-wrap:anywhere}
.dss-detail-value .dss-chip{margin:1px 4px 1px 0}
.dss-detail-daily{display:flex;align-items:flex-end;gap:14px;flex-wrap:wrap;min-width:0}
.dss-mini{display:flex;align-items:flex-end;gap:2px;height:38px;flex:0 0 auto}
.dss-mini-bar{flex:0 0 8px;width:8px;min-width:2px;border-radius:2px 2px 0 0;background:var(--dsw-alias-state-business-primary);
  opacity:.8;min-height:2px}
.dss-mini-bar:hover{opacity:1}
.dss-table-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;
  font-size:11.5px;line-height:17px;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}

/* ── CPU / memory ───────────────────────────────────────────────────────── */
.dss-cpu-grid{display:grid;grid-template-columns:minmax(220px,280px) minmax(0,1fr);gap:16px;align-items:start}
.dss-gauge{display:flex;align-items:center;gap:14px;min-width:0}
.dss-gauge-ring{position:relative;width:102px;height:102px;flex:none}
.dss-gauge-ring svg{display:block;width:102px;height:102px;transform:rotate(-90deg)}
.dss-gauge-track{fill:none;stroke:var(--dsw-alias-bg-module-platform);stroke-width:9}
.dss-gauge-fill{fill:none;stroke:var(--dsw-alias-state-business-primary);stroke-width:9;stroke-linecap:round;
  transition:stroke-dashoffset .5s ease,stroke .3s ease}
.dss-gauge-ring[data-level=warn] .dss-gauge-fill{stroke:var(--dsw-alias-state-warn-primary)}
.dss-gauge-ring[data-level=hot] .dss-gauge-fill{stroke:var(--dsw-alias-state-error-primary)}
.dss-gauge-center{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px}
.dss-gauge-value{display:flex;align-items:baseline;font-size:22px;line-height:25px;font-weight:600;
  letter-spacing:-.5px;font-variant-numeric:tabular-nums}
.dss-gauge-value small{font-size:11px;font-weight:500;margin-left:1px;color:var(--dsw-alias-label-secondary)}
.dss-gauge-label{font-size:10.5px;line-height:14px;color:var(--dsw-alias-label-tertiary)}
.dss-gauge-stats{display:flex;flex-direction:column;gap:5px;flex:1 1 auto;min-width:0}
.dss-stat-row{display:flex;align-items:baseline;justify-content:space-between;gap:10px;font-size:12px;line-height:18px;min-width:0}
.dss-stat-row>span{color:var(--dsw-alias-label-tertiary);white-space:nowrap}
.dss-stat-row>b{font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;
  text-overflow:ellipsis;color:var(--dsw-alias-label-primary)}
.dss-cores{display:flex;flex-direction:column;gap:8px;min-width:0}
.dss-cores-head{display:flex;align-items:baseline;justify-content:space-between;gap:10px;font-size:11.5px;line-height:17px;
  color:var(--dsw-alias-label-tertiary)}
.dss-core-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(24px,1fr));gap:4px}
.dss-core{display:flex;flex-direction:column;align-items:center;gap:2px;min-width:0}
.dss-core-bar{position:relative;display:flex;align-items:flex-end;width:100%;height:34px;border-radius:3px;
  overflow:hidden;background:var(--dsw-alias-bg-module-platform)}
.dss-core-bar>i{display:block;width:100%;border-radius:3px;background:var(--dsw-alias-state-business-primary);
  transition:height .4s ease}
.dss-core[data-level=warn] .dss-core-bar>i{background:var(--dsw-alias-state-warn-primary)}
.dss-core[data-level=hot] .dss-core-bar>i{background:var(--dsw-alias-state-error-primary)}
.dss-core>small{font-size:9px;line-height:11px;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}
.dss-memory{display:flex;flex-direction:column;gap:5px;margin-top:2px;min-width:0}
.dss-cpu-bottom{display:grid;grid-template-columns:minmax(0,1fr) minmax(150px,210px);gap:16px;align-items:start;
  padding-top:12px;border-top:.5px solid var(--dsw-alias-border-l1)}
.dss-spark-wrap{display:flex;flex-direction:column;gap:5px;min-width:0}
.dss-spark-head{display:flex;align-items:baseline;justify-content:space-between;gap:10px;font-size:11.5px;line-height:17px;
  color:var(--dsw-alias-label-tertiary)}
.dss-spark{display:block;width:100%;height:auto;overflow:visible}
.dss-spark-area{fill:color-mix(in srgb,var(--dsw-alias-state-business-primary) 14%,transparent)}
.dss-spark-line{fill:none;stroke:var(--dsw-alias-state-business-primary);stroke-width:1.6;stroke-linejoin:round;stroke-linecap:round}
.dss-spark-mem{fill:none;stroke:var(--dsw-alias-label-tertiary);stroke-width:1;stroke-dasharray:3 3;stroke-linejoin:round}
.dss-spark-empty{display:flex;align-items:center;justify-content:center;height:56px;font-size:11.5px;
  color:var(--dsw-alias-label-tertiary)}
.dss-proc{display:flex;flex-direction:column;gap:4px;min-width:0}
.dss-proc-title{font-size:11.5px;line-height:17px;color:var(--dsw-alias-label-tertiary);margin-bottom:1px}
.dss-badge{display:inline-flex;align-items:center;gap:4px;height:19px;padding:0 7px;border-radius:99px;
  font-size:10.5px;line-height:19px;white-space:nowrap;background:var(--dsw-alias-bg-module-platform);
  color:var(--dsw-alias-label-secondary)}
.dss-badge[data-kind=error]{background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 14%,transparent);
  color:var(--dsw-alias-state-error-primary)}
.dss-badge[data-kind=live]{background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 14%,transparent);
  color:var(--dsw-alias-state-success-primary)}
.dss-live-dot{width:5px;height:5px;border-radius:50%;background:currentColor;display:inline-block;flex:none}

/* ── load / error / empty states ────────────────────────────────────────── */
.dss-skeleton{position:relative;overflow:hidden;border-radius:8px;background:var(--dsw-alias-bg-skeleton)}
.dss-skeleton::after{content:"";position:absolute;inset:0;transform:translateX(-100%);
  background:linear-gradient(90deg,transparent,color-mix(in srgb,var(--dsw-alias-bg-base) 55%,transparent),transparent);
  animation:dss-shimmer 1.4s ease-in-out infinite}
@keyframes dss-shimmer{to{transform:translateX(100%)}}
.dss-skeleton-card{display:flex;flex-direction:column;gap:9px;padding:14px 16px}
.dss-skeleton-line{height:11px;border-radius:6px}
.dss-loading-text{display:flex;align-items:center;justify-content:center;gap:8px;padding:36px 20px;
  font-size:12.5px;color:var(--dsw-alias-label-tertiary)}
.dss-notice{display:flex;align-items:flex-start;gap:10px;padding:12px 14px;border-radius:12px;font-size:12.5px;
  line-height:19px;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-1);
  border:.5px solid var(--dsw-alias-border-l1)}
.dss-notice svg{flex:none;margin-top:1px;color:var(--dsw-alias-label-tertiary)}
.dss-notice strong{display:block;margin-bottom:1px;font-weight:600;color:var(--dsw-alias-label-primary)}
.dss-notice--error{border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 40%,transparent);
  background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 7%,var(--dsw-alias-bg-layer-1))}
.dss-notice--error svg{color:var(--dsw-alias-state-error-primary)}
.dss-notice-body{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1 1 auto}
.dss-notice-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:6px}
.dss-notice>.dss-btn{flex:none;margin-top:1px}
.dss-empty{display:flex;flex-direction:column;align-items:center;gap:7px;padding:48px 20px 52px;text-align:center}
.dss-empty svg{color:var(--dsw-alias-label-tertiary);opacity:.9}
.dss-empty-title{margin:0;font-size:14px;line-height:22px;font-weight:600;color:var(--dsw-alias-label-primary)}
.dss-empty-hint{margin:0;max-width:420px;font-size:12.5px;line-height:19px;color:var(--dsw-alias-label-tertiary)}
.dss-empty-hint code{padding:1px 5px;border-radius:5px;background:var(--dsw-alias-bg-module-platform);
  font-family:var(--dsw-font-family-mono,ui-monospace,SFMono-Regular,Menlo,monospace);font-size:11.5px}

/* ── footer ─────────────────────────────────────────────────────────────── */
.dss-footer{display:flex;align-items:center;gap:4px 14px;flex-wrap:wrap;padding:2px 2px 0;font-size:11.5px;
  line-height:17px;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}
.dss-footer .dss-sep{color:var(--dsw-alias-border-l3)}

/* ── container-query responsiveness ─────────────────────────────────────── */
@container (max-width:900px){
  .dss-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}
}
@container (max-width:760px){
  .dss-cpu-grid{grid-template-columns:minmax(0,1fr)}
  .dss-cpu-bottom{grid-template-columns:minmax(0,1fr)}
}
@container (max-width:620px){
  .dss-inner{padding-top:16px;gap:12px}
  .dss-header{flex-direction:column;align-items:stretch;gap:10px}
  .dss-header-actions{justify-content:flex-start}
  .dss-gauge{gap:12px}
  .dss-gauge-ring,.dss-gauge-ring svg{width:88px;height:88px}
  .dss-gauge-value{font-size:20px;line-height:23px}
  .dss-kpi-value{font-size:23px;line-height:29px}
  .dss-detail-daily{align-items:stretch;flex-direction:column}
  .dss-mini{max-width:none}
}
@container (max-width:430px){
  .dss-kpis{grid-template-columns:minmax(0,1fr)}
  .dss-section{padding:12px 12px 14px}
  .dss-kpi{padding:12px 13px}
  .dss-title{font-size:18px;line-height:26px}
  .dss-legend-value{display:none}
}
@media (prefers-reduced-motion:reduce){
  .dss-skeleton::after{animation:none}
  .dss-spin{animation:none}
  .dss-progress>i,.dss-gauge-fill,.dss-chevron,.dss-core-bar>i,.dss-seg,.dss-btn{transition:none}
}
`
