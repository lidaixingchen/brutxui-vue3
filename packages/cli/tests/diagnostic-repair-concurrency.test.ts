import { describe, expect, it, vi } from 'vitest';
import { mkdtemp, readFile, rm, symlink, unlink } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { CURRENT_CONFIG_VERSION, SCHEMA_URL } from '../src/lib/constants.js';
import { DiagnosticEngine } from '../src/lib/services/diagnostic-service.js';
import { MemoryFileSystemAdapter } from '../src/lib/fs/memory-fs.js';
import { DiskFileSystemAdapter } from '../src/lib/fs/disk-fs.js';
import { getBaselineRelativePath, getInstalledSnapshotPath, getManifestPath } from '../src/lib/manifest.js';
import { ProjectContext } from '../src/lib/project-context.js';
import { RegistryClient } from '../src/lib/registry-client.js';
import { MANIFEST_VERSION, type BrutalistConfig, type BrutxManifest, type RegistryItem } from '../src/lib/types.js';
import { integrityHashDriftRule, integrityManifestFilesRule, integrityOrphansRule } from '../src/lib/diagnostics/rules/integrity-rules.js';
import { structureUtilsCnRule, structureUtilsFileRule } from '../src/lib/diagnostics/rules/structure-rules.js';
import { tailwindCssExistsRule, tailwindTokensRule } from '../src/lib/diagnostics/rules/tailwind-rules.js';
import type { DiagnosticRule, RepairAction } from '../src/lib/diagnostics/types.js';

const cwd = '/app';
const configPath = cwd + '/components.json';
const css = cwd + '/src/styles.css';
const tokens = cwd + '/src/tokens.css';
const formerPath = 'src/former.ts';
const installedPath = 'src/Button.vue';
const ts = cwd + '/src/lib/utils.ts';
const js = cwd + '/src/lib/utils.js';
const custom = 'User content';

async function fixture(options?: { separateTokens?: boolean }) {
    const fs = new MemoryFileSystemAdapter();
    const config: BrutalistConfig = {
        $schema: SCHEMA_URL, $version: CURRENT_CONFIG_VERSION, style: 'brutalism',
        tailwind: {
            config: '', css: 'src/styles.css',
            ...(options?.separateTokens ? { tokensFile: 'src/tokens.css' } : {}),
        },
        aliases: { components: '@/components', utils: '@/lib/utils', composables: '@/composables' },
    };
    await fs.writeJson(cwd + '/tsconfig.json', { compilerOptions: { paths: { '@/*': ['./src/*'] } } });
    await fs.writeJson(configPath, config);
    const context = await ProjectContext.load(cwd, { fs });
    return { fs, config, context };
}

function afterPlanning(
    rule: DiagnosticRule,
    context: ProjectContext,
    change: (writer: ReturnType<ProjectContext['createTransaction']>) => Promise<unknown>,
) {
    const planFix = vi.fn(async (...args: Parameters<NonNullable<DiagnosticRule['planFix']>>) => {
        const result = await rule.planFix!(...args);
        expect(result.status).toBe('planned');
        const writer = context.createTransaction();
        await writer.lockProjectWrites();
        try {
            await change(writer);
        } finally {
            await writer.commit();
        }
        return result;
    });
    return { engine: new DiagnosticEngine([{ ...rule, planFix }]), planFix };
}

function manifestFor(source: 'snapshot' | 'baseline' = 'snapshot'): BrutxManifest {
    return {
        version: MANIFEST_VERSION,
        components: {
            button: {
                name: 'button', integrity: 'recorded', installedAt: '2026-11-01T00:00:00.000Z',
                registrySource: 'https://example.test', examples: [], dependencies: [], registryDependencies: [],
                files: [installedPath], installedFiles: { [installedPath]: source },
                baselineProjections: { [formerPath]: { registryPath: 'former.ts' } },
            },
        },
    };
}

function beforeRepairPhase(
    context: ProjectContext,
    phase: 'before main lock' | 'after main commit',
    change: () => Promise<void>,
): void {
    const create = context.createTransaction.bind(context);
    vi.spyOn(context, 'createTransaction').mockImplementationOnce(() => {
        const tx = create();
        if (phase === 'before main lock') {
            const prepare = tx.prepareProjectWrites.bind(tx);
            vi.spyOn(tx, 'prepareProjectWrites').mockImplementation(async (...args) => {
                await change();
                return await prepare(...args);
            });
        } else {
            const commit = tx.commit.bind(tx);
            vi.spyOn(tx, 'commit').mockImplementation(async () => {
                await commit();
                await change();
            });
        }
        return tx;
    });
}

describe('Repair execution preconditions', () => {
    it.each([
        ['missing', 'before main lock'], ['drift', 'before main lock'],
        ['missing', 'after main commit'], ['drift', 'after main commit'],
        ['missing', 'patched'], ['drift', 'patched'],
    ] as const)('skips %s installed file repair when its rule is disabled %s', async (scenario, phase) => {
        const { context, fs, config } = await fixture();
        const installed = cwd + '/' + installedPath;
        const rule = scenario === 'missing' ? integrityManifestFilesRule : integrityHashDriftRule;
        await fs.writeJson(getManifestPath(cwd), manifestFor());
        await fs.writeFile(getInstalledSnapshotPath(cwd, installedPath), 'Recovered');
        if (scenario === 'drift') await fs.writeFile(installed, 'Current');
        const rules = { [rule.id]: 'off' } as const;
        const diagnostics = [rule];
        if (phase === 'patched') {
            diagnostics.push(customRule('custom.disable', [{ type: 'patch-config', patch: { rules } }]));
        } else {
            const writer = context.createTransaction();
            beforeRepairPhase(context, phase, async () => {
                await writer.lockProjectWrites();
                await writer.writeJsonAtomically(configPath, { ...config, rules });
                await writer.commit();
            });
        }
        const report = await new DiagnosticEngine(diagnostics).repair({ context, offline: true });
        expect(report.applied.map(item => item.ruleId)).not.toContain(rule.id);
        expect(report.skipped.map(item => item.ruleId)).toContain(rule.id);
        expect(report.failed).toEqual([]);
        if (scenario === 'missing') expect(await fs.pathExists(installed)).toBe(false);
        else expect(await fs.readFile(installed)).toBe('Current');
    });

    it.each(['before main lock', 'patched'] as const)('omits configuration patches of rules disabled %s', async phase => {
        const { context, fs, config } = await fixture();
        const ruleId = 'custom.utils';
        const rules = { [ruleId]: 'off' } as const;
        const diagnostics = [customRule(ruleId, [{ type: 'patch-config', patch: { aliases: { utils: '@/alternate' } } }])];
        if (phase === 'patched') {
            diagnostics.push(customRule('custom.disable', [{ type: 'patch-config', patch: { rules } }]));
        } else {
            beforeRepairPhase(context, phase, () => fs.writeJson(configPath, { ...config, rules }));
        }
        const report = await new DiagnosticEngine(diagnostics).repair({ context });
        expect(report.skipped.map(item => item.ruleId)).toContain(ruleId);
        expect(await fs.readJson(configPath)).toEqual({ ...config, rules });
    });

    it.each([
        ['CSS entry', 'before preview'], ['installed file', 'before preview'], ['utility file', 'before preview'],
        ['CSS entry', 'before main lock'], ['installed file', 'after main commit'],
    ] as const)('protects a redirected symlink for a %s with equal contents %s', async (scenario, phase) => {
        const { config } = await fixture();
        const root = await mkdtemp(path.join(os.tmpdir(), 'brutx-doctor-target-'));
        const fs = new DiskFileSystemAdapter();
        const absolute = (relative: string) => path.join(root, relative);
        const isCss = scenario === 'CSS entry';
        const isInstalled = scenario === 'installed file';
        const relative = isCss ? config.tailwind.css : isInstalled ? installedPath : 'src/lib/utils.ts';
        const target = absolute(relative);
        const oldTarget = absolute('src/original');
        const newTarget = absolute('src/replacement');
        const original = isCss ? '@import "tailwindcss";\n' : isInstalled ? '<template>Drift</template>' : 'export const original = true;';
        try {
            await fs.ensureDir(path.dirname(target));
            await fs.writeJson(absolute('components.json'), config);
            await fs.writeJson(absolute('tsconfig.json'), { compilerOptions: { paths: { '@/*': ['./src/*'] } } });
            await fs.writeFile(oldTarget, original);
            await fs.writeFile(newTarget, original);
            await symlink(oldTarget, target);
            if (isInstalled) {
                await fs.ensureDir(path.dirname(getManifestPath(root)));
                await fs.writeJson(getManifestPath(root), manifestFor());
                const snapshot = getInstalledSnapshotPath(root, installedPath);
                await fs.ensureDir(path.dirname(snapshot));
                await fs.writeFile(snapshot, '<template>Installed</template>');
            }
            const context = await ProjectContext.load(root, { fs });
            const writer = context.createTransaction();
            const redirect = async () => {
                await writer.lockProjectWrites();
                try {
                    await unlink(target);
                    await symlink(newTarget, target);
                } finally {
                    await writer.commit();
                }
            };
            const diagnostics = [isCss ? tailwindTokensRule : isInstalled ? integrityHashDriftRule : structureUtilsCnRule];
            if (phase === 'before preview') diagnostics.push(customRule('custom.redirect', [], redirect));
            else beforeRepairPhase(context, phase, redirect);
            const repair = new DiagnosticEngine(diagnostics).repair({ context, offline: true });
            if (phase !== 'after main commit') await expect(repair).rejects.toMatchObject({ code: 'ACTION_CONFLICT' });
            else expect((await repair).failed).toMatchObject([{ message: expect.stringContaining('changed') }]);
            expect(await readFile(oldTarget, 'utf-8')).toBe(original);
            expect(await readFile(newTarget, 'utf-8')).toBe(original);
        } finally {
            await rm(root, { recursive: true, force: true });
        }
    });

    it.each(['own patch', 'other patch', 'concurrent'] as const)('accounts for a rule with a self-disabling patch and %s', async scenario => {
        const { context, fs, config } = await fixture();
        const ruleId = 'custom.disable-self';
        const rules = { [ruleId]: 'off' } as const;
        const target = cwd + '/unpublished.ts';
        const utils = '@/alternate';
        const diagnostics = [
            customRule(ruleId, [
                { type: 'patch-config', patch: { rules, aliases: { utils } } },
                { type: 'write-file', filePath: target, content: 'export {};' },
            ]),
        ];
        if (scenario === 'other patch') diagnostics.push(customRule('custom.disable-external', [{ type: 'patch-config', patch: { rules } }]));
        if (scenario === 'concurrent') beforeRepairPhase(context, 'before main lock', () => fs.writeJson(configPath, { ...config, rules }));
        const report = await new DiagnosticEngine(diagnostics).repair({ context });
        expect(report.configUpdated).toBe(scenario !== 'concurrent');
        expect(await fs.pathExists(target)).toBe(false);
        expect(await fs.readJson(configPath)).toEqual({
            ...config, rules, aliases: { ...config.aliases, utils: scenario === 'own patch' ? utils : config.aliases.utils },
        });
        const applied = scenario === 'own patch' ? [ruleId] : scenario === 'other patch' ? ['custom.disable-external'] : [];
        expect(report.applied.map(item => item.ruleId)).toEqual(applied);
    });

    it('reports an opaque exclusive creation failure after another file was committed', async () => {
        const { context, fs } = await fixture();
        const first = cwd + '/kept.ts';
        const second = cwd + '/blocked.ts';
        vi.spyOn(fs, 'createFileIfMissing').mockRejectedValue(Object.freeze(Object.create(null)));
        const engine = new DiagnosticEngine([customRule('custom.publication', [
            { type: 'write-file', filePath: first, content: 'Committed' },
            { type: 'write-file', filePath: second, content: 'Missing', createOnly: true },
        ])]);
        const report = await engine.repair({ context });
        expect(report.applied).toMatchObject([{ ruleId: 'custom.publication' }]);
        expect(report.failed).toMatchObject([{ message: expect.stringContaining('Unknown transaction error') }]);
        expect(await fs.readFile(first)).toBe('Committed');
        expect(await fs.pathExists(second)).toBe(false);
    });
});

describe('Diagnostic repair concurrency', () => {
    it.each(['entry', 'missing entry', 'tokens', 'path', 'tokens path'] as const)(
        'protects CSS when the %s changes during planning',
        async scenario => {
            const { fs, config, context } = await fixture({ separateTokens: scenario === 'tokens' || scenario === 'tokens path' });
            const rule = scenario === 'missing entry' ? tailwindCssExistsRule : tailwindTokensRule;
            const original = '@import "tailwindcss";\n.initial {}\n';
            if (scenario !== 'missing entry') await fs.writeFile(css, original);
            if (scenario === 'tokens') await fs.writeFile(tokens, original);
            const alternate = 'src/new.css';
            const target = scenario === 'tokens' ? tokens : css;
            const changesPath = scenario === 'path' || scenario === 'tokens path';
            const { engine, planFix } = afterPlanning(rule, context, writer => changesPath
                ? writer.writeJsonAtomically(configPath, {
                    ...config, tailwind: { ...config.tailwind, [scenario === 'path' ? 'css' : 'tokensFile']: alternate },
                })
                : writer.writeFile(target, custom));
            await expect(engine.repair({ context, offline: true })).rejects.toMatchObject({ code: 'ACTION_CONFLICT' });
            expect(planFix).toHaveBeenCalledOnce();
            expect(await fs.readFile(target)).toBe(changesPath ? original : custom);
            if (scenario === 'tokens') expect(await fs.readFile(css)).toBe(original);
            if (changesPath) expect(await fs.pathExists(cwd + '/' + alternate)).toBe(false);
        },
    );

    it.each(['project config', 'tsconfig'] as const)('reloads the %s before modifying a utility', async source => {
        const { fs, config, context } = await fixture();
        await fs.writeFile(ts, 'export const original = true;');
        const { engine, planFix } = afterPlanning(structureUtilsCnRule, context, writer => source === 'project config'
            ? writer.writeJsonAtomically(configPath, { ...config, aliases: { ...config.aliases, utils: '@/new/utils' } })
            : writer.writeJsonAtomically(cwd + '/tsconfig.json', { compilerOptions: { paths: { '@/*': ['./new/*'] } } }),
        );
        await expect(engine.repair({ context })).rejects.toMatchObject({ code: 'ACTION_CONFLICT' });
        expect(planFix).toHaveBeenCalledOnce();
        expect(await fs.readFile(ts)).toBe('export const original = true;');
    });

    it('skips the utility template when the resolver finds another extension', async () => {
        const { fs, context } = await fixture();
        const { engine, planFix } = afterPlanning(structureUtilsFileRule, context, writer =>
            writer.writeFile(js, 'export const custom = true;'),
        );
        const report = await engine.repair({ context });
        expect(planFix).toHaveBeenCalledOnce();
        expect(report.applied).toEqual([]);
        expect(report.skipped).toMatchObject([{ ruleId: structureUtilsFileRule.id }]);
        expect(await fs.pathExists(ts)).toBe(false);
    });

    it.each(['owner', 'import', 'pending merge', 'contents'] as const)('preserves a former file after a change to %s', async scenario => {
        const { fs, context } = await fixture();
        const manifestPath = getManifestPath(cwd);
        const manifest = manifestFor();
        const former = cwd + '/' + formerPath;
        await fs.writeJson(manifestPath, manifest);
        await fs.writeFile(former, 'export {};');
        const { engine, planFix } = afterPlanning(integrityOrphansRule, context, async writer => {
            if (scenario === 'owner') manifest.components.button.files.push(formerPath);
            if (scenario === 'pending merge') manifest.components.button.pendingFiles = [formerPath];
            if (scenario === 'import') {
                await writer.writeFile(cwd + '/src/App.vue', '<script setup>import "./former";</script>');
            } else if (scenario === 'contents') {
                await writer.writeFile(former, custom);
            } else {
                await writer.writeJsonAtomically(manifestPath, manifest);
            }
        });
        const report = await engine.repair({ context });
        expect(planFix).toHaveBeenCalledOnce();
        expect(report.applied).toEqual([]);
        expect(report.skipped).toMatchObject([{ ruleId: integrityOrphansRule.id }]);
        expect(await fs.readFile(former)).toBe(scenario === 'contents' ? custom : 'export {};');
    });

    it.each(['restored source', 'new source', 'existing source'] as const)(
        'preserves a former file referenced by a %s in the same repair',
        async scenario => {
            const { fs, context } = await fixture();
            const installed = cwd + '/' + installedPath;
            const former = cwd + '/' + formerPath;
            const source = '<script setup>import "./former";</script>';
            const manifest = manifestFor();
            const helper = 'src/former-helper.ts';
            const formerContent = scenario === 'restored source' ? 'import "./former-helper";' : 'export {};';
            if (scenario === 'restored source') {
                manifest.components.button.baselineProjections![helper] = { registryPath: 'former-helper.ts' };
                await fs.writeFile(cwd + '/' + helper, 'export {};');
            }
            await fs.writeJson(getManifestPath(cwd), manifest);
            await fs.writeFile(former, formerContent);
            const orphanRule = scenario === 'existing source'
                ? afterPlanning(integrityOrphansRule, context, writer =>
                    writer.writeFile(cwd + '/src/App.vue', source),
                ).engine.getRegisteredRules()[0]
                : integrityOrphansRule;
            const rules = [orphanRule];
            if (scenario === 'restored source') {
                await fs.writeFile(getInstalledSnapshotPath(cwd, installedPath), source);
                rules.push(integrityManifestFilesRule);
            } else {
                const app = cwd + '/src/App.vue';
                const proposed = scenario === 'existing source' ? '<template />' : source;
                rules.push(customRule('custom.source', [{ type: 'write-file', filePath: app, content: proposed }]));
            }
            const report = await new DiagnosticEngine(rules).repair({ context, offline: true });
            expect(await fs.readFile(former)).toBe(formerContent);
            expect(report.applied).toHaveLength(1);
            if (scenario === 'restored source') {
                expect(await fs.readFile(installed)).toBe(source);
                expect(await fs.readFile(cwd + '/' + helper)).toBe('export {};');
                expect(report.freshReport.checks.map(check => check.status)).toEqual(['pass', 'pass']);
            }
        },
    );

    it.each(['another transaction', 'a configuration patch'] as const)('keeps former files when %s disables cleanup', async scenario => {
        const { fs, config, context } = await fixture();
        const former = cwd + '/' + formerPath;
        const rules = { [integrityOrphansRule.id]: 'off' } as const;
        await fs.writeJson(getManifestPath(cwd), manifestFor());
        await fs.writeFile(former, 'export {};');
        const engine = scenario === 'another transaction'
            ? afterPlanning(integrityOrphansRule, context, writer => writer.writeJsonAtomically(configPath, { ...config, rules })).engine
            : new DiagnosticEngine([integrityOrphansRule, customRule('custom.disable', [{ type: 'patch-config', patch: { rules } }])]);
        const report = await engine.repair({ context });
        expect(await fs.readFile(former)).toBe('export {};');
        expect(report.skipped).toMatchObject([{ ruleId: integrityOrphansRule.id }]);
        expect(report.freshReport.getByRuleId(integrityOrphansRule.id)).toEqual([]);
    });

    it('reports committed repairs when a subsequent file restore needs recovery', async () => {
        const { fs, context } = await fixture();
        const installed = cwd + '/' + installedPath;
        const ordinary = cwd + '/src/ordinary.ts';
        await fs.writeJson(getManifestPath(cwd), manifestFor());
        await fs.writeFile(installed, 'User edit');
        await fs.writeFile(getInstalledSnapshotPath(cwd, installedPath), 'Snapshot');
        const write = fs.writeFile.bind(fs);
        const remove = fs.remove.bind(fs);
        const cause = new Error('restore failed');
        const rollbackError = new Error('release failed');
        let interrupted = false;
        vi.spyOn(fs, 'writeFile').mockImplementation(async (file, content, encoding) => {
            if (file === installed && content === 'Snapshot') {
                interrupted = true;
                throw cause;
            }
            return write(file, content, encoding);
        });
        vi.spyOn(fs, 'remove').mockImplementation(async (file, options) => {
            if (interrupted && file.endsWith('.project')) {
                interrupted = false;
                throw rollbackError;
            }
            return remove(file, options);
        });
        const engine = new DiagnosticEngine([
            customRule('custom.write', [{ type: 'write-file', filePath: ordinary, content: 'published' }]),
            integrityHashDriftRule,
        ]);
        const failure = await engine.repair({ context, offline: true }).catch(error => error);
        expect(failure).toMatchObject({
            committed: false, cause, rollbackError, previouslyCommittedPaths: ['src/ordinary.ts'],
            message: expect.stringContaining('src/ordinary.ts'),
        });
        await expect(failure.transaction.rollback()).resolves.toEqual([]);
        expect(await fs.readFile(ordinary)).toBe('published');
        expect(await fs.readFile(installed)).toBe('User edit');
    });

    it.each(['snapshot', 'baseline'] as const)('does not restore bytes from a changed %s', async source => {
        const { fs, context } = await fixture();
        const installed = cwd + '/' + installedPath;
        const recorded = source === 'snapshot' ? getInstalledSnapshotPath(cwd, installedPath)
            : cwd + '/' + getBaselineRelativePath('button', installedPath);
        await fs.writeJson(getManifestPath(cwd), manifestFor(source));
        await fs.writeFile(installed, 'User edit');
        await fs.writeFile(recorded, 'Old installation');
        const { engine, planFix } = afterPlanning(integrityHashDriftRule, context, writer =>
            writer.writeFile(recorded, 'New installation'),
        );
        const report = await engine.repair({ context, offline: true });
        expect(planFix).toHaveBeenCalledOnce();
        expect(report.applied).toEqual([]);
        expect(report.failed).toMatchObject([{ message: expect.stringContaining('changed') }]);
        expect(await fs.readFile(installed)).toBe('User edit');
    });

    it.each([false, true])('reuses a registry recovery and checks for a local baseline (created: %s)', async created => {
        const { fs, context } = await fixture();
        const manifest = manifestFor('baseline');
        const entry = manifest.components.button;
        entry.baselineProjections![installedPath] = { registryPath: 'Button.vue' };
        const recovered = '<template><button /></template>';
        const client = new RegistryClient({ fsAdapter: fs });
        const fetch = vi.spyOn(client, 'fetchItem').mockResolvedValue({
            integrity: entry.integrity,
            files: [{ path: 'Button.vue', content: recovered }],
        } as RegistryItem);
        vi.spyOn(context, 'getRegistryClient').mockReturnValue(client);
        const installed = cwd + '/' + installedPath;
        await fs.writeJson(getManifestPath(cwd), manifest);
        await fs.writeFile(installed, 'User edit');
        const { engine } = afterPlanning(integrityHashDriftRule, context, async writer => {
            if (created) await writer.writeFile(cwd + '/' + getBaselineRelativePath('button', installedPath), 'New local baseline');
        });
        const report = await engine.repair({ context });
        expect(fetch).toHaveBeenCalledOnce();
        if (created) {
            expect(report.failed).toMatchObject([{ message: expect.stringContaining('source changed') }]);
            expect(await fs.readFile(installed)).toBe('User edit');
        } else {
            expect(report.freshReport.checks.map(check => check.status)).toEqual(['pass']);
            expect(await fs.readFile(installed)).toBe(recovered);
        }
    });
});

function customRule(id: string, actions: RepairAction[], prepare?: () => Promise<void>): DiagnosticRule {
    return {
        id, name: id, category: 'custom',
        check: vi.fn(async () => ({ ruleId: id, name: id, status: 'error', message: id, fixId: id } as const)),
        planFix: vi.fn(async () => {
            await prepare?.();
            return { status: 'planned', plan: { ruleId: id, fixId: id, description: id, actions } };
        }),
    };
}

describe('Custom repair action accounting', () => {
    const patch = (utils: string): RepairAction => ({ type: 'patch-config', patch: { aliases: { utils } } });

    it.each(['patch', 'write', 'remove'] as const)('rejects a %s that clashes with a config patch', async collision => {
        const { fs, config, context } = await fixture();
        const other: RepairAction = collision === 'patch' ? patch('@/other')
            : collision === 'write' ? { type: 'write-file', filePath: configPath, content: '{}' }
                : { type: 'remove-path', targetPath: configPath };
        const rules = [customRule('custom.patch', [patch('@/planned')]), customRule('custom.other', [other])];
        const engine = new DiagnosticEngine(rules);
        await expect(engine.previewRepair({ context })).rejects.toMatchObject({ code: 'ACTION_CONFLICT' });
        await expect(engine.repair({ context })).rejects.toMatchObject({ code: 'ACTION_CONFLICT' });
        expect(await fs.readJson(configPath)).toEqual(config);
    });

    it('combines patches for different fields and reports an already satisfied field as skipped', async () => {
        const { fs, config, context } = await fixture();
        const rules = [
            customRule('custom.utils', [patch('@/updated')]),
            customRule('custom.composables', [{ type: 'patch-config', patch: { aliases: { composables: '@/state' } } }]),
            customRule('custom.default', [{ type: 'patch-config', patch: { style: config.style } }]),
        ];
        const report = await new DiagnosticEngine(rules).repair({ context });
        expect(report.applied.map(item => item.ruleId)).toEqual(['custom.utils', 'custom.composables']);
        expect(report.skipped.map(item => item.ruleId)).toEqual(['custom.default']);
        expect(report.configUpdated).toBe(true);
        expect(await fs.readJson(configPath)).toEqual({
            ...config, aliases: { ...config.aliases, utils: '@/updated', composables: '@/state' },
        });
    });

    it('reports the plan as skipped when every action is already satisfied or skipped', async () => {
        const { fs, config, context } = await fixture();
        const dirname = cwd + '/src/custom';
        const target = dirname + '/file.ts';
        await fs.ensureDir(dirname);
        const rule = customRule('custom.mixed', [
            { type: 'ensure-dir', dirPath: dirname },
            { type: 'write-file', filePath: target, expectedContent: null, content: 'Generated' },
            patch(config.aliases.utils),
        ], () => fs.writeFile(target, custom));
        const report = await new DiagnosticEngine([rule]).repair({ context });
        expect(rule.planFix).toHaveBeenCalledOnce();
        expect(rule.check).toHaveBeenCalledTimes(2);
        expect(report.applied).toEqual([]);
        expect(report.skipped).toMatchObject([{ ruleId: rule.id }]);
        expect(report.configUpdated).toBe(false);
        expect(await fs.readFile(target)).toBe(custom);
    });

    it('checks the persisted configuration again when the caller context was already loaded', async () => {
        const { fs, config, context } = await fixture();
        const expected = '@/new/utils';
        const id = 'custom.utils';
        const rule = customRule(id, [patch(expected)], () =>
            fs.writeJson(configPath, { ...config, aliases: { ...config.aliases, utils: expected } }),
        );
        rule.check = async ctx => ({
            ruleId: id, name: id, status: ctx.config?.aliases.utils === expected ? 'pass' : 'error',
            message: id, fixId: id,
        });
        const report = await new DiagnosticEngine([rule]).repair({ context });
        expect(report.skipped.map(item => item.ruleId)).toEqual([id]);
        expect(report.configUpdated).toBe(false);
        expect(report.freshReport.getByRuleId(id)[0].status).toBe('pass');
    });

    it('uses the explicit in-memory configuration when no project configuration exists', async () => {
        const { fs, config } = await fixture();
        await fs.remove(configPath);
        const context = await ProjectContext.load(cwd, { fs, configOverride: config });
        const target = cwd + '/check.ts';
        const id = 'custom.in-memory-config';
        const rule = customRule(id, [{ type: 'write-file', filePath: target, content: 'export {};' }]);
        rule.check = async ctx => ({
            ruleId: id, name: id, message: id, fixId: id,
            status: ctx.config?.aliases.utils === config.aliases.utils && await ctx.fs.pathExists(target) ? 'pass' : 'error',
        });
        const report = await new DiagnosticEngine([rule]).repair({ context });
        expect(report.applied.map(item => item.ruleId)).toEqual([id]);
        expect(report.freshReport.getByRuleId(id)[0].status).toBe('pass');
        expect(await fs.pathExists(configPath)).toBe(false);
    });

    it.each(['disjoint', 'conflicting'] as const)('merges concurrent rules in an absent section by their %s keys', async scenario => {
        const { fs, config, context } = await fixture();
        const field = scenario === 'disjoint' ? 'tailwind.tokens' : 'tailwind.css-exists';
        const concurrent = { [field]: 'warn' } as const;
        const rule = customRule('custom.css-severity', [
            { type: 'patch-config', patch: { rules: { 'tailwind.css-exists': 'off' } } },
        ], () => fs.writeJson(configPath, { ...config, rules: concurrent }));
        const repair = new DiagnosticEngine([rule]).repair({ context });
        if (scenario === 'conflicting') {
            await expect(repair).rejects.toMatchObject({ code: 'ACTION_CONFLICT' });
            expect(await fs.readJson(configPath)).toEqual({ ...config, rules: concurrent });
        } else {
            await expect(repair).resolves.toMatchObject({ configUpdated: true });
            expect(await fs.readJson(configPath)).toEqual({
                ...config, rules: { ...concurrent, 'tailwind.css-exists': 'off' },
            });
        }
    });
});
