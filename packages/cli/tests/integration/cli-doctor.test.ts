import { createServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { describe, expect, it, type TestContext } from 'vitest';
import { computeRegistryIntegrity } from 'brutx-shared-vue';
import { BRUTX_CSS_END_MARKER, BRUTX_CSS_START_MARKER, CURRENT_CONFIG_VERSION, SCHEMA_URL } from '../../src/lib/constants.js';
import { projectRegistryFiles } from '../../src/lib/component-files.js';
import { DiskFileSystemAdapter } from '../../src/lib/fs/index.js';
import { getBaselineRelativePath } from '../../src/lib/manifest.js';
import { ProjectContext } from '../../src/lib/project-context.js';
import { CacheStorage } from '../../src/lib/storage/cache-storage.js';
import { MANIFEST_VERSION, type BrutxManifest, type RegistryItem } from '../../src/lib/types.js';
import { localRegistry, removeTestProject, runCli } from './helpers.js';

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
    async function createFixture(test: TestContext) {
        const fixtureDir = await fs.mkdtemp(path.join(os.tmpdir(), 'brutx-doctor-cli-'));
        const cwd = path.join(fixtureDir, 'project');
        const cacheDir = path.join(fixtureDir, 'cache');
        const project = {
            root: cwd,
            cleanupRoot: fixtureDir,
            fakeBin: path.join(fixtureDir, '.fake-bin'),
            installLog: path.join(fixtureDir, 'install-log.jsonl'),
        };
        test.onTestFinished(() => removeTestProject(project));
        await fs.outputJson(path.join(cwd, 'package.json'), { private: true, dependencies: { vue: '^3.5.0' } });
        await fs.outputFile(path.join(cwd, '.brutx', 'audit.log'), '');
        await fs.ensureDir(cacheDir);
        await fs.outputFile(path.join(cwd, repairProjectConfig.tailwind.css), '@import "tailwindcss";\n');
        await fs.writeJson(path.join(cwd, 'components.json'), reporterProjectConfig);
        const env = { BRUTX_CACHE_DIR: cacheDir, BRUTX_DRY_RUN: '', BRUTX_OFFLINE: '' };

        return {
            cwd,
            cacheDir,
            fixtureDir,
            cli: (args: string[], overrides?: NodeJS.ProcessEnv) => runCli(project, args, { env: { ...env, ...overrides } }),
        };
    }

    const repairProjectConfig = {
        $schema: SCHEMA_URL,
        $version: CURRENT_CONFIG_VERSION,
        style: 'brutalism',
        tailwind: { config: '', css: 'src/index.css' },
        aliases: { components: '@/components', utils: '@/lib/utils', composables: '@/composables' },
    };

    const reporterProjectConfig = { ...repairProjectConfig, rules: { 'tailwind.tokens': 'warn' } };

    const previews = [
        { before: ['--dry-run'], after: [], env: {} },
        { before: [], after: ['--dry-run'], env: {} },
        { before: [], after: [], env: { BRUTX_DRY_RUN: '1' } },
    ];

    const machineReporters = [
        { name: 'JSON alias', options: ['--json'], format: 'json' },
        { name: 'JSON reporter', options: ['--reporter', 'json'], format: 'json' },
        { name: 'SARIF', options: ['--reporter', 'sarif'], format: 'sarif' },
        { name: 'JUnit', options: ['--reporter', 'junit'], format: 'junit' },
    ];

    it.for(machineReporters)('emits one $name report during repair preview and execution', { timeout: 45000 }, async ({ options, format }, test) => {
        const { cwd, cacheDir, cli } = await createFixture(test);
        const reportPath = path.join('reports', `doctor.${format}`);
        const args = ['doctor', '--offline', '--rule', 'tailwind.tokens', ...warningThreshold, ...options];
        const fixArgs = [...args, '--fix', '--yes', '--output-file', reportPath];
        const projectBefore = await snapshotTree(cwd);
        const cacheBefore = await snapshotTree(cacheDir);

        const diagnosis = await cli(args);
        expect(diagnosis.code).toBe(diagnosticFailureExitCode);
        if (format === 'json') {
            expect(JSON.parse(diagnosis.stdout)).toEqual([expect.objectContaining({ ruleId: 'tailwind.tokens', status: 'warn' })]);
        } else if (format === 'sarif') {
            expect(JSON.parse(diagnosis.stdout).runs[0].results).toEqual([expect.objectContaining({ ruleId: 'tailwind.tokens', level: 'warning' })]);
        } else {
            expect(diagnosis.stdout.match(/<\?xml/g)).toHaveLength(1);
            expect(diagnosis.stdout).toMatch(/^<\?xml[^>]*>\n<testsuites [\s\S]*warnings="1"[\s\S]*<\/testsuites>\s*$/);
        }

        for (const { before, after, env } of previews) {
            const result = await cli([...before, ...fixArgs, ...after], env);
            expect(result.code, result.stderr || result.stdout).toBe(diagnosticFailureExitCode);
            expect(result.stdout).toBe(diagnosis.stdout);
            expect(result.stderr).toContain(repairPreview);
            expect(result.stderr).toContain('--- File Diffs ---');
            expect(await snapshotTree(cwd)).toEqual(projectBefore);
            expect(await snapshotTree(cacheDir)).toEqual(cacheBefore);
        }

        const applied = await cli(fixArgs);
        expect(applied.code, applied.stderr || applied.stdout).toBe(0);
        expect(applied.stderr).toContain('Applied 1/1 fixes.');
        expect(await fs.readFile(path.join(cwd, repairProjectConfig.tailwind.css), 'utf8')).toContain(BRUTX_CSS_START_MARKER);
        const freshDiagnosis = await cli(args);
        expect(freshDiagnosis.code).toBe(0);
        expect(applied.stdout).toBe(freshDiagnosis.stdout);
        expect(applied.stdout.trimEnd()).toBe((await fs.readFile(path.join(cwd, reportPath), 'utf8')).trimEnd());
    });

    it.for(machineReporters)('sends $name failures and advice to stderr', { timeout: 45000 }, async ({ options, format }, test) => {
        const { cwd, cli } = await createFixture(test);
        const args = ['doctor', '--offline', '--rule', 'tailwind.tokens', ...options, '--fix', '--yes'];
        const hint = 'Try running brutx-vue doctor to diagnose project issues.';
        const projectBefore = await snapshotTree(cwd);

        const invalid = await cli(['--verbose', ...args, '--fail-on', 'invalid', '--output-file', `doctor.${format}`]);
        expect(invalid.code).toBe(diagnosticFailureExitCode);
        expect(invalid.stdout).toBe('');
        expect(invalid.stderr).toContain('Invalid --fail-on "invalid"');
        expect(invalid.stderr).toContain(hint);
        expect(await snapshotTree(cwd)).toEqual(projectBefore);

        const outputParent = 'blocked-output';
        await fs.writeFile(path.join(cwd, outputParent), 'existing file');
        const outputFile = path.join(outputParent, `doctor.${format}`);
        const unwritable = await cli(['--verbose', ...args, ...warningThreshold, '--output-file', outputFile]);
        expect(unwritable.code).toBe(diagnosticFailureExitCode);
        expect(unwritable.stdout).toBe('');
        expect(unwritable.stderr).toContain(outputParent);
        expect(unwritable.stderr).toContain(hint);
        expect(await fs.readFile(path.join(cwd, repairProjectConfig.tailwind.css), 'utf8')).toContain(BRUTX_CSS_START_MARKER);
        expect(await fs.readFile(path.join(cwd, outputParent), 'utf8')).toBe('existing file');

        const silent = await cli([...args, '--silent', '--output-file', outputFile]);
        expect(silent.code).toBe(diagnosticFailureExitCode);
        expect(silent.stdout).toBe('');
        expect(silent.stderr).toContain(outputParent);
        expect(silent.stderr).not.toContain(hint);
        expect(silent.stderr).not.toContain('Applied');
    });

    it('skips the GitHub step summary during preview and appends it on execution', async test => {
        const { cwd, cli, fixtureDir } = await createFixture(test);
        const configPath = path.join(cwd, 'components.json');
        const cssPath = path.join(cwd, repairProjectConfig.tailwind.css);
        // 长 CSS 注释进入 diff 上下文，使预览的输出经过管道缓冲。
        const previewContextRepetitions = 32_768;
        const css = `@import "tailwindcss";\n/* ${'project CSS '.repeat(previewContextRepetitions)}*/\n`;
        await fs.writeFile(cssPath, css);
        const summaryPath = path.join(fixtureDir, 'step-summary.md');
        const originalSummary = 'Existing step summary\n';
        await fs.writeFile(summaryPath, originalSummary);

        const args = ['doctor', '--offline', '--ci', '--rule', 'tailwind.tokens', ...warningThreshold, '--fix-only', 'inject-css-tokens', '--yes'];
        const env = { GITHUB_STEP_SUMMARY: summaryPath };
        const preview = await cli(['--dry-run', ...args], env);
        expect(preview.code).toBe(diagnosticFailureExitCode);
        expect(preview.stdout.match(/^::warning .*$/gm)).toEqual([
            '::warning title=tailwind.css contains BrutxUI tokens::CSS file exists but missing BrutxUI tokens: src/index.css',
        ]);
        expect(preview.stderr).toContain('Doctor check failed with issues');
        expect(await fs.readJson(configPath)).toEqual(reporterProjectConfig);
        expect(await fs.readFile(cssPath, 'utf8')).toBe(css);
        expect(await fs.readFile(summaryPath, 'utf8')).toBe(originalSummary);

        const applied = await cli(args, env);
        expect(applied.code).toBe(0);
        expect(applied.stdout).toContain('Applied 1/1 fixes.');
        expect(await fs.readFile(cssPath, 'utf8')).toContain(BRUTX_CSS_START_MARKER);
        expect(await fs.readFile(summaryPath, 'utf8')).toMatch(/^Existing step summary\n[\s\S]*Brutx-Vue Doctor Report/);
    });

    it('keeps the machine report and suppresses repair progress in silent mode', async test => {
        const { cwd, cli } = await createFixture(test);
        const configPath = path.join(cwd, 'components.json');
        const args = ['doctor', '--offline', '--rule', 'tailwind.tokens', ...warningThreshold, '--fix-only', 'inject-css-tokens', '--json', '--silent'];

        const preview = await cli([...args, '--dry-run']);
        expect(preview.code).toBe(diagnosticFailureExitCode);
        expect(JSON.parse(preview.stdout)).toEqual([expect.objectContaining({ status: 'warn' })]);
        expect(preview.stderr).not.toContain(repairPreview);
        expect(await fs.readJson(configPath)).toEqual(reporterProjectConfig);

        const applied = await cli(args);
        expect(applied.code).toBe(0);
        expect(JSON.parse(applied.stdout)).toEqual([expect.objectContaining({ status: 'pass' })]);
        expect(applied.stderr).toBe('');
        expect(await fs.readFile(path.join(cwd, repairProjectConfig.tailwind.css), 'utf8')).toContain(BRUTX_CSS_START_MARKER);
    });

    it('reports unsupported configuration without changing project files during repair', async test => {
        const { cwd, cli } = await createFixture(test);
        const configPath = path.join(cwd, 'components.json');
        const original = '{ "$version": 0, "extension": true }';
        await fs.writeFile(configPath, original);
        const projectBefore = await snapshotTree(cwd);
        for (const dryRun of [[], ['--dry-run']]) {
            const { code, stdout } = await cli(['doctor', '--offline', '--category', 'config', '--fix', '--yes', '--json', ...dryRun]);
            expect(code).toBe(diagnosticFailureExitCode);
            expect(JSON.parse(stdout)).toEqual([expect.objectContaining({
                ruleId: 'config.exists',
                status: 'error',
                message: expect.stringContaining(SCHEMA_URL),
            })]);
            expect(await snapshotTree(cwd)).toEqual(projectBefore);
        }
    });

    it('previews split tokens through every dry-run entry before applying once', async test => {
        const { cwd, cacheDir, cli } = await createFixture(test);
        const configPath = path.join(cwd, 'components.json');
        const entry = 'src/index.css';
        const tokensFile = 'src/theme/project.css';
        const userCss = 'body { margin: 0; }';
        const userTokens = ':root { --project-accent: red; }';
        const markedCss = `${BRUTX_CSS_START_MARKER}\n:root { --color-brutal-bg: white; }\n${BRUTX_CSS_END_MARKER}`;
        const projectExtension = { enabled: true };
        const config = {
            ...repairProjectConfig,
            tailwind: { ...repairProjectConfig.tailwind, css: entry, tokensFile },
            projectExtension,
        };
        await fs.writeJson(configPath, config);
        await fs.outputFile(path.join(cwd, entry), `@import "tailwindcss";\n${userCss}\n${markedCss}\n`);
        await fs.outputFile(path.join(cwd, tokensFile), userTokens);

        const filter = ['--rule', 'tailwind.tokens'];
        const args = ['doctor', '--offline', '--fix', '--yes', ...warningThreshold, ...filter];
        const projectBefore = await snapshotTree(cwd);
        const cacheBefore = await snapshotTree(cacheDir);

        for (const { before, after, env } of previews) {
            const result = await cli([...before, ...args, ...after], env);
            expect(result.code, result.stderr || result.stdout).toBe(diagnosticFailureExitCode);
            expect(result.stdout).toContain(repairPreview);
            expect(result.stdout).toContain('[tailwind.tokens]');
            expect(await snapshotTree(cwd)).toEqual(projectBefore);
            expect(await snapshotTree(cacheDir)).toEqual(cacheBefore);
        }

        const applied = await cli(args);
        expect(applied.code, applied.stderr || applied.stdout).toBe(0);
        expect(applied.stdout).toContain('Applied 1/1 fixes.');
        const mainCss = await fs.readFile(path.join(cwd, entry), 'utf8');
        expect(mainCss).toContain('@import "./theme/project.css";');
        expect(mainCss).toContain(userCss);
        expect(mainCss).not.toContain(BRUTX_CSS_START_MARKER);
        const tokens = await fs.readFile(path.join(cwd, tokensFile), 'utf8');
        expect(tokens).toContain(userTokens);
        expect(tokens).toContain(BRUTX_CSS_START_MARKER);

        const projectAfter = await snapshotTree(cwd);
        const repeated = await cli(args);
        expect(repeated.code, repeated.stderr || repeated.stdout).toBe(0);
        expect(repeated.stdout).toContain('Applied 0/0 fixes.');
        expect(await snapshotTree(cwd)).toEqual(projectAfter);
        expect(await snapshotTree(cacheDir)).toEqual(cacheBefore);
    });

    it('reuses existing CSS imports resolved through an explicit tsconfig alias', async test => {
        const { cwd, cli } = await createFixture(test);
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
        await fs.writeJson(path.join(cwd, 'components.json'), { ...repairProjectConfig, tailwind: { ...repairProjectConfig.tailwind, css: mainCss, tokensFile: tokensAlias } });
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

    it('previews the SBOM destination and writes it only on an actual invocation', async test => {
        const { cwd, cacheDir, cli } = await createFixture(test);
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

    it.for(['add', 'merge', 'overwrite'])('restores changed and missing paths from the applied %s', async (operation, test) => {
        const { cwd, cli, fixtureDir } = await createFixture(test);
        const registry = path.join(fixtureDir, 'registry');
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
            ...repairProjectConfig, aliases: { ...repairProjectConfig.aliases, components: '@/kit' }, registries: [registry],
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

    it.for(['same', 'changed', 'unavailable'])('restores the installed file after update --ours with %s registry contents', { timeout: 45000 }, async (scenario, test) => {
        const { cwd, cli } = await createFixture(test);
        const name = 'retained-probe';
        const componentsDir = `src/components/ui/${name}`;
        const mainRelative = `${componentsDir}/Main.vue`;
        const subRelative = `${componentsDir}/Sub.vue`;
        const original = '<template>first installed main</template>\n';
        const upstream = scenario === 'same' ? original : '<template>new upstream main</template>\n';
        const subContent = '<template>new upstream sub</template>\n';
        const item = (contents: Record<string, string>): RegistryItem => {
            const files = Object.entries(contents).map(([file, content]) => ({
                path: `components/ui/${name}/${file}`, type: 'registry:ui' as const, content,
            }));
            return {
                name, type: 'registry:ui', title: name, description: name, files,
                dependencies: [], registryDependencies: [], tailwind: {}, cssVars: {}, integrity: computeRegistryIntegrity(files),
            };
        };
        const oldItem = item({ 'Main.vue': original });
        const newItem = item({ 'Main.vue': upstream, 'Sub.vue': subContent });
        let oldAvailable = true;
        const requests: string[] = [];
        const server = createServer((request, response) => {
            if (request.url) requests.push(request.url);
            const registryItem = request.url === `/new/${name}.json` ? newItem
                : request.url === `/old/${name}.json` && oldAvailable ? oldItem : undefined;
            if (registryItem) response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(registryItem));
            else response.writeHead(404).end();
        });
        await new Promise<void>((resolve, reject) => {
            server.once('error', reject);
            server.listen(0, '127.0.0.1', resolve);
        });
        try {
            const address = server.address();
            if (!address || typeof address === 'string') throw new Error('HTTP registry fixture has no port');
            const origin = `http://127.0.0.1:${address.port}`;
            const source = `${origin}/old`;
            const manifestPath = path.join(cwd, '.brutx', 'manifest.json');
            const readEntry = async () => ((await fs.readJson(manifestPath)) as BrutxManifest).components[name];
            await fs.writeJson(path.join(cwd, 'components.json'), { ...repairProjectConfig, registries: [source] });
            await fs.writeJson(path.join(cwd, 'tsconfig.json'), { compilerOptions: { paths: { '@/*': ['./src/*'] } } });

            const added = await cli(['add', name, '--yes', '--no-cache']);
            expect(added.code, added.stderr || added.stdout).toBe(0);
            const before = await readEntry();
            expect(before.installedFiles).toEqual({ [mainRelative]: 'baseline' });
            expect(before).not.toHaveProperty('installedContentHash');
            const main = path.join(cwd, mainRelative);
            await fs.remove(main);
            await fs.remove(path.join(cwd, before.baselines![mainRelative]));
            oldAvailable = scenario !== 'unavailable';
            requests.length = 0;

            const updated = await cli(['update', name, '--ours', '--registry', `${origin}/new`, '--yes', '--no-cache']);
            expect(updated.code, updated.stderr || updated.stdout).toBe(0);
            expect(requests).toContain(`/old/${name}.json`);
            expect(await fs.pathExists(main)).toBe(false);
            expect(await fs.readFile(path.join(cwd, subRelative), 'utf-8')).toBe(subContent);
            const after = await readEntry();
            expect(after.files).toEqual([mainRelative, subRelative]);
            expect(after.pendingFiles).toBeUndefined();
            expect(after.installedFiles).toEqual({
                [mainRelative]: scenario === 'changed' ? 'snapshot' : 'baseline',
                [subRelative]: 'baseline',
            });
            if (scenario === 'unavailable') {
                expect(after.acceptedDeletions).toEqual({ [mainRelative]: upstream });
            } else {
                expect(await fs.readFile(path.join(cwd, after.baselines![mainRelative]), 'utf-8')).toBe(upstream);
                oldAvailable = false;
            }

            const doctor = ['doctor', '--rule', 'integrity.manifest-files', '--fix', '--yes', '--offline'];
            const repaired = await cli(doctor);
            if (scenario === 'unavailable') {
                expect(repaired.code).toBe(diagnosticFailureExitCode);
                expect(`${repaired.stdout}\n${repaired.stderr}`).toContain(`Could not recover installed contents for ${mainRelative}`);
                expect(await fs.pathExists(main)).toBe(false);
                expect(after.baselineSources?.[mainRelative]?.registrySource).toBe(source);
            } else {
                expect(repaired.code, repaired.stderr || repaired.stdout).toBe(0);
                expect(await fs.readFile(main, 'utf-8')).toBe(original);
                expect((await cli(doctor)).stdout).toContain('Applied 0/0 fixes.');
            }
        } finally {
            await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
        }
    });

    const baselineSources = ['installed baseline', 'registry projection', 'recorded file sources', 'unavailable installed version'];
    it.for(baselineSources)('repairs only missing paths when resolving the %s', async (source, test) => {
        const { cwd, cacheDir, cli, fixtureDir } = await createFixture(test);
        const name = 'repair-probe';
        const registry = path.join(fixtureDir, 'registry');
        const config = {
            ...repairProjectConfig,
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
        if (source === 'registry projection') {
            await fs.writeJson(path.join(cwd, 'components.json'), { ...config, aliases: { ...config.aliases, components: '@/new-kit' } });
        }
        if (source === 'recorded file sources' || source === 'unavailable installed version') {
            const revised = files.map(file => ({ ...file, content: `${file.content}\n/* new version */` }));
            await fs.writeJson(registryPath, { ...item, files: revised, integrity: computeRegistryIntegrity(revised) });
            if (source === 'recorded file sources') {
                const historicalRegistry = path.join(fixtureDir, 'historical-registry');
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

    it.for(['utils alias', 'shared base', 'legacy manifest'])('recovers saved import projections after changing the %s', async (scenario, test) => {
        const { cwd, cli, fixtureDir } = await createFixture(test);
        const registry = path.join(fixtureDir, 'registry');
        const name = 'projection-probe';
        const relocated = scenario === 'shared base';
        const legacy = scenario === 'legacy manifest';
        const config = {
            ...repairProjectConfig,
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
        if (legacy) {
            expect(repaired.code).toBe(diagnosticFailureExitCode);
            expect(`${repaired.stdout}\n${repaired.stderr}`).toContain('No installed registry projection recorded');
            expect(await fs.pathExists(plain)).toBe(false);
            expect(await fs.pathExists(component)).toBe(false);
            return;
        }
        expect(repaired.code, repaired.stderr || repaired.stdout).toBe(0);
        expect(await fs.readFile(plain, 'utf-8')).toBe(files[1].content);
        expect(await fs.readFile(component, 'utf-8')).toBe(originalComponent);
        expect(await fs.readFile(helper, 'utf-8')).toBe(files[2].content);
        const drift = await cli(['doctor', '--rule', 'integrity.hash-drift', '--fail-on', 'warn', '--offline']);
        expect(drift.code, drift.stderr || drift.stdout).toBe(0);
    });

    it.for(['with', 'without'])('preserves unproven V1 files %s legacy content metadata', async (legacyMetadata, test) => {
        const { cwd, cli, fixtureDir } = await createFixture(test);
        const registry = path.join(fixtureDir, 'registry');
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
        await fs.writeJson(path.join(cwd, 'components.json'), { ...repairProjectConfig, registries: [registry] });
        await fs.writeJson(path.join(cwd, 'tsconfig.json'), { compilerOptions: { paths: { '@/*': ['./src/*'] } } });
        await writeManifest(cwd, item, registry);
        const manifestPath = path.join(cwd, '.brutx', 'manifest.json');
        const manifest = await fs.readJson(manifestPath) as BrutxManifest;
        manifest.components[name].files = [mainPath.replace(/\//g, '\\'), repairedPath];
        if (legacyMetadata === 'with') {
            const baselines = Object.fromEntries([mainPath, repairedPath].map(file => [file, getBaselineRelativePath(name, file)]));
            for (const baseline of Object.values(baselines)) await fs.outputFile(path.join(cwd, baseline), content);
            Object.assign(manifest.components[name], {
                baselines,
                installedContentHash: 'sha256-e47ee78aace2eeb395ef5f70143913c8e947e8efabc891c0a9046a2fa0175aa2',
            });
        }
        await fs.writeJson(manifestPath, manifest);
        await fs.outputFile(path.join(cwd, mainPath), userContent);

        const result = await cli(['doctor', '--rule', 'integrity.manifest-files', '--fix', '--yes', '--offline']);
        expect(await fs.readFile(path.join(cwd, mainPath), 'utf-8')).toBe(userContent);
        expect(await fs.pathExists(path.join(cwd, repairedPath))).toBe(false);
        expect(result.code).toBe(diagnosticFailureExitCode);
        expect(`${result.stdout}\n${result.stderr}`).toContain(`Could not recover installed contents for ${repairedPath}`);
        const drift = await cli(['doctor', '--rule', 'integrity.hash-drift', '--fix', '--yes', '--offline', ...warningThreshold]);
        expect(drift.code).toBe(diagnosticFailureExitCode);
        expect(`${drift.stdout}\n${drift.stderr}`).toContain(`Could not recover installed contents for ${mainPath}`);
        expect(await fs.readFile(path.join(cwd, mainPath), 'utf-8')).toBe(userContent);
    });

    it('reads a warm offline cache and revalidates it online without touching cache or project files', async test => {
        const { cwd, cacheDir, cli } = await createFixture(test);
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
            await fs.writeJson(path.join(cwd, 'components.json'), { ...repairProjectConfig, registries: [source] });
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
            expect(JSON.parse(online.stdout)).toEqual([expect.objectContaining({ ruleId: 'integrity.manifest-files', status: 'error' })]);
            expect(online.stderr).toContain('[integrity.manifest-files] Restore installed files for button.');
            expect(conditionalRequests).toEqual([etag]);
            expect(await snapshotTree(cwd)).toEqual(projectBefore);
            expect(await snapshotTree(cacheDir)).toEqual(cacheBefore);
        } finally {
            await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
        }
    });
});
