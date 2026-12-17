# Auto-Allow Permissions (Alma Plugin)

One-click status bar toggle and rule-based auto-approval for Alma permission requests via the `permission.request` lifecycle hook.

## Features

- **Status Bar Toggle**: Click `Auto-Allow: SAFE / ALL / OFF` in the bottom status bar to toggle auto-approval on/off.
- **3 Modes**:
  - `off` — Manual confirmation for all permission requests.
  - `whitelist` (default) — Auto-approve requests matching `allowlist` (e.g. `read`, `list`, `search`, `grep`, `glob`, `view`, `get`, `stat`).
  - `all` — Auto-approve all requests except those matching `denylist` (e.g. `delete`, `rm -rf`, `format`, `shutdown`).
- **Commands**:
  - `auto-allow-permissions.toggle` — Toggle Auto-Allow ON/OFF.
  - `auto-allow-permissions.selectMode` — Pick mode (`off`, `whitelist`, `all`).
  - `auto-allow-permissions.showStats` — Show auto-approval count and latest record.

## Installation

1. In Alma, go to **Settings → Plugins → Install → GitHub URL** and paste this repository URL, **or**
2. Copy this folder into `~/.config/alma/plugins/auto-allow-permissions/` and reload plugins.
