export function renderPanelHtml(): string {
    return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Agent Quota Ring</title>
<style>
  :root {
    --bg: #0b0f17;
    --card: #121826;
    --card-hover: #172033;
    --border: rgba(255, 255, 255, 0.08);
    --text: #f1f5f9;
    --muted: #94a3b8;
    --ring-track: rgba(255, 255, 255, 0.09);
    --ok: #22c55e;
    --warn: #f59e0b;
    --danger: #f43f5e;
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", sans-serif;
    background: radial-gradient(circle at top right, #172554 0%, var(--bg) 48%);
    color: var(--text);
    min-height: 100vh;
    padding: 28px 24px 48px;
  }
  .container { max-width: 1040px; margin: 0 auto; }
  header {
    display: flex; align-items: center; justify-content: space-between;
    flex-wrap: wrap; gap: 12px; margin-bottom: 24px;
  }
  .title-wrap h1 { font-size: 22px; font-weight: 700; letter-spacing: -0.02em; }
  .title-wrap p { color: var(--muted); font-size: 13px; margin-top: 4px; }
  .actions { display: flex; gap: 10px; }
  button {
    background: rgba(255,255,255,0.06); color: var(--text);
    border: 1px solid var(--border); border-radius: 10px;
    padding: 8px 14px; font-size: 13px; font-weight: 500;
    cursor: pointer; transition: all .15s ease;
  }
  button:hover { background: rgba(255,255,255,0.12); }
  button.primary { background: #3b82f6; border-color: #3b82f6; color: #fff; }
  button.primary:hover { background: #2563eb; }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
    gap: 18px;
  }
  .card {
    background: var(--card);
    border: 1px solid var(--border);
    border-radius: 18px;
    padding: 20px 18px 18px;
    display: flex; flex-direction: column; align-items: center;
    transition: transform .18s ease, background .18s ease, border-color .18s ease;
    cursor: pointer;
    position: relative;
  }
  .card:hover {
    transform: translateY(-3px);
    background: var(--card-hover);
    border-color: rgba(255,255,255,0.18);
  }
  .badge {
    position: absolute; top: 12px; right: 12px;
    font-size: 11px; padding: 2px 8px; border-radius: 999px;
    background: rgba(255,255,255,0.06); color: var(--muted);
  }
  .badge.live { background: rgba(34,197,94,0.14); color: #4ade80; }
  .ring-box {
    position: relative; width: 132px; height: 132px; margin: 8px 0 14px;
    display: grid; place-items: center;
  }
  .ring-svg { width: 132px; height: 132px; transform: rotate(-90deg); }
  .ring-track { fill: none; stroke: var(--ring-track); stroke-width: 10; }
  .ring-progress {
    fill: none; stroke-width: 10; stroke-linecap: round;
    transition: stroke-dashoffset .6s cubic-bezier(.22,1,.36,1), stroke .3s ease;
  }
  .ring-center {
    position: absolute; inset: 0;
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    gap: 4px;
  }
  .logo-wrap { width: 32px; height: 32px; display: grid; place-items: center; }
  .pct { font-size: 20px; font-weight: 700; letter-spacing: -0.02em; }
  .agent-name { font-size: 15px; font-weight: 600; margin-bottom: 4px; }
  .quota-meta { font-size: 12px; color: var(--muted); text-align: center; line-height: 1.5; }
  .reset-note { font-size: 11px; color: #64748b; margin-top: 6px; }
  dialog {
    margin: auto; background: #111827; color: var(--text);
    border: 1px solid var(--border); border-radius: 16px;
    padding: 22px; width: min(420px, 92vw);
    box-shadow: 0 24px 60px rgba(0,0,0,0.6);
  }
  dialog::backdrop { background: rgba(0,0,0,0.65); backdrop-filter: blur(4px); }
  .modal-title { font-size: 16px; font-weight: 600; margin-bottom: 14px; }
  .field { margin-bottom: 12px; }
  .field label { display: block; font-size: 12px; color: var(--muted); margin-bottom: 5px; }
  .field input, .field select {
    width: 100%; background: #0b0f17; color: var(--text);
    border: 1px solid var(--border); border-radius: 8px;
    padding: 8px 10px; font-size: 13px;
  }
  .modal-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }
  .footer-hint { margin-top: 22px; font-size: 12px; color: #64748b; text-align: center; }
</style>
</head>
<body>
<div class="container">
  <header>
    <div class="title-wrap">
      <h1>Agent 剩余额度状态</h1>
      <p id="subtitle">点击任意 Agent 圆环卡片可手动校准剩余额度或新增自定义 Agent</p>
    </div>
    <div class="actions">
      <button id="btnFilter">勾选显示模型</button>
      <button id="btnAdd">+ 添加 Agent</button>
      <button id="btnRefresh" class="primary">刷新状态</button>
    </div>
  </header>

  <div id="grid" class="grid"></div>
  <div class="footer-hint">数据每 10 秒自动同步 · 来自 Alma 本地插件 agent-quota-ring</div>
</div>

<dialog id="filterDialog">
  <form method="dialog" id="filterForm">
    <div class="modal-title">勾选要展示的模型 / Agent</div>
    <p style="font-size:12px;color:var(--muted);margin-bottom:12px;">选中的会在圆环面板与 Alma 状态栏展示，未选中的自动隐藏。</p>
    <div id="filterList" style="display:flex;flex-direction:column;gap:10px;max-height:52vh;overflow:auto;"></div>
    <div class="modal-actions">
      <button type="button" id="btnFilterCancel">取消</button>
      <button type="submit" class="primary">应用</button>
    </div>
  </form>
</dialog>

<dialog id="editDialog">
  <form method="dialog" id="editForm">
    <div class="modal-title" id="modalTitle">编辑额度</div>
    <input type="hidden" id="fId" />
    <div class="field">
      <label>Agent 名称</label>
      <input id="fName" required />
    </div>
    <div class="field">
      <label>Logo 类型</label>
      <select id="fLogo">
        <option value="claude">Claude / Anthropic</option>
        <option value="openai">OpenAI / Codex</option>
        <option value="gemini">Gemini / Antigravity</option>
        <option value="cursor">Cursor</option>
        <option value="copilot">GitHub Copilot</option>
        <option value="custom">自定义 Agent</option>
      </select>
    </div>
    <div class="field">
      <label>剩余额度</label>
      <input id="fRemaining" type="number" step="any" min="0" required />
    </div>
    <div class="field">
      <label>总额度</label>
      <input id="fTotal" type="number" step="any" min="1" required />
    </div>
    <div class="field">
      <label>单位（如 %、USD、reqs、k tokens）</label>
      <input id="fUnit" placeholder="%" />
    </div>
    <div class="field">
      <label>重置周期说明</label>
      <input id="fReset" placeholder="如：每月 1 日重置 / 5h 窗口" />
    </div>
    <div class="modal-actions">
      <button type="button" id="btnCancel">取消</button>
      <button type="submit" class="primary">保存</button>
    </div>
  </form>
</dialog>

<script>
const LOGOS = {
  claude: \`<svg viewBox="0 0 32 32" width="28" height="28"><circle cx="16" cy="16" r="15" fill="rgba(217,119,87,0.16)"/><path d="M16 6l2.3 7.2L25.5 11l-5.2 5 5.2 5-7.2-2.2L16 26l-2.3-7.2L6.5 21l5.2-5-5.2-5 7.2 2.2z" fill="#D97757"/></svg>\`,
  openai: \`<svg viewBox="0 0 32 32" width="28" height="28"><circle cx="16" cy="16" r="15" fill="rgba(16,163,127,0.16)"/><path d="M16 7.5a4.5 4.5 0 0 1 4.2 2.9 4.5 4.5 0 0 1 3.1 6.7 4.5 4.5 0 0 1-3.1 6.7A4.5 4.5 0 0 1 16 24.5a4.5 4.5 0 0 1-4.2-2.9 4.5 4.5 0 0 1-3.1-6.7 4.5 4.5 0 0 1 3.1-6.7A4.5 4.5 0 0 1 16 7.5zm0 4.5a4 4 0 1 0 0 8 4 4 0 0 0 0-8z" fill="none" stroke="#10A37F" stroke-width="2.1"/></svg>\`,
  gemini: \`<svg viewBox="0 0 32 32" width="28" height="28"><defs><linearGradient id="gGem" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#4285F4"/><stop offset="100%" stop-color="#A855F7"/></linearGradient></defs><circle cx="16" cy="16" r="15" fill="rgba(66,133,244,0.16)"/><path d="M16 6c.9 5.6 4.4 9.1 10 10-5.6.9-9.1 4.4-10 10-.9-5.6-4.4-9.1-10-10 5.6-.9 9.1-4.4 10-10z" fill="url(#gGem)"/></svg>\`,
  cursor: \`<svg viewBox="0 0 32 32" width="28" height="28"><circle cx="16" cy="16" r="15" fill="rgba(56,189,248,0.16)"/><polygon points="16,6 25,11 25,21 16,26 7,21 7,11" fill="none" stroke="#38BDF8" stroke-width="2"/><polygon points="16,10 22,16 16,22 10,16" fill="#38BDF8"/></svg>\`,
  copilot: \`<svg viewBox="0 0 32 32" width="28" height="28"><circle cx="16" cy="16" r="15" fill="rgba(139,92,246,0.16)"/><rect x="7" y="11" width="18" height="10" rx="5" fill="none" stroke="#8B5CF6" stroke-width="2.2"/><circle cx="12.5" cy="16" r="2" fill="#8B5CF6"/><circle cx="19.5" cy="16" r="2" fill="#8B5CF6"/></svg>\`,
  custom: \`<svg viewBox="0 0 32 32" width="28" height="28"><circle cx="16" cy="16" r="15" fill="rgba(148,163,184,0.16)"/><path d="M17.5 6L9 18h6.5L14.5 26 23 14h-6.5z" fill="#94A3B8"/></svg>\`
};

const RADIUS = 54;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
let state = { agents: [], lowQuotaThreshold: 20 };

function ringColor(pct, threshold) {
  if (pct <= threshold) return '#f43f5e';
  if (pct <= 50) return '#f59e0b';
  return '#22c55e';
}

function fmt(n) {
  return Number.isInteger(n) ? String(n) : Number(n).toFixed(1);
}

function render() {
  const grid = document.getElementById('grid');
  grid.innerHTML = '';
  const visibleAgents = state.agents.filter((a) => a.enabled !== false);
  if (visibleAgents.length === 0) {
    grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;color:var(--muted);padding:48px 16px;">当前未勾选任何模型，请点击右上角「勾选显示模型」选择要展示的 Agent。</div>';
    return;
  }
  for (const a of visibleAgents) {
    const pct = a.total > 0 ? Math.max(0, Math.min(100, Math.round((a.remaining / a.total) * 100))) : 0;
    const offset = CIRCUMFERENCE * (1 - pct / 100);
    const color = ringColor(pct, state.lowQuotaThreshold || 20);
    const card = document.createElement('div');
    card.className = 'card';
    card.innerHTML = \`
      <span class="badge \${a.source === 'auto' ? 'live' : ''}">\${a.source === 'auto' ? '自动检测' : '手动配置'}</span>
      <div class="ring-box">
        <svg class="ring-svg" viewBox="0 0 132 132">
          <circle class="ring-track" cx="66" cy="66" r="\${RADIUS}" />
          <circle class="ring-progress" cx="66" cy="66" r="\${RADIUS}"
            stroke="\${color}"
            stroke-dasharray="\${CIRCUMFERENCE}"
            stroke-dashoffset="\${offset}" />
        </svg>
        <div class="ring-center">
          <div class="logo-wrap">\${LOGOS[a.logo] || LOGOS.custom}</div>
          <div class="pct" style="color:\${color}">\${pct}%</div>
        </div>
      </div>
      <div class="agent-name">\${a.name}</div>
      <div class="quota-meta">剩余 \${fmt(a.remaining)} / \${fmt(a.total)} \${a.unit || ''}</div>
      <div class="reset-note">\${a.resetNote || '点击卡片编辑额度'}</div>
    \`;
    card.onclick = () => openModal(a);
    grid.appendChild(card);
  }
}

const filterDialog = document.getElementById('filterDialog');
document.getElementById('btnFilter').onclick = () => {
  const list = document.getElementById('filterList');
  list.innerHTML = '';
  for (const a of state.agents) {
    const row = document.createElement('label');
    row.style.cssText = 'display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:10px;background:#0b0f17;border:1px solid var(--border);cursor:pointer;';
    row.innerHTML = \`
      <input type="checkbox" value="\${a.id}" \${a.enabled !== false ? 'checked' : ''} style="width:16px;height:16px;accent-color:#3b82f6;" />
      <span style="display:inline-flex;align-items:center;">\${LOGOS[a.logo] || LOGOS.custom}</span>
      <span style="flex:1;font-size:13px;font-weight:500;">\${a.name}</span>
      <span style="font-size:12px;color:var(--muted);">\${a.remaining}/\${a.total} \${a.unit || ''}</span>
    \`;
    list.appendChild(row);
  }
  filterDialog.showModal();
};
document.getElementById('btnFilterCancel').onclick = () => filterDialog.close();
document.getElementById('filterForm').onsubmit = async (e) => {
  e.preventDefault();
  const checkedIds = Array.from(document.querySelectorAll('#filterList input[type="checkbox"]:checked')).map((el) => el.value);
  await fetch('/api/quotas/visibility', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ enabledIds: checkedIds }),
  });
  filterDialog.close();
  await load();
};

const dialog = document.getElementById('editDialog');
function openModal(agent) {
  document.getElementById('modalTitle').textContent = agent ? ('编辑 ' + agent.name) : '添加自定义 Agent';
  document.getElementById('fId').value = agent ? agent.id : '';
  document.getElementById('fName').value = agent ? agent.name : '';
  document.getElementById('fLogo').value = agent ? agent.logo : 'custom';
  document.getElementById('fRemaining').value = agent ? agent.remaining : 100;
  document.getElementById('fTotal').value = agent ? agent.total : 100;
  document.getElementById('fUnit').value = agent ? (agent.unit || '%') : '%';
  document.getElementById('fReset').value = agent ? (agent.resetNote || '') : '';
  dialog.showModal();
}

document.getElementById('btnAdd').onclick = () => openModal(null);
document.getElementById('btnCancel').onclick = () => dialog.close();
document.getElementById('btnRefresh').onclick = load;

document.getElementById('editForm').onsubmit = async (e) => {
  e.preventDefault();
  const payload = {
    id: document.getElementById('fId').value || ('custom-' + Date.now()),
    name: document.getElementById('fName').value.trim(),
    logo: document.getElementById('fLogo').value,
    remaining: Number(document.getElementById('fRemaining').value),
    total: Number(document.getElementById('fTotal').value),
    unit: document.getElementById('fUnit').value.trim(),
    resetNote: document.getElementById('fReset').value.trim(),
  };
  await fetch('/api/quotas', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  dialog.close();
  await load();
};

async function load() {
  const res = await fetch('/api/quotas');
  state = await res.json();
  render();
}

load();
setInterval(load, 10000);
</script>
</body>
</html>`;
}
