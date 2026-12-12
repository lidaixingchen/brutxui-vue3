import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs-extra';
import os from 'os';
import path from 'path';
import type { ProjectType } from '../src/lib/types.js';
import { registryAdd } from '../src/commands/registry.js';
import { ProjectContext } from '../src/lib/project-context.js';
import {
    initializeProjectFiles,
    applyProjectInitializationFiles,
    injectNuxtConfig,
    planProjectInitializationFiles,
    type ProjectInitializationSettings,
} from '../src/lib/services/init-service.js';
import {
    BRUTX_CSS_START_MARKER,
    BRUTX_CSS_END_MARKER,
} from '../src/lib/constants.js';
import { diagnose } from '../src/lib/services/diagnostic-service.js';

const defaultSettings: ProjectInitializationSettings = {
    tailwind: {
        config: '',
        css: 'src/index.css',
    },
    aliases: {
        components: '@/components',
        utils: '@/lib/utils',
        composables: '@/composables',
    },
};

async function createTmpProject(): Promise<string> {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'brutx-init-service-'));
    await fs.ensureDir(path.join(tmpDir, 'src'));
    await fs.writeJson(path.join(tmpDir, 'package.json'), {
        dependencies: {
            vue: '^3.5.0',
            tailwindcss: '^4.0.0',
        },
    });
    await fs.writeJson(path.join(tmpDir, 'tsconfig.json'), {
        compilerOptions: {
            baseUrl: '.',
            paths: { '@/*': ['./src/*'] },
        },
    });
    return tmpDir;
}

describe('init service', () => {
    let tmpDir: string;

    beforeEach(async () => {
        tmpDir = await createTmpProject();
    });

    afterEach(async () => {
        vi.restoreAllMocks();
        await fs.remove(tmpDir);
    });

    it('injects missing Nuxt components and css entries', () => {
        const result = injectNuxtConfig(
            'export default defineNuxtConfig({\n})\n',
            { cssPath: 'assets/css/main.css', componentsRelDir: 'components' },
        );

        expect(result.content).toContain("components: ['~/components']");
        expect(result.content).toContain("css: ['assets/css/main.css']");
    });

    it('leaves unsupported project configuration intact before applying initialization files', async () => {
        const configPath = path.join(tmpDir, 'components.json');
        const original = '{ "$version": 0, "extension": true }';
        await fs.writeFile(configPath, original);

        await expect(initializeProjectFiles({
            cwd: tmpDir,
            projectType: 'vite-vue-src',
            settings: defaultSettings,
        })).rejects.toMatchObject({ code: 'CONFIG_INVALID', message: expect.stringContaining('"$version"') });

        expect(await fs.readFile(configPath, 'utf-8')).toBe(original);
        expect(await fs.pathExists(path.join(tmpDir, defaultSettings.tailwind.css))).toBe(false);
    });

    it.each(['stale', 'omitted'] as const)('preserves the latest registry and extension fields when the configuration snapshot is %s', async (snapshot) => {
        const options = { cwd: tmpDir, projectType: 'vite-vue-src' as const, settings: defaultSettings };
        const { config } = await initializeProjectFiles(options);
        const registry = 'https://example.invalid/registry';
        const configPath = path.join(tmpDir, 'components.json');
        const raw = {
            ...config,
            projectExtension: { enabled: true },
            tailwind: { ...config.tailwind, customTheme: 'custom' },
            aliases: { ...config.aliases, custom: '@/custom' },
        };
        await fs.writeJson(configPath, raw);
        await registryAdd(registry, { cwd: tmpDir });

        const result = await initializeProjectFiles({
            ...options,
            ...(snapshot === 'stale' ? { existingConfig: config } : {}),
        });

        expect(result.config.registries).toEqual([registry]);
        expect(await fs.readJson(configPath)).toEqual({ ...raw, registries: [registry] });
    });

    it('merges explicit setup changes with newer CSS paths and aliases', async () => {
        const options = { cwd: tmpDir, projectType: 'vite-vue-src' as const, settings: defaultSettings };
        const { config } = await initializeProjectFiles(options);
        const updated = {
            ...config,
            tailwind: { ...config.tailwind, css: 'src/new.css', tokensFile: 'src/new-tokens.css' },
            aliases: { ...config.aliases, utils: '@/new/utils', locales: '@/languages' },
            sharedBase: '@/shared',
        };
        const configPath = path.join(tmpDir, 'components.json');
        await fs.writeJson(configPath, updated);
        const result = await initializeProjectFiles({
            ...options,
            existingConfig: config,
            settings: { ...defaultSettings, aliases: { ...defaultSettings.aliases, components: '@/widgets' } },
        });

        expect(await fs.readJson(configPath)).toEqual({
            ...updated,
            aliases: { ...updated.aliases, components: '@/widgets' },
        });
        expect(result.utilsPath).toBe(path.join(tmpDir, 'src/shared/utils.ts'));
        expect(result.componentsDir).toBe(path.join(tmpDir, 'src/widgets'));
        expect(await fs.readFile(path.join(tmpDir, updated.tailwind.css), 'utf-8')).toContain('@import "./new-tokens.css"');
    });

    it('uses the supplied settings after the previous configuration has been removed', async () => {
        const options = { cwd: tmpDir, projectType: 'vite-vue-src' as const, settings: defaultSettings };
        await initializeProjectFiles(options);
        await registryAdd('https://example.invalid/registry', { cwd: tmpDir });
        const configPath = path.join(tmpDir, 'components.json');
        const existingConfig = await fs.readJson(configPath);
        await fs.unlink(configPath);

        const result = await initializeProjectFiles({ ...options, existingConfig });

        expect(result.config.registries).toBeUndefined();
        expect(await fs.readJson(configPath)).toEqual(result.config);
    });

    it('publishes the configuration to the caller context after initialization succeeds', async () => {
        const context = await ProjectContext.loadUninitialized(tmpDir, { configOverride: null });
        await fs.writeJson(path.join(tmpDir, 'tsconfig.json'), {
            compilerOptions: { paths: { '@/*': ['./new/*'] } },
        });
        const obstruction = path.join(tmpDir, 'new/components/ui');
        await fs.outputFile(obstruction, 'occupied');
        const options = { cwd: tmpDir, context, projectType: 'vite-vue-src' as const, settings: defaultSettings };
        const configPath = path.join(tmpDir, 'components.json');

        await expect(initializeProjectFiles(options)).rejects.toMatchObject({ code: 'WRITE_FAILED' });
        expect(context.isConfigured).toBe(false);
        expect(await context.resolveAliasPath('@/components')).toBe(path.join(tmpDir, 'src/components'));
        expect(await fs.pathExists(configPath)).toBe(false);
        expect(await fs.readFile(obstruction, 'utf-8')).toBe('occupied');

        await fs.unlink(obstruction);
        const result = await initializeProjectFiles(options);
        expect(context.config).toEqual(result.config);
        expect(context.config).toEqual(await fs.readJson(configPath));
        expect(await context.resolveAliasPath('@/components')).toBe(path.join(tmpDir, 'new/components'));
    });

    it.each(['committed', 'cleanup interrupted'] as const)('publishes the alias environment used for a %s initialization', async state => {
        const configPath = path.join(tmpDir, 'tsconfig.json');
        const writeAliases = (directory: string) => fs.writeJson(configPath, {
            compilerOptions: { paths: { '@/*': [`./${directory}/*`] } },
        });
        await writeAliases('old');
        const context = await ProjectContext.loadUninitialized(tmpDir, { configOverride: null });
        const transaction = context.createTransaction();
        await writeAliases('new');

        if (state === 'cleanup interrupted') {
            await fs.outputFile(path.join(tmpDir, 'new/styles.css'), '@import "tailwindcss";\n');
            const mkdtemp = context.fs.mkdtemp.bind(context.fs);
            const remove = context.fs.remove.bind(context.fs);
            let backupDirectory: string | undefined;
            vi.spyOn(context.fs, 'mkdtemp').mockImplementation(async prefix => {
                backupDirectory = await mkdtemp(prefix);
                return backupDirectory;
            });
            vi.spyOn(context.fs, 'remove').mockImplementation(async (target, options) => {
                if (target === backupDirectory) {
                    backupDirectory = undefined;
                    throw new Error('backup cleanup interrupted');
                }
                await remove(target, options);
            });
        }

        try {
            const settings = { ...defaultSettings, tailwind: { ...defaultSettings.tailwind, css: '@/styles.css' } };
            const task = initializeProjectFiles({
                cwd: tmpDir, context, transaction, projectType: 'vite-vue-src', settings,
            });
            if (state === 'cleanup interrupted') {
                await expect(task).rejects.toMatchObject({ committed: true, transaction });
            } else {
                await expect(task).resolves.toMatchObject({ utilsPath: path.join(tmpDir, 'new/lib/utils.ts') });
            }

            expect(context.config).toEqual(await fs.readJson(path.join(tmpDir, 'components.json')));
            expect(await context.resolveAliasPath('@/lib/utils')).toBe(path.join(tmpDir, 'new/lib/utils'));
            expect(await context.resolveStyleFilePath()).toBe(path.join(tmpDir, 'new/styles.css'));
            expect(await context.resolveProjectUtilityFile()).toMatchObject({
                path: path.join(tmpDir, 'new/lib/utils.ts'),
                exists: true,
            });
        } finally {
            await transaction.rollback();
        }
    });

    it('rejects a context from another project before initialization', async () => {
        const another = path.join(tmpDir, 'another');
        await fs.ensureDir(another);
        const context = await ProjectContext.loadUninitialized(tmpDir, { configOverride: null });

        await expect(initializeProjectFiles({
            cwd: another, context, projectType: 'vite-vue-src', settings: defaultSettings,
        })).rejects.toThrow(/project context/i);
        expect(context.isConfigured).toBe(false);
        expect(await fs.pathExists(path.join(another, 'components.json'))).toBe(false);
    });

    it('stores the normalized CSS entry used by initialization', async () => {
        const tailwind = { ...defaultSettings.tailwind, css: `  ${defaultSettings.tailwind.css}  ` };
        const result = await initializeProjectFiles({
            cwd: tmpDir, projectType: 'vite-vue-src', settings: { ...defaultSettings, tailwind },
        });

        expect(result.config.tailwind.css).toBe(defaultSettings.tailwind.css);
        expect(await fs.readJson(path.join(tmpDir, 'components.json'))).toEqual(result.config);
        expect(await fs.readFile(path.join(tmpDir, result.config.tailwind.css), 'utf-8')).toContain(BRUTX_CSS_START_MARKER);
    });

    it.each(['direct', 'hard link'] as const)('rejects a CSS target that shares the project configuration through a %s path', async (kind) => {
        const options = { cwd: tmpDir, projectType: 'vite-vue-src' as const, settings: defaultSettings };
        const { config } = await initializeProjectFiles(options);
        const configPath = path.join(tmpDir, 'components.json');
        const css = kind === 'direct' ? 'components.json' : 'src/config.css';
        const updated = { ...config, tailwind: { ...config.tailwind, css } };
        await fs.writeJson(configPath, updated);
        if (kind === 'hard link') await fs.link(configPath, path.join(tmpDir, css));

        await expect(initializeProjectFiles({ ...options, settings: { ...defaultSettings, tailwind: updated.tailwind } }))
            .rejects.toMatchObject({ code: 'ACTION_CONFLICT', message: expect.stringContaining('Project configuration') });
        expect(await fs.readJson(configPath)).toEqual(updated);
    });

    it('rejects CSS and utility outputs with a shared future file target', async () => {
        const settings = { ...defaultSettings, tailwind: { config: '', css: 'src/lib/utils.ts' } };
        await expect(initializeProjectFiles({ cwd: tmpDir, projectType: 'vite-vue-src', settings }))
            .rejects.toMatchObject({ code: 'ACTION_CONFLICT', message: expect.stringContaining('Utility helper') });
        expect(await fs.pathExists(path.join(tmpDir, 'components.json'))).toBe(false);
        expect(await fs.pathExists(path.join(tmpDir, settings.tailwind.css))).toBe(false);
    });

    it('preserves the main stylesheet when future token and CSS names are equivalent on disk', async () => {
        const settings = {
            ...defaultSettings,
            tailwind: { config: '', css: 'src/groß.css', tokensFile: 'src/gross.css' },
        };
        const result = await initializeProjectFiles({ cwd: tmpDir, projectType: 'vite-vue-src', settings });
        const cssPath = path.join(tmpDir, settings.tailwind.css);
        const tokensPath = path.join(tmpDir, settings.tailwind.tokensFile);
        const oneFile = (await fs.stat(cssPath)).ino === (await fs.stat(tokensPath)).ino;
        const css = await fs.readFile(cssPath, 'utf8');
        expect(css).toContain('@import "tailwindcss";');
        expect(result.config.tailwind.tokensFile).toBe(oneFile ? undefined : settings.tailwind.tokensFile);
        expect(await fs.readFile(tokensPath, 'utf8')).toContain(BRUTX_CSS_START_MARKER);
    });

    it('inlines tokens when a directory link makes the missing CSS targets identical', async () => {
        await fs.symlink(path.join(tmpDir, 'src'), path.join(tmpDir, 'styles'), 'junction');
        const settings = {
            ...defaultSettings,
            tailwind: { config: '', css: 'src/index.css', tokensFile: 'styles/index.css' },
        };
        const result = await initializeProjectFiles({ cwd: tmpDir, projectType: 'vite-vue-src', settings });

        expect(result.config.tailwind.tokensFile).toBeUndefined();
        const css = await fs.readFile(path.join(tmpDir, settings.tailwind.css), 'utf-8');
        expect(css).toContain('@import "tailwindcss";');
        expect(css).toContain(BRUTX_CSS_START_MARKER);
        expect(css).not.toContain('@import "../styles/index.css";');
    });

    it.skipIf(process.platform === 'win32')('preserves existing inline tokens and removes the self-import while initializing a symlinked tokens path', async () => {
        const css = defaultSettings.tailwind.css;
        const mainPath = path.join(tmpDir, css);
        const tokensFile = 'src/tokens.css';
        const tokensPath = path.join(tmpDir, tokensFile);
        const customTokens = `${BRUTX_CSS_START_MARKER}\n@theme { --color-brutal-bg: red; }\n${BRUTX_CSS_END_MARKER}`;
        await fs.writeFile(mainPath, `@import "tailwindcss";\n@import "./tokens.css";\n${customTokens}\n`);
        await fs.symlink(mainPath, tokensPath, 'file');
        const settings = { ...defaultSettings, tailwind: { ...defaultSettings.tailwind, tokensFile } };
        const context = await ProjectContext.loadUninitialized(tmpDir);
        const transaction = context.createTransaction();

        try {
            await transaction.lockProjectWrites();
            const plan = await planProjectInitializationFiles({
                cwd: tmpDir, projectType: 'vite-vue-src', settings, fs: context.fs, preserveExisting: true,
            });
            await applyProjectInitializationFiles(plan, transaction, context.fs);
            await transaction.commit();
        } finally {
            await transaction.rollback();
        }

        const content = await fs.readFile(mainPath, 'utf-8');
        expect(content).toContain(customTokens);
        expect(content).not.toContain('@import "./tokens.css";');
        expect((await fs.readJson(path.join(tmpDir, 'components.json'))).tailwind.tokensFile).toBeUndefined();
        expect((await fs.lstat(tokensPath)).isSymbolicLink()).toBe(true);
        expect((await diagnose({ cwd: tmpDir, ruleIds: ['tailwind.tokens'] })).checks[0].status).toBe('pass');
    });

    it('creates config, utility helper, components directory, and Tailwind v4 styles', async () => {
        const onUtilityHelper = vi.fn();
        const onComponentsDirectory = vi.fn();
        const onStyles = vi.fn();

        const result = await initializeProjectFiles({
            cwd: tmpDir,
            projectType: 'vite-vue-src',
            settings: defaultSettings,
            callbacks: {
                onUtilityHelper,
                onComponentsDirectory,
                onStyles,
            },
        });

        expect(result.config.tailwind.css).toBe('src/index.css');
        expect(result.utilsCreated).toBe(true);
        expect(result.stylesAdded).toBe(true);
        expect(result.nuxt.status).toBe('skipped');

        expect(await fs.pathExists(path.join(tmpDir, 'components.json'))).toBe(true);
        expect(await fs.pathExists(path.join(tmpDir, 'src', 'lib', 'utils.ts'))).toBe(true);
        expect(await fs.pathExists(path.join(tmpDir, 'src', 'components', 'ui'))).toBe(true);

        const css = await fs.readFile(path.join(tmpDir, 'src', 'index.css'), 'utf-8');
        expect(css).toContain('@import "tailwindcss"');
        expect(css).toContain('--color-brutal-bg');

        expect(onUtilityHelper).toHaveBeenCalledWith(expect.objectContaining({ created: true }));
        expect(onComponentsDirectory).toHaveBeenCalledWith(expect.objectContaining({
            path: path.join(tmpDir, 'src', 'components'),
        }));
        expect(onStyles).toHaveBeenCalledWith({ cssPath: 'src/index.css', added: true });
    });

    it('injects styles when CSS lacks markers even if it contains legacy tokens', async () => {
        await fs.ensureDir(path.join(tmpDir, 'src', 'lib'));
        await fs.writeFile(path.join(tmpDir, 'src', 'lib', 'utils.ts'), 'export const cn = () => "";\n', 'utf-8');
        await fs.writeFile(
            path.join(tmpDir, 'src', 'index.css'),
            '--color-brutal-bg: #fff;\n.bg-brutal-primary {}\n.animate-in {}\n',
            'utf-8'
        );

        const result = await initializeProjectFiles({
            cwd: tmpDir,
            projectType: 'vite-vue-src',
            settings: defaultSettings,
        });

        expect(result.utilsCreated).toBe(false);
        expect(result.stylesAdded).toBe(true);
        const css = await fs.readFile(path.join(tmpDir, 'src', 'index.css'), 'utf-8');
        expect(css).toContain(BRUTX_CSS_START_MARKER);
        expect(css).toContain(BRUTX_CSS_END_MARKER);
        expect(await fs.readFile(path.join(tmpDir, 'src', 'lib', 'utils.ts'), 'utf-8'))
            .toBe('export const cn = () => "";\n');
    });

    it('reports manual Nuxt configuration when defineNuxtConfig cannot be found', async () => {
        const onNuxtConfig = vi.fn();
        await fs.writeFile(path.join(tmpDir, 'nuxt.config.ts'), 'export default {}\n', 'utf-8');

        const result = await initializeProjectFiles({
            cwd: tmpDir,
            projectType: 'nuxt' satisfies ProjectType,
            settings: {
                ...defaultSettings,
                tailwind: {
                    config: '',
                    css: 'assets/css/main.css',
                },
            },
            callbacks: {
                onNuxtConfig,
            },
        });

        expect(result.nuxt).toMatchObject({
            configured: false,
            status: 'manual-required',
            cssPath: 'assets/css/main.css',
            componentsRelDir: 'src/components',
            configFile: 'nuxt.config.ts',
        });
        expect(onNuxtConfig).toHaveBeenCalledWith(result.nuxt);
        expect(await fs.readFile(path.join(tmpDir, 'nuxt.config.ts'), 'utf-8')).toBe('export default {}\n');
    });

    it('supports decoupled tokensFile mode by generating standalone token file and single import in main CSS', async () => {
        const decoupledSettings: ProjectInitializationSettings = {
            tailwind: {
                config: '',
                css: 'src/index.css',
                tokensFile: 'src/styles/brutx-tokens.css',
            },
            aliases: defaultSettings.aliases,
        };

        const result = await initializeProjectFiles({
            cwd: tmpDir,
            projectType: 'vite-vue-src',
            settings: decoupledSettings,
        });

        expect(result.stylesAdded).toBe(true);
        expect(result.config.tailwind.tokensFile).toBe('src/styles/brutx-tokens.css');
        const writtenConfig = await fs.readJson(path.join(tmpDir, 'components.json'));
        expect(writtenConfig.tailwind.tokensFile).toBe('src/styles/brutx-tokens.css');

        const tokensFilePath = path.join(tmpDir, 'src', 'styles', 'brutx-tokens.css');
        expect(await fs.pathExists(tokensFilePath)).toBe(true);
        const tokensContent = await fs.readFile(tokensFilePath, 'utf-8');
        expect(tokensContent).toContain(BRUTX_CSS_START_MARKER);
        expect(tokensContent).toContain('--color-brutal-bg');
        expect(tokensContent).toContain(BRUTX_CSS_END_MARKER);

        const mainCss = await fs.readFile(path.join(tmpDir, 'src', 'index.css'), 'utf-8');
        expect(mainCss).toContain('@import "tailwindcss";');
        expect(mainCss).toContain('@import "./styles/brutx-tokens.css";');
        expect(mainCss).not.toContain(BRUTX_CSS_START_MARKER);
    });

    it('cleans up legacy inline marker block in main CSS when initializing with tokensFile', async () => {
        const mainCssPath = path.join(tmpDir, 'src', 'index.css');
        await fs.writeFile(
            mainCssPath,
            `@import "tailwindcss";\n${BRUTX_CSS_START_MARKER}\n:root { --old: 1; }\n${BRUTX_CSS_END_MARKER}\nbody { margin: 0; }`
        );

        const decoupledSettings: ProjectInitializationSettings = {
            tailwind: {
                config: '',
                css: 'src/index.css',
                tokensFile: 'src/styles/brutx-tokens.css',
            },
            aliases: defaultSettings.aliases,
        };

        await initializeProjectFiles({
            cwd: tmpDir,
            projectType: 'vite-vue-src',
            settings: decoupledSettings,
        });

        const mainCss = await fs.readFile(mainCssPath, 'utf-8');
        expect(mainCss).not.toContain(BRUTX_CSS_START_MARKER);
        expect(mainCss).toContain('@import "./styles/brutx-tokens.css";');
        expect(mainCss).toContain('body { margin: 0; }');
    });

    it('safely falls back to inline mode when tokensFile points to the same file as main CSS (alias or path)', async () => {
        const selfRefSettings: ProjectInitializationSettings = {
            tailwind: {
                config: '',
                css: 'src/index.css',
                tokensFile: '@/index.css', // 别名指向同一文件
            },
            aliases: defaultSettings.aliases,
        };

        const result = await initializeProjectFiles({
            cwd: tmpDir,
            projectType: 'vite-vue-src',
            settings: selfRefSettings,
        });

        expect(result.stylesAdded).toBe(true);
        expect(result.config.tailwind.tokensFile).toBeUndefined();
        const writtenConfig = await fs.readJson(path.join(tmpDir, 'components.json'));
        expect(writtenConfig.tailwind.tokensFile).toBeUndefined();

        const mainCss = await fs.readFile(path.join(tmpDir, 'src', 'index.css'), 'utf-8');
        expect(mainCss).toContain(BRUTX_CSS_START_MARKER);
        expect(mainCss).toContain('--color-brutal-bg');
        expect(mainCss).not.toContain('@import "./index.css";');
        expect(mainCss).not.toContain('@import "@/index.css";');
    });

    it('safely treats whitespace-only tokensFile as unconfigured inline mode', async () => {
        const whitespaceSettings: ProjectInitializationSettings = {
            tailwind: {
                config: '',
                css: 'src/index.css',
                tokensFile: '   ',
            },
            aliases: defaultSettings.aliases,
        };

        const result = await initializeProjectFiles({
            cwd: tmpDir,
            projectType: 'vite-vue-src',
            settings: whitespaceSettings,
        });

        expect(result.stylesAdded).toBe(true);
        expect(result.config.tailwind.tokensFile).toBeUndefined();
        const writtenConfig = await fs.readJson(path.join(tmpDir, 'components.json'));
        expect(writtenConfig.tailwind.tokensFile).toBeUndefined();

        const mainCss = await fs.readFile(path.join(tmpDir, 'src', 'index.css'), 'utf-8');
        expect(mainCss).toContain(BRUTX_CSS_START_MARKER);
        expect(mainCss).toContain('--color-brutal-bg');
    });
});



describe('injectNuxtConfig root-key detection', () => {
    it('detects top-level components/css keys only (not nested objects)', () => {
        const content = `export default defineNuxtConfig({
    vite: { css: { preprocessorOptions: {} } },
})
`;
        const result = injectNuxtConfig(content, { cssPath: 'assets/css/main.css', componentsRelDir: 'components' });
        // 嵌套对象 vite: { css } 不应被算作根级 css，根级缺少 components/css 时应注入
        expect(result.content).toContain("components: ['~/components']");
        expect(result.content).toContain("css: ['assets/css/main.css']");
    });

    it('ignores key literals inside comments and strings', () => {
        const content = `export default defineNuxtConfig({
    // components: ['~/fake']
    note: "css: []",
})
`;
        const result = injectNuxtConfig(content, { cssPath: 'assets/css/main.css', componentsRelDir: 'components' });
        // 注释与字符串里的字面量不应命中根级键，应注入
        expect(result.content).toContain("components: ['~/components']");
        expect(result.content).toContain("css: ['assets/css/main.css']");
    });

    it('does not re-inject when top-level keys already exist', () => {
        const content = `export default defineNuxtConfig({
    components: ['~/components'],
    css: ['assets/css/main.css'],
})
`;
        const result = injectNuxtConfig(content, { cssPath: 'assets/css/main.css', componentsRelDir: 'components' });
        expect(result).toMatchObject({ content, status: 'unchanged' });
    });

    it('recognizes top-level key with block comment before colon', () => {
        const content = `export default defineNuxtConfig({
    components /* 目录 */ : ['~/components'],
    css: ['assets/css/main.css'],
})
`;
        const result = injectNuxtConfig(content, { cssPath: 'assets/css/main.css', componentsRelDir: 'components' });
        expect(result).toMatchObject({ content, status: 'unchanged' });
    });

    it('handles comments before colon without ReDoS vulnerability', () => {
        const pathological = `export default defineNuxtConfig({
    components ${'/* *//* */'.repeat(25)} : ['~/components'],
})
`;
        const start = Date.now();
        const result = injectNuxtConfig(pathological, { cssPath: 'assets/css/main.css', componentsRelDir: 'components' });
        const duration = Date.now() - start;
        expect(duration).toBeLessThan(100);
        expect(result.content.match(/^\s*components\b/gm)).toHaveLength(1);
        expect(result.content).toContain("css: ['assets/css/main.css']");
    });

    it('returns manual-required when defineNuxtConfig is absent', () => {
        const result = injectNuxtConfig('export default {}', { cssPath: 'assets/css/main.css', componentsRelDir: 'components' });
        expect(result.status).toBe('manual-required');
    });

    it('skips braces inside strings when locating the root block', () => {
        // 字符串字面量/模板字符串里的括号不应干扰根块配对，缺失的根级 css 应注入
        const content = [
            'export default defineNuxtConfig({',
            "    head: { script: [{ innerHTML: 'if (x) { y }' }] },",
            '    runtimeConfig: { text: `a } b { c` },',
            '})',
            '',
        ].join('\n');
        const result = injectNuxtConfig(content, { cssPath: 'assets/css/main.css', componentsRelDir: 'components' });
        expect(result.content).toContain("components: ['~/components']");
        expect(result.content).toContain("css: ['assets/css/main.css']");
    });

    it('does not treat generic type braces as the root block', () => {
        // defineNuxtConfig<{...}> 泛型参数里的 { 不是根块起点，注入应落在参数对象内
        const content = [
            'export default defineNuxtConfig<{ modules: string[] }>({',
            "    css: ['assets/css/main.css'],",
            '})',
            '',
        ].join('\n');
        const result = injectNuxtConfig(content, { cssPath: 'assets/css/main.css', componentsRelDir: 'components' });
        expect(result.content).toContain("components: ['~/components']");
        expect(result.content).toContain("css: ['assets/css/main.css']");
        // 注入位置必须在泛型 }> 之后的参数对象内（首行括号后），而非泛型段内
        const firstLine = result.content.split('\n')[0];
        expect(firstLine.endsWith('<{ modules: string[] }>({')).toBe(true);
    });
});


