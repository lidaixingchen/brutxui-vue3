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
const vitePath = path.join(path.dirname(createRequire(new URL('../../../ui/package.json', import.meta.url)).resolve('vite/package.json')), 'bin/vite.js');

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
    const dependencyName = 'alias-probe-lib';
    const componentDir = `components/ui/${name}`;
    const utils = 'src/tools/classnames.ts';
    const format = 'src/tools/format.ts';
    const barrel = 'src/tools/format-entry/index.ts';
    const helper = 'src/tools/utils/helper.ts';
    const sibling = 'src/tools/utils/sibling.ts';

    async function verifyConsumer(test: TestContext, aliases: AliasConfig, options: {
        baseUrl?: string;
        paths?: Record<string, string[]>;
        nestedUtils?: boolean;
        relativeSpecifiers?: boolean;
        transitiveFiles?: boolean;
    } = {}) {
        const targetDir = `${options.transitiveFiles ? 'src/design/kit' : 'src/kit'}/ui/${name}`;
        const entry = `${targetDir}/index.ts`;
        const view = `${targetDir}/nested/view.ts`;
        const project = await useTestProject(test, { isolatedParent: true });
        const registry = path.join(project.cleanupRoot, 'registry');
        const inProject = (file: string) => path.join(project.root, file);
        const fixture = [
            {
                path: `${componentDir}/index.ts`, target: entry, type: 'registry:ui',
                content: options.relativeSpecifiers ? "export { view } from './nested/view.js';\n"
                    : `export { view } from '@/components/ui/${name}/nested/view.js';\n`,
            },
            {
                path: `${componentDir}/nested/view.ts`, target: view, type: 'registry:ui',
                content: [
                    options.relativeSpecifiers ? "import { cn } from '../../../../lib/utils.js';" : "import { cn } from '@/lib/utils.js';",
                    options.relativeSpecifiers ? "import { format } from '../../../../lib/format.js';" : "import { format } from '@/lib/format.js';",
                    ...(options.transitiveFiles ? ["import { suffix } from '../../../../lib/format-entry';"] : []),
                    options.transitiveFiles ? 'export const view = cn(format + suffix);' : 'export const view = cn(format);',
                ].join('\n'),
            },
            ...options.transitiveFiles ? [{
                path: 'lib/format-entry/index.ts', target: barrel, type: 'registry:lib', content: "export const suffix = 'entry';\n",
            }] as const : [],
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
        const config = {
            $schema: SCHEMA_URL, $version: CURRENT_CONFIG_VERSION, style: 'brutalism',
            tailwind: { config: '', css: 'src/index.css' }, aliases, registries: [registry],
        };
        const configPath = inProject('components.json');
        const writeRegistryItem = (itemName: string, files: RegistryItem['files'], registryDependencies: string[] = []) =>
            fs.outputJson(path.join(registry, `${itemName}.json`), {
                name: itemName, type: 'registry:ui', title: itemName, description: itemName, files,
                registryDependencies, dependencies: [], tailwind: {}, cssVars: {}, integrity: computeRegistryIntegrity(files),
            });
        const writeRegistryFiles = async (files: RegistryItem['files']) => {
            if (!options.transitiveFiles) return writeRegistryItem(name, files);
            const dependencyPaths = new Set(['lib/format.ts', 'lib/format-entry/index.ts']);
            await Promise.all([
                writeRegistryItem(name, files.filter(file => !dependencyPaths.has(file.path)), [dependencyName]),
                writeRegistryItem(dependencyName, files.filter(file => dependencyPaths.has(file.path))),
            ]);
        };

        await Promise.all([
            fs.writeJson(configPath, config),
            fs.writeJson(inProject('tsconfig.json'), {
                compilerOptions: {
                    module: 'ESNext', moduleResolution: 'Bundler', strict: true, types: [], paths: options.paths,
                    ...(options.baseUrl !== undefined && { baseUrl: options.baseUrl, ignoreDeprecations: '6.0' }),
                },
                files: [entry],
            }),
            writeRegistryFiles(files),
        ]);

        const cli = (args: string[]) => runCli(project, args, { env: { BRUTX_OFFLINE: '1' } });
        const added = await cli(['add', name, '--yes', '--no-cache']);
        expect(added.code, added.stderr || added.stdout).toBe(0);
        if (options.relativeSpecifiers) {
            expect(await fs.readFile(inProject(entry), 'utf8')).toBe("export { view } from './nested/view.js';\n");
        }
        for (const file of Object.keys(expectedSources)) {
            expect(await fs.pathExists(inProject(file)), `Installed file ${file}`).toBe(true);
        }

        const compiled = await runTestProcess(project, process.execPath, [tscPath, '--noEmit', '--project', 'tsconfig.json']);
        expect(compiled.code, compiled.stderr || compiled.stdout).toBe(0);
        if (options.baseUrl !== undefined || options.relativeSpecifiers) {
            await Promise.all([
                fs.writeFile(inProject('index.html'), '<script type="module" src="/src/main.ts"></script>'),
                fs.writeFile(inProject('src/main.ts'), `import { view } from '/${entry}';\nconsole.log(view);\n`),
            ]);
            const built = await runTestProcess(project, process.execPath, [vitePath, 'build']);
            expect(built.code, built.stderr || built.stdout).toBe(0);
            expect(await fs.pathExists(inProject('dist/index.html'))).toBe(true);
        }

        const diff = await cli(['diff', name]);
        expect(diff.code, diff.stderr || diff.stdout).toBe(0);
        expect(diff.stdout).toContain('1 up-to-date');

        if (options.relativeSpecifiers) {
            const original = await fs.readFile(inProject(view), 'utf8');
            const newReference = "\nexport { format as alternate } from '../../../../lib/format';\n";
            const targetPrefix = options.transitiveFiles ? '../../../../../' : '../../../../';
            if (options.transitiveFiles) expect(original).toContain(`from '${targetPrefix}tools/format-entry'`);
            const updated = original + `\nexport { format as alternate } from '${targetPrefix}tools/format';\n`;
            await writeRegistryFiles(files.map(file => file.path === expectedSources[view]
                ? { ...file, content: file.content + newReference } : file));
            await fs.writeJson(configPath, {
                ...config,
                aliases: { ...aliases, components: 'src/future/widgets', utils: 'src/foundation/classnames' },
            });
            await fs.writeFile(inProject(view), updated);
            const historicalDiff = await cli(['diff', name, '--no-cache']);
            expect(historicalDiff.code, historicalDiff.stderr || historicalDiff.stdout).toBe(0);
            expect(historicalDiff.stdout).toContain('1 up-to-date');

            await fs.writeJson(configPath, config);
            await fs.writeFile(inProject(view), original);
            const update = await cli(['update', name, '--yes', '--no-cache']);
            expect(update.code, update.stderr || update.stdout).toBe(0);
            expect(await fs.readFile(inProject(view), 'utf8')).toBe(updated);
        }

        const manifestPath = inProject('.brutx/manifest.json');
        const manifest = await fs.readJson(manifestPath) as BrutxManifest;
        const installed = manifest.components[name];
        const installedDependency = manifest.components[dependencyName];
        expect([...installed.files, ...(installedDependency?.files ?? [])].sort()).toEqual(Object.keys(expectedSources).sort());
        const projections = { ...installed.baselineProjections, ...installedDependency?.baselineProjections };
        expect(Object.fromEntries(Object.entries(projections).map(([target, projection]) => [target, projection.registryPath])))
            .toEqual(expectedSources);

        const removed = [view, utils, ...(options.nestedUtils ? [helper, sibling] : [format])];
        const installedContents = new Map<string, string>();
        for (const file of removed) {
            installedContents.set(file, await fs.readFile(inProject(file), 'utf8'));
            await fs.unlink(inProject(file));
            const owner = file === format && options.transitiveFiles ? installedDependency : installed;
            await fs.unlink(inProject(owner.baselines![file]));
        }
        const repaired = await cli(['doctor', '--rule', 'integrity.manifest-files', '--fix', '--yes', '--offline']);
        expect(repaired.code, repaired.stderr || repaired.stdout).toBe(0);
        for (const [file, content] of installedContents) {
            expect(await fs.readFile(inProject(file), 'utf8'), file).toBe(content);
        }
        const repairedManifest = await fs.readJson(manifestPath) as BrutxManifest;
        expect(repairedManifest.components[name].files).toEqual(installed.files);
        expect(repairedManifest.components[name].baselineProjections).toEqual(installed.baselineProjections);
        if (options.transitiveFiles) expect(repairedManifest.components[dependencyName]).toEqual(installedDependency);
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

    it('builds filesystem aliases in Vite when baseUrl matches the configured locations', async test => {
        await verifyConsumer(test, { components: 'src/kit', utils: 'src/tools/classnames', composables: 'src/hooks' }, { baseUrl: '.' });
    });

    it('builds and repairs Registry-relative imports across installation directories', async test => {
        await verifyConsumer(test, { components: 'src/kit', utils: 'src/tools/classnames', composables: 'src/hooks' }, { relativeSpecifiers: true });
    });

    it('builds and repairs Registry-relative imports to a separately installed dependency', async test => {
        await verifyConsumer(test, { components: 'src/design/kit', utils: 'src/tools/classnames', composables: 'src/hooks' }, {
            relativeSpecifiers: true, transitiveFiles: true,
        });
    });
});
