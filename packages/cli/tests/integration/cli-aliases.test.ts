import { describe, expect, it, type TestContext } from 'vitest';
import fs from 'fs-extra';
import { createRequire } from 'node:module';
import path from 'node:path';
import ts from 'typescript';
import { computeRegistryIntegrity } from 'brutx-shared-vue';
import { CURRENT_CONFIG_VERSION, SCHEMA_URL } from '../../src/lib/constants.js';
import type { AliasConfig, BrutxManifest, RegistryItem } from '../../src/lib/types.js';
import { initializeViteFixture, installFixtureComponent } from './configured-project.js';
import { localRegistry, runCli, runTestProcess, useTestProject, type TestProject } from './helpers.js';

const tscPath = createRequire(import.meta.url).resolve('typescript/bin/tsc');

describe('CLI tsconfig aliases', { timeout: 20000 }, () => {
    function cli(project: TestProject, args: string[]) {
        return runCli(project, args, { env: { BRUTX_OFFLINE: '1' } });
    }

    async function setupHashAliasProject(test: TestContext) {
        const project = await useTestProject(test);
        const configPath = path.join(project.root, 'tsconfig.json');
        await fs.writeJson(configPath, {
            compilerOptions: { module: 'ESNext', moduleResolution: 'Bundler', paths: { '#/*': ['./src/*'] } },
        });
        return { project, configPath };
    }

    it('initializes and installs files that TypeScript resolves through #/', async test => {
        const { project, configPath } = await setupHashAliasProject(test);
        const { root } = project;
        const init = await cli(project, ['init', '--yes']);
        expect(init.code, init.stderr || init.stdout).toBe(0);
        const config = await fs.readJson(path.join(root, 'components.json'));
        expect(config.aliases.components).toBe('#/components');
        const utilsPath = path.join(root, 'src/components/brutx/shared/utils.ts');
        expect(await fs.pathExists(utilsPath)).toBe(true);
        expect(await fs.pathExists(path.join(root, '#'))).toBe(false);

        const add = await cli(project, ['add', 'button', '--registry', localRegistry, '--overwrite']);
        expect(add.code, add.stderr || add.stdout).toBe(0);
        const buttonPath = path.join(root, 'src/components/ui/button/Button.vue');
        const source = await fs.readFile(buttonPath, 'utf8');
        const utilsSpecifier = '#/components/brutx/shared/utils';
        expect(source).toContain(`from '${utilsSpecifier}'`);

        const tsConfig = ts.readConfigFile(configPath, ts.sys.readFile);
        expect(tsConfig.error).toBeUndefined();
        const parsed = ts.parseJsonConfigFileContent(tsConfig.config, ts.sys, root);
        const resolved = ts.resolveModuleName(utilsSpecifier, buttonPath, parsed.options, ts.sys);
        expect(path.normalize(resolved.resolvedModule?.resolvedFileName ?? '')).toBe(utilsPath);
    });

    it('reports configured directories and utilities with #/ in doctor', async test => {
        const { project } = await setupHashAliasProject(test);
        await initializeViteFixture(project);
        const doctor = await cli(project, ['doctor', '--category', 'structure', '--offline', '--json', '--fail-on', 'warn']);
        expect(doctor.code, doctor.stderr || doctor.stdout).toBe(0);
        expect(JSON.parse(doctor.stdout)).toEqual(expect.arrayContaining([
            expect.objectContaining({ ruleId: 'structure.aliases', status: 'pass' }),
            expect.objectContaining({ ruleId: 'structure.utils-file', status: 'pass' }),
        ]));
    });

    it('diffs and removes components installed through #/', async test => {
        const { project } = await setupHashAliasProject(test);
        await initializeViteFixture(project);
        await installFixtureComponent(project, 'button');
        const { root } = project;
        const buttonPath = path.join(root, 'src/components/ui/button/Button.vue');

        const diff = await cli(project, ['diff', 'button', '--registry', localRegistry]);
        expect(diff.code, diff.stderr || diff.stdout).toBe(0);
        expect(diff.stdout).toContain('1 up-to-date');

        const hooksDir = path.join(root, 'src/components/brutx/shared/hooks');
        const usedHook = 'useGlitchEffect';
        await fs.writeFile(path.join(root, 'src/main.ts'), `import '#/components/brutx/shared/hooks/${usedHook}';\n`);
        const removal = await cli(project, ['remove', 'button', '--yes']);
        expect(removal.code, removal.stderr || removal.stdout).toBe(0);
        expect(await fs.pathExists(path.join(hooksDir, `${usedHook}.ts`))).toBe(true);
        expect(await fs.pathExists(path.join(hooksDir, 'useReducedMotion.ts'))).toBe(true);
        expect(await fs.pathExists(path.join(hooksDir, 'useLocale.ts'))).toBe(false);
        expect(await fs.pathExists(buttonPath)).toBe(false);
    });

    it('preserves shared files reached by bare imports through baseUrl in remove preview and execution', async test => {
        const project = await useTestProject(test);
        const { root } = project;
        const configPath = path.join(root, 'tsconfig.json');
        await fs.writeJson(configPath, {
            compilerOptions: {
                module: 'ESNext', moduleResolution: 'Bundler', baseUrl: './src', paths: { '@/*': ['./*'] },
            },
        });
        await initializeViteFixture(project);
        await installFixtureComponent(project, 'button');

        const importer = path.join(root, 'src/main.ts');
        const specifier = 'components/brutx/shared/hooks/useGlitchEffect';
        const shared = path.join(root, 'src', `${specifier}.ts`);
        const unused = path.join(path.dirname(shared), 'useLocale.ts');
        await fs.writeFile(importer, `import '${specifier}';\n`);
        const config = ts.readConfigFile(configPath, ts.sys.readFile);
        const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, root);
        const resolved = ts.resolveModuleName(specifier, importer, parsed.options, ts.sys).resolvedModule;
        expect(path.normalize(resolved?.resolvedFileName ?? '')).toBe(shared);

        const preview = await cli(project, ['remove', 'button', '--dry-run']);
        expect(preview.code, preview.stderr || preview.stdout).toBe(0);
        expect(preview.stdout).toContain(path.basename(unused));
        expect(preview.stdout).not.toContain(path.basename(shared));
        const removal = await cli(project, ['remove', 'button', '--yes']);
        expect(removal.code, removal.stderr || removal.stdout).toBe(0);
        expect(await fs.pathExists(shared)).toBe(true);
        expect(await fs.pathExists(unused)).toBe(false);
    });
});

describe('CLI consumer file projections', { timeout: 20000 }, () => {
    const name = 'alias-probe';
    const componentDir = `components/ui/${name}`;
    const targetDir = `src/kit/ui/${name}`;
    const entry = `${targetDir}/index.ts`;
    const view = `${targetDir}/nested/view.ts`;
    const utils = 'src/tools/classnames.ts';
    const format = 'src/tools/format.ts';
    const helper = 'src/tools/utils/helper.ts';
    const sibling = 'src/tools/utils/sibling.ts';

    async function verifyConsumer(test: TestContext, aliases: AliasConfig, options: {
        paths?: Record<string, string[]>;
        nestedUtils?: boolean;
    } = {}) {
        const project = await useTestProject(test, { isolatedParent: true });
        const registry = path.join(project.cleanupRoot, 'registry');
        const inProject = (file: string) => path.join(project.root, file);
        const fixture = [
            { path: `${componentDir}/index.ts`, target: entry, type: 'registry:ui', content: `export { view } from '@/components/ui/${name}/nested/view.js';\n` },
            {
                path: `${componentDir}/nested/view.ts`, target: view, type: 'registry:ui',
                content: [
                    "import { cn } from '@/lib/utils.js';",
                    "import { format } from '@/lib/format.js';",
                    'export const view = cn(format);',
                ].join('\n'),
            },
            { path: 'lib/utils.ts', target: utils, type: 'registry:lib', content: 'export const cn = (value: string) => value;\n' },
            {
                path: 'lib/format.ts', target: format, type: 'registry:lib',
                content: options.nestedUtils ? "export { helper as format } from '@/lib/utils/helper.js';\n" : "export const format = 'direct';\n",
            },
            ...options.nestedUtils ? [
                { path: 'lib/utils/helper.ts', target: helper, type: 'registry:lib', content: "export { sibling as helper } from '@/lib/utils/sibling.js';\n" },
                { path: 'lib/utils/sibling.ts', target: sibling, type: 'registry:lib', content: "export const sibling = 'nested';\n" },
            ] as const : [],
        ] satisfies Array<RegistryItem['files'][number] & { target: string }>;
        const files = fixture.map(({ path, type, content }) => ({ path, type, content }));
        const expectedSources = Object.fromEntries(fixture.map(({ path, target }) => [target, path]));

        await Promise.all([
            fs.writeJson(inProject('components.json'), {
                $schema: SCHEMA_URL, $version: CURRENT_CONFIG_VERSION, style: 'brutalism',
                tailwind: { config: '', css: 'src/index.css' }, aliases, registries: [registry],
            }),
            fs.writeJson(inProject('tsconfig.json'), {
                compilerOptions: { module: 'ESNext', moduleResolution: 'Bundler', strict: true, types: [], paths: options.paths },
                files: [entry],
            }),
            fs.outputJson(path.join(registry, `${name}.json`), {
                name, type: 'registry:ui', title: name, description: name, files,
                registryDependencies: [], dependencies: [], tailwind: {}, cssVars: {}, integrity: computeRegistryIntegrity(files),
            }),
        ]);

        const cli = (args: string[]) => runCli(project, args, { env: { BRUTX_OFFLINE: '1' } });
        const added = await cli(['add', name, '--yes', '--no-cache']);
        expect(added.code, added.stderr || added.stdout).toBe(0);
        for (const file of Object.keys(expectedSources)) {
            expect(await fs.pathExists(inProject(file)), `Installed file ${file}`).toBe(true);
        }

        const compiled = await runTestProcess(project, process.execPath, [tscPath, '--noEmit', '--project', 'tsconfig.json']);
        expect(compiled.code, compiled.stderr || compiled.stdout).toBe(0);

        const diff = await cli(['diff', name]);
        expect(diff.code, diff.stderr || diff.stdout).toBe(0);
        expect(diff.stdout).toContain('1 up-to-date');

        const manifestPath = inProject('.brutx/manifest.json');
        const manifest = await fs.readJson(manifestPath) as BrutxManifest;
        const installed = manifest.components[name];
        expect(installed.files.toSorted()).toEqual(Object.keys(expectedSources).sort());
        expect(Object.fromEntries(Object.entries(installed.baselineProjections ?? {}).map(([target, projection]) => [target, projection.registryPath])))
            .toEqual(expectedSources);

        const removed = [view, utils, ...(options.nestedUtils ? [helper, sibling] : [format])];
        const installedContents = new Map<string, string>();
        for (const file of removed) {
            installedContents.set(file, await fs.readFile(inProject(file), 'utf8'));
            await fs.unlink(inProject(file));
            await fs.unlink(inProject(installed.baselines![file]));
        }
        const repaired = await cli(['doctor', '--rule', 'integrity.manifest-files', '--fix', '--yes', '--offline']);
        expect(repaired.code, repaired.stderr || repaired.stdout).toBe(0);
        for (const [file, content] of installedContents) {
            expect(await fs.readFile(inProject(file), 'utf8'), file).toBe(content);
        }
        const repairedManifest = await fs.readJson(manifestPath) as BrutxManifest;
        expect(repairedManifest.components[name].files).toEqual(installed.files);
        expect(repairedManifest.components[name].baselineProjections).toEqual(installed.baselineProjections);
    }

    it.for(['src', './src'])('installs, resolves and repairs files configured through %s paths', async (prefix, test) => {
        await verifyConsumer(test, { components: `${prefix}/kit`, utils: `${prefix}/tools/classnames`, composables: `${prefix}/hooks` });
    });

    it('keeps the Registry utils entry and the files under lib/utils distinct', async test => {
        await verifyConsumer(test, { components: '#ui/kit', utils: '#tools/classnames', composables: '#ui/hooks' }, {
            paths: { '#ui/*': ['./src/*'], '#tools/*': ['./src/tools/*'] },
            nestedUtils: true,
        });
    });
});
