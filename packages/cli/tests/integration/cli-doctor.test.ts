import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import fs from 'fs-extra';
import { afterEach, describe, expect, it } from 'vitest';
import { computeRegistryIntegrity } from 'brutx-shared-vue';
import { BRUTX_CSS_END_MARKER, BRUTX_CSS_START_MARKER, CURRENT_CONFIG_VERSION, SCHEMA_URL } from '../../src/lib/constants.js';
import { projectRegistryFiles } from '../../src/lib/component-files.js';
import { DiskFileSystemAdapter } from '../../src/lib/fs/index.js';
import { hashInstalledContents } from '../../src/lib/manifest.js';
import { ProjectContext } from '../../src/lib/project-context.js';
import { CacheStorage } from '../../src/lib/storage/cache-storage.js';
import { MANIFEST_VERSION, type BrutxManifest, type RegistryItem } from '../../src/lib/types.js';
import { cliEntry, localRegistry } from './helpers.js';

const run = promisify(execFile);
const diagnosticFailureExitCode = 1;
const repairPreview = 'Dry-Run Repair Plan Preview';
const warningThreshold = ['--fail-on', 'warn'];

async function writeManifest(cwd: string, item: RegistryItem, registrySource: string) {
    await fs.writeJson(path.join(cwd, '.brutx', 'manifest.json'), {
        version: MANIFEST_VERSION,
        components: {
            [item.name]: {
                name: item.name,
                registrySource,
                integrity: item.integrity,
                installedAt: new Date().toISOString(),
                files: item.files.map(file => file.path),
                dependencies: [],
                registryDependencies: [],
            },
        },
    });
}

async function snapshotTree(root: string, relativePath = '.'): Promise<unknown> {
    const absolutePath = path.join(root, relativePath);
    const { mtimeMs } = await fs.stat(absolutePath);
    const entries = await fs.readdir(absolutePath, { withFileTypes: true });
    return {
        mtimeMs,
        entries: await Promise.all(entries.sort((a, b) => a.name.localeCompare(b.name)).map(async (entry) => {
            const relativeEntry = path.join(relativePath, entry.name);
            if (entry.isDirectory()) {
                return [entry.name, await snapshotTree(root, relativeEntry)];
            }

            const filePath = path.join(root, relativeEntry);
            return [entry.name, (await fs.stat(filePath)).mtimeMs, await fs.readFile(filePath)];
        })),
    };
}

describe('CLI doctor repair preview', { timeout: 20000 }, () => {
    let fixtureDir: string | undefined;

    afterEach(async () => {
        if (fixtureDir) {
            await fs.remove(fixtureDir);
            fixtureDir = undefined;
        }
    });

    async function createFixture() {
        fixtureDir = await fs.mkdtemp(path.join(os.tmpdir(), 'brutx-doctor-cli-'));
        const cwd = path.join(fixtureDir, 'project');
        const cacheDir = path.join(fixtureDir, 'cache');
        await fs.outputJson(path.join(cwd, 'package.json'), { private: true, dependencies: { vue: '^3.5.0' } });
        await fs.outputFile(path.join(cwd, '.brutx', 'audit.log'), '');
        await fs.ensureDir(cacheDir);
        const env = { ...process.env, BRUTX_CACHE_DIR: cacheDir, BRUTX_DRY_RUN: '', BRUTX_OFFLINE: '', NO_COLOR: '1' };

        return {
            cwd,
            cacheDir,
            async cli(args: string[], overrides?: NodeJS.ProcessEnv) {
                try {
                    return { code: 0, ...await run(process.execPath, [cliEntry, ...args], { cwd, env: { ...env, ...overrides } }) };
                } catch (error) {
                    const result = error as { code?: number | string; stdout?: string; stderr?: string };
                    if (typeof result.code !== 'number') throw error;
                    return { code: result.code, stdout: result.stdout ?? '', stderr: result.stderr ?? '' };
                }
            },
        };
    }

    const previews = [
        { before: ['--dry-run'], after: [], env: {} },
        { before: [], after: ['--dry-run'], env: {} },
        { before: [], after: [], env: { BRUTX_DRY_RUN: '1' } },
    ];

    it.each(['legacy config', 'split tokens'] as const)('previews %s through every dry-run entry before applying once', async (scenario) => {
        const { cwd, cacheDir, cli } = await createFixture();
        const configPath = path.join(cwd, 'components.json');
        const entry = 'src/index.css';
        const tokensFile = 'src/theme/project.css';
        const userCss = 'body { margin: 0; }';
        const userTokens = ':root { --project-accent: red; }';
        const markedCss = `${BRUTX_CSS_START_MARKER}\n:root { --color-brutal-bg: white; }\n${BRUTX_CSS_END_MARKER}`;
        const projectExtension = { enabled: true };
        const isLegacy = scenario === 'legacy config';
        const config = {
            ...(isLegacy ? {} : { $schema: SCHEMA_URL, $version: CURRENT_CONFIG_VERSION, style: 'brutalism' }),
            tailwind: { css: entry, ...(isLegacy ? {} : { tokensFile }) },
            projectExtension,
        };
        await fs.writeJson(configPath, config);
        await fs.outputFile(path.join(cwd, entry), `@import "tailwindcss";\n${userCss}\n${markedCss}\n`);
        await fs.outputFile(path.join(cwd, tokensFile), userTokens);

        const filter = isLegacy ? ['--category', 'config'] : ['--rule', 'tailwind.tokens'];
        const args = ['doctor', '--offline', '--fix', '--yes', ...warningThreshold, ...filter];
        const projectBefore = await snapshotTree(cwd);
        const cacheBefore = await snapshotTree(cacheDir);

        for (const { before, after, env } of previews) {
            const result = await cli([...before, ...args, ...after], env);
            expect(result.code, result.stderr || result.stdout).toBe(diagnosticFailureExitCode);
            expect(result.stdout).toContain(repairPreview);
            expect(result.stdout).toContain(isLegacy ? '[config.version]' : '[tailwind.tokens]');
            expect(await snapshotTree(cwd)).toEqual(projectBefore);
            expect(await snapshotTree(cacheDir)).toEqual(cacheBefore);
        }

        const applied = await cli(args);
        expect(applied.code, applied.stderr || applied.stdout).toBe(0);
        if (isLegacy) {
            expect(applied.stdout).toContain('Applied 3/3 fixes.');
            expect(await fs.readJson(configPath)).toEqual({
                ...config,
                $schema: SCHEMA_URL,
                $version: CURRENT_CONFIG_VERSION,
                style: 'brutalism',
            });
        } else {
            expect(applied.stdout).toContain('Applied 1/1 fixes.');
            const mainCss = await fs.readFile(path.join(cwd, entry), 'utf8');
            expect(mainCss).toContain('@import "./theme/project.css";');
            expect(mainCss).toContain(userCss);
            expect(mainCss).not.toContain(BRUTX_CSS_START_MARKER);
            const tokens = await fs.readFile(path.join(cwd, tokensFile), 'utf8');
            expect(tokens).toContain(userTokens);
            expect(tokens).toContain(BRUTX_CSS_START_MARKER);
        }

        const projectAfter = await snapshotTree(cwd);
        const repeated = await cli(args);
        expect(repeated.code, repeated.stderr || repeated.stdout).toBe(0);
        expect(repeated.stdout).toContain('Applied 0/0 fixes.');
        expect(await snapshotTree(cwd)).toEqual(projectAfter);
        expect(await snapshotTree(cacheDir)).toEqual(cacheBefore);
    });

    it('reuses existing CSS imports resolved through an explicit tsconfig alias', async () => {
        const { cwd, cli } = await createFixture();
        const mainCss = 'src/index.css';
        const tokensCss = 'src/theme/tokens.css';
        const tokensAlias = '@styles/tokens.css';
        const importLine = `@import "${tokensAlias}";`;
        const cleanMain = `${importLine}\nbody { margin: 0; }\n`;
        const markedCss = `${BRUTX_CSS_START_MARKER}\n:root { --color-brutal-bg: white; }\n${BRUTX_CSS_END_MARKER}`;
        await fs.writeJson(path.join(cwd, 'tsconfig.json'), {
            compilerOptions: { paths: { '@styles/*': ['./src/theme/*'] } },
        });
        await fs.writeFile(path.join(cwd, 'vite.config.mjs'), `
            import { fileURLToPath } from 'node:url';
            export default { resolve: { alias: { '@styles': fileURLToPath(new URL('./src/theme', import.meta.url)) } } };
        `);
        await fs.writeJson(path.join(cwd, 'components.json'), { tailwind: { css: mainCss, tokensFile: tokensAlias } });
        await fs.outputFile(path.join(cwd, mainCss), cleanMain);
        await fs.outputFile(path.join(cwd, tokensCss), markedCss);
        const args = ['doctor', '--rule', 'tailwind.tokens', '--offline', '--fix', '--yes', ...warningThreshold];
        const healthy = await cli(args);
        expect(healthy.code, healthy.stderr || healthy.stdout).toBe(0);
        expect(healthy.stdout).toContain('Applied 0/0 fixes.');
        expect(await fs.readFile(path.join(cwd, mainCss), 'utf8')).toBe(cleanMain);

        await fs.writeFile(path.join(cwd, mainCss), `${cleanMain}${markedCss}\n`);
        await fs.remove(path.join(cwd, tokensCss));
        const projectBefore = await snapshotTree(cwd);
        const preview = await cli([...args, '--dry-run']);
        expect(preview.code, preview.stderr || preview.stdout).toBe(diagnosticFailureExitCode);
        expect(preview.stdout).toContain(repairPreview);
        expect(preview.stdout).toContain('[tailwind.tokens]');
        expect(await snapshotTree(cwd)).toEqual(projectBefore);

        const fixed = await cli(args);
        expect(fixed.code, fixed.stderr || fixed.stdout).toBe(0);
        expect(fixed.stdout).toContain('Applied 1/1 fixes.');
        expect(await fs.readFile(path.join(cwd, mainCss), 'utf8')).toBe(cleanMain.trimEnd());
        expect(await fs.readFile(path.join(cwd, tokensCss), 'utf8')).toContain(BRUTX_CSS_START_MARKER);
        const repeated = await cli(args);
        expect(repeated.code, repeated.stderr || repeated.stdout).toBe(0);
        expect(repeated.stdout).toContain('Applied 0/0 fixes.');
    });

    it('previews the SBOM destination and writes it only on an actual invocation', async () => {
        const { cwd, cacheDir, cli } = await createFixture();
        const item = await fs.readJson(path.join(localRegistry, 'button.json')) as RegistryItem;
        await writeManifest(cwd, item, localRegistry);
        const target = path.join('reports', 'side-effect.json');
        const absoluteTarget = path.join(await fs.realpath(cwd), target);
        const args = ['doctor', '--sbom', '--sbom-output', target];
        const projectBefore = await snapshotTree(cwd);
        const cacheBefore = await snapshotTree(cacheDir);

        for (const { before, after, env } of previews) {
            const preview = await cli([...before, ...args, ...after], env);
            expect(preview.code, preview.stderr || preview.stdout).toBe(0);
            expect(preview.stdout).toContain(`[Dry Run] Would write SBOM: ${absoluteTarget}`);
            expect(preview.stdout).toContain('CycloneDX');
            expect(await snapshotTree(cwd)).toEqual(projectBefore);
            expect(await snapshotTree(cacheDir)).toEqual(cacheBefore);
        }

        const applied = await cli(args);
        expect(applied.code, applied.stderr || applied.stdout).toBe(0);
        expect(await fs.readJson(path.join(cwd, target))).toMatchObject({
            bomFormat: 'CycloneDX',
            components: expect.arrayContaining([expect.objectContaining({ name: item.name })]),
        });
    });

    it.each(['add', 'merge', 'overwrite'])('restores changed and missing paths from the applied %s', async operation => {
        const { cwd, cli } = await createFixture();
        const registry = path.join(fixtureDir!, 'registry');
        const name = 'snapshot-probe';
        const registryPath = path.join(registry, `${name}.json`);
        const component = 'components/ui/snapshot-probe';
        const componentDir = path.join(cwd, 'src/kit/ui', name);
        const main = path.join(componentDir, 'Main.vue');
        const sub = path.join(componentDir, 'Sub.vue');
        const manifestPath = path.join(cwd, '.brutx', 'manifest.json');
        const mainUpstream = '<template>upstream main</template>\n';
        const custom = '<template>accepted customization</template>\n';
        const drift = '<template>second local edit</template>\n';
        const subOriginal = '<template>original sub</template>\n';
        const subUpdate = '<template>updated sub</template>\n';
        const subNewest = '<template>uninstalled sub</template>\n';
        const putRegistry = async (mainContent: string, subContent: string) => {
            const files = [
                { path: `${component}/Main.vue`, type: 'registry:ui' as const, content: mainContent },
                { path: `${component}/Sub.vue`, type: 'registry:ui' as const, content: subContent },
            ];
            await fs.outputJson(registryPath, {
                name, type: 'registry:ui', title: name, description: name, files,
                registryDependencies: [], dependencies: [], tailwind: {}, cssVars: {}, integrity: computeRegistryIntegrity(files),
            });
        };
        await fs.writeJson(path.join(cwd, 'components.json'), {
            tailwind: { css: 'src/index.css' }, aliases: { components: '@/kit', utils: '@/lib/utils' }, registries: [registry],
        });
        await fs.writeJson(path.join(cwd, 'tsconfig.json'), { compilerOptions: { paths: { '@/*': ['./src/*'] } } });
        await putRegistry(mainUpstream, subOriginal);
        const add = ['add', name, '--yes', '--no-cache'];
        expect((await cli(add)).code).toBe(0);

        if (operation !== 'add') {
            await fs.writeFile(main, custom);
            await putRegistry(mainUpstream, subUpdate);
            const applied = await cli(operation === 'merge' ? ['update', name, '--yes', '--no-cache'] : [...add, '--overwrite']);
            expect(applied.code, applied.stderr || applied.stdout).toBe(0);
        }
        const expected = operation === 'merge' ? custom : mainUpstream;
        const manifest = await fs.readJson(manifestPath) as BrutxManifest;
        const installed = manifest.components[name];
        const mainRelative = `src/kit/ui/${name}/Main.vue`;
        const subRelative = `src/kit/ui/${name}/Sub.vue`;
        expect(installed.installedFiles).toEqual({
            [mainRelative]: operation === 'merge' ? 'snapshot' : 'baseline',
            [subRelative]: 'baseline',
        });
        expect(await fs.readFile(path.join(cwd, installed.baselines![mainRelative]), 'utf-8')).toBe(mainUpstream);
        expect(await fs.readFile(main, 'utf-8')).toBe(expected);
        expect(await fs.pathExists(path.join(cwd, '.brutx/installed', mainRelative))).toBe(operation === 'merge');

        await putRegistry('<template>uninstalled main</template>\n', subNewest);
        await fs.writeFile(main, drift);
        await fs.remove(sub);
        const restoreMissing = await cli(['doctor', '--rule', 'integrity.manifest-files', '--fix', '--yes', '--offline']);
        expect(restoreMissing.code, restoreMissing.stderr || restoreMissing.stdout).toBe(0);
        expect(await fs.readFile(main, 'utf-8')).toBe(drift);
        expect(await fs.readFile(sub, 'utf-8')).toBe(operation === 'add' ? subOriginal : subUpdate);

        const args = ['doctor', '--rule', 'integrity.hash-drift', '--fix', '--yes', '--offline', ...warningThreshold];
        const before = await snapshotTree(cwd);
        const preview = await cli([...args, '--dry-run']);
        expect(preview.code).toBe(diagnosticFailureExitCode);
        expect(preview.stdout).toContain(`+${expected.trimEnd()}`);
        expect(preview.stdout).not.toContain(subRelative);
        expect(await snapshotTree(cwd)).toEqual(before);
        const repaired = await cli(args);
        expect(repaired.code, repaired.stderr || repaired.stdout).toBe(0);
        expect(await fs.readFile(main, 'utf-8')).toBe(expected);
        expect(await fs.readJson(manifestPath)).toEqual(manifest);
        expect((await cli(args)).stdout).toContain('Applied 0/0 fixes.');

        if (operation === 'merge') {
            await fs.remove(main);
            const restoreMerged = await cli(['doctor', '--rule', 'integrity.manifest-files', '--fix', '--yes', '--offline']);
            expect(restoreMerged.code, restoreMerged.stderr || restoreMerged.stdout).toBe(0);
            expect(await fs.readFile(main, 'utf-8')).toBe(custom);
        }
    });

    it.each(['local deletion', 'legacy installation', 'legacy installation with unknown contents'])(
        'preserves previously installed files across registry changes after a %s',
        async scenario => {
            const { cwd, cli } = await createFixture();
            const registry = path.join(fixtureDir!, 'registry');
            const name = 'retained-probe';
            const mainRelative = `src/components/ui/${name}/Main.vue`;
            const subRelative = `src/components/ui/${name}/Sub.vue`;
            const main = path.join(cwd, mainRelative);
            const sub = path.join(cwd, subRelative);
            const manifestPath = path.join(cwd, '.brutx', 'manifest.json');
            const original = '<template>first installed main</template>\n';
            const upstream = '<template>new upstream main</template>\n';
            const newSub = '<template>new upstream sub</template>\n';
            const putRegistry = async (mainContent: string, subContent?: string) => {
                const registryFile = (file: string, content: string) => ({
                    path: `components/ui/${name}/${file}`, type: 'registry:ui' as const, content,
                });
                const files = [registryFile('Main.vue', mainContent)];
                if (subContent) files.push(registryFile('Sub.vue', subContent));
                await fs.outputJson(path.join(registry, `${name}.json`), {
                    name, type: 'registry:ui', title: name, description: name, files,
                    dependencies: [], registryDependencies: [], tailwind: {}, cssVars: {}, integrity: computeRegistryIntegrity(files),
                });
            };
            await fs.writeJson(path.join(cwd, 'components.json'), { tailwind: { css: 'src/index.css' }, registries: [registry] });
            await fs.writeJson(path.join(cwd, 'tsconfig.json'), { compilerOptions: { paths: { '@/*': ['./src/*'] } } });
            await putRegistry(original);
            const add = ['add', name, '--yes', '--no-cache'];
            const doctor = ['doctor', '--rule', 'integrity.manifest-files', '--fix', '--yes', '--offline'];
            expect((await cli(add)).code).toBe(0);
            const legacy = scenario !== 'local deletion';
            const unknown = scenario === 'legacy installation with unknown contents';
            if (legacy) {
                const manifest = await fs.readJson(manifestPath) as BrutxManifest;
                const entry = manifest.components[name];
                delete entry.installedFiles;
                if (unknown) entry.installedContentHash = hashInstalledContents(['<template>prior customization</template>']);
                await fs.writeJson(manifestPath, manifest);
                if (!unknown) {
                    await fs.remove(main);
                    const restoreBefore = await cli(doctor);
                    expect(restoreBefore.code, restoreBefore.stderr || restoreBefore.stdout).toBe(0);
                    expect(await fs.readFile(main, 'utf-8')).toBe(original);
                }
            } else {
                await fs.remove(main);
            }

            await putRegistry(upstream, newSub);
            const update = await cli(legacy ? add : ['update', name, '--ours', '--yes', '--no-cache']);
            expect(update.code, update.stderr || update.stdout).toBe(0);
            expect(await fs.readFile(sub, 'utf-8')).toBe(newSub);
            const installed = (await fs.readJson(manifestPath) as BrutxManifest).components[name];
            expect(await fs.readFile(path.join(cwd, installed.baselines![mainRelative]), 'utf-8')).toBe(legacy ? original : upstream);
            if (legacy) {
                expect(await fs.readFile(main, 'utf-8')).toBe(original);
                await fs.remove(main);
            } else {
                expect(await fs.pathExists(main)).toBe(false);
            }
            const restore = await cli(doctor);
            if (unknown) {
                expect(restore.code).toBe(diagnosticFailureExitCode);
                expect(`${restore.stdout}\n${restore.stderr}`).toContain(`Could not recover installed contents for ${mainRelative}`);
                expect(await fs.pathExists(main)).toBe(false);
            } else {
                expect(restore.code, restore.stderr || restore.stdout).toBe(0);
                expect(await fs.readFile(main, 'utf-8')).toBe(original);
                expect((await cli(doctor)).stdout).toContain('Applied 0/0 fixes.');
            }
        },
    );

    const baselineSources = ['installed baseline', 'registry projection', 'recorded file sources', 'unavailable installed version', 'unresolved alias'];
    it.each(baselineSources)('repairs only missing paths when resolving the %s', async (source) => {
        const { cwd, cacheDir, cli } = await createFixture();
        const name = 'repair-probe';
        const registry = path.join(fixtureDir!, 'registry');
        const config = {
            tailwind: { css: 'src/index.css' },
            aliases: { components: '@/kit', utils: '@/lib/utils', composables: '@/composables' },
            registries: [registry],
        };
        const files = [
            ['Main.vue', '<template>registry main</template>'],
            ['Sub.vue', `<script setup>import Main from '@/components/ui/${name}/Main.vue'</script>\n<template><Main /></template>`],
            ['desktop/index.ts', 'export const render = "desktop"'],
            ['mobile/index.ts', 'export const render = "mobile"'],
        ].map(([file, content]) => ({ path: `components/ui/${name}/${file}`, type: 'registry:ui' as const, content }));
        await fs.writeJson(path.join(cwd, 'components.json'), config);
        await fs.writeJson(path.join(cwd, 'tsconfig.json'), { compilerOptions: { paths: { '@/*': ['./src/*'] } } });
        const registryPath = path.join(registry, `${name}.json`);
        const item = {
            name, type: 'registry:ui', title: name, description: name, files,
            registryDependencies: [], dependencies: [], tailwind: {}, cssVars: {}, integrity: computeRegistryIntegrity(files),
        };
        await fs.outputJson(registryPath, item);
        const added = await cli(['add', name, '--yes', '--registry', registry, '--no-cache']);
        expect(added.code, added.stderr || added.stdout).toBe(0);

        const relativeDir = `src/kit/ui/${name}`;
        const installed = (file: string) => path.join(cwd, relativeDir, file);
        const userMain = source === 'registry projection' ? files[0].content : '<template>customized main</template>';
        const userDesktop = source === 'registry projection' ? files[2].content : 'export const render = "customized desktop"';
        await fs.writeFile(installed('Main.vue'), userMain);
        await fs.writeFile(installed('desktop/index.ts'), userDesktop);
        await fs.remove(installed('Sub.vue'));
        await fs.remove(installed('mobile/index.ts'));
        if (source !== 'installed baseline') {
            await fs.remove(path.join(cwd, '.brutx', 'baselines'));
        }
        if (source === 'registry projection' || source === 'unresolved alias') {
            const manifestPath = path.join(cwd, '.brutx', 'manifest.json');
            const manifest = await fs.readJson(manifestPath) as BrutxManifest;
            delete manifest.components[name].baselineProjections;
            await fs.writeJson(manifestPath, manifest);
        }
        if (source === 'registry projection') {
            await fs.writeJson(path.join(cwd, 'components.json'), { ...config, aliases: { ...config.aliases, components: '@/new-kit' } });
        }
        if (source === 'unresolved alias') {
            await fs.writeJson(path.join(cwd, 'components.json'), { ...config, aliases: { ...config.aliases, components: '#ui/components' } });
            await fs.writeJson(path.join(cwd, 'tsconfig.json'), { compilerOptions: { paths: { '#ui/*': ['./src/new-kit/*'] } } });
        }
        if (source === 'recorded file sources' || source === 'unavailable installed version') {
            const revised = files.map(file => ({ ...file, content: `${file.content}\n/* new version */` }));
            await fs.writeJson(registryPath, { ...item, files: revised, integrity: computeRegistryIntegrity(revised) });
            if (source === 'recorded file sources') {
                const historicalRegistry = path.join(fixtureDir!, 'historical-registry');
                await fs.outputJson(path.join(historicalRegistry, `${name}.json`), item);
                const manifestPath = path.join(cwd, '.brutx', 'manifest.json');
                const manifest = await fs.readJson(manifestPath) as BrutxManifest;
                manifest.components[name].baselineSources = Object.fromEntries(['Sub.vue', 'mobile/index.ts'].map(file => [
                    `${relativeDir}/${file}`.replace(/\//g, '\\'),
                    { registrySource: historicalRegistry, integrity: item.integrity },
                ]));
                await fs.writeJson(manifestPath, manifest);
            }
        }

        const args = ['doctor', '--rule', 'integrity.manifest-files', '--fix', '--yes', '--offline'];
        const projectBefore = await snapshotTree(cwd);
        const cacheBefore = await snapshotTree(cacheDir);
        const preview = await cli([...args, '--dry-run']);
        expect(preview.code, preview.stderr || preview.stdout).toBe(diagnosticFailureExitCode);
        expect(preview.stdout).toContain(`${relativeDir}/Sub.vue`);
        expect(preview.stdout).toContain(`${relativeDir}/mobile/index.ts`);
        expect(preview.stdout).not.toContain(`${relativeDir}/Main.vue`);
        expect(preview.stdout).not.toContain(`${relativeDir}/desktop/index.ts`);
        expect(await snapshotTree(cwd)).toEqual(projectBefore);
        expect(await snapshotTree(cacheDir)).toEqual(cacheBefore);

        const repaired = await cli(args);
        if (source === 'unresolved alias') {
            expect(repaired.code, repaired.stderr || repaired.stdout).toBe(diagnosticFailureExitCode);
            expect(`${repaired.stdout}\n${repaired.stderr}`).toContain('Could not determine the installed components alias');
            expect(await fs.pathExists(installed('Sub.vue'))).toBe(false);
            expect(await fs.readFile(installed('mobile/index.ts'), 'utf8')).toBe(files[3].content);
            expect(await fs.readFile(installed('Main.vue'), 'utf8')).toBe(userMain);
            return;
        }
        if (source === 'unavailable installed version') {
            expect(repaired.code, repaired.stderr || repaired.stdout).toBe(diagnosticFailureExitCode);
            expect(`${repaired.stdout}\n${repaired.stderr}`).toContain('Could not recover installed contents');
            expect(await fs.readFile(installed('Main.vue'), 'utf8')).toBe(userMain);
            expect(await fs.readFile(installed('desktop/index.ts'), 'utf8')).toBe(userDesktop);
            expect(await fs.pathExists(installed('Sub.vue'))).toBe(false);
            expect(await fs.pathExists(installed('mobile/index.ts'))).toBe(false);
            return;
        }
        expect(repaired.code, repaired.stderr || repaired.stdout).toBe(0);
        expect(await fs.readFile(installed('Main.vue'), 'utf8')).toBe(userMain);
        expect(await fs.readFile(installed('desktop/index.ts'), 'utf8')).toBe(userDesktop);
        expect(await fs.readFile(installed('Sub.vue'), 'utf8')).toBe(files[1].content.replace('@/components/', '@/kit/'));
        expect(await fs.readFile(installed('mobile/index.ts'), 'utf8')).toBe(files[3].content);
        if (source === 'registry projection') {
            expect(await fs.pathExists(path.join(cwd, 'src/new-kit/ui', name))).toBe(false);
            const driftCheck = await cli(['doctor', '--rule', 'integrity.hash-drift', '--offline', '--fail-on', 'warn']);
            expect(driftCheck.code, driftCheck.stderr || driftCheck.stdout).toBe(0);
            await fs.writeJson(path.join(cwd, 'components.json'), config);
        }
        if (source === 'recorded file sources') {
            await fs.writeJson(registryPath, item);
        }

        const drift = await cli(['doctor', '--rule', 'integrity.hash-drift', '--fix', '--yes', '--offline']);
        expect(drift.code, drift.stderr || drift.stdout).toBe(0);
        expect(await fs.readFile(installed('Main.vue'), 'utf8')).toBe(files[0].content);
        expect(await fs.readFile(installed('desktop/index.ts'), 'utf8')).toBe(files[2].content);
    });

    it.each(['utils alias', 'shared base', 'legacy manifest'])('recovers saved import projections after changing the %s', async (scenario) => {
        const { cwd, cli } = await createFixture();
        const registry = path.join(fixtureDir!, 'registry');
        const name = 'projection-probe';
        const relocated = scenario === 'shared base';
        const legacy = scenario === 'legacy manifest';
        const config = {
            tailwind: { css: 'src/index.css' },
            aliases: {
                components: '@/kit', utils: '@/lib/utils', composables: '#app/old-hooks',
                locales: 'virtual:translations', directives: '#app/old-directives',
            },
            ...(relocated ? { sharedBase: '#app/foundation' } : {}),
            registries: [registry],
        };
        const imports = ['@/lib/utils', '@/lib/helper', '@/composables/useDemo', '@/types/demo', '@/locales/demo', '@/directives/demo'];
        const componentPath = `components/ui/${name}/Projected.vue`;
        const plainPath = `components/ui/${name}/Plain.vue`;
        const helperPath = 'lib/projected-helper.ts';
        const files = [
            {
                path: componentPath,
                type: 'registry:ui',
                content: `<script setup lang="ts">\n${imports.map(specifier => `import '${specifier}'`).join('\n')}\n</script>\n<template><div /></template>`,
            },
            { path: plainPath, type: 'registry:ui', content: '<template>plain</template>' },
            { path: helperPath, type: 'registry:lib', content: 'export const helper = true;' },
        ] satisfies RegistryItem['files'];
        await fs.writeJson(path.join(cwd, 'components.json'), config);
        await fs.writeJson(path.join(cwd, 'tsconfig.json'), { compilerOptions: { paths: { '@/*': ['./src/*'], '#app/*': ['./src/*'] } } });
        await fs.outputJson(path.join(registry, `${name}.json`), {
            name, type: 'registry:ui', title: name, description: name, files,
            registryDependencies: [], dependencies: [], tailwind: {}, cssVars: {}, integrity: computeRegistryIntegrity(files),
        });
        const added = await cli(['add', name, '--yes', '--registry', registry, '--no-cache']);
        expect(added.code, added.stderr || added.stdout).toBe(0);

        const manifestPath = path.join(cwd, '.brutx', 'manifest.json');
        const manifest = await fs.readJson(manifestPath) as BrutxManifest;
        const projections = manifest.components[name].baselineProjections!;
        const installed = (registryPath: string) => path.join(cwd, Object.keys(projections).find(file => projections[file].registryPath === registryPath)!);
        const component = installed(componentPath);
        const plain = installed(plainPath);
        const helper = installed(helperPath);
        const originalComponent = await fs.readFile(component, 'utf-8');
        expect(originalComponent).toContain('virtual:translations/demo');
        expect(originalComponent).toContain(relocated ? '#app/foundation/hooks/useDemo' : '#app/old-hooks/useDemo');
        expect(originalComponent).toContain(relocated ? '#app/foundation/lib/helper' : '@/lib/helper');
        if (legacy) {
            delete manifest.components[name].baselineProjections;
            await fs.writeJson(manifestPath, manifest);
        }
        await fs.remove(path.join(cwd, '.brutx', 'baselines'));
        await fs.remove(component);
        await fs.remove(plain);
        if (relocated) await fs.remove(helper);
        await fs.writeJson(path.join(cwd, 'components.json'), {
            ...config,
            ...(relocated ? {
                sharedBase: '#app/new-foundation',
                aliases: { ...config.aliases, composables: '#app/new-hooks', locales: 'virtual:new-translations', directives: '#app/new-directives' },
            } : { aliases: { ...config.aliases, utils: '@/new-lib/utils' } }),
        });

        const repaired = await cli(['doctor', '--rule', 'integrity.manifest-files', '--fix', '--yes', '--offline']);
        expect(await fs.readFile(plain, 'utf-8')).toBe(files[1].content);
        if (legacy) {
            expect(repaired.code).toBe(diagnosticFailureExitCode);
            expect(`${repaired.stdout}\n${repaired.stderr}`).toContain('Could not determine the installed alias for "@/lib/utils"');
            expect(await fs.pathExists(component)).toBe(false);
            return;
        }
        expect(repaired.code, repaired.stderr || repaired.stdout).toBe(0);
        expect(await fs.readFile(component, 'utf-8')).toBe(originalComponent);
        expect(await fs.readFile(helper, 'utf-8')).toBe(files[2].content);
        const drift = await cli(['doctor', '--rule', 'integrity.hash-drift', '--fail-on', 'warn', '--offline']);
        expect(drift.code, drift.stderr || drift.stdout).toBe(0);
    });

    it.each([true, false])('preserves edited V1 files and requires proof for missing paths (hash recorded: %s)', async recorded => {
        const { cwd, cli } = await createFixture();
        const registry = path.join(fixtureDir!, 'registry');
        const name = 'legacy-repair';
        const componentPath = `src/components/ui/${name}`;
        const mainPath = `${componentPath}/Main.vue`;
        const repairedPath = `${componentPath}/Sub.vue`;
        const content = '<template>registry sub</template>';
        const userContent = '<template>user main</template>';
        const files = ['Main.vue', 'Sub.vue'].map(file => ({
            path: `components/ui/${name}/${file}`, type: 'registry:ui' as const, content,
        }));
        const item = {
            name, type: 'registry:ui' as const, title: name, description: name, files,
            registryDependencies: [], dependencies: [], tailwind: {}, cssVars: {}, integrity: computeRegistryIntegrity(files),
        };
        await fs.outputJson(path.join(registry, `${name}.json`), item);
        await fs.writeJson(path.join(cwd, 'components.json'), { tailwind: { css: 'src/index.css' }, registries: [registry] });
        await fs.writeJson(path.join(cwd, 'tsconfig.json'), { compilerOptions: { paths: { '@/*': ['./src/*'] } } });
        await writeManifest(cwd, item, registry);
        const manifestPath = path.join(cwd, '.brutx', 'manifest.json');
        const manifest = await fs.readJson(manifestPath) as BrutxManifest;
        manifest.components[name].files = [mainPath.replace(/\//g, '\\'), repairedPath];
        if (recorded) manifest.components[name].installedContentHash = hashInstalledContents([content, content]);
        await fs.writeJson(manifestPath, manifest);
        await fs.outputFile(path.join(cwd, mainPath), userContent);

        const result = await cli(['doctor', '--rule', 'integrity.manifest-files', '--fix', '--yes', '--offline']);
        expect(await fs.readFile(path.join(cwd, mainPath), 'utf-8')).toBe(userContent);
        expect(await fs.pathExists(path.join(cwd, repairedPath))).toBe(recorded);
        if (recorded) {
            expect(await fs.readFile(path.join(cwd, repairedPath), 'utf-8')).toBe(content);
            const latestFiles = files.map(file => ({ ...file, content: '<template>new registry content</template>' }));
            await fs.outputJson(path.join(registry, `${name}.json`), {
                ...item, files: latestFiles, integrity: computeRegistryIntegrity(latestFiles),
            });
            const drift = await cli(['doctor', '--rule', 'integrity.hash-drift', '--fix', '--yes', '--offline', ...warningThreshold]);
            expect(drift.code).toBe(diagnosticFailureExitCode);
            expect(`${drift.stdout}\n${drift.stderr}`).toContain(`Could not recover installed contents for ${mainPath}`);
            expect(await fs.readFile(path.join(cwd, mainPath), 'utf-8')).toBe(userContent);
            expect(await fs.readFile(path.join(cwd, repairedPath), 'utf-8')).toBe(content);
        } else {
            expect(result.code).toBe(diagnosticFailureExitCode);
            expect(`${result.stdout}\n${result.stderr}`).toContain(`Could not recover installed contents for ${repairedPath}`);
        }
    });

    it('reads a warm offline cache and revalidates it online without touching cache or project files', async () => {
        const { cwd, cacheDir, cli } = await createFixture();
        const item = await fs.readJson(path.join(localRegistry, 'button.json')) as RegistryItem;
        const etag = '"button-revision"';
        const conditionalRequests: Array<string | undefined> = [];
        const server = createServer((request, response) => {
            if (request.url === `/${item.name}.json`) {
                conditionalRequests.push(request.headers['if-none-match']);
                response.writeHead(304).end();
            } else {
                response.writeHead(404).end();
            }
        });
        await new Promise<void>((resolve, reject) => {
            server.once('error', reject);
            server.listen(0, '127.0.0.1', resolve);
        });
        try {
            const address = server.address();
            if (!address || typeof address === 'string') throw new Error('HTTP registry fixture has no port');
            const source = `http://127.0.0.1:${address.port}`;
            await fs.writeJson(path.join(cwd, 'components.json'), { registries: [source] });
            await writeManifest(cwd, item, source);
            const manifestPath = path.join(cwd, '.brutx', 'manifest.json');
            const manifest = await fs.readJson(manifestPath) as BrutxManifest;
            const projectedFiles = await projectRegistryFiles(await ProjectContext.load(cwd), item.files);
            manifest.components[item.name].files = projectedFiles.map(file => file.relativePath);
            manifest.components[item.name].installedFiles = Object.fromEntries(projectedFiles.map(file => [file.relativePath, 'baseline']));
            manifest.components[item.name].baselineProjections = Object.fromEntries(projectedFiles.map(file => [
                file.relativePath, { registryPath: file.registryPath, imports: file.imports },
            ]));
            await fs.writeJson(manifestPath, manifest);
            const cache = new CacheStorage({ fs: new DiskFileSystemAdapter(), cacheDir });
            await cache.set(item.name, source, item, { etag });
            const [cacheEntry] = await fs.readdir(cacheDir);
            const cachePath = path.join(cacheDir, cacheEntry);
            await fs.writeJson(cachePath, { ...await fs.readJson(cachePath), timestamp: 0 });
            const projectBefore = await snapshotTree(cwd);
            const cacheBefore = await snapshotTree(cacheDir);
            const args = ['doctor', '--rule', 'integrity.manifest-files', '--fix', '--yes', ...warningThreshold];

            const offline = await cli(['--dry-run', ...args, '--offline']);
            expect(offline.code, offline.stderr || offline.stdout).toBe(diagnosticFailureExitCode);
            expect(offline.stdout).toContain('[OFFLINE CACHE HIT]');
            expect(offline.stdout).toContain('[integrity.manifest-files] Restore installed files for button.');
            expect(conditionalRequests).toEqual([]);
            expect(await snapshotTree(cwd)).toEqual(projectBefore);
            expect(await snapshotTree(cacheDir)).toEqual(cacheBefore);

            const reportPath = path.join('reports', 'doctor.json');
            const online = await cli([...args, '--dry-run', '--reporter', 'json', '--output-file', reportPath]);
            expect(online.code, online.stderr || online.stdout).toBe(diagnosticFailureExitCode);
            expect(online.stdout).toContain('[integrity.manifest-files] Restore installed files for button.');
            expect(conditionalRequests).toEqual([etag]);
            expect(await snapshotTree(cwd)).toEqual(projectBefore);
            expect(await snapshotTree(cacheDir)).toEqual(cacheBefore);
        } finally {
            await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
        }
    });
});
