import * as http from 'node:http';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import { spawn } from 'node:child_process';
import { renderPanelHtml } from './panel';

function openInSystemBrowser(url: string): void {
    try {
        if (process.platform === 'win32') {
            spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
        } else if (process.platform === 'darwin') {
            spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
        } else {
            spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
        }
    } catch {
        // Fallback handled by caller
    }
}

export type AgentLogo = 'claude' | 'openai' | 'gemini' | 'cursor' | 'copilot' | 'custom';

export interface AgentQuota {
    id: string;
    name: string;
    logo: AgentLogo;
    enabled: boolean;
    remaining: number;
    total: number;
    unit: string;
    source: 'auto' | 'manual';
    resetNote: string;
    updatedAt: string;
}

const STORAGE_KEY = 'agent_quotas_v1';

function detectLocalSources(): Record<string, boolean> {
    const home = os.homedir();
    return {
        claude: Boolean(process.env.ANTHROPIC_API_KEY || fs.existsSync(path.join(home, '.claude'))),
        openai: Boolean(
            process.env.OPENAI_API_KEY ||
                fs.existsSync(path.join(home, '.codex')) ||
                fs.existsSync(path.join(home, '.config', 'alma', 'plugins', 'openai-codex-auth')),
        ),
        gemini: Boolean(
            process.env.GEMINI_API_KEY ||
                process.env.GOOGLE_API_KEY ||
                fs.existsSync(path.join(home, '.gemini')),
        ),
        cursor: fs.existsSync(path.join(home, '.cursor')),
        copilot: fs.existsSync(path.join(home, '.config', 'github-copilot')),
    };
}

function defaultAgents(): AgentQuota[] {
    const detected = detectLocalSources();
    const now = new Date().toISOString();
    return [
        {
            id: 'claude',
            name: 'Claude',
            logo: 'claude',
            enabled: true,
            remaining: 100,
            total: 100,
            unit: '%',
            source: detected.claude ? 'auto' : 'manual',
            resetNote: detected.claude ? '已检测本地环境 · 支持会话自动扣减' : '点击圆环手动校准额度',
            updatedAt: now,
        },
        {
            id: 'openai',
            name: 'OpenAI / Codex',
            logo: 'openai',
            enabled: true,
            remaining: 100,
            total: 100,
            unit: '%',
            source: detected.openai ? 'auto' : 'manual',
            resetNote: detected.openai ? '已检测本地环境 · 支持会话自动扣减' : '点击圆环手动校准额度',
            updatedAt: now,
        },
        {
            id: 'gemini',
            name: 'Gemini',
            logo: 'gemini',
            enabled: true,
            remaining: 100,
            total: 100,
            unit: '%',
            source: detected.gemini ? 'auto' : 'manual',
            resetNote: detected.gemini ? '已检测本地环境 · 支持会话自动扣减' : '点击圆环手动校准额度',
            updatedAt: now,
        },
        {
            id: 'cursor',
            name: 'Cursor',
            logo: 'cursor',
            enabled: true,
            remaining: 500,
            total: 500,
            unit: 'reqs',
            source: detected.cursor ? 'auto' : 'manual',
            resetNote: '月度快速请求额度',
            updatedAt: now,
        },
        {
            id: 'copilot',
            name: 'Copilot',
            logo: 'copilot',
            enabled: true,
            remaining: 100,
            total: 100,
            unit: '%',
            source: detected.copilot ? 'auto' : 'manual',
            resetNote: '月度补全与对话额度',
            updatedAt: now,
        },
    ];
}

function ringGlyph(pct: number): string {
    if (pct >= 88) return '●';
    if (pct >= 63) return '◕';
    if (pct >= 38) return '◑';
    if (pct >= 13) return '◔';
    return '○';
}

function pctOf(a: AgentQuota): number {
    if (a.total <= 0) return 0;
    return Math.max(0, Math.min(100, Math.round((a.remaining / a.total) * 100)));
}

function matchAgentIdFromModel(modelName: string): string | null {
    const m = modelName.toLowerCase();
    if (m.includes('claude') || m.includes('anthropic') || m.includes('sonnet') || m.includes('opus')) return 'claude';
    if (m.includes('gpt') || m.includes('codex') || m.includes('openai') || /\bo[134]\b/.test(m)) return 'openai';
    if (m.includes('gemini') || m.includes('antigravity') || m.includes('neon')) return 'gemini';
    return null;
}

export async function activate(context: any) {
    let agents: AgentQuota[] = (await context.storage.local.get(STORAGE_KEY)) || defaultAgents();
    if (!Array.isArray(agents) || agents.length === 0) {
        agents = defaultAgents();
    }

    const saveAgents = async () => {
        await context.storage.local.set(STORAGE_KEY, agents);
    };

    const getLowThreshold = (): number => Number(context.settings.get('lowQuotaThreshold', 20));
    const isAutoTrack = (): boolean => Boolean(context.settings.get('autoTrackAlmaUsage', true));
    const isShowInStatusBar = (): boolean => Boolean(context.settings.get('showInStatusBar', true));
    const getAlignment = (): 'left' | 'right' =>
        context.settings.get('statusBarAlignment', 'right') === 'left' ? 'left' : 'right';

    // Ensure legacy saved items have enabled flag
    agents = agents.map((a) => ({ ...a, enabled: a.enabled !== false }));

    const statusBar = context.ui.createStatusBarItem({
        id: 'quota-ring-status',
        alignment: getAlignment(),
        priority: 30,
    });
    statusBar.command = `${context.id}.openPanel`;

    const updateStatusBar = () => {
        if (!isShowInStatusBar()) {
            statusBar.hide?.();
            return;
        }
        const visible = agents.filter((a) => a.enabled !== false);
        if (visible.length === 0) {
            statusBar.text = '○ Quota (0)';
            statusBar.tooltip = '未勾选任何模型（点击打开圆环面板进行勾选）';
            statusBar.show();
            return;
        }
        const parts = visible.slice(0, 4).map((a) => {
            const pct = pctOf(a);
            const shortName = a.name.split('/')[0].trim();
            return `${ringGlyph(pct)} ${shortName} ${pct}%`;
        });
        statusBar.text = parts.join(' · ');
        statusBar.tooltip = [
            'Agent 剩余额度（点击打开圆环面板）',
            ...visible.map((a) => `${ringGlyph(pctOf(a))} ${a.name}: ${pctOf(a)}% (${a.remaining}/${a.total} ${a.unit})`),
        ].join('\n');
        statusBar.show();
    };

    // Local HTTP server for the interactive circular-ring panel
    let panelUrl = '';
    const server = http.createServer(async (req, res) => {
        const url = req.url || '/';
        if (url === '/api/quotas' && req.method === 'GET') {
            res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ agents, lowQuotaThreshold: getLowThreshold() }));
            return;
        }
        if (url === '/api/quotas/visibility' && req.method === 'POST') {
            let body = '';
            req.on('data', (chunk) => (body += chunk));
            req.on('end', async () => {
                try {
                    const parsed = JSON.parse(body);
                    const enabledSet = new Set<string>(Array.isArray(parsed.enabledIds) ? parsed.enabledIds.map(String) : []);
                    agents = agents.map((a) => ({ ...a, enabled: enabledSet.has(a.id) }));
                    await saveAgents();
                    updateStatusBar();
                    res.writeHead(200, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ ok: true, enabledIds: Array.from(enabledSet) }));
                } catch (err: any) {
                    res.writeHead(400, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ ok: false, error: err?.message || 'Invalid JSON' }));
                }
            });
            return;
        }
        if (url === '/api/quotas' && req.method === 'POST') {
            let body = '';
            req.on('data', (chunk) => (body += chunk));
            req.on('end', async () => {
                try {
                    const item = JSON.parse(body);
                    const idx = agents.findIndex((a) => a.id === item.id);
                    const updated: AgentQuota = {
                        id: String(item.id),
                        name: String(item.name || 'Custom Agent'),
                        logo: (item.logo || 'custom') as AgentLogo,
                        enabled: idx >= 0 ? agents[idx].enabled !== false : true,
                        remaining: Math.max(0, Number(item.remaining ?? 0)),
                        total: Math.max(1, Number(item.total ?? 100)),
                        unit: String(item.unit ?? '%'),
                        source: 'manual',
                        resetNote: String(item.resetNote ?? ''),
                        updatedAt: new Date().toISOString(),
                    };
                    if (idx >= 0) agents[idx] = updated;
                    else agents.push(updated);
                    await saveAgents();
                    updateStatusBar();
                    res.writeHead(200, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ ok: true, agent: updated }));
                } catch (err: any) {
                    res.writeHead(400, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ ok: false, error: err?.message || 'Invalid JSON' }));
                }
            });
            return;
        }
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(renderPanelHtml());
    });

    await new Promise<void>((resolve) => {
        server.listen(0, '127.0.0.1', () => {
            const addr = server.address();
            if (addr && typeof addr === 'object') {
                panelUrl = `http://127.0.0.1:${addr.port}`;
            }
            resolve();
        });
    });

    updateStatusBar();

    // Auto-track Alma chat usage when enabled
    const msgSub = context.events.on('chat.message.didReceive', async (input: any) => {
        if (!isAutoTrack()) return;
        const model = String(input?.model || input?.message?.model || '');
        const agentId = matchAgentIdFromModel(model);
        if (!agentId) return;

        const target = agents.find((a) => a.id === agentId);
        if (!target) return;

        const totalTokens = Number(
            input?.usage?.totalTokens ??
                ((input?.usage?.promptTokens || 0) + (input?.usage?.completionTokens || 0)),
        );
        if (totalTokens <= 0) return;

        // Deduct proportional estimate when unit is '%' (e.g., 10k tokens ≈ 0.1%) or exact k tokens
        const delta = target.unit === '%' ? Number((totalTokens / 100_000).toFixed(2)) : Math.round(totalTokens / 1000);
        if (delta > 0) {
            target.remaining = Math.max(0, Number((target.remaining - delta).toFixed(2)));
            target.updatedAt = new Date().toISOString();
            await saveAgents();
            updateStatusBar();

            const pct = pctOf(target);
            if (pct <= getLowThreshold()) {
                context.ui.showWarning(`${target.name} 剩余额度较低：${pct}%`);
            }
        }
    });

    const openPanelCmd = context.commands.register('openPanel', {
        title: 'Open Agent Quota Ring Panel',
        description: 'Open the visual circular-ring Agent quota dashboard',
        handler: async () => {
            if (panelUrl) {
                openInSystemBrowser(panelUrl);
                try {
                    await context.ui.openExternal(panelUrl);
                } catch {
                    // Ignore headless openExternal errors
                }
                context.ui.showNotification(`已打开圆环额度面板: ${panelUrl}`, {
                    type: 'info',
                    duration: 3500,
                });
            }
            return { url: panelUrl };
        },
    });

    const updateQuotaCmd = context.commands.register('updateQuota', {
        title: 'Update Agent Remaining Quota',
        description: 'Manually update remaining quota for an Agent',
        handler: async () => {
            const picked = await context.ui.showQuickPick(
                agents.map((a) => ({
                    label: `${ringGlyph(pctOf(a))} ${a.name}`,
                    description: `${pctOf(a)}% (${a.remaining}/${a.total} ${a.unit})`,
                    value: a.id,
                })),
                { title: '选择要更新额度的 Agent' },
            );
            if (!picked) return { cancelled: true };
            const id = picked.value ?? picked;
            const target = agents.find((a) => a.id === id);
            if (!target) return { cancelled: true };

            const val = await context.ui.showInputBox({
                title: `更新 ${target.name} 剩余额度（总额度: ${target.total} ${target.unit}）`,
                value: String(target.remaining),
                placeholder: `输入 0 ~ ${target.total}`,
            });
            if (val === undefined) return { cancelled: true };
            const num = Number(val);
            if (Number.isNaN(num) || num < 0) {
                context.ui.showError('请输入有效的非负数字');
                return { error: 'invalid_number' };
            }
            target.remaining = num;
            target.updatedAt = new Date().toISOString();
            await saveAgents();
            updateStatusBar();
            context.ui.showNotification(`${target.name} 剩余额度已更新为 ${pctOf(target)}%`, { type: 'success' });
            return { id: target.id, remaining: target.remaining, percent: pctOf(target) };
        },
    });

    const configureModelsCmd = context.commands.register('configureModels', {
        title: 'Configure Visible Models',
        description: 'Toggle which Agent/model quotas are shown in the status bar and ring panel',
        handler: async () => {
            const picked = await context.ui.showQuickPick(
                agents.map((a) => ({
                    label: `${a.enabled !== false ? '[✓]' : '[ ]'} ${a.name}`,
                    description: a.enabled !== false ? '当前展示（点击隐藏）' : '当前隐藏（点击展示）',
                    value: a.id,
                })),
                { title: '勾选 / 取消展示的模型' },
            );
            if (!picked) return { cancelled: true };
            const id = picked.value ?? picked;
            const target = agents.find((a) => a.id === id);
            if (!target) return { cancelled: true };
            target.enabled = target.enabled === false;
            await saveAgents();
            updateStatusBar();
            context.ui.showNotification(
                `${target.name} 已${target.enabled ? '开启展示' : '隐藏'}`,
                { type: 'info', duration: 2500 },
            );
            return { id: target.id, enabled: target.enabled };
        },
    });

    const refreshCmd = context.commands.register('refresh', {
        title: 'Refresh Agent Quotas',
        description: 'Refresh local detection and status bar display',
        handler: async () => {
            const detected = detectLocalSources();
            for (const a of agents) {
                if (a.id in detected && detected[a.id]) {
                    a.source = 'auto';
                }
            }
            await saveAgents();
            updateStatusBar();
            return { url: panelUrl, count: agents.length };
        },
    });

    const settingsSub = context.settings.onDidChange(() => updateStatusBar());

    context.logger.info(`[agent-quota-ring] Activated. Panel at ${panelUrl}`);

    return {
        dispose() {
            msgSub?.dispose?.();
            openPanelCmd?.dispose?.();
            updateQuotaCmd?.dispose?.();
            configureModelsCmd?.dispose?.();
            refreshCmd?.dispose?.();
            settingsSub?.dispose?.();
            statusBar?.dispose?.();
            server.close();
        },
    };
}
