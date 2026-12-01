import path from 'node:path';
import type { WorkspaceTopology, WorkspacePackageInfo, BrutalistWorkspaceConfig } from '../types.js';

export interface WorkspaceTarget {
    readonly packageRoot: string;
    readonly packageName?: string;
}

function findPackage(topology: WorkspaceTopology, selection: string, cwd: string): WorkspacePackageInfo | undefined {
    const normalized = selection.replace(/\\/g, '/');
    const explicitPath = path.isAbsolute(normalized) || /^\.\.?(\/|$)/.test(normalized);
    if (!explicitPath) {
        const name = normalized.replace(/\/$/, '');
        const namedPackage = Array.from(topology.packages.values()).find(pkg => pkg.name === name);
        if (namedPackage) return namedPackage;
    }

    return findWorkspaceMember(topology, path.resolve(cwd, normalized))
        ?? findWorkspaceMember(topology, path.resolve(topology.workspaceRoot, normalized));
}

export function findWorkspaceMember(topology: WorkspaceTopology, cwd: string): WorkspacePackageInfo | undefined {
    const directory = path.resolve(cwd);
    return topology.packages.get(directory) ?? Array.from(topology.packages.values()).find(pkg => pkg.rootDir === directory);
}

export class TargetResolver {
    static resolveTarget(
        callerCwd: string,
        filter: string | undefined,
        topology: WorkspaceTopology,
        callerConfig?: BrutalistWorkspaceConfig,
        sharedOnly?: boolean,
        selectionCwd = callerCwd,
    ): WorkspaceTarget {
        const cwd = path.resolve(callerCwd);
        if (!topology.isMonorepo) return { packageRoot: cwd };

        if (sharedOnly) {
            const shared = topology.sharedUiPackage;
            if (!shared) throw new Error('No shared UI package detected in monorepo for --shared flag.');
            return { packageRoot: shared.rootDir, packageName: shared.name };
        }

        const selection = filter ?? callerConfig?.targetPackage;
        if (selection !== undefined) {
            const selected = findPackage(topology, selection, filter ? selectionCwd : topology.workspaceRoot);
            if (!selected) {
                const option = filter ? '--filter' : 'workspace.targetPackage';
                throw new Error(`Workspace package '${selection}' from ${option} was not found.`);
            }
            return { packageRoot: selected.rootDir, packageName: selected.name };
        }

        const caller = findWorkspaceMember(topology, cwd);
        const selected = caller ?? topology.sharedUiPackage;
        if (selected) return { packageRoot: selected.rootDir, packageName: selected.name };

        throw new Error('Specify a workspace target with --filter <package-name>.');
    }

    static resolveDependencyTargets(
        target: WorkspaceTarget,
        callerCwd: string,
        topology: WorkspaceTopology,
        policy: NonNullable<BrutalistWorkspaceConfig['installDependenciesTo']> = 'targetPackage',
    ): WorkspaceTarget[] {
        if (!topology.isMonorepo || policy === 'targetPackage') return [target];

        const cwd = path.resolve(callerCwd);
        const caller = findWorkspaceMember(topology, cwd);
        if (!caller && cwd !== topology.workspaceRoot) {
            throw new Error(`The calling directory "${cwd}" does not belong to a workspace package.`);
        }
        const callerTarget: WorkspaceTarget = caller
            ? { packageRoot: caller.rootDir, packageName: caller.name }
            : { packageRoot: topology.workspaceRoot };
        if (policy === 'caller') return [callerTarget];
        return callerTarget.packageRoot === target.packageRoot ? [target] : [target, callerTarget];
    }
}
