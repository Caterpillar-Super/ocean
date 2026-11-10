# 会话统计 · dsh-session-stats

DeepSeek Harness Web 插件：在左侧栏增加一个 **会话统计** 入口，用你自己的真实会话日志生成一张用量看板。

- **总 token 消耗**：输入 / 缓存命中 / 输出 分项，全部来自 `~/.dsh/sessions` 里的会话日志。
- **会话数量**：共扫描到多少个真实会话、今天有多少个活跃会话。
- **成本与预算**：按 DeepSeek 官方 CNY 价目（含高峰/空闲时段差价）估算每次会话的费用；
  可设置月度预算，看已用比例、剩余额度；本机用量账本存在时额外显示账户余额。
- **时间线**：按天的 token 消耗堆积柱状图 + 成本曲线，可切换 7 / 14 / 30 天。
- **各会话明细**：每个会话的标题、工作区、消息数、token 用量、估算成本、最近活跃时间，可排序、可展开分项。
- **CPU 监测**：宿主 CPU 总占用与逐核占用、load average、内存占用、60 个采样点的历史曲线，
  以及 DSH 宿主进程自身的 CPU / RSS。

插件只读取本机会话日志与 `/proc`，**不联网、不调用模型、不写入会话**；唯一写入是预算配置
`~/.dsh/session-stats/config.json`。

## 预览

![会话统计看板](docs/screenshots/after-overview.png)

更多截图（安装前后对比、会话明细、CPU 监测、深色主题、窄窗口）见
[`docs/screenshots/`](docs/screenshots/)。

## 安装

要求：DeepSeek Harness `>= 0.2.0-rc.1`、Node.js `>= 22.15`（会话日志是 zstd 压缩）。

在本仓库里：

```bash
dsh plugin --profile superagent add /path/to/ocean/plugins/dsh-session-stats
```

（`--profile` 用你实际在用的 profile 名；Web GUI 默认是 `superagent` 或 `web`。）
装了 HMR 的 profile 立即生效，否则重启 DSH。也可以在 DSH 的 **设置 → 插件** 页面选择本地路径安装。
卸载：

```bash
dsh plugin --profile superagent remove dsh-session-stats
```

## 构成

插件由两半组成，安装后由 DSH 同时在宿主与 Web 客户端加载：

| 文件 | 作用 |
| --- | --- |
| `lib/index.js` | 宿主半：注册 `/api/session-stats/*` 只读接口（overview / cpu / config / health），启动 CPU 采样器 |
| `lib/host/scan.js` | 扫描并聚合 `~/.dsh/sessions/**/session.v4.jsonl.zstd`（zstd JSONL），带 15 秒缓存与文件签名失效 |
| `lib/host/pricing.js` | DeepSeek 价目表与高峰/空闲时段规则，按每条模型消息的时间戳计价 |
| `lib/host/cpu.js` | `/proc/stat`、`/proc/meminfo`、`os`、`process` 采样，60 点环形缓冲 |
| `lib/client.js` | Web 客户端包（构建产物）：侧栏入口 + 用量看板页面 |
| `src/client/` | 看板源码（React，无第三方图表库，手写 SVG） |
| `scripts/build.mjs` | 用 esbuild 把 `src/client/index.jsx` 打包成 DSH 客户端 bundle |

所有接口都经过 DSH 的 `connection.requestRejection` 校验（与 `/api` 网关同一套浏览器/来源鉴权），
只对已登录的本机页面开放。

## 成本口径

成本是**估算值**，不是账单：按每条 `assistant/message` 的 `usage`（input / cacheRead / output）乘以
DeepSeek 官方 CNY 价目（每百万 token），并按该条消息时间戳判断高峰/空闲时段。价目表来自本机
dsh-whale-widget 插件记录的官方口径（2026-09-10 Flash 降价后）：

| 模型 | 缓存命中（空闲/高峰） | 输入未命中（空闲/高峰） | 输出（空闲/高峰） |
| --- | --- | --- | --- |
| deepseek-flash | 0.02 / 0.04 | 1 / 2 | 4 / 8 |
| deepseek-v4-pro | 0.15 / 0.30 | 4.5 / 9.0 | 13.5 / 27.0 |

高峰时段：北京时间周一至周五 09:00–12:00、14:00–18:00；周末与法定节假日按空闲价。节假日表暂未内置，
节假日当天会按工作日高峰价估算而略偏高。价目调整后改 `lib/host/pricing.js` 即可。

## 开发

```bash
cd plugins/dsh-session-stats
npm install --no-save --no-package-lock --no-audit --no-fund esbuild@0.25
node scripts/build.mjs        # 重新生成 lib/client.js
node --test test/host.test.mjs
```

宿主半是纯 ESM、零运行时依赖，改完不需要构建；客户端半改完必须重新 `node scripts/build.mjs` 并提交
`lib/client.js`（安装方不跑构建）。
