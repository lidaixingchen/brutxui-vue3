import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import type { PendingNpmInstallState } from '../manifest.js';
import type { ProjectContext } from '../project-context.js';
import type { BrutxManifest, RegistryItem, WorkspaceTopology } from '../types.js';
import { PackageManagerAdapter } from './package-manager-adapter.js';
import { findWorkspaceMember, type WorkspaceTarget } from './target-resolver.js';
import { WorkspaceTopologyEngine } from './topology-engine.js';

export interface WorkspaceDependencyInstallation {
    readonly topology: WorkspaceTopology;
    readonly targets: readonly WorkspaceTarget[];
}

type PendingDependencies = Map<string, readonly string[] | undefined>;

interface DependencyPlan {
    topology?: WorkspaceTopology;
    destinations: ReadonlyMap<string, WorkspaceTarget>;
    pending: ReadonlyMap<string, PendingDependencies>;
    batches: ReadonlyMap<string, Set<string>>;
    classicYarnRoot?: boolean;
    error?: string;
}

interface DependencyOutcome {
    manualCommand?: string;
    error?: string;
    pendingPackages?: string[];
    completed: boolean;
}

function workspaceRelativeTarget(topology: WorkspaceTopology, target: WorkspaceTarget): string {
    return path.relative(topology.workspaceRoot, target.packageRoot).split(path.sep).join('/') || '.';
}

export async function planDependencyInstallation(
    context: ProjectContext,
    items: readonly RegistryItem[],
    manifest: BrutxManifest | null,
    packages: ReadonlySet<string>,
    packagesByComponent: ReadonlyMap<string, ReadonlySet<string>> | undefined,
    installation?: WorkspaceDependencyInstallation,
    targetPackageName?: string,
): Promise<DependencyPlan> {
    const destinations = new Map<string, WorkspaceTarget>();
    let defaultTargets: string[] = [];
    let topology: WorkspaceTopology | undefined;
    let error: string | undefined;
    if (packages.size > 0) {
        try {
            const workspace = installation?.topology ?? await WorkspaceTopologyEngine.resolveTopology(context.cwd, context.fs);
            topology = workspace;
            const directory = await WorkspaceTopologyEngine.findCallingDirectory(context.cwd, workspace, context.fs);
            const member = findWorkspaceMember(workspace, directory);
            if (workspace.isMonorepo && !installation && !targetPackageName && !member && directory !== workspace.workspaceRoot) {
                throw new Error(`The project directory "${directory}" does not belong to a workspace package.`);
            }
            const defaultTarget = {
                packageRoot: member?.rootDir ?? workspace.workspaceRoot,
                packageName: targetPackageName ?? member?.name,
            };
            const catalog: WorkspaceTarget[] = [
                { packageRoot: workspace.workspaceRoot },
                ...[...workspace.packages.values()].map(pkg => ({ packageRoot: pkg.rootDir, packageName: pkg.name })),
                ...(installation?.targets ?? [defaultTarget]),
            ];
            for (const target of catalog) destinations.set(workspaceRelativeTarget(workspace, target), target);
            defaultTargets = [...new Set((installation?.targets ?? [defaultTarget]).map(target => workspaceRelativeTarget(workspace, target)))];
        } catch (cause) {
            error = cause instanceof Error ? cause.message : String(cause);
        }
    }

    const pending = new Map<string, PendingDependencies>();
    const batches = new Map<string, Set<string>>();
    const unassigned = new Set(packages);
    const schedule = (dependency: string, targets: readonly string[]) => {
        for (const target of targets) {
            const batch = batches.get(target) ?? new Set<string>();
            batch.add(dependency);
            batches.set(target, batch);
        }
    };
    for (const item of items) {
        const previous = manifest?.components[item.name];
        const previousRoutes = new Map(Object.entries(previous?.pendingNpmDependencyTargets ?? {}));
        const selected = packagesByComponent?.get(item.name);
        const dependencies: PendingDependencies = new Map();
        for (const dependency of item.dependencies) {
            const attempted = packages.has(dependency) && (!packagesByComponent || selected?.has(dependency));
            const previousTargets = previousRoutes.get(dependency);
            if (attempted) {
                const targets = previousTargets?.length ? previousTargets : defaultTargets;
                schedule(dependency, targets);
                unassigned.delete(dependency);
                dependencies.set(dependency, targets.length ? targets : undefined);
            } else if (previous?.pendingNpmDependencies?.includes(dependency)) {
                dependencies.set(dependency, previousTargets);
            }
        }
        if (dependencies.size || previous?.pendingNpmDependencies?.length) pending.set(item.name, dependencies);
    }
    for (const dependency of unassigned) schedule(dependency, defaultTargets);

    let classicYarnRoot: boolean | undefined;
    if (topology?.isMonorepo && topology.packageManager === 'yarn' && batches.has('.')) {
        try {
            const { workspaceRoot } = topology;
            const packageJson = await context.fs.readJson<{ packageManager?: string }>(path.join(workspaceRoot, 'package.json'));
            const major = /^yarn@(\d+)/.exec(packageJson.packageManager ?? '')?.[1];
            classicYarnRoot = major === undefined
                ? (await context.fs.readFile(path.join(workspaceRoot, 'yarn.lock'))).includes('# yarn lockfile v1')
                : major === '1';
        } catch (cause) {
            error = cause instanceof Error ? cause.message : String(cause);
        }
    }
    return { topology, destinations, pending, batches, classicYarnRoot, error };
}

export function pendingDependencyStates(plan: DependencyPlan): Map<string, PendingNpmInstallState> {
    return new Map([...plan.pending].map(([component, dependencies]) => {
        const targets = Object.fromEntries([...dependencies].flatMap(([dependency, destinations]) =>
            destinations?.length && plan.topology?.isMonorepo !== false ? [[dependency, [...destinations]]] : []
        ));
        return [component, {
            pendingNpmDependencies: dependencies.size ? [...dependencies.keys()] : undefined,
            pendingNpmDependencyTargets: Object.keys(targets).length ? targets : undefined,
        }];
    }));
}

export function changedDependencyStates(
    states: ReadonlyMap<string, PendingNpmInstallState>,
    previous: ReadonlyMap<string, PendingNpmInstallState>,
): Map<string, PendingNpmInstallState> {
    return new Map([...states].filter(([component, state]) => {
        const prior = previous.get(component);
        return !isDeepStrictEqual(prior?.pendingNpmDependencies, state.pendingNpmDependencies)
            || !isDeepStrictEqual(prior?.pendingNpmDependencyTargets, state.pendingNpmDependencyTargets);
    }));
}

function routeArguments(plan: DependencyPlan, target: WorkspaceTarget): [string | undefined, boolean, boolean?] {
    const { topology } = plan;
    const selector = topology?.packageManager === 'pnpm' && target.packageRoot !== topology.workspaceRoot
        ? `./${workspaceRelativeTarget(topology, target)}`
        : target.packageName;
    const args: [string | undefined, boolean, boolean?] = [selector, topology?.isMonorepo === true];
    if (!target.packageName && plan.classicYarnRoot) args.push(true);
    return args;
}

export function plannedDependencyCommands(plan: DependencyPlan): string[] {
    const { topology } = plan;
    if (!topology) return [];
    return [...plan.batches].flatMap(([destination, dependencies]) => {
        const target = plan.destinations.get(destination);
        return target ? [PackageManagerAdapter.getManualInstallCommand(topology.packageManager, [...dependencies], ...routeArguments(plan, target))] : [];
    });
}

export async function installPlannedDependencies(plan: DependencyPlan): Promise<DependencyOutcome> {
    const { topology } = plan;
    if (plan.error !== undefined) return { error: plan.error, completed: false };
    if (!topology || !plan.batches.size) return { error: 'No npm dependency installation destination was resolved.', completed: false };
    const failures: string[] = [];
    const pendingPackages = new Set<string>();
    const manualCommands: string[] = [];
    let completed = false;
    for (const [destination, dependencySet] of plan.batches) {
        const target = plan.destinations.get(destination);
        if (!target) {
            failures.push(`Workspace dependency destination "${destination}" was not found in "${topology.workspaceRoot}".`);
            for (const dependency of dependencySet) pendingPackages.add(dependency);
            continue;
        }

        const packages = [...dependencySet];
        const args = routeArguments(plan, target);
        try {
            await PackageManagerAdapter.executeInstall(topology.packageManager, packages, topology.workspaceRoot, ...args);
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            failures.push(topology.isMonorepo ? `"${target.packageRoot}": ${message}` : message);
            for (const dependency of packages) pendingPackages.add(dependency);
            manualCommands.push(PackageManagerAdapter.getManualInstallCommand(topology.packageManager, packages, ...args));
            continue;
        }

        completed = true;
        for (const dependencies of plan.pending.values()) {
            for (const dependency of packages) {
                const remaining = dependencies.get(dependency);
                if (!remaining?.includes(destination)) continue;
                const remainingTargets = remaining.filter(label => label !== destination);
                if (remainingTargets.length) dependencies.set(dependency, remainingTargets);
                else dependencies.delete(dependency);
            }
        }
    }
    return {
        ...(failures.length ? { error: failures.join('\n'), pendingPackages: [...pendingPackages] } : {}),
        ...(manualCommands.length ? { manualCommand: manualCommands.join(' && ') } : {}),
        completed,
    };
}
