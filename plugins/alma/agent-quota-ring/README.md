# Agent Quota Ring (Alma Plugin)

用**圆环进度条**直观展示各 Agent 剩余额度，并用各 **Agent 专属 Logo**（Claude、OpenAI/Codex、Gemini、Cursor、Copilot 及自定义 Agent）进行区分。

## 功能特性

- **底部状态栏实时摘要**：以圆环符号（`● ◕ ◑ ◔ ○`）+ 百分比展示核心 Agent 剩余额度，点击即可打开可视化圆环面板。
- **SVG 圆环可视化面板**：
  - 每个 Agent 拥有独立 SVG 圆环进度条与品牌 Logo；
  - 按剩余比例自动变色（绿色 > 50%、琥珀色 20%–50%、红色 ≤ 20%）；
  - 点击任意圆环卡片可直接校准剩余/总额度，或点击「+ 添加 Agent」新增自定义 Agent。
- **本地环境检测 + 会话自动扣减**：自动检测本机 Claude / Codex / Gemini / Cursor / Copilot 环境，并支持在 Alma 会话中按模型自动记录用量。

## 安装

将本目录复制到 `~/.config/alma/plugins/agent-quota-ring/`，在 Alma **Settings → Plugins** 中刷新启用即可。
