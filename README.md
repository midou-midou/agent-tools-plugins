# Agent Tools Plugins

面向 **Alma** 与 **[Paseo](https://paseo.sh)** 的个人实用插件集合仓库，聚焦桌面端交互提效与日常工作流增强。

## 插件目录

### Alma 插件 (`plugins/alma/`)

| 插件名称 | 插件 ID | 简介 | 最低 Alma 版本 | 文档 |
| --- | --- | --- | --- | --- |
| **Auto-Allow Permissions** | `auto-allow-permissions` | 状态栏一键开关与基于白名单/黑名单的权限请求自动放行 | `>= 0.1.0` | [说明](./plugins/alma/auto-allow-permissions/README.md) |
| **Agent Quota Ring** | `agent-quota-ring` | 圆环进度条 + Agent Logo 区分的剩余额度状态栏与可视化面板 | `>= 0.1.0` | [说明](./plugins/alma/agent-quota-ring/README.md) |

### Paseo 插件 (`plugins/paseo/`)

| 插件名称 | 插件 ID | 简介 | 支持平台 | 最低 Paseo 版本 | 安装源 | 文档 |
| --- | --- | --- | --- | --- | --- | --- |
| **Enter to Approve** | `enter-to-approve` | 权限确认弹窗按 `Enter` 一键同意批准，支持空输入框直接批准与多层防误触 | Desktop / Web | `>= 0.19.1` | `github:midou-midou/agent-tools-plugins:plugins/paseo/enter-to-approve` | [中文说明](./plugins/paseo/enter-to-approve/README.md) |

---

## 快速安装

### Alma 插件安装

将 `plugins/alma/<plugin-dir>` 复制到本地 Alma 全局插件目录：

- **Windows**: `%USERPROFILE%\.config\alma\plugins\<plugin-dir>`
- **macOS / Linux**: `~/.config/alma/plugins/<plugin-dir>`

然后在 Alma 的 **Settings → Plugins** 中刷新或启用对应插件。

### Paseo 插件安装

1. 确保已安装 Paseo 并在 **Settings → Plugins** 中启用插件支持；
2. 使用 CLI 安装：

```bash
paseo plugin install github:midou-midou/agent-tools-plugins:plugins/paseo/enter-to-approve
```

或在 Paseo **Settings → Plugins** 中直接粘贴上述安装源地址。

> **安全提示**：插件属于受信任、无沙箱运行的代码，请在安装前阅读源码并确认信任后再启用。

---

## 仓库结构

```text
agent-tools-plugins/
├── README.md                          # 仓库总览文档（本文件）
├── LICENSE                            # MIT 许可证
└── plugins/
    ├── alma/
    │   ├── auto-allow-permissions/    # Alma 权限自动放行插件
    │   │   ├── README.md
    │   │   ├── manifest.json
    │   │   └── main.ts
    │   └── agent-quota-ring/          # Alma Agent 圆环剩余额度插件
    │       ├── README.md
    │       ├── manifest.json
    │       ├── main.ts
    │       └── panel.ts
    └── paseo/
        └── enter-to-approve/          # Paseo 回车同意批准插件
            ├── README.md
            ├── OVERVIEW.md
            ├── paseo-plugin.json
            ├── index.client.tsx
            └── client/web.ts
```

## 许可证

本项目采用 [MIT License](./LICENSE) 开源。
