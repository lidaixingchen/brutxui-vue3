import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { WorkspaceTopology } from '../types.js';
import { TargetResolver } from './target-resolver.js';

describe('TargetResolver', () => {
    const rootDir = '/repo';
    const mockTopology: WorkspaceTopology = {
        isMonorepo: true,
        workspaceRoot: path.resolve(rootDir),
        packageManager: 'pnpm',
        packages: new Map([
            ['@myrepo/ui', {
                name: '@myrepo/ui',
                rootDir: path.resolve('/repo/packages/ui'),
                relativeDir: 'packages/ui',
                isRoot: false,
                role: 'shared-ui',
                hasComponentsConfig: true,
                packageJson: { name: '@myrepo/ui' },
            }],
            ['packages/ui', {
                name: '@myrepo/ui',
                rootDir: path.resolve('/repo/packages/ui'),
                relativeDir: 'packages/ui',
                isRoot: false,
                role: 'shared-ui',
                hasComponentsConfig: true,
                packageJson: { name: '@myrepo/ui' },
            }],
            ['web-app', {
                name: 'web-app',
                rootDir: path.resolve('/repo/apps/web'),
                relativeDir: 'apps/web',
                isRoot: false,
                role: 'app',
                hasComponentsConfig: false,
                packageJson: { name: 'web-app' },
            }],
            ['apps/web', {
                name: 'web-app',
                rootDir: path.resolve('/repo/apps/web'),
                relativeDir: 'apps/web',
                isRoot: false,
                role: 'app',
                hasComponentsConfig: false,
                packageJson: { name: 'web-app' },
            }],
        ]),
        sharedUiPackage: {
            name: '@myrepo/ui',
            rootDir: path.resolve('/repo/packages/ui'),
            relativeDir: 'packages/ui',
            isRoot: false,
            role: 'shared-ui',
            hasComponentsConfig: true,
            packageJson: { name: '@myrepo/ui' },
        },
    };

    it('resolves to the caller directory in a standalone project', () => {
        const cwd = path.resolve('/my-app');
        const standaloneTopology: WorkspaceTopology = {
            isMonorepo: false,
            workspaceRoot: cwd,
            packageManager: 'pnpm',
            packages: new Map(),
        };

        const target = TargetResolver.resolveTarget(cwd, undefined, standaloneTopology);
        expect(target).toEqual({ packageRoot: cwd });
        expect(TargetResolver.resolveDependencyTargets(target, cwd, standaloneTopology, 'both')).toEqual([target]);
    });

    it('uses --filter before workspace.targetPackage and topology', () => {
        const target = TargetResolver.resolveTarget(rootDir, 'apps/web', mockTopology, { targetPackage: '@myrepo/ui' });
        expect(target).toEqual({ packageRoot: path.resolve('/repo/apps/web'), packageName: 'web-app' });
    });

    it.each([
        ['.', 'target'],
        ['apps/web', 'target'],
        ['.', '@scope/target'],
    ])('distinguishes names from explicit directories in %s with selector %s', (caller, selector) => {
        const workspaceRoot = mockTopology.workspaceRoot;
        const callerRoot = path.resolve(workspaceRoot, caller);
        const namedPackage = {
            ...mockTopology.packages.get('apps/web')!,
            name: selector,
            rootDir: path.join(workspaceRoot, 'apps/main'),
            relativeDir: 'apps/main',
        };
        const directoryPackage = {
            ...namedPackage,
            name: 'nested-ui',
            rootDir: path.join(callerRoot, selector),
            relativeDir: path.posix.join(caller, selector),
        };
        const packages = new Map(mockTopology.packages);
        packages.set(namedPackage.name, namedPackage);
        packages.set(namedPackage.relativeDir, namedPackage);
        packages.set(namedPackage.rootDir, namedPackage);
        packages.set(directoryPackage.name, directoryPackage);
        packages.set(directoryPackage.relativeDir, directoryPackage);
        packages.set(directoryPackage.rootDir, directoryPackage);
        const topology = { ...mockTopology, packages };

        expect(TargetResolver.resolveTarget(callerRoot, selector, topology).packageRoot).toBe(namedPackage.rootDir);
        expect(TargetResolver.resolveTarget(callerRoot, `./${selector}`, topology).packageRoot).toBe(directoryPackage.rootDir);
        expect(TargetResolver.resolveTarget(callerRoot, directoryPackage.rootDir, topology).packageRoot).toBe(directoryPackage.rootDir);
    });

    it('reports an unknown package specified with --filter or workspace.targetPackage', () => {
        const missing = 'non-existent-pkg';
        expect(() => TargetResolver.resolveTarget(rootDir, missing, mockTopology)).toThrow(/--filter/);
        expect(() => TargetResolver.resolveTarget(rootDir, undefined, mockTopology, { targetPackage: missing }))
            .toThrow(/workspace\.targetPackage/);
    });

    it('selects a configured workspace.targetPackage from the root', () => {
        const target = TargetResolver.resolveTarget(rootDir, undefined, mockTopology, { targetPackage: 'web-app' });
        expect(target.packageName).toBe('web-app');
    });

    it('selects the shared UI package from the root with no explicit route', () => {
        const target = TargetResolver.resolveTarget(rootDir, undefined, mockTopology);
        expect(target.packageName).toBe('@myrepo/ui');
    });

    it('selects the caller package when a workspace also has a shared UI package', () => {
        const cwd = path.resolve('/repo/apps/web');
        expect(TargetResolver.resolveTarget(cwd, undefined, mockTopology).packageName).toBe('web-app');
        expect(TargetResolver.resolveTarget(cwd, undefined, mockTopology, undefined, true).packageName).toBe('@myrepo/ui');
    });

    it('routes dependencies to the caller, target, both packages, or the workspace root', () => {
        const caller = TargetResolver.resolveTarget(rootDir, 'apps/web', mockTopology);
        const target = TargetResolver.resolveTarget(rootDir, 'packages/ui', mockTopology);
        expect(TargetResolver.resolveDependencyTargets(target, caller.packageRoot, mockTopology)).toEqual([target]);
        expect(TargetResolver.resolveDependencyTargets(target, caller.packageRoot, mockTopology, 'caller')).toEqual([caller]);
        expect(TargetResolver.resolveDependencyTargets(target, caller.packageRoot, mockTopology, 'both')).toEqual([target, caller]);
        expect(TargetResolver.resolveDependencyTargets(target, target.packageRoot, mockTopology, 'both')).toEqual([target]);
        expect(TargetResolver.resolveDependencyTargets(target, rootDir, mockTopology, 'caller'))
            .toEqual([{ packageRoot: path.resolve(rootDir) }]);
        expect(() => TargetResolver.resolveDependencyTargets(target, '/repo/tools/nonmember', mockTopology, 'caller'))
            .toThrow('does not belong to a workspace package');
    });
});
