import { describe, it, expect, vi } from 'vitest';
import path from 'node:path';
import { MemoryFileSystemAdapter } from '../src/lib/fs/memory-fs.js';
import { DiagnosticEngine, previewRepair } from '../src/lib/services/diagnostic-service.js';
import { structureAliasesRule, structureUtilsFileRule, structureUtilsCnRule } from '../src/lib/diagnostics/rules/structure-rules.js';
import { tailwindTokensRule } from '../src/lib/diagnostics/rules/tailwind-rules.js';
import { integrityOrphansRule } from '../src/lib/diagnostics/rules/integrity-rules.js';
import { ProjectContext } from '../src/lib/project-context.js';
import type { CheckResult, DiagnosticContext, DiagnosticRule } from '../src/lib/diagnostics/types.js';
import { CURRENT_CONFIG_VERSION, SCHEMA_URL, UTILS_TEMPLATE } from '../src/lib/constants.js';
import { MANIFEST_VERSION, type BrutalistConfig, type BrutxManifest } from '../src/lib/types.js';

function createDummyCheck(overrides?: Partial<CheckResult>): CheckResult {
    return {
        ruleId: 'test.rule',
        category: 'config',
        name: 'Test Check',
        status: 'error',
        message: 'Test message',
        ...overrides,
    };
}

describe('Declarative Diagnostic Repair Plans & Unified Diff Preview', () => {
    describe('Pure Data Assertions on Rule.planFix()', () => {
        it('structureAliasesRule emits an ensure-dir action', async () => {
            const fs = new MemoryFileSystemAdapter();
            const projectContext = await ProjectContext.loadUninitialized('/app', {
                fs,
                configOverride: {
                    $schema: SCHEMA_URL,
                    $version: CURRENT_CONFIG_VERSION,
                    style: 'brutalism',
                    tailwind: { config: 'tailwind.config.js', css: '@/styles.css' },
                    aliases: { components: '@/components', utils: '@/lib/utils', composables: '@/composables' },
                },
            });
            const ctx: DiagnosticContext = {
                cwd: '/app',
                projectContext,
                fs,
                config: projectContext.config ?? null,
                manifest: null,
                offline: true,
            };

            const result = await structureAliasesRule.planFix!(ctx, createDummyCheck({ ruleId: 'structure.aliases' }));
            expect(result.status).toBe('planned');
            if (result.status === 'planned') {
                expect(result.plan.ruleId).toBe('structure.aliases');
                expect(result.plan.actions).toHaveLength(1);
                const action = result.plan.actions[0];
                expect(action.type).toBe('ensure-dir');
                if (action.type === 'ensure-dir') {
                    expect(action.dirPath).toContain('components');
                }
            }
        });

        it('structureUtilsFileRule emits a write-file action with UTILS_TEMPLATE', async () => {
            const fs = new MemoryFileSystemAdapter();
            const projectContext = await ProjectContext.loadUninitialized('/app', {
                fs,
                configOverride: {
                    $schema: SCHEMA_URL,
                    $version: CURRENT_CONFIG_VERSION,
                    style: 'brutalism',
                    tailwind: { config: 'tailwind.config.js', css: '@/styles.css' },
                    aliases: { components: '@/components', utils: '@/lib/utils', composables: '@/composables' },
                },
            });
            const ctx: DiagnosticContext = {
                cwd: '/app',
                projectContext,
                fs,
                config: projectContext.config ?? null,
                manifest: null,
                offline: true,
            };

            const result = await structureUtilsFileRule.planFix!(ctx, createDummyCheck({ ruleId: 'structure.utils-file' }));
            expect(result.status).toBe('planned');
            if (result.status === 'planned') {
                expect(result.plan.ruleId).toBe('structure.utils-file');
                const expectedPath = '/app/lib/utils.ts';
                expect(result.plan.actions).toEqual([
                    {
                        type: 'write-file',
                        filePath: expectedPath,
                        content: UTILS_TEMPLATE,
                        expectedContent: null,
                        description: 'Create utilities file with template',
                    },
                ]);
            }
        });

        it('structureUtilsCnRule skips when utils file is missing', async () => {
            const fs = new MemoryFileSystemAdapter();
            const projectContext = await ProjectContext.loadUninitialized('/app', {
                fs,
                configOverride: {
                    $schema: SCHEMA_URL,
                    $version: CURRENT_CONFIG_VERSION,
                    style: 'brutalism',
                    tailwind: { config: 'tailwind.config.js', css: '@/styles.css' },
                    aliases: { components: '@/components', utils: '@/lib/utils', composables: '@/composables' },
                },
            });
            const ctx: DiagnosticContext = {
                cwd: '/app',
                projectContext,
                fs,
                config: projectContext.config ?? null,
                manifest: null,
                offline: true,
            };

            const result = await structureUtilsCnRule.planFix!(ctx, createDummyCheck({ ruleId: 'structure.utils-cn' }));
            expect(result.status).toBe('skipped');
            if (result.status === 'skipped') {
                expect(result.reason).toContain('Utils file not found');
            }
        });

        it('tailwindTokensRule emits pure write-file actions without touching disk', async () => {
            const fs = new MemoryFileSystemAdapter();
            await fs.ensureDir('/app/src');
            await fs.writeFile('/app/src/styles.css', '@import "tailwindcss";\n');

            const projectContext = await ProjectContext.loadUninitialized('/app', {
                fs,
                configOverride: {
                    $schema: SCHEMA_URL,
                    $version: CURRENT_CONFIG_VERSION,
                    style: 'brutalism',
                    tailwind: { config: 'tailwind.config.js', css: '@/styles.css' },
                    aliases: { components: '@/components', utils: '@/lib/utils', composables: '@/composables' },
                },
            });
            const ctx: DiagnosticContext = {
                cwd: '/app',
                projectContext,
                fs,
                config: projectContext.config ?? null,
                manifest: null,
                offline: true,
            };

            const result = await tailwindTokensRule.planFix!(ctx, createDummyCheck({ ruleId: 'tailwind.tokens' }));
            expect(result.status).toBe('planned');
            if (result.status === 'planned') {
                expect(result.plan.ruleId).toBe('tailwind.tokens');
                expect(result.plan.actions.length).toBeGreaterThanOrEqual(1);
                const writeAction = result.plan.actions.find(a => a.type === 'write-file');
                expect(writeAction).toBeDefined();
            }

            // 验证磁盘上的 styles.css 未被修改
            const diskCss = await fs.readFile('/app/src/styles.css', 'utf-8');
            expect(diskCss).not.toContain('/* brutx-ui:start */');
        });

        it('cleans former files with recorded paths after checking owners and imports', async () => {
            const fs = new MemoryFileSystemAdapter();
            const projectContext = await ProjectContext.loadUninitialized('/app', {
                fs,
                configOverride: {
                    $schema: SCHEMA_URL,
                    $version: CURRENT_CONFIG_VERSION,
                    style: 'brutalism',
                    tailwind: { config: 'tailwind.config.js', css: '@/styles.css' },
                    aliases: { components: '@/components', utils: '@/lib/utils', composables: '@/composables' },
                },
            });

            await fs.ensureDir('/app/src/components/ui/button');
            await fs.writeFile('/app/src/components/ui/button/Button.vue', '<template><button/></template>');
            const formerFiles = ['orphan', 'shared', 'referenced', 'pending', 'conflict'].map(name =>
                `src/components/ui/button/${name}.ts`,
            );
            for (const file of formerFiles) await fs.writeFile(`/app/${file}`, 'export {};');
            await fs.writeFile('/app/src/App.vue', '<script setup>import "./components/ui/button/referenced";</script>');
            await fs.writeFile('/app/legacy.ts', 'export const local = true;');

            const manifest: BrutxManifest = {
                version: MANIFEST_VERSION,
                components: {
                    button: {
                        name: 'button',
                        registrySource: 'https://example.test',
                        integrity: 'sha256-button',
                        installedAt: '2026-11-01T00:00:00.000Z',
                        files: ['src/components/ui/button/Button.vue'],
                        pendingFiles: [formerFiles[3]],
                        mergeConflicts: { [formerFiles[4]]: { kind: 'markers' } },
                        baselineProjections: Object.fromEntries(formerFiles.map(file => [file, {
                            registryPath: file.replace(/^src\//, ''),
                        }])),
                        baselines: { 'legacy.ts': '.brutx/baselines/button/legacy.ts' },
                        examples: [],
                        dependencies: [],
                        registryDependencies: [],
                    },
                    card: {
                        name: 'card',
                        registrySource: 'https://example.test',
                        integrity: 'sha256-card',
                        installedAt: '2026-11-01T00:00:00.000Z',
                        files: [formerFiles[1]],
                        examples: [],
                        dependencies: [],
                        registryDependencies: [],
                    },
                },
            };

            const ctx: DiagnosticContext = {
                cwd: '/app',
                projectContext,
                fs,
                config: projectContext.config ?? null,
                manifest,
                offline: true,
            };

            const result = await integrityOrphansRule.planFix!(ctx, createDummyCheck({
                ruleId: 'integrity.orphans',
                componentName: 'button',
            }));

            expect(result.status).toBe('planned');
            if (result.status === 'planned') {
                expect(result.plan.ruleId).toBe('integrity.orphans');
                expect(result.plan.actions).toHaveLength(1);
                const action = result.plan.actions[0];
                expect(action.type).toBe('remove-path');
                if (action.type === 'remove-path') {
                    expect(action.targetPath).toContain('orphan.ts');
                }
            }
        });

    });

    describe('DiagnosticEngine.previewRepair()', () => {
        it.each(['missing', 'existing'] as const)('preserves a utilities file changed after planning its %s state', async state => {
            const fs = new MemoryFileSystemAdapter();
            Object.defineProperty(fs, 'createFileIfMissing', { value: undefined });
            const project = '/app';
            const config: BrutalistConfig = {
                $schema: SCHEMA_URL, $version: CURRENT_CONFIG_VERSION, style: 'brutalism',
                tailwind: { config: '', css: 'src/styles.css' },
                aliases: { components: '@/components', utils: '@/lib/utils', composables: '@/composables' },
            };
            await fs.writeJson(path.join(project, 'components.json'), config);
            const context = await ProjectContext.load(project, { fs });
            const target = (await context.resolveProjectUtilityFile()).path;
            if (state === 'existing') await fs.writeFile(target, 'export const initial = true;');
            const rule = state === 'missing' ? structureUtilsFileRule : structureUtilsCnRule;
            const writer = context.createTransaction();
            await writer.lockProjectWrites();
            const planned = Promise.withResolvers<void>();
            const engine = new DiagnosticEngine([{
                ...rule,
                async planFix(ctx, check) {
                    const result = await rule.planFix!(ctx, check);
                    planned.resolve();
                    return result;
                },
            }]);
            const repair = engine.repair({ cwd: project, fs });
            void repair.catch(() => {});
            try {
                await planned.promise;
                await writer.writeFile(target, 'export const custom = true;');
            } finally {
                await writer.commit();
            }
            if (state === 'existing') await expect(repair).rejects.toMatchObject({ code: 'ACTION_CONFLICT' });
            else {
                const report = await repair;
                expect(report.applied).toEqual([]);
                expect(report.skipped).toContainEqual(expect.objectContaining({ ruleId: rule.id }));
            }
            expect(await fs.readFile(target)).toBe('export const custom = true;');
        });

        it.each(['aliases', 'registries'] as const)('checks %s against registry changes made while waiting for the write lock', async (field) => {
            const fs = new MemoryFileSystemAdapter();
            const project = '/app';
            const configPath = project + '/components.json';
            const initial = {
                $schema: SCHEMA_URL, $version: CURRENT_CONFIG_VERSION, style: 'brutalism',
                tailwind: { config: '', css: 'src/styles.css' },
                aliases: { components: '@/components', utils: '@/lib/utils', composables: '@/composables' },
            };
            await fs.writeJson(configPath, initial);
            const registryContext = await ProjectContext.load(project, { fs });
            const ruleId = 'config.test-alias';
            const fixId = 'set-test-alias';
            const utils = '@/project/utils';
            const registries = ['https://mirror.example.test'];
            const registry = registryContext.createTransaction();
            const contention = Promise.withResolvers<void>();
            const repairTransaction = registryContext.createTransaction();
            const prepare = repairTransaction.prepareProjectWrites.bind(repairTransaction);
            vi.spyOn(registryContext, 'createTransaction').mockReturnValue(repairTransaction);
            vi.spyOn(repairTransaction, 'prepareProjectWrites').mockImplementation(async (...args) => {
                contention.resolve();
                return await prepare(...args);
            });
            const engine = new DiagnosticEngine([{
                id: ruleId, name: 'Utility alias', category: 'config', requiresConfig: true,
                async check() { return createDummyCheck({ ruleId, fixId }); },
                async planFix() {
                    await registry.lockProjectWrites();
                    const patch = field === 'aliases' ? { aliases: { utils } } : { registries: ['https://planned.example.test'] };
                    return {
                        status: 'planned',
                        plan: { ruleId, fixId, description: 'Repair project configuration', actions: [{ type: 'patch-config', patch }] },
                    };
                },
            }]);

            const repair = engine.repair({ context: registryContext });
            try {
                await Promise.race([contention.promise, repair.then(() => { throw new Error('repair did not wait for the project lock'); })]);
                await registry.writeJsonAtomically(configPath, { ...initial, registries });
            } finally {
                await registry.commit();
            }
            if (field === 'registries') {
                await expect(repair).rejects.toMatchObject({ code: 'ACTION_CONFLICT' });
                expect(await fs.readJson(configPath)).toEqual({ ...initial, registries });
            } else {
                const expected = { ...initial, aliases: { ...initial.aliases, utils }, registries };
                expect((await repair).preview?.configChanges?.after).toEqual(expected);
                expect(await fs.readJson(configPath)).toEqual(expected);
            }
        });

        it('previews configuration patches from custom rules without modifying disk', async () => {
            const fs = new MemoryFileSystemAdapter();
            const original = {
                $schema: SCHEMA_URL,
                $version: CURRENT_CONFIG_VERSION,
                style: 'brutalism',
                tailwind: { config: '', css: 'src/styles.css' },
                aliases: { components: '@/components', utils: '@/lib/utils', composables: '@/composables' },
                extension: { enabled: true },
            };
            const configPath = '/app/components.json';
            await fs.writeJson(configPath, original);
            const ruleId = 'config.project-alias';
            const fixId = 'set-project-alias';
            const utils = '@/project/utils';
            const engine = new DiagnosticEngine([{
                id: ruleId,
                name: 'Project utility alias',
                category: 'config',
                requiresConfig: true,
                async check() {
                    return createDummyCheck({ ruleId, status: 'warn', fixId });
                },
                async planFix() {
                    return {
                        status: 'planned',
                        plan: {
                            fixId,
                            ruleId,
                            description: 'Set the project utility alias',
                            actions: [{ type: 'patch-config', patch: { aliases: { utils } } }],
                        },
                    };
                },
            }]);
            const preview = await engine.previewRepair({ cwd: '/app', fs });
            expect(preview.plans).toHaveLength(1);
            expect(preview.configChanges).toEqual({
                before: original,
                after: { ...original, aliases: { ...original.aliases, utils } },
            });
            expect(preview.fileDiffs[0]).toMatchObject({ filePath: 'components.json', unifiedDiff: expect.stringContaining(utils) });
            expect(await fs.readJson(configPath)).toEqual(original);
        });

        it.each([undefined, 'src/theme/tokens.css'])('plans and restores missing CSS entry with tokens file %s', async (tokensFile) => {
            const fs = new MemoryFileSystemAdapter();
            await fs.writeJson('/app/components.json', {
                $schema: SCHEMA_URL,
                $version: CURRENT_CONFIG_VERSION,
                style: 'brutalism',
                tailwind: { config: '', css: 'src/styles.css', tokensFile },
                aliases: { components: '@/components', utils: '@/lib/utils', composables: '@/composables' },
            });
            const options = { cwd: '/app', fs, fixOnly: 'inject-css-tokens', offline: true } as const;
            const engine = new DiagnosticEngine();
            const preview = await engine.previewRepair(options);
            expect(preview.skipped).toEqual([]);
            expect(preview.plans.map(plan => plan.ruleId)).toEqual(['tailwind.css-exists']);
            expect(preview.fileDiffs.map(diff => diff.filePath)).toEqual(
                tokensFile ? [tokensFile, 'src/styles.css'] : ['src/styles.css'],
            );
            expect(await fs.pathExists('/app/src/styles.css')).toBe(false);
            if (tokensFile) expect(await fs.pathExists('/app/' + tokensFile)).toBe(false);

            const report = await engine.repair(options);
            expect(report.freshReport.checks.filter(check => check.ruleId.startsWith('tailwind.'))
                .map(check => check.status)).toEqual(['pass', 'pass']);
            for (const diff of preview.fileDiffs) {
                expect(await fs.readFile('/app/' + diff.filePath, 'utf-8')).toBe(diff.newContent);
            }
            expect((await engine.previewRepair(options)).plans).toEqual([]);
        });

        it('generates unified diff for code files during repair preview', async () => {
            const fs = new MemoryFileSystemAdapter();
            await fs.ensureDir('/app/src');
            await fs.writeJson('/app/components.json', {
                $schema: SCHEMA_URL,
                $version: CURRENT_CONFIG_VERSION,
                style: 'brutalism',
                tailwind: { config: 'tailwind.config.js', css: '@/styles.css' },
                aliases: { components: '@/components', utils: '@/lib/utils', composables: '@/composables' },
            });
            await fs.writeFile('/app/src/styles.css', '@import "tailwindcss";\n');

            const preview = await previewRepair({
                cwd: '/app',
                fs,
                categories: ['tailwind'],
            });

            expect(preview.plans.length).toBe(1);
            expect(preview.fileDiffs.some(f => f.filePath.endsWith('styles.css'))).toBe(true);
            const cssDiff = preview.fileDiffs.find(f => f.filePath.endsWith('styles.css'))!;
            expect(cssDiff.unifiedDiff).toContain('+/* brutx-ui:start */');
            expect(cssDiff.unifiedDiff).toContain('+/* brutx-ui:end */');

            // 验证磁盘上的 styles.css 未被修改
            const rawCss = await fs.readFile('/app/src/styles.css', 'utf-8');
            expect(rawCss).not.toContain('/* brutx-ui:start */');
        });
    });

    describe('Pre-flight Collision Detection & Mutex Gates', () => {
        it('applies ordinary repairs when an older adapter lacks exclusive creation', async () => {
            const fs = new MemoryFileSystemAdapter();
            Object.defineProperty(fs, 'createFileIfMissing', { value: undefined });
            const context = await ProjectContext.loadUninitialized('/app', { fs });
            const ordinary = '/app/ordinary.ts';
            const exclusive = '/app/exclusive.ts';
            const rule: DiagnosticRule = {
                id: 'custom.mixed',
                category: 'custom',
                name: 'Mixed writes',
                async check() {
                    return createDummyCheck({ ruleId: 'custom.mixed', fixId: 'repair' });
                },
                async planFix() {
                    return {
                        status: 'planned',
                        plan: {
                            ruleId: 'custom.mixed', fixId: 'repair', description: 'Repair',
                            actions: [
                                { type: 'write-file', filePath: ordinary, content: 'ordinary content' },
                                { type: 'write-file', filePath: exclusive, content: 'registry content', createOnly: true },
                            ],
                        },
                    };
                },
            };
            const result = await new DiagnosticEngine([rule]).repair({ context });
            expect(result.applied).toMatchObject([{ ruleId: rule.id, status: 'applied' }]);
            expect(result.skipped).toMatchObject([{ ruleId: rule.id, status: 'skipped', message: expect.stringContaining('exclusive') }]);
            expect(await fs.readFile(ordinary)).toBe('ordinary content');
            expect(await fs.pathExists(exclusive)).toBe(false);
        });

        it('preserves a user file created after the repair preview', async () => {
            const fs = new MemoryFileSystemAdapter();
            const target = '/app/file.ts';
            const context = await ProjectContext.loadUninitialized('/app', { fs });
            const transaction = context.createTransaction();
            const commit = transaction.commit.bind(transaction);
            vi.spyOn(transaction, 'commit').mockImplementation(async () => {
                await commit();
                await fs.writeFile(target, 'user content');
            });
            vi.spyOn(context, 'createTransaction').mockReturnValue(transaction);
            const rule: DiagnosticRule = {
                id: 'custom.create',
                category: 'custom',
                name: 'Create missing file',
                async check() {
                    return createDummyCheck({
                        ruleId: 'custom.create', fixId: 'create', status: await fs.pathExists(target) ? 'pass' : 'error',
                    });
                },
                async planFix() {
                    return {
                        status: 'planned',
                        plan: {
                            ruleId: 'custom.create', fixId: 'create', description: 'Create',
                            actions: [{ type: 'write-file', filePath: target, content: 'registry content', createOnly: true }],
                        },
                    };
                },
            };

            const result = await new DiagnosticEngine([rule]).repair({ context });
            expect(result.preview?.fileDiffs).toMatchObject([{ filePath: 'file.ts', changeType: 'create' }]);
            expect(result.applied).toEqual([]);
            expect(result.skipped).toMatchObject([{ ruleId: rule.id, status: 'skipped' }]);
            expect(await fs.readFile(target, 'utf-8')).toBe('user content');
        });

        it('keeps committed repairs and lets a later run retry missing files after a publication fails', async () => {
            const fs = new MemoryFileSystemAdapter();
            const context = await ProjectContext.loadUninitialized('/app', { fs });
            const ordinary = '/app/ordinary.ts';
            const first = '/app/main.ts';
            const second = '/app/helper.ts';
            const failed = '/app/sub.ts';
            const publish = fs.createFileIfMissing.bind(fs);
            const replacements = vi.spyOn(fs, 'createFileIfMissing').mockImplementation(async (target, content) => {
                expect(await fs.readFile(ordinary)).toBe('ordinary content');
                if (target !== failed) return await publish(target, content);
                await fs.writeFile('/app/editor.tmp', 'user content');
                await fs.rename('/app/editor.tmp', first);
                throw new Error('injected publication failure');
            });
            const rule: DiagnosticRule = {
                id: 'custom.publish',
                category: 'custom',
                name: 'Publish missing files',
                async check() {
                    const healthy = await fs.pathExists(failed);
                    return createDummyCheck({ ruleId: 'custom.publish', fixId: 'create', status: healthy ? 'pass' : 'error' });
                },
                async planFix() {
                    return {
                        status: 'planned',
                        plan: {
                            ruleId: 'custom.publish', fixId: 'create', description: 'Publish',
                            actions: [
                                { type: 'write-file', filePath: ordinary, content: 'ordinary content' },
                                ...[first, second, failed].map(filePath => ({
                                    type: 'write-file' as const, filePath, content: 'registry content', createOnly: true,
                                })),
                            ],
                        },
                    };
                },
            };

            const engine = new DiagnosticEngine([rule]);
            const result = await engine.repair({ context });
            expect(result.applied).toMatchObject([{ status: 'applied', message: expect.stringContaining('main.ts, helper.ts') }]);
            expect(result.failed).toMatchObject([{ status: 'failed', message: expect.stringContaining('sub.ts') }]);
            expect(await fs.readFile(first)).toBe('user content');
            expect(await fs.readFile(second)).toBe('registry content');
            expect(await fs.pathExists(failed)).toBe(false);

            replacements.mockRestore();
            expect((await engine.repair({ context })).failed).toEqual([]);
            expect(await fs.readFile(first)).toBe('user content');
            expect(await fs.readFile(failed)).toBe('registry content');
        });

        it('detects and throws CliError when two rules target the same file with conflicting contents', async () => {
            const conflictingRuleA: DiagnosticRule = {
                id: 'custom.conflict-a',
                category: 'custom',
                name: 'Conflict Rule A',
                async check() {
                    return createDummyCheck({
                        ruleId: 'custom.conflict-a',
                        name: 'Conflict A',
                        fixId: 'fix-conflict',
                    });
                },
                async planFix() {
                    return {
                        status: 'planned',
                        plan: {
                            fixId: 'fix-conflict',
                            ruleId: 'custom.conflict-a',
                            description: 'Write Version A',
                            actions: [
                                {
                                    type: 'write-file',
                                    filePath: '/app/src/conflict.txt',
                                    content: 'VERSION_A',
                                },
                            ],
                        },
                    };
                },
            };

            const conflictingRuleB: DiagnosticRule = {
                id: 'custom.conflict-b',
                category: 'custom',
                name: 'Conflict Rule B',
                async check() {
                    return createDummyCheck({
                        ruleId: 'custom.conflict-b',
                        name: 'Conflict B',
                        fixId: 'fix-conflict',
                    });
                },
                async planFix() {
                    return {
                        status: 'planned',
                        plan: {
                            fixId: 'fix-conflict',
                            ruleId: 'custom.conflict-b',
                            description: 'Write Version B',
                            actions: [
                                {
                                    type: 'write-file',
                                    filePath: '/app/src/conflict.txt',
                                    content: 'VERSION_B',
                                },
                            ],
                        },
                    };
                },
            };

            const fs = new MemoryFileSystemAdapter();
            await fs.ensureDir('/app/src');

            const engine = new DiagnosticEngine([conflictingRuleA, conflictingRuleB]);

            await expect(engine.previewRepair({ cwd: '/app', fs })).rejects.toThrow(
                /Conflicting write actions detected for path/
            );
        });

        it('detects write-file and remove-path collision on the same path', async () => {
            const writeRule: DiagnosticRule = {
                id: 'custom.write',
                category: 'custom',
                name: 'Write Rule',
                async check() {
                    return createDummyCheck({ ruleId: 'custom.write', fixId: 'write' });
                },
                async planFix() {
                    return {
                        status: 'planned',
                        plan: {
                            fixId: 'write',
                            ruleId: 'custom.write',
                            description: 'Write file',
                            actions: [{ type: 'write-file', filePath: '/app/clash.txt', content: 'hello' }],
                        },
                    };
                },
            };

            const removeRule: DiagnosticRule = {
                id: 'custom.remove',
                category: 'custom',
                name: 'Remove Rule',
                async check() {
                    return createDummyCheck({ ruleId: 'custom.remove', fixId: 'remove' });
                },
                async planFix() {
                    return {
                        status: 'planned',
                        plan: {
                            fixId: 'remove',
                            ruleId: 'custom.remove',
                            description: 'Remove file',
                            actions: [{ type: 'remove-path', targetPath: '/app/clash.txt' }],
                        },
                    };
                },
            };

            const fs = new MemoryFileSystemAdapter();
            await fs.ensureDir('/app');
            const engine = new DiagnosticEngine([writeRule, removeRule]);

            await expect(engine.previewRepair({ cwd: '/app', fs })).rejects.toThrow(
                /Conflicting actions detected: path.*is targeted by both write-file and remove-path/
            );
        });

        it('allows multiple rules to target the same file if their content is identical (idempotent write)', async () => {
            const ruleA: DiagnosticRule = {
                id: 'custom.dup-a',
                category: 'custom',
                name: 'Dup Rule A',
                async check() {
                    return createDummyCheck({ ruleId: 'custom.dup-a', fixId: 'dup' });
                },
                async planFix() {
                    return {
                        status: 'planned',
                        plan: {
                            fixId: 'dup',
                            ruleId: 'custom.dup-a',
                            description: 'Write Same Content',
                            actions: [{ type: 'write-file', filePath: '/app/same.txt', content: 'IDENTICAL' }],
                        },
                    };
                },
            };

            const ruleB: DiagnosticRule = {
                id: 'custom.dup-b',
                category: 'custom',
                name: 'Dup Rule B',
                async check() {
                    return createDummyCheck({ ruleId: 'custom.dup-b', fixId: 'dup' });
                },
                async planFix() {
                    return {
                        status: 'planned',
                        plan: {
                            fixId: 'dup',
                            ruleId: 'custom.dup-b',
                            description: 'Write Same Content',
                            actions: [{ type: 'write-file', filePath: '/app/same.txt', content: 'IDENTICAL' }],
                        },
                    };
                },
            };

            const fs = new MemoryFileSystemAdapter();
            await fs.ensureDir('/app');

            const engine = new DiagnosticEngine([ruleA, ruleB]);
            const preview = await engine.previewRepair({ cwd: '/app', fs });
            expect(preview.plans).toHaveLength(2);
            expect(preview.fileDiffs).toHaveLength(1);
        });

        it('detects case-insensitive write conflict on Windows/macOS', async () => {
            const ruleA: DiagnosticRule = {
                id: 'custom.case-a',
                category: 'custom',
                name: 'Case A',
                async check() {
                    return createDummyCheck({ ruleId: 'custom.case-a', fixId: 'case' });
                },
                async planFix() {
                    return {
                        status: 'planned',
                        plan: {
                            fixId: 'case',
                            ruleId: 'custom.case-a',
                            description: 'Write Utils.txt',
                            actions: [{ type: 'write-file', filePath: '/app/Utils.txt', content: 'UPPER' }],
                        },
                    };
                },
            };

            const ruleB: DiagnosticRule = {
                id: 'custom.case-b',
                category: 'custom',
                name: 'Case B',
                async check() {
                    return createDummyCheck({ ruleId: 'custom.case-b', fixId: 'case' });
                },
                async planFix() {
                    return {
                        status: 'planned',
                        plan: {
                            fixId: 'case',
                            ruleId: 'custom.case-b',
                            description: 'Write utils.txt',
                            actions: [{ type: 'write-file', filePath: '/app/utils.txt', content: 'LOWER' }],
                        },
                    };
                },
            };

            const fs = new MemoryFileSystemAdapter();
            await fs.ensureDir('/app');
            const engine = new DiagnosticEngine([ruleA, ruleB]);

            if (process.platform === 'win32' || process.platform === 'darwin') {
                await expect(engine.previewRepair({ cwd: '/app', fs })).rejects.toThrow(
                    /Conflicting write actions detected for path/
                );
            }
        });
    });

    describe('Fresh Project Init Repair Closure', () => {
        it('writes components.json to disk even when originalConfig is null', async () => {
            const fs = new MemoryFileSystemAdapter();
            await fs.ensureDir('/app');

            const initConfigRule: DiagnosticRule = {
                id: 'config.init',
                category: 'config',
                name: 'Initialize Configuration',
                requiresConfig: false,
                async check(ctx) {
                    if (!ctx.config) {
                        return createDummyCheck({
                            ruleId: 'config.init',
                            status: 'error',
                            fixId: 'init-config',
                            message: 'Config missing',
                        });
                    }
                    return createDummyCheck({ ruleId: 'config.init', status: 'pass' });
                },
                async planFix() {
                    return {
                        status: 'planned',
                        plan: {
                            fixId: 'init-config',
                            ruleId: 'config.init',
                            description: 'Initialize components.json',
                            actions: [
                                {
                                    type: 'patch-config',
                                    patch: {
                                        $schema: SCHEMA_URL,
                                        $version: CURRENT_CONFIG_VERSION,
                                        style: 'brutalism',
                                        tailwind: { config: '', css: 'src/styles.css' },
                                        aliases: { components: '@/components', utils: '@/lib/utils', composables: '@/composables' },
                                    },
                                },
                            ],
                        },
                    };
                },
            };

            const engine = new DiagnosticEngine([initConfigRule]);
            const repairReport = await engine.repair({ cwd: '/app', fs });

            expect(repairReport.configUpdated).toBe(true);
            const writtenConfig = await fs.readJson<BrutalistConfig>('/app/components.json');
            expect(writtenConfig.$schema).toBe(SCHEMA_URL);
            expect(writtenConfig.$version).toBe(CURRENT_CONFIG_VERSION);
            expect(writtenConfig.style).toBe('brutalism');
        });
    });
});
