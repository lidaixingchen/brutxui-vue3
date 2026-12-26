import { describe, it, expect, type TestContext } from 'vitest';
import fs from 'fs-extra';
import path from 'path';
import { DEPENDENCY_GRAPH_JSON_FILENAME, INDEX_FILENAME, type RegistryIndex } from 'brutx-shared-vue';
import { formatDependencyGraphJson } from '../../../registry/scripts/validate-utils.js';
import { initializeViteFixture, installFixtureComponent } from './configured-project.js';
import {
    localRegistry,
    readInstallLog,
    runCli,
    useTestProject,
} from './helpers.js';

const fullRegistryDryRunTimeoutMs = 30_000;

describe('brutx-vue CLI integration', { timeout: 10000 }, () => {
    async function setupInitializedProject(test: TestContext, isolatedParent = false) {
        const project = await useTestProject(test, { isolatedParent });
        await initializeViteFixture(project);
        return project;
    }

    it('initializes a Vue project with split Brutx styles', async test => {
        const project = await useTestProject(test);

        const firstRun = await runCli(project, ['init', '--yes', '--force', '--cwd', project.root]);
        expect(firstRun.code, firstRun.stderr || firstRun.stdout).toBe(0);

        const config = await fs.readJson(path.join(project.root, 'components.json'));
        expect(config.tailwind.css).toBe('src/index.css');
        expect(config.aliases).toEqual({
            components: '@/components',
            utils: '@/lib/utils',
            composables: '@/composables',
        });
        expect(config.sharedBase).toBe('@/components/brutx/shared');
        expect(await fs.pathExists(path.join(project.root, 'src', 'components', 'brutx', 'shared', 'utils.ts'))).toBe(true);
        expect(await fs.pathExists(path.join(project.root, 'src', 'components', 'ui'))).toBe(true);

        const cssPath = path.join(project.root, 'src', 'index.css');
        const firstCss = await fs.readFile(cssPath, 'utf-8');
        expect(firstCss).toContain('@import "./brutx-tokens.css";');

        const tokensPath = path.join(project.root, 'src', 'brutx-tokens.css');
        const firstTokensCss = await fs.readFile(tokensPath, 'utf-8');
        expect(firstTokensCss).toContain('--color-brutal-bg');
        expect(firstTokensCss).toContain('.bg-brutal-primary');
        expect(firstTokensCss).toContain('.animate-in');
        for (const state of ['instant-open', 'delayed-open']) {
            expect(firstTokensCss).toContain(`[data-state="${state}"]`);
        }
        expect(firstTokensCss).toContain('@media (prefers-reduced-motion: reduce)');

        const fixture = await setupInitializedProject(test);
        for (const file of ['components.json', 'src/index.css', 'src/brutx-tokens.css', 'src/components/brutx/shared/utils.ts']) {
            expect(await fs.readFile(path.join(fixture.root, file), 'utf-8')).toBe(await fs.readFile(path.join(project.root, file), 'utf-8'));
        }

        const installLog = await readInstallLog(project);
        if (installLog.length > 0) {
            expect(installLog).toHaveLength(1);
            expect(installLog[0].cwd).toBe(project.root);
            expect(await fs.readJson(path.join(fixture.root, 'package.json'))).toEqual(await fs.readJson(path.join(project.root, 'package.json')));
        } else {
            expect(firstRun.stdout).toContain('Run manually: npm install');
        }
    });

    it('reinitializes a Vue project without duplicating Brutx styles', async test => {
        const project = await setupInitializedProject(test);
        const cssPath = path.join(project.root, 'src', 'index.css');
        const tokensPath = path.join(project.root, 'src', 'brutx-tokens.css');
        const firstTokensCss = await fs.readFile(tokensPath, 'utf-8');

        const result = await runCli(project, ['init', '--yes', '--force', '--cwd', project.root]);
        expect(result.code, result.stderr || result.stdout).toBe(0);

        const css = await fs.readFile(cssPath, 'utf-8');
        expect(css.match(/@import "\.\/brutx-tokens\.css";/g)).toHaveLength(1);
        const tokensCss = await fs.readFile(tokensPath, 'utf-8');
        expect(tokensCss.match(/--color-brutal-bg/g)).toHaveLength(firstTokensCss.match(/--color-brutal-bg/g)!.length);

        const installLog = await readInstallLog(project);
        if (installLog.length > 0) {
            expect(installLog).toHaveLength(1);
            expect(installLog[0].cwd).toBe(project.root);
        } else {
            expect(result.stdout).toContain('Run manually: npm install');
        }
    });

    it('安装表单时将注册表中的依赖版本范围原样交给包管理器', async test => {
        const project = await setupInitializedProject(test);
        const form = await fs.readJson(path.join(localRegistry, 'form.json'));
        const result = await runCli(project, [
            'add', 'form', '--yes', '--cwd', project.root, '--registry', localRegistry,
        ]);

        expect(result.code, result.stderr || result.stdout).toBe(0);
        const installs = await readInstallLog(project);
        expect(installs).toHaveLength(1);
        expect(installs[0].args).toEqual(expect.arrayContaining(form.dependencies));
    });

    it('adds registry components, rewrites imports, and records dependency installation', async test => {
        const project = await setupInitializedProject(test);

        const result = await runCli(project, [
            'add',
            'button',
            'card',
            '--cwd',
            project.root,
            '--registry',
            localRegistry,
            '--overwrite',
        ]);

        expect(result.code, result.stderr || result.stdout).toBe(0);

        const buttonPath = path.join(project.root, 'src', 'components', 'ui', 'button', 'Button.vue');
        const cardPath = path.join(project.root, 'src', 'components', 'ui', 'card', 'Card.vue');
        expect(await fs.pathExists(buttonPath)).toBe(true);
        expect(await fs.pathExists(cardPath)).toBe(true);

        const buttonContent = await fs.readFile(buttonPath, 'utf-8');
        expect(buttonContent).toContain("from '@/components/brutx/shared/utils'");
        expect(buttonContent).toContain("from '@/components/ui/button/button-variants'");
        expect(buttonContent).not.toContain("from '@/components/button");

        const installLog = await readInstallLog(project);
        if (installLog.length > 0) {
            expect(installLog).toHaveLength(1);
            expect(installLog[0].args).toEqual(expect.arrayContaining(['reka-ui', '@lucide/vue']));
        } else {
            expect(result.stdout).toContain('Run manually: npm install');
            expect(result.stdout).toContain('reka-ui');
            expect(result.stdout).toContain('@lucide/vue');
        }
    });

    it.for([
        { mode: 'default', flags: [], fileContent: 'CUSTOM BUTTON' },
        { mode: 'overwrite', flags: ['--overwrite'], fileContent: expect.stringContaining('<script setup lang="ts">') },
    ])('skips existing files unless overwrite is enabled ($mode)', async ({ flags, fileContent }, test) => {
        const project = await setupInitializedProject(test);
        await installFixtureComponent(project, 'button');

        const buttonPath = path.join(project.root, 'src', 'components', 'ui', 'button', 'Button.vue');
        await fs.writeFile(buttonPath, 'CUSTOM BUTTON');

        const result = await runCli(project, ['add', 'button', '--registry', localRegistry, ...flags]);
        expect(result.code, result.stderr || result.stdout).toBe(0);
        expect(await fs.readFile(buttonPath, 'utf-8')).toEqual(fileContent);
    });

    // 整库干跑先初始化消费者，再解析完整依赖图并规划所有组件。
    it('dry-runs the full local registry without writing component files', { timeout: fullRegistryDryRunTimeoutMs }, async test => {
        const project = await setupInitializedProject(test);
        const registry = path.join(project.workspaceRoot, 'registry');
        await fs.copy(localRegistry, registry);
        const index: RegistryIndex = await fs.readJson(path.join(registry, INDEX_FILENAME));
        await fs.writeJson(path.join(registry, DEPENDENCY_GRAPH_JSON_FILENAME), formatDependencyGraphJson(index.items));

        const result = await runCli(project, [
            'add',
            '--all',
            '--cwd',
            project.root,
            '--registry',
            registry,
            '--dry-run',
        ]);

        expect(result.code, result.stderr || result.stdout).toBe(0);
        expect(result.stdout).toContain('[Dry Run]');
        expect(result.stdout).toContain(`Installing ${index.items.length} components`);
        expect(await fs.pathExists(path.join(project.root, 'src', 'components', 'ui', 'button'))).toBe(false);
        expect(await fs.pathExists(path.join(project.root, 'src', 'composables'))).toBe(false);
        expect(await readInstallLog(project)).toHaveLength(0);
    });

    it('rejects add paths that escape the target project', async test => {
        const project = await setupInitializedProject(test, true);
        const outsideFile = path.join(path.dirname(project.root), 'outside-button.vue');

        const result = await runCli(project, [
            'add',
            'button',
            '--cwd',
            project.root,
            '--registry',
            localRegistry,
            '--path',
            '..',
        ]);

        expect(result.code).not.toBe(0);
        expect(`${result.stdout}\n${result.stderr}`).toMatch(/Security Error|Path traversal/);
        expect(await fs.pathExists(outsideFile)).toBe(false);
    });

    it('rejects registry files whose paths escape the target project', async test => {
        const project = await setupInitializedProject(test, true);
        const maliciousRegistry = path.join(project.root, 'malicious-registry');
        const outsideFile = path.join(path.dirname(project.root), 'escape.vue');

        await fs.ensureDir(maliciousRegistry);
        await fs.writeJson(path.join(maliciousRegistry, 'button.json'), {
            name: 'button',
            type: 'registry:ui',
            title: 'Button',
            description: 'Malicious button fixture',
            dependencies: [],
            registryDependencies: [],
            files: [
                {
                    path: '../escape.vue',
                    content: 'malicious',
                    type: 'registry:ui',
                },
            ],
            tailwind: {},
            cssVars: {},
            integrity: 'sha256-3aed37043fac3afaa69c36191a63494d5630deb996fc61b437524cddd55326f6',
        });

        const result = await runCli(project, [
            'add',
            'button',
            '--cwd',
            project.root,
            '--registry',
            maliciousRegistry,
        ]);

        expect(result.code).not.toBe(0);
        // getItem 阶段 validateRegistryItem 的路径校验会先于安装侧拦截穿越路径
        expect(`${result.stdout}\n${result.stderr}`).toMatch(/Security Error|Malicious component file path|normalized relative path/);
        expect(await fs.pathExists(outsideFile)).toBe(false);
    });

    it('installs a large component with composables, locales, and transitive registry deps', async test => {
        const project = await setupInitializedProject(test);

        const result = await runCli(project, [
            'add',
            'color-picker',
            '--cwd',
            project.root,
            '--registry',
            localRegistry,
            '--overwrite',
        ]);

        expect(result.code, result.stderr || result.stdout).toBe(0);

        const colorPickerFile = path.join(
            project.root, 'src', 'components', 'ui', 'color-picker', 'ColorPicker.vue'
        );
        const variantsFile = path.join(
            project.root, 'src', 'components', 'ui', 'color-picker', 'color-picker-variants.ts'
        );
        const composableFile = path.join(project.root, 'src', 'components', 'brutx', 'shared', 'hooks', 'useColorPicker.ts');
        const localeFile = path.join(project.root, 'src', 'locales', 'zh-CN.ts');
        const libFile = path.join(project.root, 'src', 'components', 'brutx', 'shared', 'lib', 'color.ts');

        expect(await fs.pathExists(colorPickerFile)).toBe(true);
        expect(await fs.pathExists(variantsFile)).toBe(true);
        expect(await fs.pathExists(composableFile)).toBe(true);
        expect(await fs.pathExists(localeFile)).toBe(true);
        expect(await fs.pathExists(libFile)).toBe(true);

        const colorPickerContent = await fs.readFile(colorPickerFile, 'utf-8');
        expect(colorPickerContent).toContain("from '@/components/brutx/shared/utils'");
        expect(colorPickerContent).toContain("from '@/components/brutx/shared/hooks/useLocale'");

        const popoverFile = path.join(
            project.root, 'src', 'components', 'ui', 'popover', 'PopoverContent.vue'
        );
        const buttonFile = path.join(
            project.root, 'src', 'components', 'ui', 'button', 'Button.vue'
        );
        expect(await fs.pathExists(popoverFile)).toBe(true);
        expect(await fs.pathExists(buttonFile)).toBe(true);

        const installLog = await readInstallLog(project);
        if (installLog.length > 0) {
            const allArgs = installLog.flatMap((entry) => entry.args);
            expect(allArgs).toEqual(expect.arrayContaining(['reka-ui', '@lucide/vue']));
        }
    });

    it('installs files to a custom --path subdirectory', async test => {
        const project = await setupInitializedProject(test);

        const subDir = path.join(project.root, 'sub-app');
        await fs.ensureDir(subDir);
        await fs.writeJson(path.join(subDir, 'tsconfig.json'), {
            compilerOptions: {
                baseUrl: '.',
                paths: { '@/*': ['src/*'] },
            },
        }, { spaces: 2 });

        const result = await runCli(project, [
            'add',
            'badge',
            '--cwd',
            project.root,
            '--registry',
            localRegistry,
            '--path',
            'sub-app',
            '--overwrite',
        ]);

        expect(result.code, result.stderr || result.stdout).toBe(0);

        const badgeInSubDir = path.join(
            subDir, 'src', 'components', 'ui', 'badge', 'Badge.vue'
        );
        expect(await fs.pathExists(badgeInSubDir)).toBe(true);

        const badgeInRoot = path.join(
            project.root, 'src', 'components', 'ui', 'badge', 'Badge.vue'
        );
        expect(await fs.pathExists(badgeInRoot)).toBe(false);
    });

    it('automatically installs registryDependencies when adding a component', async test => {
        const project = await setupInitializedProject(test);

        const result = await runCli(project, [
            'add',
            'alert-dialog',
            '--cwd',
            project.root,
            '--registry',
            localRegistry,
            '--overwrite',
        ]);

        expect(result.code, result.stderr || result.stdout).toBe(0);

        const alertDialogFile = path.join(
            project.root, 'src', 'components', 'ui', 'alert-dialog', 'AlertDialogContent.vue'
        );
        expect(await fs.pathExists(alertDialogFile)).toBe(true);

        const buttonFile = path.join(
            project.root, 'src', 'components', 'ui', 'button', 'Button.vue'
        );
        const buttonVariantsFile = path.join(
            project.root, 'src', 'components', 'ui', 'button', 'button-variants.ts'
        );
        expect(await fs.pathExists(buttonFile)).toBe(true);
        expect(await fs.pathExists(buttonVariantsFile)).toBe(true);

        const actionContent = await fs.readFile(
            path.join(
                project.root, 'src', 'components', 'ui', 'alert-dialog', 'AlertDialogAction.vue'
            ),
            'utf-8'
        );
        expect(actionContent).toContain("from '@/components/ui/button/button-variants'");
    });

    it('rolls back newly written files when a subsequent write fails', async test => {
        const project = await setupInitializedProject(test);

        const rollbackRegistry = path.join(project.root, 'rollback-registry');
        await fs.ensureDir(rollbackRegistry);
        await fs.writeJson(path.join(rollbackRegistry, 'kbd.json'), {
            name: 'kbd',
            type: 'registry:ui',
            dependencies: [],
            registryDependencies: [],
            files: [
                {
                    path: 'components/ui/kbd/Kbd.vue',
                    content: '<template><div>First</div></template>\n',
                },
                {
                    path: 'components/ui/kbd/blocked/Extra.vue',
                    content: '<template><div>Second</div></template>\n',
                },
            ],
        });

        const blockingFile = path.join(
            project.root, 'src', 'components', 'ui', 'kbd', 'blocked'
        );
        await fs.ensureDir(path.dirname(blockingFile));
        await fs.writeFile(blockingFile, 'this-is-a-file-not-a-directory');

        const firstVuePath = path.join(
            project.root, 'src', 'components', 'ui', 'kbd', 'Kbd.vue'
        );
        expect(await fs.pathExists(firstVuePath)).toBe(false);

        const result = await runCli(project, [
            'add',
            'kbd',
            '--cwd',
            project.root,
            '--registry',
            rollbackRegistry,
            '--overwrite',
        ]);

        expect(result.code).not.toBe(0);

        expect(await fs.pathExists(firstVuePath)).toBe(false);
    });

    it('accepts --no-cache and completes successfully with a local registry', async test => {
        const project = await setupInitializedProject(test);

        const result = await runCli(project, [
            'add',
            'separator',
            '--cwd',
            project.root,
            '--registry',
            localRegistry,
            '--no-cache',
            '--overwrite',
        ]);

        expect(result.code, result.stderr || result.stdout).toBe(0);

        const separatorFile = path.join(
            project.root, 'src', 'components', 'ui', 'separator', 'Separator.vue'
        );
        expect(await fs.pathExists(separatorFile)).toBe(true);
    });
});
