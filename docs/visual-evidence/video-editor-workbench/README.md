# 视频编辑工作台 · 视觉证据

- 基线（Before）：`main` @ `4dc9dec`（"Fix: embed Bilibili player directly on videos page"）
- 改动（After）：本 PR 的 head 提交，SHA 见 PR 描述
- 截图条件：1440 × 900 视口，deviceScaleFactor 1，同一浏览器（Chromium）与同一字体环境；
  站点页面为亮色主题，工作台为深色主题；时间轴默认缩放后点击「适应」使全部片段可见。

| 场景 | Before | After |
| --- | --- | --- |
| 首页顶部：核心内容区与工作台入口卡片 | `before-home.png` | `after-home.png` |
| 首页：会话式剪辑入口（相同滚动位置 720px） | `before-home-conversation.png` | `after-home-conversation.png` |
| 访问 `/editor` | `before-editor-404.png`（功能不存在，404） | `after-editor-workbench.png`（工作台：上方预览器、下方时间轴、剪辑会话） |

`after-export-dialog.png` 是改动后页面内的导出对话框状态；基线没有对应界面，故只有 After 截图。
