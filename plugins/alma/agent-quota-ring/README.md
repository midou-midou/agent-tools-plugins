# Agent Quota Ring (Alma Plugin)

纯 Alma 内置的 **圆环剩余额度状态栏插件**（无需打开外部网页），用圆环符号（`● ◕ ◑ ◔ ○ ◌`）表示剩余额度，并用各 Agent 专属图标区分（`✦ Antigravity`、`◎ Codex`、`◈ DeepSeek`、`✳ Claude`、`✧ Gemini`、`◇ Cursor`、`❖ Copilot`）。

## 功能特性

- **纯 Alma 内置交互**：点击状态栏直接弹出 Alma 原生菜单，可查看明细、手动校准额度、刷新实时额度或勾选要展示的模型。
- **真实额度优先（不虚标 100%）**：
  - **Codex**：自动读取 `~/.codex/auth.json` 并定时拉取 ChatGPT / Codex 实时剩余额度（含 5h 窗口与周窗口重置时间）；
  - **Antigravity / DeepSeek / Claude 等**：本地无公开额度接口时显示 `◌ --`（未校准），支持一键手动校准，并在会话中按用量自动扣减。
- **勾选展示模型**：选中的模型在状态栏展示，未选中的自动隐藏。
