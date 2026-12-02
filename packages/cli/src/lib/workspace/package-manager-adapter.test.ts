import { describe, expect, it } from 'vitest';
import { PackageManagerAdapter } from './package-manager-adapter.js';

describe('PackageManagerAdapter', () => {
    const deps = ['reka-ui', 'clsx'];
    const workspaceRoot = '/repo root';
    const packageRoot = '/repo root/apps/my app';
    const member = { workspaceRoot, packageRoot, packageName: '@myrepo/ui' };

    it.each([
        ['pnpm', ['add', '--', ...deps]],
        ['yarn', ['add', ...deps]],
        ['bun', ['add', ...deps]],
        ['npm', ['install', ...deps]],
    ] as const)('builds a standalone %s command', (pm, args) => {
        expect(PackageManagerAdapter.buildInstallCommand(pm, deps, { packageRoot })).toMatchObject({
            command: pm, cwd: packageRoot, args,
        });
    });

    it('selects the exact pnpm workspace member and quotes its manual command', () => {
        const spec = PackageManagerAdapter.buildInstallCommand('pnpm', ['@myrepo/dep@workspace:*'], member);
        expect(spec).toEqual({
            command: 'pnpm',
            cwd: packageRoot,
            pnpmWorkspaceRoot: workspaceRoot,
            args: ['add', '--', '@myrepo/dep@workspace:*'],
        });
        const command = PackageManagerAdapter.getManualInstallCommand(spec);
        expect(command).toContain("pnpm --dir '/repo root/apps/my app' add -- '@myrepo/dep@workspace:*'");
        expect(command).toContain(process.platform === 'win32'
            ? "$env:NPM_CONFIG_WORKSPACE_DIR = '/repo root'"
            : "NPM_CONFIG_WORKSPACE_DIR='/repo root'");
    });

    it('explicitly selects the pnpm workspace root for a root destination', () => {
        expect(PackageManagerAdapter.buildInstallCommand('pnpm', deps, { workspaceRoot, packageRoot: workspaceRoot }))
            .toMatchObject({ cwd: workspaceRoot, pnpmWorkspaceRoot: workspaceRoot, args: ['add', '--workspace-root', '--', ...deps] });
    });

    it.each([
        ['yarn', ['workspace', member.packageName, 'add', ...deps]],
        ['bun', ['add', '--filter', member.packageName, ...deps]],
        ['npm', ['--workspace', member.packageName, 'install', ...deps]],
    ] as const)('selects the workspace member by package name with %s', (pm, args) => {
        expect(PackageManagerAdapter.buildInstallCommand(pm, deps, member)).toEqual({
            command: pm, cwd: workspaceRoot, args,
        });
    });

    it('uses the root check flag for Yarn Classic root installs', () => {
        expect(PackageManagerAdapter.buildInstallCommand('yarn', deps, {
            workspaceRoot, packageRoot: workspaceRoot, classicYarnRoot: true,
        })).toEqual({ command: 'yarn', cwd: workspaceRoot, args: ['add', '--ignore-workspace-root-check', ...deps] });
    });
});
