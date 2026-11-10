# 截图证据 / Screenshot evidence

同一台机器、同一个 DSH Web GUI（临时 profile `statsdev`，端口 3099；免打扰的 headless Chromium 1600×1000，
浅色主题，除非另注），用**真实** `~/.dsh/sessions` 会话日志渲染。

| 文件 | 说明 |
| --- | --- |
| `before-install.png` | **Before**：安装插件前的 DSH Web GUI（左侧栏只有 插件 / 自动化任务 / 更多，没有「会话统计」入口）。基线：仓库 commit `4dc9dec`，未安装任何插件。 |
| `after-overview.png` | **After**：安装后打开「会话统计」——总 token、会话数、估算成本、本月预算与账户余额、30 天 token/成本时间线。 |
| `after-sessions.png` | **After**：各会话用量表格 + 展开明细（token 分项、交互、活跃区间、模型、成本、会话目录、每日用量）。 |
| `after-cpu.png` | **After**：CPU 监测（使用率环、逐核占用、load average、内存、60 采样历史曲线、DSH 宿主进程 CPU/RSS）。 |
| `after-dark.png` | **After**（深色主题）：同一看板跟随 DSH 深色主题。 |
| `after-narrow.png` | **After**（900px 窄窗口）：侧栏折叠为图标栏，KPI 2×2、图表与会话表格自适应。 |

复现：在 DSH profile 里安装本插件后，点击左侧栏「会话统计」；数据本身会随真实使用持续增长，
截图中的数字是 2026-11-10 22:2x 的本机快照（23 个会话 / ≈133M tokens / ≈¥8.32 估算成本）。
