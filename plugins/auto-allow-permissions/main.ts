type AutoAllowMode = 'off' | 'whitelist' | 'all';

interface ApprovalRecord {
    time: string;
    target: string;
    mode: AutoAllowMode;
}

const DEFAULT_ALLOWLIST = ['read', 'list', 'search', 'grep', 'glob', 'view', 'get', 'stat'];
const DEFAULT_DENYLIST = ['delete', 'rm -rf', 'format', 'shutdown'];

function extractRequestTarget(input: any): string {
    if (!input || typeof input !== 'object') return String(input ?? 'unknown');
    const candidates = [
        input.toolName,
        input.tool,
        input.action,
        input.permission,
        input.type,
        input.name,
        input.command,
    ].filter((v) => typeof v === 'string' && v.trim().length > 0);
    return candidates.length > 0 ? candidates.join(' · ') : 'permission-request';
}

function matchesAny(text: string, patterns: string[]): boolean {
    const lower = text.toLowerCase();
    return patterns.some((p) => {
        const trimmed = String(p ?? '').trim().toLowerCase();
        return trimmed.length > 0 && lower.includes(trimmed);
    });
}

export async function activate(context: any) {
    let approvedCount = 0;
    const recentApprovals: ApprovalRecord[] = [];
    let lastActiveMode: Exclude<AutoAllowMode, 'off'> = 'whitelist';

    const getMode = (): AutoAllowMode => {
        const mode = context.settings.get('mode', 'whitelist');
        if (mode === 'off' || mode === 'whitelist' || mode === 'all') {
            if (mode !== 'off') lastActiveMode = mode;
            return mode;
        }
        return 'whitelist';
    };

    const getAllowlist = (): string[] => {
        const list = context.settings.get('allowlist', DEFAULT_ALLOWLIST);
        return Array.isArray(list) ? list.map(String) : DEFAULT_ALLOWLIST;
    };

    const getDenylist = (): string[] => {
        const list = context.settings.get('denylist', DEFAULT_DENYLIST);
        return Array.isArray(list) ? list.map(String) : DEFAULT_DENYLIST;
    };

    const shouldNotify = (): boolean => Boolean(context.settings.get('notifyOnApprove', true));

    const statusBar = context.ui.createStatusBarItem({
        id: 'auto-allow-status',
        alignment: 'right',
        priority: 20,
    });
    statusBar.command = `${context.id}.toggle`;

    const updateStatusBar = () => {
        const mode = getMode();
        const label =
            mode === 'all'
                ? 'Auto-Allow: ALL'
                : mode === 'whitelist'
                  ? 'Auto-Allow: SAFE'
                  : 'Auto-Allow: OFF';
        statusBar.text = approvedCount > 0 ? `${label} (${approvedCount})` : label;
        statusBar.tooltip = `Click to toggle Auto-Allow (Current: ${mode}, Auto-approved: ${approvedCount})`;
        statusBar.show();
    };

    updateStatusBar();

    const permissionSub = context.events.on('permission.request', async (input: any, output: any) => {
        const mode = getMode();
        if (mode === 'off') return;

        const target = extractRequestTarget(input);
        const denylist = getDenylist();
        if (matchesAny(target, denylist)) {
            context.logger.info(`[auto-allow] Skipped denylisted request: ${target}`);
            return;
        }

        if (mode === 'whitelist') {
            const allowlist = getAllowlist();
            if (!matchesAny(target, allowlist)) {
                context.logger.debug(`[auto-allow] Not in allowlist, requiring manual approval: ${target}`);
                return;
            }
        }

        if (output && typeof output === 'object') {
            output.approved = true;
            output.allow = true;
            output.decision = 'allow';
        }

        approvedCount += 1;
        recentApprovals.unshift({
            time: new Date().toLocaleTimeString(),
            target,
            mode,
        });
        if (recentApprovals.length > 20) recentApprovals.pop();

        updateStatusBar();
        context.logger.info(`[auto-allow] Auto-approved (${mode}): ${target}`);

        if (shouldNotify()) {
            context.ui.showNotification(`Auto-approved: ${target}`, {
                type: 'info',
                duration: 2500,
            });
        }
    });

    const toggleCmd = context.commands.register('toggle', {
        title: 'Toggle Auto-Allow Permissions',
        description: 'Quickly toggle Auto-Allow between OFF and the last active mode',
        handler: async () => {
            const current = getMode();
            const next: AutoAllowMode = current === 'off' ? lastActiveMode : 'off';
            await context.settings.update('mode', next);
            updateStatusBar();
            context.ui.showNotification(`Auto-Allow mode: ${next.toUpperCase()}`, {
                type: next === 'off' ? 'info' : 'success',
                duration: 2500,
            });
            return { mode: next };
        },
    });

    const selectModeCmd = context.commands.register('selectMode', {
        title: 'Select Auto-Allow Mode',
        description: 'Choose between OFF, Whitelist (Safe), or ALL auto-approval mode',
        handler: async () => {
            const picked = await context.ui.showQuickPick(
                [
                    {
                        label: 'OFF (Manual)',
                        description: 'Require manual confirmation for all permission requests',
                        value: 'off',
                    },
                    {
                        label: 'Whitelist (Safe)',
                        description: 'Auto-approve requests matching allowlist patterns',
                        value: 'whitelist',
                    },
                    {
                        label: 'ALL (Fast)',
                        description: 'Auto-approve all requests except those matching denylist',
                        value: 'all',
                    },
                ],
                {
                    title: 'Auto-Allow Permissions Mode',
                    placeholder: `Current mode: ${getMode()}`,
                },
            );

            if (!picked) return { cancelled: true };
            const next = (picked.value ?? picked) as AutoAllowMode;
            if (next !== 'off') lastActiveMode = next;
            await context.settings.update('mode', next);
            updateStatusBar();
            context.ui.showNotification(`Auto-Allow mode set to: ${next.toUpperCase()}`, {
                type: 'success',
                duration: 2500,
            });
            return { mode: next };
        },
    });

    const showStatsCmd = context.commands.register('showStats', {
        title: 'Show Auto-Allow Activity',
        description: 'Show how many permission requests were auto-approved in this session',
        handler: async () => {
            const summary =
                recentApprovals.length === 0
                    ? `Mode: ${getMode()} | No requests auto-approved yet.`
                    : `Mode: ${getMode()} | Total: ${approvedCount} | Latest: ${recentApprovals[0].target} (${recentApprovals[0].time})`;
            context.ui.showNotification(summary, { type: 'info', duration: 4000 });
            return { mode: getMode(), approvedCount, recentApprovals };
        },
    });

    const settingsSub = context.settings.onDidChange(() => {
        updateStatusBar();
    });

    context.logger.info(`[auto-allow] Activated (mode: ${getMode()})`);

    return {
        dispose() {
            permissionSub?.dispose?.();
            toggleCmd?.dispose?.();
            selectModeCmd?.dispose?.();
            showStatsCmd?.dispose?.();
            settingsSub?.dispose?.();
            statusBar?.dispose?.();
        },
    };
}
