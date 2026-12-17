import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import { execFile } from 'node:child_process';

export type AgentBrand = 'antigravity' | 'codex' | 'deepseek' | 'claude' | 'gemini' | 'cursor' | 'copilot' | 'custom';

export interface AgentQuota {
    id: string;
    name: string;
    brand: AgentBrand;
    logoBadge: string;
    enabled: boolean;
    /** null means real quota is not yet fetched or calibrated (never fake 100%) */
    remaining: number | null;
    total: number;
    unit: string;
    source: 'live' | 'calibrated' | 'uncalibrated';
    resetNote: string;
    updatedAt: string;
}

const STORAGE_KEY = 'agent_quotas_v2';
const CODEX_USAGE_URL = 'https://chatgpt.com/backend-api/wham/usage';

const BRAND_BADGES: Record<AgentBrand, string> = {
    antigravity: '✦',
    codex: '◎',
    deepseek: '◈',
    claude: '✳',
    gemini: '✧',
    cursor: '◇',
    copilot: '❖',
    custom: '⚡',
};

function ringGlyph(pct: number | null): string {
    if (pct === null) return '◌';
    if (pct >= 88) return '●';
    if (pct >= 63) return '◕';
    if (pct >= 38) return '◑';
    if (pct >= 13) return '◔';
    return '○';
}

function pctOf(a: AgentQuota): number | null {
    if (a.remaining === null || a.total <= 0) return null;
    return Math.max(0, Math.min(100, Math.round((a.remaining / a.total) * 100)));
}

function formatResetSeconds(seconds?: number): string {
    if (!seconds || seconds <= 0) return '';
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    if (hrs >= 24) {
        const days = Math.floor(hrs / 24);
        const remHrs = hrs % 24;
        return `${days}天${remHrs}小时后重置`;
    }
    if (hrs > 0) return `${hrs}小时${mins}分后重置`;
    return `${Math.max(1, mins)}分钟后重置`;
}

function defaultAgents(): AgentQuota[] {
    const home = os.homedir();
    const now = new Date().toISOString();
    const hasAgy = fs.existsSync(path.join(home, '.gemini', 'antigravity-cli'));
    const hasCodex = fs.existsSync(path.join(home, '.codex', 'auth.json'));
    const hasClaude = Boolean(process.env.ANTHROPIC_API_KEY || fs.existsSync(path.join(home, '.claude')));

    return [
        {
            id: 'antigravity',
            name: 'Antigravity',
            brand: 'antigravity',
            logoBadge: BRAND_BADGES.antigravity,
            enabled: true,
            remaining: null,
            total: 100,
            unit: '%',
            source: 'uncalibrated',
            resetNote: hasAgy ? '本地无公开额度接口，点击手动校准' : '点击手动校准剩余额度',
            updatedAt: now,
        },
        {
            id: 'codex',
            name: 'Codex',
            brand: 'codex',
            logoBadge: BRAND_BADGES.codex,
            enabled: true,
            remaining: null,
            total: 100,
            unit: '%',
            source: 'uncalibrated',
            resetNote: hasCodex ? '等待拉取 ChatGPT / Codex 实时额度…' : '未检测到 ~/.codex/auth.json',
            updatedAt: now,
        },
        {
            id: 'deepseek',
            name: 'DeepSeek',
            brand: 'deepseek',
            logoBadge: BRAND_BADGES.deepseek,
            enabled: true,
            remaining: null,
            total: 100,
            unit: '%',
            source: 'uncalibrated',
            resetNote: '点击手动校准余额/额度',
            updatedAt: now,
        },
        {
            id: 'claude',
            name: 'Claude',
            brand: 'claude',
            logoBadge: BRAND_BADGES.claude,
            enabled: hasClaude,
            remaining: null,
            total: 100,
            unit: '%',
            source: 'uncalibrated',
            resetNote: '点击手动校准剩余额度',
            updatedAt: now,
        },
        {
            id: 'gemini',
            name: 'Gemini',
            brand: 'gemini',
            logoBadge: BRAND_BADGES.gemini,
            enabled: false,
            remaining: null,
            total: 100,
            unit: '%',
            source: 'uncalibrated',
            resetNote: '点击手动校准剩余额度',
            updatedAt: now,
        },
        {
            id: 'cursor',
            name: 'Cursor',
            brand: 'cursor',
            logoBadge: BRAND_BADGES.cursor,
            enabled: false,
            remaining: null,
            total: 500,
            unit: 'reqs',
            source: 'uncalibrated',
            resetNote: '月度快速请求额度（点击校准）',
            updatedAt: now,
        },
        {
            id: 'copilot',
            name: 'Copilot',
            brand: 'copilot',
            logoBadge: BRAND_BADGES.copilot,
            enabled: false,
            remaining: null,
            total: 100,
            unit: '%',
            source: 'uncalibrated',
            resetNote: '月度额度（点击校准）',
            updatedAt: now,
        },
    ];
}

function formatResetIso(iso?: string): string {
    if (!iso) return '';
    const targetMs = Date.parse(iso);
    if (Number.isNaN(targetMs)) return '';
    const diffSec = Math.floor((targetMs - Date.now()) / 1000);
    return diffSec > 0 ? formatResetSeconds(diffSec) : '';
}

function resolveAgyBinary(): string {
    if (process.platform === 'win32') {
        const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
        const candidate = path.join(localAppData, 'agy', 'bin', 'agy.exe');
        if (fs.existsSync(candidate)) return candidate;
    }
    return 'agy';
}

async function runAgyUsageWinHidden(bin: string): Promise<string | null> {
    const tmpDir = os.tmpdir();
    const token = `${process.pid}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const vbsPath = path.join(tmpDir, `agy_quota_${token}.vbs`);
    const outPath = path.join(tmpDir, `agy_quota_${token}.txt`);

    const esc = (s: string) => s.replace(/"/g, '""');
    const cmd = `cmd /c ""${esc(bin)}" usage > "${esc(outPath)}" 2>nul"`;
    const vbs = `Set sh = CreateObject("WScript.Shell")\r\nsh.Run "${cmd}", 0, True\r\n`;

    try {
        fs.writeFileSync(vbsPath, vbs, 'utf-8');
        await new Promise<void>((resolve) => {
            execFile('wscript.exe', ['//B', '//NoLogo', vbsPath], { timeout: 12000, windowsHide: true }, () => {
                resolve();
            });
        });
        if (!fs.existsSync(outPath)) return null;
        const content = fs.readFileSync(outPath, 'utf-8');
        return content.trim() ? content : null;
    } catch {
        return null;
    } finally {
        try {
            if (fs.existsSync(vbsPath)) fs.unlinkSync(vbsPath);
        } catch {}
        try {
            if (fs.existsSync(outPath)) fs.unlinkSync(outPath);
        } catch {}
    }
}

async function runAgyUsageSilent(bin: string): Promise<string | null> {
    if (process.platform === 'win32') {
        return runAgyUsageWinHidden(bin);
    }

    const bunGlobal = (globalThis as any).Bun;
    if (bunGlobal && typeof bunGlobal.spawn === 'function') {
        try {
            const proc = bunGlobal.spawn([bin, 'usage'], {
                stdout: 'pipe',
                stderr: 'pipe',
                stdin: 'ignore',
                windowsHide: true,
            });
            const timer = setTimeout(() => {
                try {
                    proc.kill();
                } catch {}
            }, 10000);
            const stdout = await new Response(proc.stdout).text();
            clearTimeout(timer);
            const exitCode = await proc.exited;
            return exitCode === 0 ? stdout : null;
        } catch {
            return null;
        }
    }

    return new Promise((resolve) => {
        execFile(bin, ['usage'], { timeout: 10000, windowsHide: true }, (err, stdout) => {
            if (err || !stdout) {
                resolve(null);
                return;
            }
            resolve(stdout);
        });
    });
}

async function fetchLiveAntigravityQuota(logger: any): Promise<{ remainingPct: number; resetNote: string } | null> {
    const bin = resolveAgyBinary();
    const stdout = await runAgyUsageSilent(bin);
    if (!stdout) {
        logger.warn('[agent-quota-ring] agy usage failed or returned empty output');
        return null;
    }
    const lines = stdout
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

    let primaryPct: number | null = null;
    const summaryParts: string[] = [];

    for (const line of lines) {
        const cols = line.split('\t').map((c) => c.trim());
        if (cols.length < 3) continue;
        const [group, limitType, pctStr, resetIso] = cols;
        const pctMatch = pctStr.match(/(\d+(?:\.\d+)?)\s*%/);
        if (!pctMatch) continue;
        const pct = Math.max(0, Math.min(100, Math.round(Number(pctMatch[1]))));
        const isFiveHour = /five\s*hour|5h/i.test(limitType);
        const isWeekly = /weekly/i.test(limitType);
        const shortGroup = /gemini/i.test(group) ? 'Gemini' : /claude|gpt/i.test(group) ? 'Claude/GPT' : group;
        const shortWindow = isFiveHour ? '5h' : isWeekly ? '周' : limitType;
        const resetText = formatResetIso(resetIso);
        summaryParts.push(`${shortGroup} ${shortWindow}剩余 ${pct}%${resetText ? ` (${resetText})` : ''}`);

        if (/gemini/i.test(group) && isFiveHour) {
            primaryPct = pct;
        } else if (primaryPct === null) {
            primaryPct = pct;
        }
    }

    if (primaryPct === null) return null;
    return {
        remainingPct: primaryPct,
        resetNote: summaryParts.join(' | '),
    };
}

async function fetchLiveCodexQuota(logger: any): Promise<{ remainingPct: number; resetNote: string } | null> {
    try {
        const authPath = path.join(os.homedir(), '.codex', 'auth.json');
        if (!fs.existsSync(authPath)) return null;
        const raw = JSON.parse(fs.readFileSync(authPath, 'utf-8'));
        const accessToken = raw?.tokens?.access_token;
        const accountId = raw?.tokens?.account_id;
        if (!accessToken || !accountId) return null;

        const res = await fetch(CODEX_USAGE_URL, {
            method: 'GET',
            headers: {
                Authorization: `Bearer ${accessToken}`,
                'chatgpt-account-id': accountId,
                originator: 'codex_cli_rs',
                accept: 'application/json',
            },
        });
        if (!res.ok) {
            logger.warn(`[agent-quota-ring] Codex quota fetch failed: HTTP ${res.status}`);
            return null;
        }
        const data: any = await res.json();
        const primary = data?.rate_limit?.primary_window;
        const secondary = data?.rate_limit?.secondary_window;
        const win = primary || secondary;
        if (!win || typeof win.used_percent !== 'number') return null;

        const remainingPct = Math.max(0, Math.min(100, Math.round(100 - win.used_percent)));
        const parts: string[] = [];
        if (data?.plan_type) parts.push(`Plan: ${data.plan_type}`);
        if (primary && typeof primary.used_percent === 'number') {
            const pRem = Math.max(0, Math.min(100, Math.round(100 - primary.used_percent)));
            const pReset = formatResetSeconds(primary.reset_after_seconds);
            parts.push(`5h剩余 ${pRem}%${pReset ? ` (${pReset})` : ''}`);
        }
        if (secondary && typeof secondary.used_percent === 'number') {
            const sRem = Math.max(0, Math.min(100, Math.round(100 - secondary.used_percent)));
            const sReset = formatResetSeconds(secondary.reset_after_seconds);
            parts.push(`周剩余 ${sRem}%${sReset ? ` (${sReset})` : ''}`);
        }
        return {
            remainingPct,
            resetNote: parts.join(' | ') || '实时同步自 ChatGPT / Codex',
        };
    } catch (err: any) {
        logger.warn(`[agent-quota-ring] Codex quota error: ${err?.message || err}`);
        return null;
    }
}

function matchAgentIdFromModel(modelName: string): string | null {
    const m = modelName.toLowerCase();
    if (m.includes('antigravity') || m.includes('neon')) return 'antigravity';
    if (m.includes('deepseek')) return 'deepseek';
    if (m.includes('codex') || m.includes('gpt') || m.includes('openai') || /\bo[134]\b/.test(m)) return 'codex';
    if (m.includes('claude') || m.includes('anthropic') || m.includes('sonnet') || m.includes('opus')) return 'claude';
    if (m.includes('gemini')) return 'gemini';
    return null;
}

export async function activate(context: any) {
    let agents: AgentQuota[] = (await context.storage.local.get(STORAGE_KEY)) || defaultAgents();
    if (!Array.isArray(agents) || agents.length === 0) {
        agents = defaultAgents();
    } else {
        // Ensure Antigravity & DeepSeek exist if migrating
        const defaults = defaultAgents();
        for (const d of defaults) {
            if (!agents.some((a) => a.id === d.id)) {
                agents.unshift(d);
            }
        }
    }

    const saveAgents = async () => {
        await context.storage.local.set(STORAGE_KEY, agents);
    };

    const getLowThreshold = (): number => Number(context.settings.get('lowQuotaThreshold', 20));
    const isAutoTrack = (): boolean => Boolean(context.settings.get('autoTrackAlmaUsage', true));
    const isShowInStatusBar = (): boolean => Boolean(context.settings.get('showInStatusBar', true));
    const getAlignment = (): 'left' | 'right' =>
        context.settings.get('statusBarAlignment', 'right') === 'left' ? 'left' : 'right';

    const statusBar = context.ui.createStatusBarItem({
        id: 'quota-ring-status',
        alignment: getAlignment(),
        priority: 30,
    });
    statusBar.command = `${context.id}.showMenu`;

    const updateStatusBar = () => {
        if (!isShowInStatusBar()) {
            statusBar.hide?.();
            return;
        }
        const visible = agents.filter((a) => a.enabled);
        if (visible.length === 0) {
            statusBar.text = '◌ Quota (未勾选)';
            statusBar.tooltip = '点击勾选要展示的模型 / Agent';
            statusBar.show();
            return;
        }
        const parts = visible.slice(0, 4).map((a) => {
            const pct = pctOf(a);
            const pctText = pct === null ? '--' : `${pct}%`;
            return `${ringGlyph(pct)} ${a.logoBadge}${a.name} ${pctText}`;
        });
        statusBar.text = parts.join(' · ');
        statusBar.tooltip = [
            'Agent 剩余额度（点击打开管理菜单）',
            ...visible.map((a) => {
                const pct = pctOf(a);
                const val = pct === null ? '未校准' : `${pct}% (${a.remaining}/${a.total} ${a.unit})`;
                const tag = a.source === 'live' ? '[实时]' : a.source === 'calibrated' ? '[已校准]' : '[未校准]';
                return `${ringGlyph(pct)} ${a.logoBadge} ${a.name}: ${val} ${tag}${a.resetNote ? ' — ' + a.resetNote : ''}`;
            }),
        ].join('\n');
        statusBar.show();
    };

    const syncLiveQuotas = async () => {
        let changed = false;
        const agy = agents.find((a) => a.id === 'antigravity');
        const codex = agents.find((a) => a.id === 'codex');

        const [liveAgy, liveCodex] = await Promise.all([
            agy ? fetchLiveAntigravityQuota(context.logger) : Promise.resolve(null),
            codex ? fetchLiveCodexQuota(context.logger) : Promise.resolve(null),
        ]);

        if (agy && liveAgy) {
            agy.remaining = liveAgy.remainingPct;
            agy.total = 100;
            agy.unit = '%';
            agy.source = 'live';
            agy.resetNote = liveAgy.resetNote;
            agy.updatedAt = new Date().toISOString();
            changed = true;
        }

        if (codex && liveCodex) {
            codex.remaining = liveCodex.remainingPct;
            codex.total = 100;
            codex.unit = '%';
            codex.source = 'live';
            codex.resetNote = liveCodex.resetNote;
            codex.updatedAt = new Date().toISOString();
            changed = true;
        }

        if (changed) {
            await saveAgents();
        }
        updateStatusBar();
    };

    const calibrateAgent = async (target: AgentQuota) => {
        const val = await context.ui.showInputBox({
            title: `校准 ${target.logoBadge} ${target.name} 剩余额度（总额度: ${target.total} ${target.unit}）`,
            value: target.remaining === null ? '' : String(target.remaining),
            placeholder: `输入当前真实剩余值（0 ~ ${target.total}）`,
        });
        if (val === undefined) return { cancelled: true };
        const num = Number(val);
        if (Number.isNaN(num) || num < 0) {
            context.ui.showError('请输入有效的非负数字');
            return { error: 'invalid_number' };
        }
        target.remaining = num;
        target.source = 'calibrated';
        target.resetNote = `手动校准于 ${new Date().toLocaleTimeString()}`;
        target.updatedAt = new Date().toISOString();
        await saveAgents();
        updateStatusBar();
        const pct = pctOf(target);
        context.ui.showNotification(`${target.logoBadge} ${target.name} 剩余额度已校准为 ${pct}%`, {
            type: 'success',
            duration: 2500,
        });
        return { id: target.id, remaining: target.remaining, percent: pct };
    };

    const configureModels = async () => {
        const picked = await context.ui.showQuickPick(
            agents.map((a) => ({
                label: `${a.enabled ? '[✓]' : '[ ]'} ${a.logoBadge} ${a.name}`,
                description: a.enabled ? '当前展示（点击隐藏）' : '当前隐藏（点击展示）',
                value: a.id,
            })),
            { title: '勾选 / 取消展示的模型（选中的展示，未选中的隐藏）' },
        );
        if (!picked) return { cancelled: true };
        const id = picked.value ?? picked;
        const target = agents.find((a) => a.id === id);
        if (!target) return { cancelled: true };
        target.enabled = !target.enabled;
        await saveAgents();
        updateStatusBar();
        context.ui.showNotification(`${target.logoBadge} ${target.name} 已${target.enabled ? '开启展示' : '隐藏'}`, {
            type: 'info',
            duration: 2500,
        });
        return { id: target.id, enabled: target.enabled };
    };

    const showMenuCmd = context.commands.register('showMenu', {
        title: 'Open Agent Quota Ring Menu',
        description: 'View Agent remaining quotas, calibrate values, or toggle visible models inside Alma',
        handler: async () => {
            const visible = agents.filter((a) => a.enabled);
            const items = [
                ...visible.map((a) => {
                    const pct = pctOf(a);
                    const pctLabel = pct === null ? '未校准' : `${pct}%`;
                    return {
                        label: `${ringGlyph(pct)} ${a.logoBadge} ${a.name} — ${pctLabel}`,
                        description: a.resetNote || '点击手动校准',
                        value: `agent:${a.id}`,
                    };
                }),
                {
                    label: '⚙ 勾选显示模型',
                    description: '选择要在状态栏展示的 Agent / 模型',
                    value: 'action:configure',
                },
                {
                    label: '↻ 刷新所有额度',
                    description: '立即同步所有支持实时查询的 Agent 额度（Antigravity / Codex 等）',
                    value: 'action:refresh',
                },
            ];

            const picked = await context.ui.showQuickPick(items, {
                title: 'Agent 剩余额度（圆环状态）',
                placeholder: '选择 Agent 校准额度，或勾选要展示的模型',
            });
            if (!picked) return { cancelled: true };
            const val = String(picked.value ?? picked);
            if (val === 'action:configure') return configureModels();
            if (val === 'action:refresh') {
                await syncLiveQuotas();
                context.ui.showNotification('已刷新所有额度', { type: 'success', duration: 2000 });
                return { refreshed: true };
            }
            if (val.startsWith('agent:')) {
                const id = val.slice('agent:'.length);
                const target = agents.find((a) => a.id === id);
                if (target) return calibrateAgent(target);
            }
            return { ok: true };
        },
    });

    const configureModelsCmd = context.commands.register('configureModels', {
        title: 'Configure Visible Models',
        description: 'Toggle which Agent/model quotas are shown in the status bar',
        handler: configureModels,
    });

    const updateQuotaCmd = context.commands.register('updateQuota', {
        title: 'Calibrate Agent Remaining Quota',
        description: 'Manually calibrate remaining quota for an Agent',
        handler: async () => {
            const picked = await context.ui.showQuickPick(
                agents.map((a) => {
                    const pct = pctOf(a);
                    return {
                        label: `${ringGlyph(pct)} ${a.logoBadge} ${a.name}`,
                        description: pct === null ? '未校准' : `${pct}% (${a.remaining}/${a.total} ${a.unit})`,
                        value: a.id,
                    };
                }),
                { title: '选择要校准额度的 Agent' },
            );
            if (!picked) return { cancelled: true };
            const id = picked.value ?? picked;
            const target = agents.find((a) => a.id === id);
            if (!target) return { cancelled: true };
            return calibrateAgent(target);
        },
    });

    const refreshCmd = context.commands.register('refresh', {
        title: 'Refresh All Quotas',
        description: 'Refresh remaining quotas for all supported Agents (Antigravity, Codex, etc.)',
        handler: async () => {
            await syncLiveQuotas();
            return {
                agents: agents.map((a) => ({
                    id: a.id,
                    name: a.name,
                    enabled: a.enabled,
                    percent: pctOf(a),
                    source: a.source,
                    resetNote: a.resetNote,
                })),
            };
        },
    });

    const msgSub = context.events.on('chat.message.didReceive', async (input: any) => {
        if (!isAutoTrack()) return;
        const model = String(input?.model || input?.message?.model || '');
        const agentId = matchAgentIdFromModel(model);
        if (!agentId) return;

        const target = agents.find((a) => a.id === agentId);
        if (!target || target.remaining === null || target.source === 'live') return;

        const totalTokens = Number(
            input?.usage?.totalTokens ??
                ((input?.usage?.promptTokens || 0) + (input?.usage?.completionTokens || 0)),
        );
        if (totalTokens <= 0) return;

        const delta = target.unit === '%' ? Number((totalTokens / 100_000).toFixed(2)) : Math.round(totalTokens / 1000);
        if (delta > 0) {
            target.remaining = Math.max(0, Number((target.remaining - delta).toFixed(2)));
            target.updatedAt = new Date().toISOString();
            await saveAgents();
            updateStatusBar();

            const pct = pctOf(target);
            if (pct !== null && pct <= getLowThreshold()) {
                context.ui.showWarning(`${target.logoBadge} ${target.name} 剩余额度较低：${pct}%`);
            }
        }
    });

    const settingsSub = context.settings.onDidChange(() => updateStatusBar());

    // Initial render & live quota sync
    updateStatusBar();
    await syncLiveQuotas();

    const intervalMs = Math.max(1, Number(context.settings.get('refreshIntervalMinutes', 5))) * 60_000;
    const timer = setInterval(() => {
        syncLiveQuotas().catch(() => {});
    }, intervalMs);

    context.logger.info('[agent-quota-ring] Activated (in-Alma mode, no external web panel).');

    return {
        dispose() {
            clearInterval(timer);
            msgSub?.dispose?.();
            showMenuCmd?.dispose?.();
            configureModelsCmd?.dispose?.();
            updateQuotaCmd?.dispose?.();
            refreshCmd?.dispose?.();
            settingsSub?.dispose?.();
            statusBar?.dispose?.();
        },
    };
}
