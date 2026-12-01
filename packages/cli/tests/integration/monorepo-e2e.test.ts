import fs from 'fs-extra';
import path from 'path';
import { describe, expect, it, type TestContext } from 'vitest';
import { localRegistry, runCli, useTestProject } from './helpers.js';

describe('Monorepo E2E Integration Suite', { timeout: 30000 }, () => {
    const uiPackage = 'packages/ui';
    const installButton = ['add', 'button', '--filter', uiPackage, '--registry', localRegistry, '--yes'];

    async function setupWorkspace(test: TestContext) {
        const project = await useTestProject(test, { template: 'monorepo-subpackage' });
        const uiPkgDir = path.join(project.workspaceRoot, uiPackage);
        await fs.outputJson(path.join(uiPkgDir, 'package.json'), {
            name: '@myrepo/ui',
            type: 'module',
            dependencies: { vue: '^3.5.0' },
        });
        await fs.outputFile(path.join(uiPkgDir, 'src', 'index.css'), '@import "tailwindcss";\n');
        await fs.writeFile(
            path.join(project.workspaceRoot, 'pnpm-workspace.yaml'),
            'packages:\n  - "packages/*"\n  - "apps/*"\n',
        );
        return { project, uiPkgDir, configPath: path.join(uiPkgDir, 'components.json') };
    }

    it('installs component into shared-ui package with --filter option in a pnpm monorepo', async test => {
        const { project, uiPkgDir, configPath } = await setupWorkspace(test);
        const init = await runCli(project, ['init', '--yes', '--defaults', '--force'], { cwd: uiPkgDir });
        expect(init.code, init.stderr || init.stdout).toBe(0);
        const config = await fs.readJson(configPath);
        config.aliases.components = '@/design';
        await fs.writeJson(configPath, config);

        const add = await runCli(project, installButton, { cwd: project.workspaceRoot });
        expect(add.code, add.stderr || add.stdout).toBe(0);

        const buttonVuePath = path.join(uiPkgDir, 'src', 'design', 'ui', 'button', 'Button.vue');
        expect(await fs.pathExists(buttonVuePath)).toBe(true);
        const button = await fs.readFile(buttonVuePath, 'utf-8');
        expect(button).toContain('<template>');
        expect(button).toContain('buttonVariants');

        const listed = await runCli(project, ['list', '--json'], { cwd: uiPkgDir });
        expect(listed.code).toBe(0);
        expect(JSON.parse(listed.stdout)).toEqual(expect.arrayContaining([expect.objectContaining({ name: 'button' })]));

        const info = await runCli(project, ['info', 'button', '--offline', '--json'], { cwd: uiPkgDir });
        expect(info.code).toBe(0);
        expect(JSON.parse(info.stdout)).toMatchObject({ name: 'button', status: 'installed' });

        const removed = await runCli(project, ['remove', 'button', '--yes'], { cwd: uiPkgDir });
        expect(removed.code, removed.stderr || removed.stdout).toBe(0);
        expect(await fs.pathExists(buttonVuePath)).toBe(false);
    });

    it('reports the missing config of the filtered package', async test => {
        const { project, uiPkgDir, configPath } = await setupWorkspace(test);
        const result = await runCli(project, installButton, { cwd: project.workspaceRoot });
        expect(result.code).toBe(1);
        expect(result.stderr).toContain(configPath);
        expect(await fs.pathExists(path.join(uiPkgDir, '.brutx'))).toBe(false);
    });

    it.for([
        ['list', '--json'],
        ['info', 'button', '--json', '--offline'],
        ['add', 'button', '--yes', '--offline'],
    ])('reports a malformed package config from %s', async (args, test) => {
        const { project, uiPkgDir, configPath } = await setupWorkspace(test);
        await fs.writeFile(configPath, '{');

        const result = await runCli(project, args, { cwd: uiPkgDir });
        expect(result.code).toBe(1);
        expect(result.stderr).toContain(configPath);
        expect(result.stderr).toContain('invalid JSON');
        expect(result.stdout).toBe('');
    });

    it('reports a malformed package config in doctor JSON', async test => {
        const { project, uiPkgDir, configPath } = await setupWorkspace(test);
        await fs.writeFile(configPath, '{');

        const result = await runCli(project, ['doctor', '--rule', 'config.exists', '--json', '--offline'], { cwd: uiPkgDir });
        expect(result.code).toBe(1);
        expect(JSON.parse(result.stdout)).toEqual([expect.objectContaining({
            ruleId: 'config.exists',
            status: 'error',
            message: expect.stringContaining(configPath),
        })]);
    });
});
