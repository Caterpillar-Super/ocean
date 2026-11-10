/**
 * dsh-session-stats — DSH Web GUI client bundle.
 *
 * GENERATED FILE — do not edit by hand. Source: src/client/**.
 * Rebuild with: cd plugins/dsh-session-stats && node scripts/build.mjs
 */
window.__ModuleLoader__.load({
  id: "dsh-session-stats",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
      "use strict";
      var __create = Object.create;
      var __defProp = Object.defineProperty;
      var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
      var __getOwnPropNames = Object.getOwnPropertyNames;
      var __getProtoOf = Object.getPrototypeOf;
      var __hasOwnProp = Object.prototype.hasOwnProperty;
      var __export = (target, all) => {
        for (var name in all)
          __defProp(target, name, { get: all[name], enumerable: true });
      };
      var __copyProps = (to, from, except, desc) => {
        if (from && typeof from === "object" || typeof from === "function") {
          for (let key of __getOwnPropNames(from))
            if (!__hasOwnProp.call(to, key) && key !== except)
              __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
        }
        return to;
      };
      var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
        // If the importer is in node compatibility mode or this is not an ESM
        // file that has been converted to a CommonJS file using a Babel-
        // compatible transform (i.e. "__esModule" has not been set), then set
        // "default" to the CommonJS "module.exports" for node compatibility.
        isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
        mod
      ));
      var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

      // src/client/index.jsx
      var index_exports = {};
      __export(index_exports, {
        PanelIcon: () => PanelIcon,
        apply: () => apply,
        inject: () => inject
      });
      module.exports = __toCommonJS(index_exports);
      var import_react2 = __toESM(require("react"), 1);

      // src/client/App.jsx
      var import_react = __toESM(require("react"), 1);

      // src/client/format.js
      var BEIJING_TZ = "Asia/Shanghai";
      var DAY_FORMATTERS = /* @__PURE__ */ new Map();
      function toNumber(value) {
        const n = typeof value === "number" ? value : Number(value);
        return Number.isFinite(n) ? n : 0;
      }
      function clamp(value, min, max) {
        const n = toNumber(value);
        return n < min ? min : n > max ? max : n;
      }
      function formatInt(value) {
        const n = Math.round(toNumber(value));
        try {
          return new Intl.NumberFormat("en-US").format(n);
        } catch {
          return String(n);
        }
      }
      function formatCompact(value) {
        const n = toNumber(value);
        const abs = Math.abs(n);
        if (abs < 1e3) return String(Math.round(n));
        if (abs < 1e6) return `${(n / 1e3).toFixed(1)}K`;
        if (abs < 1e9) return `${(n / 1e6).toFixed(1)}M`;
        if (abs < 1e12) return `${(n / 1e9).toFixed(1)}B`;
        return `${(n / 1e12).toFixed(1)}T`;
      }
      function formatCny(value, digits = 2) {
        const n = toNumber(value);
        if (n > 0 && n < 0.01) return "< ¥0.01";
        const d = Math.abs(n) >= 100 ? 2 : digits;
        const sign = n < 0 ? "-" : "";
        const abs = Math.abs(n);
        const text = abs >= 1e3 ? abs.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }) : abs.toFixed(d);
        return `${sign}¥${text}`;
      }
      function formatPct(value, digits = 1) {
        return `${clamp(toNumber(value), 0, Number.MAX_SAFE_INTEGER).toFixed(digits)}%`;
      }
      function formatBytes(value) {
        const n = Math.max(0, toNumber(value));
        const units = ["B", "KB", "MB", "GB", "TB"];
        let idx = 0;
        let rest = n;
        while (rest >= 1024 && idx < units.length - 1) {
          rest /= 1024;
          idx += 1;
        }
        const text = idx === 0 ? String(Math.round(rest)) : rest.toFixed(1);
        return `${text} ${units[idx]}`;
      }
      function formatElapsed(ms) {
        const n = Math.max(0, toNumber(ms));
        if (n < 1e3) return `${Math.round(n)}ms`;
        if (n < 6e4) return `${(n / 1e3).toFixed(1)}s`;
        const minutes = Math.floor(n / 6e4);
        const seconds = Math.round(n % 6e4 / 1e3);
        return seconds === 0 ? `${minutes}m` : `${minutes}m ${seconds}s`;
      }
      function formatUptime(value) {
        const total = Math.max(0, Math.floor(toNumber(value)));
        const days = Math.floor(total / 86400);
        const hours = Math.floor(total % 86400 / 3600);
        const minutes = Math.floor(total % 3600 / 60);
        if (days > 0) return `${days} 天 ${hours} 小时`;
        if (hours > 0) return `${hours} 小时 ${minutes} 分`;
        return `${minutes} 分`;
      }
      function dayFormatter() {
        let formatter = DAY_FORMATTERS.get(BEIJING_TZ);
        if (formatter === void 0) {
          formatter = new Intl.DateTimeFormat("en-CA", {
            timeZone: BEIJING_TZ,
            year: "numeric",
            month: "2-digit",
            day: "2-digit"
          });
          DAY_FORMATTERS.set(BEIJING_TZ, formatter);
        }
        return formatter;
      }
      function beijingDay(ts) {
        const n = toNumber(ts);
        if (n <= 0) return "";
        try {
          const parts = dayFormatter().formatToParts(new Date(n));
          const pick = (type) => parts.find((part) => part.type === type)?.value ?? "";
          return `${pick("year")}-${pick("month")}-${pick("day")}`;
        } catch {
          const d = new Date(n);
          if (Number.isNaN(d.getTime())) return "";
          const pad = (v) => String(v).padStart(2, "0");
          return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
        }
      }
      function todayBeijing() {
        return beijingDay(Date.now());
      }
      function formatDayShort(day) {
        if (typeof day !== "string") return "";
        const match = /^\d{4}-(\d{2}-\d{2})$/.exec(day);
        return match === null ? day : match[1];
      }
      function formatDayLabel(day) {
        if (typeof day !== "string") return "";
        const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
        if (match === null) return day;
        return `${Number(match[2])} 月 ${Number(match[3])} 日`;
      }
      function formatDateTime(ts) {
        const n = toNumber(ts);
        if (n <= 0) return "—";
        const d = new Date(n);
        if (Number.isNaN(d.getTime())) return "—";
        const pad = (v) => String(v).padStart(2, "0");
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
      }
      function formatClock(ts) {
        const n = toNumber(ts);
        if (n <= 0) return "—";
        const d = new Date(n);
        if (Number.isNaN(d.getTime())) return "—";
        const pad = (v) => String(v).padStart(2, "0");
        return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
      }
      function formatRelative(ts) {
        const n = toNumber(ts);
        if (n <= 0) return "—";
        const diff = Date.now() - n;
        if (diff < 0 || diff < 60 * 1e3) return "刚刚";
        if (diff < 60 * 60 * 1e3) return `${Math.floor(diff / 6e4)} 分钟前`;
        if (diff < 24 * 60 * 60 * 1e3) return `${Math.floor(diff / 36e5)} 小时前`;
        if (diff < 30 * 24 * 60 * 60 * 1e3) return `${Math.floor(diff / 864e5)} 天前`;
        return formatDateTime(n).slice(0, 10);
      }
      function formatMonth(month) {
        if (typeof month !== "string") return "本月";
        const match = /^(\d{4})-(\d{2})$/.exec(month);
        return match === null ? month : `${Number(match[1])} 年 ${Number(match[2])} 月`;
      }
      function formatBalanceDate(value) {
        if (typeof value === "string" && value.trim() !== "") return value;
        if (typeof value === "number" && value > 0) {
          const text = formatDateTime(value);
          return text === "—" ? "" : text.slice(0, 10);
        }
        return "";
      }
      function tokensTotal(tokens) {
        const t = tokens ?? {};
        const direct = toNumber(t.total);
        if (direct > 0) return direct;
        return toNumber(t.input) + toNumber(t.cacheRead) + toNumber(t.output);
      }

      // src/client/App.jsx
      var OVERVIEW_INTERVAL_MS = 15e3;
      var CPU_INTERVAL_MS = 2e3;
      var RANGE_OPTIONS = [7, 14, 30];
      var TABLE_PREVIEW_ROWS = 12;
      var MAX_CORES = 64;
      var GAUGE_RADIUS = 44;
      var GAUGE_CIRCUMFERENCE = 2 * Math.PI * GAUGE_RADIUS;
      var OVERVIEW_URL = "/api/session-stats/overview";
      var CPU_URL = "/api/session-stats/cpu";
      var CONFIG_URL = "/api/session-stats/config";
      function IconBase({ size = 14, children, ...rest }) {
        return import_react.default.createElement(
          "svg",
          {
            width: size,
            height: size,
            viewBox: "0 0 16 16",
            fill: "none",
            stroke: "currentColor",
            strokeWidth: 1.4,
            strokeLinecap: "round",
            strokeLinejoin: "round",
            "aria-hidden": "true",
            focusable: "false",
            ...rest
          },
          children
        );
      }
      function IconTokens({ size }) {
        return import_react.default.createElement(IconBase, { size }, [
          import_react.default.createElement("rect", { key: "1", x: 2, y: 8.5, width: 3, height: 5.5, rx: 1, fill: "currentColor", stroke: "none" }),
          import_react.default.createElement("rect", { key: "2", x: 6.5, y: 5, width: 3, height: 9, rx: 1, fill: "currentColor", stroke: "none", fillOpacity: 0.75 }),
          import_react.default.createElement("rect", { key: "3", x: 11, y: 2, width: 3, height: 12, rx: 1, fill: "currentColor", stroke: "none", fillOpacity: 0.5 })
        ]);
      }
      function IconSessions({ size }) {
        return import_react.default.createElement(IconBase, { size }, [
          import_react.default.createElement("rect", { key: "1", x: 2, y: 2.75, width: 12, height: 10.5, rx: 2.5 }),
          import_react.default.createElement("path", { key: "2", d: "M4.5 6.25h7M4.5 9.5h4.5" })
        ]);
      }
      function IconCost({ size }) {
        return import_react.default.createElement(IconBase, { size }, [
          import_react.default.createElement("circle", { key: "1", cx: 8, cy: 8, r: 5.75 }),
          import_react.default.createElement("path", { key: "2", d: "M9.75 5.9c-.4-.55-1.05-.85-1.8-.85-1 0-1.75.55-1.75 1.35 0 .8.65 1.2 1.85 1.45 1.1.25 1.7.6 1.7 1.4 0 .85-.8 1.4-1.85 1.4-.8 0-1.5-.3-1.95-.85M8 4.35v7.3" })
        ]);
      }
      function IconWallet({ size }) {
        return import_react.default.createElement(IconBase, { size }, [
          import_react.default.createElement("path", { key: "1", d: "M2.25 5V4.25c0-.7.55-1.25 1.25-1.25h7.5c.7 0 1.25.55 1.25 1.25V5" }),
          import_react.default.createElement("rect", { key: "2", x: 2.25, y: 4.75, width: 11.5, height: 8, rx: 1.75 }),
          import_react.default.createElement("path", { key: "3", d: "M10.75 8.75h.01" })
        ]);
      }
      function IconRefresh({ size }) {
        return import_react.default.createElement(IconBase, { size }, [
          import_react.default.createElement("path", { key: "1", d: "M13.25 8a5.25 5.25 0 1 1-1.55-3.7" }),
          import_react.default.createElement("path", { key: "2", d: "M13.5 2.75v3.1h-3.1" })
        ]);
      }
      function IconArrowLeft({ size }) {
        return import_react.default.createElement(IconBase, { size }, import_react.default.createElement("path", { d: "M12.75 8H3.5m0 0 3.6-3.6M3.5 8l3.6 3.6" }));
      }
      function IconChevronRight({ size, className }) {
        return import_react.default.createElement(
          IconBase,
          { size, className, strokeWidth: 1.6 },
          import_react.default.createElement("path", { d: "M6.25 3.25 10.75 8l-4.5 4.75" })
        );
      }
      function IconAlert({ size = 16 }) {
        return import_react.default.createElement(IconBase, { size }, [
          import_react.default.createElement("circle", { key: "1", cx: 8, cy: 8, r: 6 }),
          import_react.default.createElement("path", { key: "2", d: "M8 4.9v4M8 11.15h.01" })
        ]);
      }
      function IconEmpty({ size = 30 }) {
        return import_react.default.createElement(
          IconBase,
          { size, strokeWidth: 1.1 },
          [
            import_react.default.createElement("rect", { key: "1", x: 2.5, y: 2.5, width: 11, height: 11, rx: 2.5 }),
            import_react.default.createElement("path", { key: "2", d: "M5.5 10.5v-2M8 10.5V6.5M10.5 10.5V8" })
          ]
        );
      }
      async function readJson(url, options) {
        const response = await fetch(url, { credentials: "same-origin", ...options });
        let payload = null;
        try {
          payload = await response.json();
        } catch {
          payload = null;
        }
        if (!response.ok) {
          const message = payload?.error?.message;
          throw new Error(typeof message === "string" && message !== "" ? message : `请求失败（HTTP ${response.status}）`);
        }
        if (payload === null || payload.ok !== true) {
          const message = payload?.error?.message;
          throw new Error(typeof message === "string" && message !== "" ? message : "响应格式异常");
        }
        return payload.value;
      }
      function writeJson(url, body) {
        return readJson(url, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body)
        });
      }
      function messageOf(error) {
        if (error instanceof Error && error.message !== "") return error.message;
        if (typeof error === "string" && error !== "") return error;
        return "未知错误";
      }
      function useOverview(days, nonce) {
        const [state, setState] = import_react.default.useState({ status: "loading", data: null, error: null });
        const [refreshing, setRefreshing] = import_react.default.useState(false);
        import_react.default.useEffect(() => {
          let alive = true;
          let controller = null;
          const manual = nonce > 0;
          const run = async (isManual) => {
            if (controller !== null) controller.abort();
            const mine = new AbortController();
            controller = mine;
            if (isManual) setRefreshing(true);
            try {
              const value = await readJson(`${OVERVIEW_URL}?days=${days}`, { signal: mine.signal });
              if (!alive) return;
              setState((prev) => ({ status: "ready", data: value ?? prev.data, error: null }));
            } catch (error) {
              if (!alive || mine.signal.aborted) return;
              const message = messageOf(error);
              setState((prev) => prev.data === null ? { status: "error", data: null, error: message } : { ...prev, error: message });
            } finally {
              if (alive && isManual) setRefreshing(false);
            }
          };
          setState((prev) => prev.data === null ? { status: "loading", data: null, error: null } : prev);
          run(manual);
          const timer = window.setInterval(() => {
            if (typeof document === "undefined" || !document.hidden) run(false);
          }, OVERVIEW_INTERVAL_MS);
          const onVisibility = () => {
            if (typeof document === "undefined" || !document.hidden) run(false);
          };
          if (typeof document !== "undefined") document.addEventListener("visibilitychange", onVisibility);
          return () => {
            alive = false;
            window.clearInterval(timer);
            if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onVisibility);
            if (controller !== null) controller.abort();
          };
        }, [days, nonce]);
        return { state, refreshing };
      }
      function useCpu(nonce) {
        const [state, setState] = import_react.default.useState({ data: null, error: null });
        import_react.default.useEffect(() => {
          let alive = true;
          let controller = null;
          const run = async () => {
            if (controller !== null) controller.abort();
            const mine = new AbortController();
            controller = mine;
            try {
              const value = await readJson(CPU_URL, { signal: mine.signal });
              if (!alive) return;
              setState({ data: value ?? null, error: null });
            } catch (error) {
              if (!alive || mine.signal.aborted) return;
              setState((prev) => ({ data: prev.data, error: messageOf(error) }));
            }
          };
          run();
          const timer = window.setInterval(() => {
            if (typeof document === "undefined" || !document.hidden) run();
          }, CPU_INTERVAL_MS);
          const onVisibility = () => {
            if (typeof document === "undefined" || !document.hidden) run();
          };
          if (typeof document !== "undefined") document.addEventListener("visibilitychange", onVisibility);
          return () => {
            alive = false;
            window.clearInterval(timer);
            if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onVisibility);
            if (controller !== null) controller.abort();
          };
        }, [nonce]);
        return state;
      }
      function useElementWidth(ref, fallback) {
        const [width, setWidth] = import_react.default.useState(fallback);
        import_react.default.useEffect(() => {
          const element = ref.current;
          if (element === null || typeof ResizeObserver === "undefined") return void 0;
          const observer = new ResizeObserver(() => {
            const next = element.clientWidth;
            if (next <= 0) return;
            setWidth((prev) => Math.abs(prev - next) < 0.5 ? prev : next);
          });
          observer.observe(element);
          return () => observer.disconnect();
        }, [ref]);
        return width;
      }
      function niceStep(value) {
        const n = Math.max(Math.abs(value), 1e-9);
        const exponent = Math.floor(Math.log10(n));
        const base = Math.pow(10, exponent);
        const fraction = n / base;
        const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10;
        return nice * base;
      }
      function niceScale(maxValue, tickCount) {
        const dataMax = Math.max(0, maxValue);
        const step = niceStep(Math.max(dataMax, 1e-9) / Math.max(1, tickCount));
        const max = Math.max(step, Math.ceil(dataMax / step - 1e-9) * step);
        return { max, step };
      }
      function tickValues(scale, includeZero) {
        const values = [];
        const count = Math.round(scale.max / scale.step);
        for (let i = includeZero ? 0 : 1; i <= count; i += 1) values.push(i * scale.step);
        return values;
      }
      function levelOf(pct, warn, hot) {
        return pct >= hot ? "hot" : pct >= warn ? "warn" : "ok";
      }
      function DashboardPage(props) {
        const backToConversation = typeof props?.backToConversation === "function" ? props.backToConversation : null;
        const [days, setDays] = import_react.default.useState(30);
        const [nonce, setNonce] = import_react.default.useState(0);
        const overview = useOverview(days, nonce);
        const cpu = useCpu(nonce);
        const data = overview.state.data;
        const hasData = data !== null;
        const empty = hasData && toNumber(data?.totals?.sessions) === 0;
        const refresh = import_react.default.useCallback(() => setNonce((value) => value + 1), []);
        return import_react.default.createElement(
          "div",
          { className: "dss-page" },
          import_react.default.createElement(
            "div",
            { className: "dss-inner" },
            import_react.default.createElement(PageHeader, {
              days,
              onDaysChange: setDays,
              onRefresh: refresh,
              refreshing: overview.refreshing,
              onBack: backToConversation,
              scan: data?.scan ?? null
            }),
            hasData && overview.state.error !== null ? import_react.default.createElement(StaleBanner, { message: overview.state.error, onRetry: refresh }) : null,
            !hasData ? overview.state.status === "error" ? import_react.default.createElement(ErrorState, { message: overview.state.error ?? "读取失败", onRetry: refresh }) : import_react.default.createElement(LoadingState, null) : null,
            empty ? import_react.default.createElement(EmptyState, { scan: data.scan ?? null }) : null,
            hasData && !empty ? import_react.default.createElement(KpiCards, { data, onBudgetSaved: refresh }) : null,
            hasData && !empty ? import_react.default.createElement(TokenTimeline, {
              timeline: data.timeline ?? [],
              rangeDays: days,
              models: data.models ?? [],
              pricing: data.pricing ?? null
            }) : null,
            hasData && !empty ? import_react.default.createElement(SessionsTable, { sessions: data.sessions ?? [] }) : null,
            import_react.default.createElement(CpuSection, { snapshot: cpu.data, error: cpu.error }),
            hasData ? import_react.default.createElement(PageFooter, { data }) : null
          )
        );
      }
      function PageHeader({ days, onDaysChange, onRefresh, refreshing, onBack, scan }) {
        return import_react.default.createElement(
          "header",
          { className: "dss-header" },
          import_react.default.createElement(
            "div",
            { className: "dss-title-group" },
            import_react.default.createElement("h1", { className: "dss-title" }, "会话统计"),
            import_react.default.createElement(
              "p",
              { className: "dss-subtitle" },
              "本机真实会话数据 · 只读分析",
              scan !== null && toNumber(scan.sessionFiles) > 0 ? import_react.default.createElement(
                import_react.default.Fragment,
                null,
                import_react.default.createElement("span", { className: "dss-dot" }, "·"),
                `已扫描 ${formatInt(scan.sessionFiles)} 个会话文件`
              ) : null
            )
          ),
          import_react.default.createElement(
            "div",
            { className: "dss-header-actions" },
            import_react.default.createElement(
              "div",
              { className: "dss-segmented", role: "group", "aria-label": "统计区间" },
              RANGE_OPTIONS.map(
                (option) => import_react.default.createElement(
                  "button",
                  {
                    key: option,
                    type: "button",
                    className: "dss-seg",
                    "aria-pressed": days === option,
                    onClick: () => onDaysChange(option)
                  },
                  `${option} 天`
                )
              )
            ),
            import_react.default.createElement(
              "button",
              {
                type: "button",
                className: "dss-btn",
                onClick: onRefresh,
                disabled: refreshing === true,
                title: "重新扫描会话日志并刷新"
              },
              import_react.default.createElement("span", { className: refreshing === true ? "dss-spin" : void 0 }, import_react.default.createElement(IconRefresh, { size: 13 })),
              "刷新"
            ),
            onBack !== null ? import_react.default.createElement(
              "button",
              { type: "button", className: "dss-btn dss-btn--ghost", onClick: onBack, title: "返回会话视图" },
              import_react.default.createElement(IconArrowLeft, { size: 13 }),
              "返回会话"
            ) : null
          )
        );
      }
      function StaleBanner({ message, onRetry }) {
        return import_react.default.createElement(
          "div",
          { className: "dss-notice dss-notice--error", role: "status" },
          import_react.default.createElement(IconAlert, { size: 15 }),
          import_react.default.createElement(
            "div",
            { className: "dss-notice-body" },
            import_react.default.createElement("strong", null, "刷新失败，当前展示上次数据"),
            message
          ),
          import_react.default.createElement("button", { type: "button", className: "dss-btn", onClick: onRetry }, "重试")
        );
      }
      function ErrorState({ message, onRetry }) {
        return import_react.default.createElement(
          "div",
          { className: "dss-card dss-notice dss-notice--error", role: "alert" },
          import_react.default.createElement(IconAlert, { size: 17 }),
          import_react.default.createElement(
            "div",
            { className: "dss-notice-body" },
            import_react.default.createElement("strong", null, "无法读取会话统计"),
            import_react.default.createElement("span", null, message),
            import_react.default.createElement(
              "div",
              { className: "dss-notice-actions" },
              import_react.default.createElement("button", { type: "button", className: "dss-btn dss-btn--primary", onClick: onRetry }, "重新加载"),
              import_react.default.createElement("span", { className: "dss-muted" }, "请确认 DSH Web 服务正在运行，且该插件已启用。")
            )
          )
        );
      }
      function EmptyState({ scan }) {
        const errors = Array.isArray(scan?.errors) ? scan.errors : [];
        return import_react.default.createElement(
          "div",
          { className: "dss-card dss-empty" },
          import_react.default.createElement(IconEmpty, { size: 30 }),
          import_react.default.createElement("h2", { className: "dss-empty-title" }, "还没有可统计的会话"),
          import_react.default.createElement(
            "p",
            { className: "dss-empty-hint" },
            "尚未在本机 DSH 会话目录中发现会话日志。开始使用 DSH 对话后，这里会自动汇总 token 消耗、成本与会话明细。"
          ),
          import_react.default.createElement(
            "p",
            { className: "dss-empty-hint" },
            "查找位置：",
            import_react.default.createElement("code", null, "~/.dsh/sessions/*/*/session.v4.jsonl.zstd")
          ),
          errors.length > 0 ? import_react.default.createElement(
            "p",
            { className: "dss-empty-hint", title: errors.join("\n") },
            `扫描期间有 ${errors.length} 个文件读取失败，已跳过。`
          ) : null
        );
      }
      function LoadingState() {
        const card = (key) => import_react.default.createElement(
          "div",
          { key, className: "dss-card dss-skeleton-card" },
          import_react.default.createElement("div", { className: "dss-skeleton dss-skeleton-line", style: { width: "42%" } }),
          import_react.default.createElement("div", { className: "dss-skeleton dss-skeleton-line", style: { width: "68%", height: 26 } }),
          import_react.default.createElement("div", { className: "dss-skeleton dss-skeleton-line", style: { width: "85%" } })
        );
        return import_react.default.createElement(
          import_react.default.Fragment,
          null,
          import_react.default.createElement(
            "div",
            { className: "dss-kpis" },
            [0, 1, 2, 3].map((index) => card(`kpi-${index}`))
          ),
          import_react.default.createElement(
            "div",
            { className: "dss-card dss-skeleton-card" },
            import_react.default.createElement("div", { className: "dss-skeleton dss-skeleton-line", style: { width: "22%" } }),
            import_react.default.createElement("div", { className: "dss-skeleton dss-skeleton-line", style: { height: 168, borderRadius: 10 } })
          ),
          import_react.default.createElement(
            "div",
            { className: "dss-loading-text" },
            import_react.default.createElement(IconRefresh, { size: 14 }),
            "正在读取本机会话日志…"
          )
        );
      }
      function KpiCards({ data, onBudgetSaved }) {
        const totals = data?.totals ?? {};
        const tokens = totals.tokens ?? {};
        const sessions = Array.isArray(data?.sessions) ? data.sessions : [];
        const total = tokensTotal(tokens);
        const cacheRead = toNumber(tokens.cacheRead);
        const cacheShare = total > 0 ? cacheRead / total * 100 : 0;
        const activeDays = Math.max(0, toNumber(totals.activeDays));
        const cost = toNumber(totals.costCny);
        const avgCost = activeDays > 0 ? cost / activeDays : 0;
        const today = todayBeijing();
        const todayActive = sessions.filter((session) => beijingDay(session?.lastActivityAt) === today).length;
        const lastActive = sessions.reduce((max, session) => Math.max(max, toNumber(session?.lastActivityAt)), 0);
        const budget = data?.budget ?? {};
        const balance = data?.balance ?? null;
        const pricing = data?.pricing ?? null;
        return import_react.default.createElement(
          "div",
          { className: "dss-kpis" },
          import_react.default.createElement(
            "div",
            { className: "dss-card dss-kpi" },
            import_react.default.createElement("div", { className: "dss-kpi-label" }, import_react.default.createElement(IconTokens, { size: 14 }), import_react.default.createElement("span", null, "总 token 消耗")),
            import_react.default.createElement(
              "div",
              { className: "dss-kpi-value" },
              formatCompact(total),
              import_react.default.createElement("small", null, "tokens")
            ),
            import_react.default.createElement(
              "div",
              { className: "dss-kpi-sub" },
              `输入 ${formatCompact(tokens.input)} · 缓存 ${formatCompact(cacheRead)} · 输出 ${formatCompact(tokens.output)}`
            ),
            import_react.default.createElement("div", { className: "dss-kpi-sub dss-kpi-sub--tight" }, `缓存命中占比 ${formatPct(cacheShare, 1)}`)
          ),
          import_react.default.createElement(
            "div",
            { className: "dss-card dss-kpi" },
            import_react.default.createElement("div", { className: "dss-kpi-label" }, import_react.default.createElement(IconSessions, { size: 14 }), import_react.default.createElement("span", null, "会话数量")),
            import_react.default.createElement(
              "div",
              { className: "dss-kpi-value" },
              formatInt(totals.sessions),
              import_react.default.createElement("small", null, "个会话")
            ),
            import_react.default.createElement("div", { className: "dss-kpi-sub" }, `今日活跃 ${formatInt(todayActive)} 个 · 覆盖 ${formatInt(activeDays)} 个活跃日`),
            import_react.default.createElement("div", { className: "dss-kpi-sub dss-kpi-sub--tight" }, `最近活跃 ${lastActive > 0 ? formatRelative(lastActive) : "—"}`)
          ),
          import_react.default.createElement(
            "div",
            { className: "dss-card dss-kpi" },
            import_react.default.createElement("div", { className: "dss-kpi-label" }, import_react.default.createElement(IconCost, { size: 14 }), import_react.default.createElement("span", null, "估算成本")),
            import_react.default.createElement(
              "div",
              { className: "dss-kpi-value" },
              formatCny(cost),
              import_react.default.createElement("small", null, "估算")
            ),
            import_react.default.createElement(
              "div",
              { className: "dss-kpi-sub", title: pricing?.note ?? void 0 },
              "按 DeepSeek 官方价目估算"
            ),
            import_react.default.createElement(
              "div",
              { className: "dss-kpi-sub dss-kpi-sub--tight" },
              `覆盖 ${formatInt(activeDays)} 个活跃日 · 日均 ${formatCny(avgCost)}`
            )
          ),
          import_react.default.createElement(BudgetCard, { budget, balance, onSaved: onBudgetSaved })
        );
      }
      function BudgetCard({ budget, balance, onSaved }) {
        const monthlyBudget = Math.max(0, toNumber(budget?.monthlyBudgetCny));
        const monthSpent = Math.max(0, toNumber(budget?.monthSpentCny));
        const remaining = toNumber(budget?.remainingCny);
        const usedPct = clamp(toNumber(budget?.usedPct), 0, 100);
        const hasBudget = monthlyBudget > 0;
        const level = levelOf(usedPct, 80, 100);
        const balanceDate = formatBalanceDate(balance?.updatedAt);
        const [editing, setEditing] = import_react.default.useState(false);
        const [draft, setDraft] = import_react.default.useState("");
        const [saving, setSaving] = import_react.default.useState(false);
        const [feedback, setFeedback] = import_react.default.useState(null);
        const feedbackTimer = import_react.default.useRef(null);
        import_react.default.useEffect(
          () => () => {
            if (feedbackTimer.current !== null) window.clearTimeout(feedbackTimer.current);
          },
          []
        );
        const flash = (kind, text) => {
          setFeedback({ kind, text });
          if (feedbackTimer.current !== null) window.clearTimeout(feedbackTimer.current);
          feedbackTimer.current = window.setTimeout(() => setFeedback(null), 3600);
        };
        const startEdit = () => {
          setDraft(hasBudget ? String(monthlyBudget) : "");
          setFeedback(null);
          setEditing(true);
        };
        const cancelEdit = () => {
          setEditing(false);
          setFeedback(null);
        };
        const save = async () => {
          const value = Number(draft);
          if (!Number.isFinite(value) || value < 0 || value > 1e5) {
            flash("error", "请输入 0–100000 之间的金额");
            return;
          }
          setSaving(true);
          setFeedback(null);
          try {
            await writeJson(CONFIG_URL, { monthlyBudgetCny: Math.round(value * 100) / 100 });
            setSaving(false);
            setEditing(false);
            flash("ok", `已保存预算 ${formatCny(value)}`);
            onSaved?.();
          } catch (error) {
            setSaving(false);
            flash("error", `保存失败：${messageOf(error)}`);
          }
        };
        const onKeyDown = (event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            save();
          } else if (event.key === "Escape") {
            event.preventDefault();
            cancelEdit();
          }
        };
        return import_react.default.createElement(
          "div",
          { className: "dss-card dss-kpi" },
          import_react.default.createElement("div", { className: "dss-kpi-label" }, import_react.default.createElement(IconWallet, { size: 14 }), import_react.default.createElement("span", null, "本月预算")),
          import_react.default.createElement(
            "div",
            { className: "dss-kpi-value" },
            formatCny(monthSpent),
            import_react.default.createElement("small", null, hasBudget ? `/ ${formatCny(monthlyBudget)}` : "未设预算")
          ),
          hasBudget ? import_react.default.createElement(
            "div",
            { className: "dss-progress", "data-level": level },
            import_react.default.createElement("i", { style: { width: `${usedPct}%` } })
          ) : null,
          import_react.default.createElement(
            "div",
            { className: "dss-kpi-sub" },
            hasBudget ? `${formatMonth(budget?.month)} · 已用 ${formatPct(usedPct, 1)} · 剩余 ${formatCny(Math.max(0, remaining))}` : `${formatMonth(budget?.month)} · 已消耗，设置预算后可跟踪进度`
          ),
          balance !== null && toNumber(balance?.cny) !== 0 ? import_react.default.createElement(
            "div",
            { className: "dss-balance", title: balance?.source ?? "账户余额" },
            `账户余额 ${formatCny(balance?.cny)}`,
            balanceDate !== "" ? import_react.default.createElement(import_react.default.Fragment, null, ` · ${balanceDate}`) : null
          ) : null,
          import_react.default.createElement(
            "div",
            { className: "dss-kpi-foot" },
            editing ? import_react.default.createElement(
              "div",
              { className: "dss-budget-edit" },
              import_react.default.createElement("input", {
                className: "dss-input",
                type: "number",
                min: 0,
                max: 1e5,
                step: 0.01,
                value: draft,
                "aria-label": "月度预算（人民币）",
                placeholder: "预算金额",
                onChange: (event) => setDraft(event.target.value),
                onKeyDown,
                autoFocus: true
              }),
              import_react.default.createElement(
                "button",
                { type: "button", className: "dss-btn dss-btn--primary", onClick: save, disabled: saving === true },
                saving === true ? "保存中…" : "保存"
              ),
              import_react.default.createElement("button", { type: "button", className: "dss-btn dss-btn--ghost", onClick: cancelEdit, disabled: saving === true }, "取消")
            ) : import_react.default.createElement(
              "div",
              { className: "dss-budget-edit" },
              import_react.default.createElement(
                "button",
                { type: "button", className: "dss-link-btn", onClick: startEdit },
                hasBudget ? "调整预算" : "设置月度预算"
              ),
              feedback !== null ? import_react.default.createElement("span", { className: "dss-feedback", "data-kind": feedback.kind }, feedback.text) : null
            )
          )
        );
      }
      function TokenTimeline({ timeline, rangeDays, models, pricing }) {
        const wrapRef = import_react.default.useRef(null);
        const width = useElementWidth(wrapRef, 920);
        const [hoverIndex, setHoverIndex] = import_react.default.useState(null);
        const chartHeight = width < 560 ? 196 : 236;
        const padding = { top: 16, right: 46, bottom: 26, left: 46 };
        const innerWidth = Math.max(40, width - padding.left - padding.right);
        const innerHeight = chartHeight - padding.top - padding.bottom;
        const series = (Array.isArray(timeline) ? timeline : []).map((bucket) => {
          const tokens = bucket?.tokens ?? {};
          const input = toNumber(tokens.input);
          const cache = toNumber(tokens.cacheRead);
          const output = toNumber(tokens.output);
          const total = tokensTotal({ ...tokens, input, cacheRead: cache, output });
          return {
            day: typeof bucket?.day === "string" ? bucket.day : "",
            input,
            cache,
            output,
            stackTotal: input + cache + output,
            cost: toNumber(bucket?.costCny),
            messages: toNumber(bucket?.messages),
            sessions: toNumber(bucket?.sessions),
            total
          };
        });
        const rangeTokens = series.reduce((sum, item) => sum + item.stackTotal, 0);
        const rangeCost = series.reduce((sum, item) => sum + item.cost, 0);
        const stackedMax = series.reduce((max, item) => Math.max(max, item.stackTotal), 0);
        const costMax = series.reduce((max, item) => Math.max(max, item.cost), 0);
        const tokenScale = niceScale(stackedMax, 4);
        const costScale = niceScale(costMax, 3);
        const tokenTicks = tickValues(tokenScale, true);
        const costTicks = tickValues(costScale, false);
        const band = innerWidth / Math.max(1, series.length);
        const barWidth = Math.max(2, Math.min(24, band * 0.62));
        const xOf = (index) => padding.left + band * (index + 0.5);
        const yOfTokens = (value) => padding.top + innerHeight - value / tokenScale.max * innerHeight;
        const yOfCost = (value) => padding.top + innerHeight - value / costScale.max * innerHeight;
        const labelStep = Math.max(1, Math.ceil(series.length / Math.max(2, Math.floor(innerWidth / 72))));
        const hovered = hoverIndex !== null && series[hoverIndex] !== void 0 ? series[hoverIndex] : null;
        const tooltipLeft = hoverIndex !== null && width > 0 ? clamp(xOf(hoverIndex), Math.min(126, width / 2), Math.max(Math.min(126, width / 2), width - 126)) : 0;
        const costPoints = series.map((item, index) => `${xOf(index).toFixed(2)},${yOfCost(item.cost).toFixed(2)}`).join(" ");
        const rangeLabel = `近 ${rangeDays} 天`;
        const barSegments = (item, index) => {
          let accumulated = 0;
          const segments = [];
          const add = (value, className) => {
            if (value <= 0) return;
            const yBottom = yOfTokens(accumulated);
            accumulated += value;
            const yTop = yOfTokens(accumulated);
            const height = Math.max(0.6, yBottom - yTop);
            segments.push(
              import_react.default.createElement("rect", {
                key: className,
                className,
                x: xOf(index) - barWidth / 2,
                y: yTop,
                width: barWidth,
                height,
                rx: Math.min(2, height / 2)
              })
            );
          };
          add(item.input, "dss-bar-input");
          add(item.cache, "dss-bar-cache");
          add(item.output, "dss-bar-output");
          return segments;
        };
        return import_react.default.createElement(
          "section",
          { className: "dss-card dss-section" },
          import_react.default.createElement(
            "div",
            { className: "dss-section-head" },
            import_react.default.createElement(
              "div",
              { className: "dss-section-title" },
              import_react.default.createElement("h2", null, "Token 消耗时间线"),
              import_react.default.createElement("span", null, `${rangeLabel} · 每日堆叠 token 与估算成本`)
            ),
            import_react.default.createElement(
              "div",
              { className: "dss-section-meta" },
              models.length > 0 ? import_react.default.createElement(
                "div",
                { className: "dss-chips" },
                models.slice(0, 3).map(
                  (model) => import_react.default.createElement("span", { key: model?.model ?? "model", className: "dss-chip", title: `${formatCompact(model?.tokens)} tokens · ${formatCny(model?.costCny)}` }, model?.model ?? "unknown")
                )
              ) : null,
              import_react.default.createElement(
                "span",
                null,
                `合计 ${formatCompact(rangeTokens)} tokens · ${formatCny(rangeCost)}`
              )
            )
          ),
          import_react.default.createElement(
            "div",
            { className: "dss-chart", ref: wrapRef },
            import_react.default.createElement(
              "svg",
              {
                className: "dss-chart-svg",
                width,
                height: chartHeight,
                viewBox: `0 0 ${width} ${chartHeight}`,
                role: "img",
                "aria-label": `${rangeLabel}每日 token 消耗与成本`,
                "data-hover": hoverIndex !== null ? "true" : "false",
                onMouseLeave: () => setHoverIndex(null)
              },
              // horizontal grid + token axis
              tokenTicks.map(
                (tick) => import_react.default.createElement(
                  "g",
                  { key: `grid-${tick}` },
                  import_react.default.createElement("line", {
                    className: "dss-grid",
                    x1: padding.left,
                    x2: width - padding.right,
                    y1: yOfTokens(tick),
                    y2: yOfTokens(tick)
                  }),
                  import_react.default.createElement(
                    "text",
                    { className: "dss-axis", x: padding.left - 7, y: yOfTokens(tick) + 3, textAnchor: "end" },
                    formatCompact(tick)
                  )
                )
              ),
              // right axis: estimated cost per day
              costTicks.map(
                (tick) => import_react.default.createElement(
                  "text",
                  {
                    key: `cost-${tick}`,
                    className: "dss-axis dss-axis--right",
                    x: width - padding.right + 7,
                    y: yOfCost(tick) + 3,
                    textAnchor: "start"
                  },
                  `¥${tick < 0.01 ? tick.toFixed(3) : tick.toFixed(2)}`
                )
              ),
              // cost line
              series.length > 0 ? import_react.default.createElement("polyline", { className: "dss-cost-line", points: costPoints }) : null,
              // stacked daily bars
              series.map(
                (item, index) => import_react.default.createElement("g", { key: item.day || `day-${index}`, className: "dss-series", "data-hover": hoverIndex === index ? "true" : "false" }, barSegments(item, index))
              ),
              // cost marker on hover
              hovered !== null ? import_react.default.createElement("circle", { className: "dss-cost-dot", cx: xOf(hoverIndex), cy: yOfCost(hovered.cost), r: 2.8 }) : null,
              // day axis labels (always keep the last day labelled, even off-step;
              // drop the periodic label just before it so the last two never collide)
              series.map(
                (item, index) => index === series.length - 1 || index % labelStep === 0 && series.length - 1 - index >= 2 ? import_react.default.createElement(
                  "text",
                  { key: `label-${item.day || index}`, className: "dss-axis", x: xOf(index), y: chartHeight - 8, textAnchor: "middle" },
                  formatDayShort(item.day)
                ) : null
              ),
              // hover hit areas
              series.map(
                (item, index) => import_react.default.createElement("rect", {
                  key: `hit-${item.day || index}`,
                  className: "dss-hover-cell",
                  x: padding.left + band * index,
                  y: padding.top,
                  width: band,
                  height: innerHeight,
                  onMouseEnter: () => setHoverIndex(index),
                  onMouseDown: () => setHoverIndex(index)
                })
              )
            ),
            series.length === 0 ? import_react.default.createElement("div", { className: "dss-chart-empty" }, "暂无数据") : rangeTokens === 0 ? import_react.default.createElement("div", { className: "dss-chart-empty" }, "该区间内暂无 token 消耗") : null,
            hovered !== null ? import_react.default.createElement(
              "div",
              { className: "dss-tooltip", style: { left: `${tooltipLeft}px` }, role: "status" },
              import_react.default.createElement(
                "div",
                { className: "dss-tooltip-day" },
                formatDayLabel(hovered.day),
                import_react.default.createElement("span", null, `${formatInt(hovered.sessions)} 个会话`)
              ),
              import_react.default.createElement(
                "div",
                { className: "dss-tooltip-row" },
                import_react.default.createElement("span", { className: "dss-tooltip-key" }, import_react.default.createElement("i", { className: "dss-swatch dss-swatch--input" }), "输入"),
                import_react.default.createElement("b", null, formatCompact(hovered.input))
              ),
              import_react.default.createElement(
                "div",
                { className: "dss-tooltip-row" },
                import_react.default.createElement("span", { className: "dss-tooltip-key" }, import_react.default.createElement("i", { className: "dss-swatch dss-swatch--cache" }), "缓存"),
                import_react.default.createElement("b", null, formatCompact(hovered.cache))
              ),
              import_react.default.createElement(
                "div",
                { className: "dss-tooltip-row" },
                import_react.default.createElement("span", { className: "dss-tooltip-key" }, import_react.default.createElement("i", { className: "dss-swatch dss-swatch--output" }), "输出"),
                import_react.default.createElement("b", null, formatCompact(hovered.output))
              ),
              import_react.default.createElement(
                "div",
                { className: "dss-tooltip-row dss-tooltip-cost" },
                import_react.default.createElement("span", null, "估算成本"),
                import_react.default.createElement("b", null, formatCny(hovered.cost))
              )
            ) : null
          ),
          import_react.default.createElement(
            "div",
            { className: "dss-legend" },
            import_react.default.createElement("span", { className: "dss-legend-item" }, import_react.default.createElement("i", { className: "dss-swatch dss-swatch--input" }), "输入"),
            import_react.default.createElement("span", { className: "dss-legend-item" }, import_react.default.createElement("i", { className: "dss-swatch dss-swatch--cache" }), "缓存读取"),
            import_react.default.createElement("span", { className: "dss-legend-item" }, import_react.default.createElement("i", { className: "dss-swatch dss-swatch--output" }), "输出"),
            import_react.default.createElement(
              "span",
              { className: "dss-legend-item", title: pricing?.note ?? void 0 },
              import_react.default.createElement("i", { className: "dss-swatch dss-swatch--cost" }),
              "估算成本（右轴）"
            ),
            import_react.default.createElement("span", { className: "dss-legend-value" }, `峰值 ${formatCompact(stackedMax)} tokens/日`)
          )
        );
      }
      var SORT_COLUMNS = [
        { key: "lastActivityAt", label: "最近活跃" },
        { key: "tokens", label: "Token" },
        { key: "costCny", label: "成本" }
      ];
      function sortValue(session, key) {
        if (key === "tokens") return tokensTotal(session?.tokens);
        return toNumber(session?.[key]);
      }
      function SessionsTable({ sessions }) {
        const [sort, setSort] = import_react.default.useState({ key: "lastActivityAt", direction: "desc" });
        const [expandedId, setExpandedId] = import_react.default.useState(null);
        const [showAll, setShowAll] = import_react.default.useState(false);
        const list = Array.isArray(sessions) ? sessions : [];
        const sorted = import_react.default.useMemo(() => {
          const copy = list.slice();
          const factor = sort.direction === "asc" ? 1 : -1;
          copy.sort((a, b) => {
            const diff = sortValue(a, sort.key) - sortValue(b, sort.key);
            if (diff !== 0) return diff * factor;
            return toNumber(b?.lastActivityAt) - toNumber(a?.lastActivityAt);
          });
          return copy;
        }, [list, sort]);
        const visible = showAll ? sorted : sorted.slice(0, TABLE_PREVIEW_ROWS);
        const toggleSort = (key) => {
          setSort((prev) => prev.key === key ? { key, direction: prev.direction === "desc" ? "asc" : "desc" } : { key, direction: "desc" });
        };
        const toggleRow = (id) => setExpandedId((prev) => prev === id ? null : id);
        if (list.length === 0) {
          return import_react.default.createElement(
            "section",
            { className: "dss-card dss-empty" },
            import_react.default.createElement(IconEmpty, { size: 26 }),
            import_react.default.createElement("h2", { className: "dss-empty-title" }, "暂无会话明细"),
            import_react.default.createElement("p", { className: "dss-empty-hint" }, "当前统计区间内没有可展示的会话。")
          );
        }
        return import_react.default.createElement(
          "section",
          { className: "dss-card dss-section" },
          import_react.default.createElement(
            "div",
            { className: "dss-section-head" },
            import_react.default.createElement(
              "div",
              { className: "dss-section-title" },
              import_react.default.createElement("h2", null, "各会话用量"),
              import_react.default.createElement("span", null, `共 ${formatInt(list.length)} 个会话 · 点击行展开明细`)
            ),
            import_react.default.createElement(
              "div",
              { className: "dss-section-meta" },
              import_react.default.createElement("span", null, `按${SORT_COLUMNS.find((column) => column.key === sort.key)?.label ?? ""}${sort.direction === "desc" ? "降序" : "升序"}`)
            )
          ),
          import_react.default.createElement(
            "div",
            { className: "dss-table-wrap" },
            import_react.default.createElement(
              "table",
              { className: "dss-table" },
              import_react.default.createElement(
                "thead",
                null,
                import_react.default.createElement(
                  "tr",
                  null,
                  import_react.default.createElement("th", { scope: "col" }, "会话"),
                  import_react.default.createElement("th", { scope: "col" }, "消息"),
                  SORT_COLUMNS.map(
                    (column) => import_react.default.createElement(
                      "th",
                      { key: column.key, scope: "col", className: column.key === "lastActivityAt" ? void 0 : "dss-th-right" },
                      import_react.default.createElement(
                        "button",
                        {
                          type: "button",
                          className: "dss-th-sort",
                          "data-active": sort.key === column.key,
                          "aria-label": `按${column.label}排序`,
                          onClick: () => toggleSort(column.key)
                        },
                        column.label,
                        import_react.default.createElement(
                          "span",
                          { className: "dss-sort-icon", "aria-hidden": "true" },
                          sort.key === column.key ? sort.direction === "desc" ? "↓" : "↑" : "↕"
                        )
                      )
                    )
                  )
                )
              ),
              import_react.default.createElement(
                "tbody",
                null,
                visible.map((session) => {
                  const id = session?.id ?? session?.directory ?? "session";
                  const open = expandedId === id;
                  const total = tokensTotal(session?.tokens);
                  return import_react.default.createElement(
                    import_react.default.Fragment,
                    { key: id },
                    import_react.default.createElement(
                      "tr",
                      {
                        className: "dss-row",
                        "data-open": open,
                        tabIndex: 0,
                        "aria-expanded": open,
                        onClick: () => toggleRow(id),
                        onKeyDown: (event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            toggleRow(id);
                          }
                        }
                      },
                      import_react.default.createElement(
                        "td",
                        null,
                        import_react.default.createElement(
                          "div",
                          { className: "dss-cell-session" },
                          import_react.default.createElement(IconChevronRight, { size: 12, className: "dss-chevron" }),
                          import_react.default.createElement(
                            "div",
                            { className: "dss-session-name" },
                            import_react.default.createElement("span", { className: "dss-session-title", title: session?.title ?? "" }, session?.title || "未命名会话"),
                            import_react.default.createElement(
                              "span",
                              { className: "dss-session-ws", title: session?.workspace ?? "" },
                              session?.workspaceLabel || session?.workspace || "未知工作区"
                            )
                          )
                        )
                      ),
                      import_react.default.createElement(
                        "td",
                        { className: "dss-num" },
                        `${formatInt(session?.userMessages)} / ${formatInt(session?.assistantMessages)}`
                      ),
                      import_react.default.createElement("td", { className: "dss-num dss-td-right", title: `${formatInt(total)} tokens` }, formatCompact(total)),
                      import_react.default.createElement("td", { className: "dss-num dss-td-right" }, formatCny(session?.costCny)),
                      import_react.default.createElement(
                        "td",
                        { className: "dss-num", title: formatDateTime(session?.lastActivityAt) },
                        formatRelative(session?.lastActivityAt)
                      )
                    ),
                    open ? import_react.default.createElement(SessionDetailRow, { session, columnCount: 5 }) : null
                  );
                })
              )
            )
          ),
          import_react.default.createElement(
            "div",
            { className: "dss-table-foot" },
            import_react.default.createElement(
              "span",
              null,
              list.length > TABLE_PREVIEW_ROWS && !showAll ? `显示最近 ${TABLE_PREVIEW_ROWS} 个会话` : `已显示 ${formatInt(visible.length)} 个会话`
            ),
            list.length > TABLE_PREVIEW_ROWS ? import_react.default.createElement(
              "button",
              { type: "button", className: "dss-btn dss-btn--ghost", onClick: () => setShowAll((value) => !value) },
              showAll ? "收起" : `显示全部 ${formatInt(list.length)} 个`
            ) : null
          )
        );
      }
      function SessionDetailRow({ session, columnCount }) {
        const tokens = session?.tokens ?? {};
        const daily = Array.isArray(session?.daily) ? session.daily : [];
        const models = Array.isArray(session?.models) ? session.models : [];
        const startedAt = toNumber(session?.firstActivityAt) || toNumber(session?.createdAt);
        const total = tokensTotal(tokens);
        const detailBlock = (label, value, title) => import_react.default.createElement(
          "div",
          { className: "dss-detail-block" },
          import_react.default.createElement("span", { className: "dss-detail-label" }, label),
          import_react.default.createElement("span", { className: "dss-detail-value", title: title ?? void 0 }, value)
        );
        return import_react.default.createElement(
          "tr",
          { className: "dss-detail" },
          import_react.default.createElement(
            "td",
            { colSpan: columnCount },
            import_react.default.createElement(
              "div",
              { className: "dss-detail-body" },
              import_react.default.createElement(
                "div",
                { className: "dss-detail-grid" },
                detailBlock(
                  "Token 明细",
                  `输入 ${formatCompact(tokens.input)} · 缓存 ${formatCompact(tokens.cacheRead)} · 输出 ${formatCompact(tokens.output)} · 合计 ${formatCompact(total)}`,
                  `${formatInt(total)} tokens`
                ),
                detailBlock(
                  "交互",
                  `用户 ${formatInt(session?.userMessages)} · 助手 ${formatInt(session?.assistantMessages)} · 轮次 ${formatInt(session?.turns)} · 工具调用 ${formatInt(session?.toolCalls)}`
                ),
                detailBlock(
                  "活跃区间",
                  `${startedAt > 0 ? formatDateTime(startedAt) : "—"} 至 ${toNumber(session?.lastActivityAt) > 0 ? formatDateTime(session?.lastActivityAt) : "—"}`
                ),
                detailBlock("模型", models.length > 0 ? models.join(" · ") : "—"),
                detailBlock("成本", formatCny(session?.costCny), "按消息自身时间戳的峰值/闲时价目估算"),
                import_react.default.createElement(
                  "div",
                  { className: "dss-detail-block dss-detail-block--wide" },
                  import_react.default.createElement("span", { className: "dss-detail-label" }, "会话目录"),
                  import_react.default.createElement("span", { className: "dss-detail-value", title: session?.directory ?? "" }, session?.directory || "—")
                )
              ),
              import_react.default.createElement(
                "div",
                { className: "dss-detail-daily" },
                import_react.default.createElement("span", { className: "dss-detail-label" }, `每日用量${daily.length > 0 ? `（近 ${Math.min(daily.length, 21)} 天）` : ""}`),
                import_react.default.createElement(MiniBars, { daily })
              )
            )
          )
        );
      }
      function MiniBars({ daily }) {
        const rows = (Array.isArray(daily) ? daily : []).filter((row) => row !== null && typeof row === "object" && typeof row.day === "string").slice(-21);
        if (rows.length === 0) return import_react.default.createElement("span", { className: "dss-muted" }, "暂无每日明细");
        const max = rows.reduce((value, row) => Math.max(value, toNumber(row.tokens)), 1);
        return import_react.default.createElement(
          "div",
          { className: "dss-mini", role: "img", "aria-label": "该会话每日 token 用量" },
          rows.map((row) => {
            const tokens = toNumber(row.tokens);
            return import_react.default.createElement("span", {
              key: row.day,
              className: "dss-mini-bar",
              style: { height: `${Math.max(2, tokens / max * 100)}%`, opacity: tokens > 0 ? 0.85 : 0.3 },
              title: `${row.day} · ${formatInt(tokens)} tokens · ${formatCny(row.costCny)} · ${formatInt(row.messages)} 条消息`
            });
          })
        );
      }
      function CpuSection({ snapshot, error }) {
        const data = snapshot ?? null;
        if (data === null) {
          return import_react.default.createElement(
            "section",
            { className: "dss-card dss-section" },
            import_react.default.createElement(
              "div",
              { className: "dss-section-head" },
              import_react.default.createElement(
                "div",
                { className: "dss-section-title" },
                import_react.default.createElement("h2", null, "CPU 监测"),
                import_react.default.createElement("span", null, "每 2 秒刷新")
              )
            ),
            error !== null ? import_react.default.createElement(
              "div",
              { className: "dss-notice dss-notice--error" },
              import_react.default.createElement(IconAlert, { size: 15 }),
              import_react.default.createElement("div", { className: "dss-notice-body" }, import_react.default.createElement("strong", null, "无法读取系统状态"), error)
            ) : import_react.default.createElement(
              "div",
              { className: "dss-loading-text" },
              import_react.default.createElement(IconRefresh, { size: 14 }),
              "正在读取系统状态…"
            )
          );
        }
        const cpu = data.cpu ?? {};
        const host = data.host ?? {};
        const memory = data.memory ?? {};
        const processInfo = data.process ?? {};
        const history = Array.isArray(data.history) ? data.history : [];
        const perCore = Array.isArray(cpu.perCore) ? cpu.perCore : [];
        const usage = clamp(toNumber(cpu.usagePct), 0, 100);
        const level = levelOf(usage, 60, 85);
        const memoryPct = clamp(toNumber(memory.usedPct), 0, 100);
        const memoryLevel = levelOf(memoryPct, 75, 90);
        const loadavg = Array.isArray(host.loadavg) ? host.loadavg : [0, 0, 0];
        const cores = perCore.slice(0, MAX_CORES);
        const hiddenCores = Math.max(0, perCore.length - cores.length);
        const dashOffset = GAUGE_CIRCUMFERENCE * (1 - usage / 100);
        return import_react.default.createElement(
          "section",
          { className: "dss-card dss-section" },
          import_react.default.createElement(
            "div",
            { className: "dss-section-head" },
            import_react.default.createElement(
              "div",
              { className: "dss-section-title" },
              import_react.default.createElement("h2", null, "CPU 监测"),
              import_react.default.createElement("span", null, `每 2 秒刷新 · 采样 ${formatClock(data.sampledAt)}`)
            ),
            import_react.default.createElement(
              "div",
              { className: "dss-section-meta" },
              import_react.default.createElement(
                "span",
                { className: "dss-badge", "data-kind": error !== null ? "error" : "live" },
                import_react.default.createElement("i", { className: "dss-live-dot" }),
                error !== null ? "刷新异常" : "实时"
              ),
              import_react.default.createElement("span", null, `间隔 ${formatElapsed(data.intervalMs)}`),
              import_react.default.createElement("span", null, `${formatInt(host.cpus)} 核`)
            )
          ),
          error !== null ? import_react.default.createElement(
            "div",
            { className: "dss-notice dss-notice--error" },
            import_react.default.createElement(IconAlert, { size: 15 }),
            import_react.default.createElement("div", { className: "dss-notice-body" }, import_react.default.createElement("strong", null, "刷新失败，展示上次采样"), error)
          ) : null,
          import_react.default.createElement(
            "div",
            { className: "dss-cpu-grid" },
            import_react.default.createElement(
              "div",
              { className: "dss-gauge" },
              import_react.default.createElement(
                "div",
                { className: "dss-gauge-ring", "data-level": level },
                import_react.default.createElement(
                  "svg",
                  { viewBox: "0 0 102 102", "aria-hidden": "true" },
                  import_react.default.createElement("circle", { className: "dss-gauge-track", cx: 51, cy: 51, r: GAUGE_RADIUS }),
                  import_react.default.createElement("circle", {
                    className: "dss-gauge-fill",
                    cx: 51,
                    cy: 51,
                    r: GAUGE_RADIUS,
                    strokeDasharray: GAUGE_CIRCUMFERENCE,
                    strokeDashoffset: dashOffset
                  })
                ),
                import_react.default.createElement(
                  "div",
                  { className: "dss-gauge-center" },
                  import_react.default.createElement("span", { className: "dss-gauge-value" }, usage.toFixed(0), import_react.default.createElement("small", null, "%")),
                  import_react.default.createElement("span", { className: "dss-gauge-label" }, "CPU 使用率")
                )
              ),
              import_react.default.createElement(
                "div",
                { className: "dss-gauge-stats" },
                import_react.default.createElement(
                  "div",
                  { className: "dss-stat-row" },
                  import_react.default.createElement("span", null, "用户 / 系统"),
                  import_react.default.createElement("b", null, `${formatPct(cpu.userPct, 1)} / ${formatPct(cpu.systemPct, 1)}`)
                ),
                import_react.default.createElement(
                  "div",
                  { className: "dss-stat-row" },
                  import_react.default.createElement("span", null, "空闲"),
                  import_react.default.createElement("b", null, formatPct(cpu.idlePct, 1))
                ),
                import_react.default.createElement(
                  "div",
                  { className: "dss-stat-row" },
                  import_react.default.createElement("span", null, "负载 1 / 5 / 15"),
                  import_react.default.createElement("b", null, loadavg.map((value) => toNumber(value).toFixed(2)).join(" / "))
                ),
                import_react.default.createElement(
                  "div",
                  { className: "dss-stat-row" },
                  import_react.default.createElement("span", null, "运行时长"),
                  import_react.default.createElement("b", null, formatUptime(host.uptimeSec))
                ),
                import_react.default.createElement(
                  "div",
                  { className: "dss-stat-row", title: host.model ?? void 0 },
                  import_react.default.createElement("span", null, "处理器"),
                  import_react.default.createElement("b", null, host.model || `${formatInt(host.cpus)} 核`)
                )
              )
            ),
            import_react.default.createElement(
              "div",
              { className: "dss-cores" },
              import_react.default.createElement(
                "div",
                { className: "dss-cores-head" },
                import_react.default.createElement("span", null, "各核心使用率"),
                import_react.default.createElement("span", null, hiddenCores > 0 ? `${formatInt(cores.length)} / ${formatInt(perCore.length)} 核` : `${formatInt(perCore.length)} 核`)
              ),
              import_react.default.createElement(
                "div",
                { className: "dss-core-grid" },
                cores.map(
                  (value, index) => import_react.default.createElement(
                    "div",
                    { key: `core-${index}`, className: "dss-core", "data-level": levelOf(toNumber(value), 60, 85), title: `核心 ${index} · ${formatPct(value, 0)}` },
                    import_react.default.createElement("span", { className: "dss-core-bar" }, import_react.default.createElement("i", { style: { height: `${clamp(toNumber(value), 2, 100)}%` } })),
                    import_react.default.createElement("small", null, String(index))
                  )
                )
              ),
              import_react.default.createElement(
                "div",
                { className: "dss-memory" },
                import_react.default.createElement(
                  "div",
                  { className: "dss-stat-row" },
                  import_react.default.createElement("span", null, "内存"),
                  import_react.default.createElement("b", null, `${formatBytes(memory.usedBytes)} / ${formatBytes(memory.totalBytes)} · ${formatPct(memoryPct, 0)}`)
                ),
                import_react.default.createElement(
                  "div",
                  { className: "dss-progress", "data-level": memoryLevel },
                  import_react.default.createElement("i", { style: { width: `${memoryPct}%` } })
                )
              )
            )
          ),
          import_react.default.createElement(
            "div",
            { className: "dss-cpu-bottom" },
            import_react.default.createElement(
              "div",
              { className: "dss-spark-wrap" },
              import_react.default.createElement(
                "div",
                { className: "dss-spark-head" },
                import_react.default.createElement("span", null, `近 ${formatInt(history.length)} 次采样`),
                import_react.default.createElement("span", null, "CPU 使用率 / 内存占用 · 0–100%")
              ),
              import_react.default.createElement(Sparkline, { history })
            ),
            import_react.default.createElement(
              "div",
              { className: "dss-proc" },
              import_react.default.createElement("div", { className: "dss-proc-title" }, `DSH 进程${processInfo.pid ? ` · PID ${processInfo.pid}` : ""}`),
              import_react.default.createElement(
                "div",
                { className: "dss-stat-row" },
                import_react.default.createElement("span", null, "CPU"),
                import_react.default.createElement("b", null, formatPct(processInfo.cpuPct, 1))
              ),
              import_react.default.createElement(
                "div",
                { className: "dss-stat-row" },
                import_react.default.createElement("span", null, "RSS"),
                import_react.default.createElement("b", null, formatBytes(processInfo.rssBytes))
              ),
              import_react.default.createElement(
                "div",
                { className: "dss-stat-row" },
                import_react.default.createElement("span", null, "堆内存"),
                import_react.default.createElement("b", null, formatBytes(processInfo.heapUsedBytes))
              ),
              import_react.default.createElement(
                "div",
                { className: "dss-stat-row" },
                import_react.default.createElement("span", null, "进程运行"),
                import_react.default.createElement("b", null, formatUptime(processInfo.uptimeSec))
              )
            )
          )
        );
      }
      function Sparkline({ history }) {
        const wrapRef = import_react.default.useRef(null);
        const width = useElementWidth(wrapRef, 480);
        const height = 58;
        const padding = 4;
        const points = history.filter((sample) => sample !== null && typeof sample === "object");
        if (points.length < 2) {
          return import_react.default.createElement(
            "div",
            { className: "dss-spark-wrap", ref: wrapRef },
            import_react.default.createElement("div", { className: "dss-spark-empty" }, "采样中…")
          );
        }
        const innerWidth = Math.max(10, width - padding * 2);
        const innerHeight = height - padding * 2;
        const xOf = (index) => padding + index / (points.length - 1) * innerWidth;
        const yOf = (value) => padding + (1 - clamp(toNumber(value), 0, 100) / 100) * innerHeight;
        const usagePoints = points.map((sample, index) => `${xOf(index).toFixed(2)},${yOf(sample.usagePct).toFixed(2)}`);
        const memoryPoints = points.map((sample, index) => `${xOf(index).toFixed(2)},${yOf(sample.memUsedPct).toFixed(2)}`);
        const areaPath = `M${xOf(0).toFixed(2)},${(height - padding).toFixed(2)} L${usagePoints.join(" L")} L${xOf(points.length - 1).toFixed(2)},${(height - padding).toFixed(2)} Z`;
        return import_react.default.createElement(
          "div",
          { className: "dss-spark-wrap", ref: wrapRef },
          import_react.default.createElement(
            "svg",
            { className: "dss-spark", width, height, viewBox: `0 0 ${width} ${height}`, role: "img", "aria-label": "CPU 使用率与内存占用历史曲线" },
            import_react.default.createElement("path", { className: "dss-spark-area", d: areaPath }),
            import_react.default.createElement("polyline", { className: "dss-spark-mem", points: memoryPoints.join(" ") }),
            import_react.default.createElement("polyline", { className: "dss-spark-line", points: usagePoints.join(" ") })
          )
        );
      }
      function PageFooter({ data }) {
        const scan = data?.scan ?? {};
        const pricing = data?.pricing ?? {};
        const balance = data?.balance ?? null;
        const errors = Array.isArray(scan.errors) ? scan.errors : [];
        return import_react.default.createElement(
          "footer",
          { className: "dss-footer" },
          import_react.default.createElement("span", null, "数据仅在本机聚合，不上传"),
          import_react.default.createElement("span", { className: "dss-sep" }, "·"),
          import_react.default.createElement("span", null, `扫描 ${formatInt(scan.sessionFiles)} 个会话文件`),
          import_react.default.createElement("span", null, `耗时 ${formatElapsed(scan.durationMs)}`),
          import_react.default.createElement("span", null, `生成于 ${formatClock(data?.generatedAt)}`),
          errors.length > 0 ? import_react.default.createElement("span", { title: errors.join("\n") }, `${formatInt(errors.length)} 个文件读取失败`) : null,
          import_react.default.createElement(
            "span",
            { title: pricing?.note ?? void 0 },
            `成本按 DeepSeek 官方价目估算${pricing?.source ? ` · ${pricing.source}` : ""}`
          ),
          balance !== null ? import_react.default.createElement("span", { title: balance?.source ?? void 0 }, "余额来自本地用量账本") : null
        );
      }

      // src/client/styles.js
      var CSS = `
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
      `;

      // src/client/index.jsx
      var PANEL_ID = "dsh-session-stats";
      var STYLE_ID = "dsh-session-stats-style";
      function PanelIcon(props) {
        const size = typeof props?.size === "number" && props.size > 0 ? props.size : 16;
        return import_react2.default.createElement(
          "svg",
          {
            width: size,
            height: size,
            viewBox: "0 0 16 16",
            fill: "none",
            "aria-hidden": "true",
            focusable: "false",
            "data-dss-panel-icon": "true"
          },
          import_react2.default.createElement("rect", { x: 2, y: 8.75, width: 3, height: 4.5, rx: 1, fill: "currentColor" }),
          import_react2.default.createElement("rect", { x: 6.5, y: 5.75, width: 3, height: 7.5, rx: 1, fill: "currentColor", fillOpacity: 0.76 }),
          import_react2.default.createElement("rect", { x: 11, y: 2.75, width: 3, height: 10.5, rx: 1, fill: "currentColor", fillOpacity: 0.5 }),
          import_react2.default.createElement("path", {
            d: "M2.6 14.25h10.8",
            stroke: "currentColor",
            strokeWidth: 1.1,
            strokeLinecap: "round",
            opacity: 0.4
          })
        );
      }
      var inject = ["slots", "layout"];
      function apply(ctx) {
        ctx.effect(() => {
          if (typeof document === "undefined") return () => {
          };
          document.getElementById(STYLE_ID)?.remove();
          const style = document.createElement("style");
          style.id = STYLE_ID;
          style.textContent = CSS;
          document.head.appendChild(style);
          return () => {
            style.remove();
          };
        }, "dsh-session-stats: dashboard styles");
        const backToConversation = () => {
          let layout = null;
          try {
            layout = ctx.get("layout");
          } catch {
            layout = null;
          }
          if (layout === null || typeof layout !== "object") return;
          if (typeof layout.selectPanel !== "function") return;
          try {
            layout.selectPanel(null);
          } catch {
          }
        };
        ctx.slots.inject(
          "sidebar.panellist",
          () => ctx.slots.register(
            {
              name: "sidebar.panellist",
              id: PANEL_ID,
              order: 5,
              label: () => "会话统计"
            },
            PanelIcon
          )
        );
        ctx.slots.inject(
          "main",
          () => ctx.slots.register(
            {
              name: "main",
              key: PANEL_ID,
              inject: () => ({ backToConversation })
            },
            DashboardPage
          )
        );
      }
    return module.exports;
  }
});
