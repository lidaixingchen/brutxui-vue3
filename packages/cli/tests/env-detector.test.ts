import path from 'node:path';
import { describe, it, expect, beforeEach } from 'vitest';
import { MemoryFileSystemAdapter } from 'brutx-shared-vue/fs';
import {
    detectProjectType,
    detectPackageManager,
    detectWorkspaceRoot,
    getDefaultAliases,
    getTsConfigBaseUrlCandidate,
    getTsConfigPathCandidates,
    readTsConfig,
    clearProjectTypeCache,
} from '../src/lib/env-detector.js';

describe('env-detector', () => {
    let fs: MemoryFileSystemAdapter;
    const cwd = '/test-project';

    beforeEach(() => {
        fs = new MemoryFileSystemAdapter();
        clearProjectTypeCache();
    });

    describe('detectProjectType', () => {
        it('detects nuxt project when nuxt.config.ts exists', async () => {
            await fs.ensureDir(cwd);
            await fs.writeFile(`${cwd}/nuxt.config.ts`, 'export default {}');
            const type = await detectProjectType(cwd, fs);
            expect(type).toBe('nuxt');
        });

        it('detects vite-vue-src when vue dependency is in package.json and src exists', async () => {
            await fs.ensureDir(`${cwd}/src`);
            await fs.writeJson(`${cwd}/package.json`, {
                dependencies: { vue: '^3.5.0' },
            });
            const type = await detectProjectType(cwd, fs);
            expect(type).toBe('vite-vue-src');
        });

        it('detects vite-vue when vue dependency is in package.json without src', async () => {
            await fs.ensureDir(cwd);
            await fs.writeJson(`${cwd}/package.json`, {
                dependencies: { vue: '^3.5.0' },
            });
            const type = await detectProjectType(cwd, fs);
            expect(type).toBe('vite-vue');
        });

        it('returns unknown when neither nuxt nor vue is present', async () => {
            await fs.ensureDir(cwd);
            await fs.writeJson(`${cwd}/package.json`, {
                dependencies: { react: '^18.0.0' },
            });
            const type = await detectProjectType(cwd, fs);
            expect(type).toBe('unknown');
        });
    });

    describe('detectPackageManager', () => {
        it('detects pnpm when pnpm-lock.yaml is present', async () => {
            await fs.ensureDir(cwd);
            await fs.writeFile(`${cwd}/pnpm-lock.yaml`, '');
            const pm = await detectPackageManager(cwd, fs);
            expect(pm).toBe('pnpm');
        });

        it('detects bun when bun.lock is present', async () => {
            await fs.ensureDir(cwd);
            await fs.writeFile(`${cwd}/bun.lock`, '');
            const pm = await detectPackageManager(cwd, fs);
            expect(pm).toBe('bun');
        });

        it('falls back when the only lockfile is the retired Bun binary lockfile', async () => {
            await fs.ensureDir(cwd);
            await fs.writeFile(`${cwd}/bun.lockb`, '');
            expect(await detectPackageManager(cwd, fs)).toBe('npm');
        });

        it.each(['pnpm', 'yarn', 'npm', 'bun'])('uses a declared %s before a lockfile in the same directory', async manager => {
            await fs.ensureDir(cwd);
            await fs.writeJson(`${cwd}/package.json`, { packageManager: `${manager}@1.2.0` });
            await fs.writeFile(`${cwd}/pnpm-lock.yaml`, '');

            expect(await detectPackageManager(cwd, fs)).toBe(manager);
        });

        it('walks from the target directory to a workspace declaration', async () => {
            const app = `${cwd}/apps/web`;
            await fs.ensureDir(app);
            await fs.writeJson(`${cwd}/package.json`, { packageManager: 'bun@1.2.0', workspaces: ['apps/*'] });
            await fs.writeJson(`${app}/package.json`, { name: 'web' });

            expect(await detectPackageManager(app, fs)).toBe('bun');

            await fs.writeFile(`${app}/yarn.lock`, '');
            expect(await detectPackageManager(app, fs)).toBe('yarn');
        });

        it.each(['package-lock.json', 'npm-shrinkwrap.json'])('uses a local %s before searching ancestors', async lockfile => {
            const app = `${cwd}/apps/web`;
            await fs.ensureDir(app);
            await fs.writeJson(`${cwd}/package.json`, { packageManager: 'bun@1.2.0' });
            await fs.writeJson(`${app}/package.json`, { name: 'web' });
            await fs.writeJson(`${app}/${lockfile}`, {});

            expect(await detectPackageManager(app, fs)).toBe('npm');

            await fs.writeJson(`${app}/package.json`, { packageManager: 'yarn@4.5.0' });
            expect(await detectPackageManager(app, fs)).toBe('yarn');
        });

        it('detects yarn when yarn.lock is present', async () => {
            await fs.ensureDir(cwd);
            await fs.writeFile(`${cwd}/yarn.lock`, '');
            const pm = await detectPackageManager(cwd, fs);
            expect(pm).toBe('yarn');
        });

        it('defaults to npm when no lockfile exists', async () => {
            await fs.ensureDir(cwd);
            const pm = await detectPackageManager(cwd, fs);
            expect(pm).toBe('npm');
        });
    });

    describe('detectWorkspaceRoot', () => {
        it('detects pnpm-workspace.yaml in parent directory', async () => {
            const root = '/workspace-root';
            const sub = `${root}/packages/app`;
            await fs.ensureDir(sub);
            await fs.writeFile(`${root}/pnpm-workspace.yaml`, "packages:\n  - 'packages/*'");

            const detected = await detectWorkspaceRoot(sub, fs);
            expect(detected).toBe(path.resolve(root));
        });

        it('returns null when no workspace indicators exist', async () => {
            await fs.ensureDir(cwd);
            const detected = await detectWorkspaceRoot(cwd, fs);
            expect(detected).toBeNull();
        });
    });

    describe('readTsConfig', () => {
        it('substitutes a single literal capture and keeps valid fallback targets in order', async () => {
            await fs.writeJson(`${cwd}/tsconfig.json`, {
                compilerOptions: { paths: { '@web/*': ['./invalid/*/*', './src/*', './shared/index.ts'] } },
            });
            const config = await readTsConfig(cwd, fs);
            expect(getTsConfigPathCandidates('@web/$&/card', cwd, config)).toEqual([
                path.resolve(cwd, 'src/$&/card'),
                path.resolve(cwd, 'shared/index.ts'),
            ]);
        });

        it.each([
            { specifier: '@workspace/config', manifest: { tsconfig: 'config/base.json' } },
            { specifier: '@workspace/config/config/base', manifest: {} },
            { specifier: '@workspace/config/config/base.json', manifest: {} },
            { specifier: '@workspace/config/config', manifest: {} },
            { specifier: '@workspace/config/presets/base', manifest: { exports: { './presets/*': './config/*.json' } } },
            {
                specifier: '@workspace/config',
                manifest: { exports: { require: './config/base.json', default: './tsconfig.json' } },
            },
        ])('uses the declaring directory for $specifier from an ancestor package', async ({ specifier, manifest }) => {
            const app = `${cwd}/apps/web`;
            const packageDir = `${cwd}/node_modules/@workspace/config`;
            await fs.writeJson(`${app}/tsconfig.json`, { extends: specifier });
            await fs.writeJson(`${packageDir}/package.json`, manifest);
            await fs.writeJson(`${packageDir}/tsconfig.json`, { compilerOptions: { target: 'ES2020' } });
            const inherited = { compilerOptions: { paths: { '@web/*': ['../../../../apps/web/client/src/*'] } } };
            await fs.writeJson(`${packageDir}/config/base.json`, inherited);
            await fs.writeJson(`${packageDir}/config/tsconfig.json`, inherited);

            const config = await readTsConfig(app, fs);
            expect(config?.pathOrigins.paths).toBe(path.resolve(packageDir, 'config'));
            expect(getTsConfigPathCandidates('@web/components', app, config)).toEqual([path.resolve(app, 'client/src/components')]);
        });

        it('continues searching ancestors when the nearest package does not provide a config', async () => {
            const app = `${cwd}/apps/web`;
            await fs.writeJson(`${app}/tsconfig.json`, { extends: 'shared-config' });
            await fs.writeJson(`${app}/node_modules/shared-config/package.json`, { main: './index.js' });
            await fs.writeJson(`${app}/node_modules/shared-config/index.js`, { compilerOptions: { target: 'ES2020' } });
            await fs.writeJson(`${cwd}/node_modules/shared-config/tsconfig.json`, { compilerOptions: { target: 'ESNext' } });

            expect((await readTsConfig(app, fs))?.compilerOptions?.target).toBe('ESNext');
        });

        it('chooses a relative config file when a directory has the extensionless name', async () => {
            await fs.writeJson(`${cwd}/tsconfig.json`, { extends: './configs/tsconfig.base' });
            await fs.writeJson(`${cwd}/configs/tsconfig.base.json`, { compilerOptions: { target: 'ESNext' } });
            await fs.writeJson(`${cwd}/configs/tsconfig.base/tsconfig.json`, { compilerOptions: { target: 'ES2020' } });

            expect((await readTsConfig(cwd, fs))?.compilerOptions?.target).toBe('ESNext');
        });

        it('keeps inherited path origins at the resolved directory of a linked config package', async () => {
            const sourceConfig = `${cwd}/packages/config/base.json`;
            await fs.writeJson(sourceConfig, { compilerOptions: { paths: { '@web/*': ['../../apps/web/client/src/*'] } } });
            await fs.writeJson(`${cwd}/packages/config/package.json`, { tsconfig: './base.json' });
            await fs.ensureDir(`${cwd}/node_modules`);
            await fs.symlink(`${cwd}/packages/config`, `${cwd}/node_modules/shared-config`);
            const app = `${cwd}/apps/web`;
            await fs.writeJson(`${app}/tsconfig.json`, { extends: 'shared-config' });

            const config = await readTsConfig(app, fs);
            expect(config?.pathOrigins.paths).toBe(path.dirname(path.resolve(sourceConfig)));
            expect(getTsConfigPathCandidates('@web/components', app, config)).toEqual([path.resolve(app, 'client/src/components')]);
        });

        it('expands only the leading configDir template in inherited paths', async () => {
            const app = `${cwd}/apps/web`;
            const packageDir = `${cwd}/node_modules/shared-config`;
            await fs.writeJson(`${app}/tsconfig.json`, { extends: 'shared-config' });
            await fs.writeJson(`${packageDir}/tsconfig.json`, { extends: './config/runtime.json' });
            await fs.writeJson(`${packageDir}/config/runtime.json`, {
                compilerOptions: {
                    paths: { '@web/*': ['${configDir}/client/src/*', './fallback/*', './literal/${configDir}/*'] },
                },
            });

            const config = await readTsConfig(app, fs);
            expect(getTsConfigPathCandidates('@web/components', app, config)).toEqual([
                path.resolve(app, 'client/src/components'),
                path.resolve(packageDir, 'config/fallback/components'),
                path.resolve(packageDir, 'config/literal/${configDir}/components'),
            ]);
        });

        it('uses a templated baseUrl for relative targets alongside configDir paths', async () => {
            const app = `${cwd}/apps/web`;
            await fs.writeJson(`${app}/tsconfig.json`, { extends: '../../configs/base.json' });
            await fs.writeJson(`${cwd}/configs/base.json`, {
                compilerOptions: {
                    baseUrl: '${configDir}/client',
                    paths: { '@web/*': ['./src/*', '${configDir}/fallback/*'] },
                },
            });

            const config = await readTsConfig(app, fs);
            expect(getTsConfigBaseUrlCandidate('bare/module', app, config)).toBe(path.resolve(app, 'client/bare/module'));
            expect(getTsConfigPathCandidates('@web/components', app, config)).toEqual([
                path.resolve(app, 'client/src/components'),
                path.resolve(app, 'fallback/components'),
            ]);
        });

        it.each(['exclude', 'outDir', 'declarationDir'] as const)('selects the referenced app with inherited configDir scope and %s', async option => {
            await fs.writeJson(`${cwd}/tsconfig.json`, { files: [], references: [{ path: './configs' }, { path: './apps/client' }] });
            await fs.writeJson(`${cwd}/configs/tsconfig.json`, { extends: './presets/checks.json' });
            await fs.writeJson(`${cwd}/configs/presets/checks.json`, {
                compilerOptions: {
                    paths: { '@other/*': ['${configDir}/generated/*'] },
                    ...(option === 'exclude' ? {} : { [option]: '${configDir}/generated' }),
                },
                include: ['${configDir}/**/*.ts'],
                exclude: option === 'exclude' ? ['${configDir}/generated'] : undefined,
            });
            await fs.writeJson(`${cwd}/apps/client/tsconfig.json`, { extends: '../../configs/presets/app.json' });
            await fs.writeJson(`${cwd}/configs/presets/app.json`, {
                compilerOptions: { paths: { '@web/*': ['${configDir}/src/*'] } },
                files: ['${configDir}/src/main.ts'],
            });
            await fs.writeFile(`${cwd}/configs/generated/main.ts`, 'export {}');
            await fs.writeFile(`${cwd}/apps/client/src/main.ts`, 'export {}');

            const config = await readTsConfig(cwd, fs);
            expect(getTsConfigPathCandidates('@web/components', cwd, config)).toEqual([path.resolve(cwd, 'apps/client/src/components')]);
            expect(getTsConfigPathCandidates('@other/components', cwd, config)).toEqual([]);
        });

        it('reads and merges extends chain', async () => {
            await fs.ensureDir(cwd);
            await fs.writeJson(`${cwd}/tsconfig.base.json`, {
                compilerOptions: {
                    baseUrl: '.',
                    target: 'ESNext',
                },
            });
            await fs.writeJson(`${cwd}/tsconfig.json`, {
                extends: './tsconfig.base.json',
                compilerOptions: {
                    paths: {
                        '@/*': ['./src/*'],
                    },
                },
            });

            const tsConfig = await readTsConfig(cwd, fs);
            expect(tsConfig).not.toBeNull();
            expect(tsConfig?.compilerOptions?.target).toBe('ESNext');
            expect(tsConfig?.compilerOptions?.baseUrl).toBe('.');
            expect(tsConfig?.compilerOptions?.paths?.['@/*']).toEqual(['./src/*']);
        });

        it('uses the application project and keeps paths relative to their declaration', async () => {
            await fs.writeJson(`${cwd}/tsconfig.json`, {
                files: [],
                references: [
                    { path: './tsconfig.node.json' },
                    { path: './configs/client' },
                    { path: './tsconfig.tests.json' },
                    { path: './tsconfig.build.json' },
                ],
            });
            await fs.writeJson(`${cwd}/configs/base.json`, {
                compilerOptions: { paths: { '@web/*': ['../src/client/*'] } },
                include: ['../src/client/**/*'],
            });
            await fs.writeJson(`${cwd}/configs/client/tsconfig.json`, { extends: '../base.json' });
            await fs.writeJson(`${cwd}/tsconfig.node.json`, {
                compilerOptions: { paths: { '@node/*': ['./tools/*'] } },
                include: ['vite.config.ts'],
            });
            await fs.writeJson(`${cwd}/tsconfig.tests.json`, {
                compilerOptions: { paths: { '@spec/*': ['./src/*'] } },
                include: ['src/**/*.vue'],
            });
            await fs.writeJson(`${cwd}/tsconfig.build.json`, {
                compilerOptions: { paths: { '@build/*': ['./src/scripts/*'] } },
                include: ['src/scripts/**/*'],
            });
            await fs.writeFile(`${cwd}/src/client/App.vue`, '<template />');
            await fs.writeFile(`${cwd}/src/scripts/build.ts`, 'export {}');

            expect((await getDefaultAliases(cwd, fs)).components).toBe('@web/components');
            const config = await readTsConfig(cwd, fs);
            expect(getTsConfigPathCandidates('@web/components', cwd, config)).toEqual([path.resolve(cwd, 'src/client/components')]);
            expect(getTsConfigPathCandidates('@node/components', cwd, config)).toEqual([]);
        });

        it('keeps explicit entry paths when a referenced application has different paths', async () => {
            await fs.writeJson(`${cwd}/tsconfig.json`, {
                files: [],
                references: [{ path: './tsconfig.app.json' }],
                compilerOptions: { paths: { '@entry/*': ['./src/entry/*'] } },
            });
            await fs.writeJson(`${cwd}/tsconfig.app.json`, {
                compilerOptions: { paths: { '@app/*': ['./src/client/*'] } },
                include: ['src/client/**/*'],
            });

            expect((await getDefaultAliases(cwd, fs)).components).toBe('@entry/components');
            const config = await readTsConfig(cwd, fs);
            expect(getTsConfigPathCandidates('@entry/components', cwd, config)).toEqual([path.resolve(cwd, 'src/entry/components')]);
        });

        it('keeps the default aliases when application projects are ambiguous', async () => {
            await fs.writeJson(`${cwd}/tsconfig.json`, {
                files: [],
                references: [{ path: './tsconfig.app.json' }, { path: './tsconfig.admin.json' }],
            });
            await fs.writeJson(`${cwd}/tsconfig.app.json`, {
                compilerOptions: { paths: { '@web/*': ['./src/client/*'] } },
                include: ['src/client/**/*'],
            });
            await fs.writeJson(`${cwd}/tsconfig.admin.json`, {
                compilerOptions: { paths: { '@admin/*': ['./src/admin/*'] } },
                include: ['src/admin/**/*'],
            });
            await fs.writeFile(`${cwd}/src/client/App.vue`, '<template />');
            await fs.writeFile(`${cwd}/src/admin/App.vue`, '<template />');

            expect((await getDefaultAliases(cwd, fs)).components).toBe('@/components');
        });

        it.each(['exclude', 'outDir'] as const)('uses the effective source scope when a base config sets %s', async option => {
            await fs.writeJson(`${cwd}/tsconfig.json`, {
                files: [],
                references: [{ path: './tsconfig.checks.json' }, { path: './configs/client' }],
            });
            await fs.writeJson(`${cwd}/configs/checks.json`, {
                compilerOptions: {
                    paths: { '@spec/*': ['../src/checks/*'] },
                    outDir: option === 'outDir' ? '../src/client' : undefined,
                },
                include: ['../src/**/*.ts'],
                exclude: option === 'exclude' ? ['../src/client'] : undefined,
            });
            await fs.writeJson(`${cwd}/tsconfig.checks.json`, { extends: './configs/checks.json' });
            await fs.writeJson(`${cwd}/configs/client/tsconfig.json`, {
                compilerOptions: { paths: { '@web/*': ['../../src/client/*'] } },
                include: ['../../src/client/**/*.ts'],
            });
            await fs.writeFile(`${cwd}/src/client/main.ts`, 'export {}');
            await fs.writeFile(`${cwd}/src/checks/fixture.ts`, 'export {}');
            await fs.writeFile(`${cwd}/src/checks/fixture.spec.ts`, 'export {}');

            expect((await getDefaultAliases(cwd, fs)).components).toBe('@web/components');
            const config = await readTsConfig(cwd, fs);
            expect(getTsConfigPathCandidates('@web/components', cwd, config)).toEqual([path.resolve(cwd, 'src/client/components')]);
        });

        it('does not use mappings from a solution with only tooling projects', async () => {
            await fs.writeJson(`${cwd}/tsconfig.json`, {
                files: [],
                references: [{ path: './tsconfig.tooling.json' }, { path: './tsconfig.checks.json' }],
            });
            await fs.writeJson(`${cwd}/tsconfig.tooling.json`, {
                compilerOptions: { paths: { '@tools/*': ['./src/*'] } },
                include: ['src/**/*'],
            });
            await fs.writeJson(`${cwd}/tsconfig.checks.json`, {
                compilerOptions: { paths: { '@checks/*': ['./src/*'] } },
                include: ['src/**/*.spec.ts'],
            });

            expect((await getDefaultAliases(cwd, fs)).components).toBe('@/components');
        });

        it('finds a nested application project through repeated references', async () => {
            await fs.writeJson(`${cwd}/tsconfig.json`, {
                files: [],
                references: [{ path: './tsconfig.projects.json' }],
            });
            await fs.writeJson(`${cwd}/tsconfig.projects.json`, {
                files: [],
                references: [{ path: './tsconfig.app.json' }, { path: './tsconfig.app.json' }],
            });
            await fs.writeJson(`${cwd}/tsconfig.app.json`, {
                compilerOptions: { paths: { '@web/*': ['./src/client/*'] } },
            });
            await fs.writeFile(`${cwd}/src/client/App.vue`, '<template />');

            expect((await getDefaultAliases(cwd, fs)).components).toBe('@web/components');
        });
    });
});
