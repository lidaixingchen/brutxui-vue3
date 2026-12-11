import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { describe, expect, it, type TestContext } from 'vitest';
import { computeRegistryIntegrity } from 'brutx-shared-vue';
import { writeComponentFiles } from '../../src/api.js';
import { ProjectContext } from '../../src/lib/project-context.js';
import type { RegistryItem } from '../../src/lib/types.js';
import { CURRENT_CONFIG_VERSION, DEFAULT_REGISTRY_SOURCES, SCHEMA_URL } from '../../src/lib/constants.js';
import { removeTestProject, runCli } from './helpers.js';

const previewModes = [
    { before: ['--dry-run'], after: [], env: {} },
    { before: [], after: ['--dry-run'], env: {} },
    { before: [], after: [], env: { BRUTX_DRY_RUN: '1' } },
];
const millisecondsPerDay = 24 * 60 * 60 * 1000;

async function createFixture(test: TestContext) {
    const tempDir = await fs.realpath(os.tmpdir());
    const cleanupRoot = await fs.mkdtemp(path.join(tempDir, 'brutx-management-cli-'));
    const project = {
        root: path.join(cleanupRoot, 'project'),
        cleanupRoot,
        fakeBin: path.join(cleanupRoot, 'bin'),
        installLog: path.join(cleanupRoot, 'install-log.jsonl'),
    };
    test.onTestFinished(() => removeTestProject(project));
    await fs.ensureDir(project.root);
    const cacheDir = path.join(cleanupRoot, 'cache');
    const cli = (args: string[], env: NodeJS.ProcessEnv = {}) => runCli(project, args, {
        env: { BRUTX_CACHE_DIR: path.relative(project.root, cacheDir), BRUTX_DRY_RUN: '', ...env },
    });
    return { cleanupRoot, cwd: project.root, cacheDir, fakeBin: project.fakeBin, installLog: project.installLog, cli };
}

describe('CLI management preview', { timeout: 60_000 }, () => {
    it('reports registry changes and preserves the configuration and effective sources', async (test) => {
        const { cleanupRoot, cwd, cli } = await createFixture(test);
        const source = path.join(cleanupRoot, 'local-registry');
        const extraSource = path.join(cleanupRoot, 'extra-registry');
        const configPath = path.join(cwd, 'components.json');
        const config = {
            $schema: SCHEMA_URL,
            $version: CURRENT_CONFIG_VERSION,
            style: 'brutalism',
            tailwind: { config: '', css: 'src/style.css', tokensFile: 'src/tokens.css' },
            aliases: { components: '@/components', utils: '@/lib/utils', composables: '@/composables' },
            registries: [source],
        };
        await fs.writeJson(configPath, config, { spaces: 4 });
        const original = await fs.readFile(configPath);
        async function effectiveSources(): Promise<string[]> {
            const result = await cli(['registry', 'list', '--offline', '--json']);
            expect(result.code, result.stderr).toBe(0);
            return (JSON.parse(result.stdout) as { url: string }[]).map(entry => entry.url);
        }

        for (const { before, after, env } of previewModes) {
            for (const [action, target] of [['add', extraSource], ['remove', source]]) {
                const result = await cli([...before, 'registry', action, target, ...after], env);
                expect(result.code, result.stderr).toBe(0);
                expect(result.stdout).toContain(`[Dry Run] Would ${action} registry source`);
                expect(result.stdout).toContain(configPath);
                expect(result.stdout).toContain(target);
                expect(await fs.readFile(configPath)).toEqual(original);
            }
            expect(await effectiveSources()).toEqual([source]);
        }

        const duplicate = await cli(['registry', 'add', source, '--dry-run']);
        expect(duplicate.code).toBe(0);
        expect(duplicate.stdout).toContain('Registry source already present');
        const missing = await cli(['registry', 'remove', extraSource, '--dry-run']);
        expect(missing.code).toBe(0);
        expect(missing.stderr).toContain('Registry source not found');
        const invalid = await cli(['--dry-run', 'registry', 'add', ' ']);
        expect(invalid.code).toBe(1);
        expect(invalid.stderr).toContain('Registry source URL must not be empty');
        expect(await fs.readFile(configPath)).toEqual(original);

        expect((await cli(['registry', 'remove', source])).code).toBe(0);
        expect(await fs.readJson(configPath)).not.toHaveProperty('registries');
        expect(await effectiveSources()).toEqual(DEFAULT_REGISTRY_SOURCES);
        expect((await cli(['registry', 'add', extraSource])).code).toBe(0);
        expect(await effectiveSources()).toEqual([extraSource]);
        expect((await cli(['registry', 'add', '--', '--dry-run'])).code).toBe(0);
        expect(await effectiveSources()).toEqual([extraSource, '--dry-run']);
    });

    it('uses the parsed dry-run flag when an option consumes a flag-like value', async (test) => {
        const { cwd, cacheDir, cli } = await createFixture(test);
        const entryPath = path.join(cacheDir, 'entry.json');
        const contents = '{"data":"keep during preview"}\n';
        await fs.outputFile(entryPath, contents);

        for (const options of [['--verbose-level', '--'], ['--verbose-level', '--', '--verbose-level', '1']]) {
            const preview = await cli([...options, 'cache', 'clear', '--dry-run']);
            expect(preview.code, preview.stderr).toBe(0);
            expect(preview.stdout).toContain(`[Dry Run] Would clear cache directory: ${cacheDir}`);
            expect(await fs.readFile(entryPath, 'utf8')).toBe(contents);
        }

        const actual = await cli(['--verbose-level', '--dry-run', 'cache', 'clear']);
        expect(actual.code, actual.stderr).toBe(0);
        expect(actual.stdout).toContain('Cache cleared.');
        expect(await fs.pathExists(cacheDir)).toBe(false);

        const optionValue = '--';
        const nestedProject = path.join(cwd, optionValue);
        await fs.outputJson(path.join(nestedProject, 'components.json'), {
            $schema: SCHEMA_URL,
            $version: CURRENT_CONFIG_VERSION,
            style: 'brutalism',
            tailwind: { config: '', css: 'src/index.css' },
            aliases: { components: '@/components', utils: '@/lib/utils', composables: '@/composables' },
        });
        const localFlag = await cli(['remove', 'button', '--cwd', optionValue, '--dry-run']);
        expect(localFlag.code, localFlag.stderr).toBe(0);
        expect(localFlag.stdout).toContain('No components to remove.');
        expect(await fs.readdir(nestedProject)).toEqual(['components.json']);
    });

    it('discovers unregistered source files and removes only recorded components', async (test) => {
        const { cleanupRoot, cwd, cli } = await createFixture(test);
        const registry = path.join(cleanupRoot, 'registry');
        await fs.outputJson(path.join(cwd, 'components.json'), {
            $schema: SCHEMA_URL,
            $version: CURRENT_CONFIG_VERSION,
            style: 'brutalism',
            tailwind: { config: '', css: 'src/index.css' },
            aliases: { components: '@/components', utils: '@/lib/utils', composables: '@/composables' },
            registries: [registry],
        });
        await fs.outputJson(path.join(cwd, 'tsconfig.json'), { compilerOptions: { paths: { '@/*': ['./src/*'] } } });
        await fs.outputJson(path.join(cwd, 'package.json'), { dependencies: { vue: '^3.5.0' } });
        const registeredFiles: RegistryItem['files'] = [{
            path: 'components/ui/registered/Registered.vue', type: 'registry:ui', content: '<template>registered</template>',
        }];
        const privateFiles: RegistryItem['files'] = [
            { path: 'components/direct/Direct.vue', type: 'registry:ui', content: '<template>direct</template>' },
            { path: 'composables/useDirect.ts', type: 'registry:lib', content: 'export const useDirect = () => 0;' },
        ];
        const apiFiles: RegistryItem['files'] = [{
            path: 'components/ui/local/Local.vue', type: 'registry:ui', content: '<template>local</template>',
        }];
        function item(name: string, files: RegistryItem['files']): RegistryItem {
            return {
                name, type: 'registry:ui', title: name, description: name, files, dependencies: [], registryDependencies: [],
                tailwind: {}, cssVars: {}, integrity: computeRegistryIntegrity(files),
            };
        }
        const registered = item('registered', registeredFiles);
        const direct = item('direct', privateFiles);
        const local = item('local', apiFiles);
        for (const entry of [registered, direct, local]) await fs.outputJson(path.join(registry, `${entry.name}.json`), entry);
        const context = await ProjectContext.load(cwd);
        const write = await writeComponentFiles(context, [local]);
        await write.transaction?.commit();
        expect(write.added).toEqual(['local']);
        for (const file of privateFiles) await fs.outputFile(path.join(cwd, 'src', file.path), file.content);
        const manifestPath = path.join(cwd, '.brutx/manifest.json');
        expect(await fs.pathExists(manifestPath)).toBe(false);

        const doctor = await cli(['doctor', '--rule', 'integrity.manifest-files', '--json', '--offline']);
        expect(doctor.code, doctor.stderr).toBe(0);
        expect(JSON.parse(doctor.stdout)).toEqual([
            expect.objectContaining({ status: 'warn', message: expect.stringContaining('No component installation records') }),
        ]);

        const unmanaged = await cli(['remove', 'direct', 'local', '--yes']);
        expect(unmanaged.code, unmanaged.stderr).toBe(0);
        expect(unmanaged.stderr).toContain('No installation records for: direct, local');
        expect(await fs.pathExists(manifestPath)).toBe(false);

        const add = await cli(['add', 'registered', '--yes', '--offline']);
        expect(add.code, add.stderr || add.stdout).toBe(0);
        for (const name of ['direct', 'local']) {
            const info = await cli(['info', name, '--json', '--offline']);
            expect(info.code, info.stderr).toBe(0);
            expect(JSON.parse(info.stdout)).toMatchObject({ status: 'installed' });
        }
        const list = await cli(['list', '--json', '--offline']);
        expect(list.code, list.stderr).toBe(0);
        expect(JSON.parse(list.stdout)).toMatchObject([
            { name: 'direct', managed: false },
            { name: 'local', managed: false },
            { name: 'registered', managed: true },
        ]);
        const diff = await cli(['diff', 'direct', 'local', '--json', '--offline']);
        expect(diff.code, diff.stderr).toBe(0);
        expect(JSON.parse(diff.stdout)).toMatchObject([
            { component: 'direct', status: 'up-to-date' },
            { component: 'local', status: 'up-to-date' },
        ]);

        const mixed = await cli(['remove', 'registered', 'direct', 'local', '--yes']);
        expect(mixed.code, mixed.stderr).toBe(0);
        expect(mixed.stderr).toContain('No installation records for: direct, local');
        expect(mixed.stdout).toContain('Removed 1 file(s)');
        expect(await fs.pathExists(path.join(cwd, 'src', registeredFiles[0].path))).toBe(false);
        expect((await fs.readJson(manifestPath)).components).toEqual({});
        for (const file of [...apiFiles, ...privateFiles]) {
            expect(await fs.readFile(path.join(cwd, 'src', file.path), 'utf8')).toBe(file.content);
        }
    });

    it('reports age-filtered and full cache cleanup while preserving cached files', async (test) => {
        const { cacheDir, cli } = await createFixture(test);
        const old = path.join(cacheDir, 'old.json');
        const recent = path.join(cacheDir, 'recent.json');
        const other = path.join(cacheDir, 'old.txt');
        const oldTime = new Date(Date.now() - 8 * millisecondsPerDay);
        const oldContent = '{"data":"old"}\n';
        const recentContent = '{"data":"recent"}\n';
        await fs.outputFile(old, oldContent);
        await fs.writeFile(recent, recentContent);
        await fs.writeFile(other, 'other');
        await fs.utimes(old, oldTime, oldTime);
        await fs.utimes(other, oldTime, oldTime);
        const contents = await Promise.all([old, recent, other].map(file => fs.readFile(file)));

        for (const { before, after, env } of previewModes) {
            const full = await cli([...before, 'cache', 'clear', ...after], env);
            expect(full.code, full.stderr).toBe(0);
            expect(full.stdout).toContain(`[Dry Run] Would clear cache directory: ${cacheDir}`);
            const aged = await cli([...before, 'cache', 'clear', '--max-age', '7', ...after], env);
            expect(aged.code, aged.stderr).toBe(0);
            expect(aged.stdout).toContain(`[Dry Run] Would clear 1 cache entry older than 7 day(s) in: ${cacheDir}`);
            expect(await Promise.all([old, recent, other].map(file => fs.readFile(file)))).toEqual(contents);
        }

        for (const threshold of ['0', '3.5', '3days']) {
            const invalid = await cli(['--dry-run', 'cache', 'clear', '--max-age', threshold]);
            expect(invalid.code).toBe(1);
            expect(invalid.stderr).toContain('--max-age must be a positive integer');
        }
        const unknown = await cli(['cache', 'unknown', '--dry-run']);
        expect(unknown.code).toBe(1);
        expect(unknown.stderr).toContain('Unknown cache action');
        const aged = await cli(['cache', 'clear', '--max-age', '7']);
        expect(aged.code, aged.stderr).toBe(0);
        expect(await fs.pathExists(old)).toBe(false);
        expect(await fs.readFile(recent, 'utf8')).toBe(recentContent);
        expect(await fs.readFile(other, 'utf8')).toBe('other');
        const noMatch = await cli(['cache', 'clear', '--max-age', '7', '--dry-run']);
        expect(noMatch.code).toBe(0);
        expect(noMatch.stdout).toContain(`No cache entries older than 7 day(s) in: ${cacheDir}`);

        const full = await cli(['cache', 'clear']);
        expect(full.code, full.stderr).toBe(0);
        expect(await fs.pathExists(cacheDir)).toBe(false);
        const absent = await cli(['cache', 'clear', '--dry-run']);
        expect(absent.code).toBe(0);
        expect(absent.stdout).toContain(`Cache directory does not exist: ${cacheDir}`);
        expect(await fs.pathExists(cacheDir)).toBe(false);
    });

    it.for([
        { template: 'default', label: 'Vite + Vue 3 + TypeScript' },
        { template: 'nuxt', label: 'Nuxt 3' },
    ])('previews the $template scaffold, installation, and configuration', async ({ template, label }, test) => {
        const { cwd, fakeBin, installLog, cacheDir, cli } = await createFixture(test);
        const script = path.join(fakeBin, 'refuse-launch.cjs');
        await fs.outputFile(script, [
            'require("node:fs").appendFileSync(process.env.BRUTX_FAKE_PM_LOG, process.argv.slice(2).join(" ") + "\\n");',
            'process.exitCode = 87;',
        ].join('\n'));
        for (const command of ['npm', 'npx', 'pnpm']) {
            await fs.writeFile(path.join(fakeBin, command), `#!${process.execPath}\nrequire(${JSON.stringify(script)});\n`, { mode: 0o755 });
            await fs.writeFile(path.join(fakeBin, `${command}.cmd`), `@echo off\r\n"${process.execPath}" "${script}" %*\r\n`);
        }

        const projectName = 'preview-project';
        const projectDir = path.join(cwd, projectName);
        const args = ['create', projectName, '--template', template, '--package-manager', 'pnpm'];
        for (const { before, after, env } of previewModes) {
            const result = await cli([...before, ...args, ...after], env);
            expect(result.code, result.stderr).toBe(0);
            expect(result.stdout).toContain(`[Dry Run] Would scaffold a project using ${label}: ${projectDir}`);
            expect(result.stdout).toContain(`[Dry Run] Would install dependencies: ${projectDir} (pnpm install)`);
            expect(result.stdout).toContain(`[Dry Run] Would configure BrutxUI: ${projectDir}`);
            expect(await fs.readdir(cwd)).toEqual([]);
            expect(await fs.pathExists(installLog)).toBe(false);
            expect(await fs.pathExists(cacheDir)).toBe(false);
        }

        const existingFile = path.join(projectDir, 'existing.txt');
        await fs.outputFile(existingFile, projectName);
        const existing = await cli(['--dry-run', ...args]);
        expect(existing.code).toBe(1);
        expect(existing.stderr).toContain(`Directory "${projectName}" already exists`);
        expect(await fs.readFile(existingFile, 'utf8')).toBe(projectName);
        expect(await fs.pathExists(installLog)).toBe(false);
    });

    it('validates the create working directory in preview and actual mode', async (test) => {
        const { cwd, cli } = await createFixture(test);
        const existingFile = path.join(cwd, 'existing.txt');
        const missingPath = path.join(cwd, 'absent');
        const contents = 'user content';
        await fs.writeFile(existingFile, contents);

        for (const target of [missingPath, existingFile]) {
            const args = ['create', 'app', '--cwd', target];
            const actual = await cli(args);
            const preview = await cli([...args, '--dry-run']);
            expect(actual.code).toBe(1);
            expect(actual.stderr).toContain('Failed to scaffold project:');
            expect(preview.code).toBe(actual.code);
            expect(preview.stderr).toEqual(actual.stderr);
            expect(preview.stderr).toContain(target);
            expect(preview.stdout).not.toContain('[Dry Run]');
            expect(await fs.readdir(cwd)).toEqual(['existing.txt']);
            expect(await fs.readFile(existingFile, 'utf8')).toBe(contents);
        }
    });
});
