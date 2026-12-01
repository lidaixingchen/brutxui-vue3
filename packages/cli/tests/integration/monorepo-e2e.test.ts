import fs from 'fs-extra';
import path from 'path';
import { describe, expect, it } from 'vitest';
import {
    createTestProject,
    localRegistry,
    runCli,
    shouldKeepTestProject,
} from './helpers.js';

describe('Monorepo E2E Integration Suite', () => {
    it('installs component into shared-ui package with --filter option in a pnpm monorepo', async () => {
        const project = await createTestProject({ template: 'monorepo-subpackage' });

        try {
            // 构建 Monorepo: packages/ui (shared-ui) + apps/web (app)
            const uiPkgDir = path.join(project.workspaceRoot, 'packages', 'ui');
            await fs.ensureDir(path.join(uiPkgDir, 'src'));
            await fs.writeJson(path.join(uiPkgDir, 'package.json'), {
                name: '@myrepo/ui',
                type: 'module',
                dependencies: { vue: '^3.5.0' },
            });
            await fs.writeFile(path.join(uiPkgDir, 'src', 'index.css'), '@import "tailwindcss";\n');

            // 根目录 pnpm-workspace.yaml 包含 packages/* 和 apps/*
            await fs.writeFile(
                path.join(project.workspaceRoot, 'pnpm-workspace.yaml'),
                'packages:\n  - "packages/*"\n  - "apps/*"\n'
            );

            const unconfigured = await runCli(
                project,
                ['add', 'button', '--filter', 'packages/ui', '--registry', localRegistry, '--yes'],
                { cwd: project.workspaceRoot }
            );
            expect(unconfigured.code).toBe(1);
            expect(unconfigured.stderr).toContain(path.join(uiPkgDir, 'components.json'));
            expect(await fs.pathExists(path.join(uiPkgDir, '.brutx'))).toBe(false);

            // 在目标包执行 init
            const initResult = await runCli(
                project,
                ['init', '--yes', '--defaults', '--force'],
                { cwd: uiPkgDir }
            );
            expect(initResult.code).toBe(0);
            const targetConfigPath = path.join(uiPkgDir, 'components.json');
            const targetConfig = await fs.readJson(targetConfigPath);
            targetConfig.aliases.components = '@/design';
            await fs.writeJson(targetConfigPath, targetConfig);

            // 在根目录执行 add button --filter packages/ui
            const addResult = await runCli(
                project,
                ['add', 'button', '--filter', 'packages/ui', '--registry', localRegistry, '--yes'],
                { cwd: project.workspaceRoot }
            );
            expect(addResult.code, addResult.stderr || addResult.stdout).toBe(0);

            const buttonVuePath = path.join(uiPkgDir, 'src', 'design', 'ui', 'button', 'Button.vue');
            const buttonExists = await fs.pathExists(buttonVuePath);
            expect(buttonExists).toBe(true);

            // 验证 AST 别名与保真转换
            const buttonContent = await fs.readFile(buttonVuePath, 'utf-8');
            expect(buttonContent).toContain('<template>');
            expect(buttonContent).toContain('buttonVariants');

            const listed = await runCli(project, ['list', '--json'], { cwd: uiPkgDir });
            expect(listed.code).toBe(0);
            expect(JSON.parse(listed.stdout)).toEqual(expect.arrayContaining([expect.objectContaining({ name: 'button' })]));

            const info = await runCli(project, ['info', 'button', '--offline', '--json'], { cwd: uiPkgDir });
            expect(info.code).toBe(0);
            expect(JSON.parse(info.stdout)).toMatchObject({ name: 'button', status: 'installed' });

            const removed = await runCli(project, ['remove', 'button', '--yes'], { cwd: uiPkgDir });
            expect(removed.code, removed.stderr || removed.stdout).toBe(0);
            expect(await fs.pathExists(buttonVuePath)).toBe(false);

            await fs.writeFile(targetConfigPath, '{');
            for (const args of [['list', '--json'], ['info', 'button', '--json', '--offline'], ['add', 'button', '--yes', '--offline']]) {
                const invalid = await runCli(project, args, { cwd: uiPkgDir });
                expect(invalid.code).toBe(1);
                expect(invalid.stderr).toContain(targetConfigPath);
                expect(invalid.stderr).toContain('invalid JSON');
                expect(invalid.stdout).toBe('');
            }
            const diagnosis = await runCli(project, ['doctor', '--rule', 'config.exists', '--json', '--offline'], { cwd: uiPkgDir });
            expect(diagnosis.code).toBe(1);
            expect(JSON.parse(diagnosis.stdout)).toEqual([expect.objectContaining({
                ruleId: 'config.exists',
                status: 'error',
                message: expect.stringContaining(targetConfigPath),
            })]);
        } finally {
            if (!shouldKeepTestProject()) {
                await fs.remove(project.cleanupRoot);
            }
        }
    }, 30000);
});
