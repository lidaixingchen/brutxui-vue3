import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import type { PendingNpmInstallState } from '../manifest.js';
import type { ProjectContext } from '../project-context.js';
import type { BrutxManifest, NpmDependencyTarget, RegistryItem, WorkspaceTopology } from '../types.js';
import { PackageManagerAdapter } from './package-manager-adapter.js';
import { findWorkspaceMember, type WorkspaceTarget } from './target-resolver.js';
import { WorkspaceTopologyEngine } from './topology-engine.js';

export interface WorkspaceDependencyInstallation {
    readonly topology: WorkspaceTopology;
    readonly targets: readonly WorkspaceTarget[];
}

interface DependencyRoute {
    path: string;
    workspace: boolean;
    error?: string;
}

type PendingDependencies = Map<string, readonly DependencyRoute[]>;

interface DependencyPlan {
    topology?: WorkspaceTopology;
    destinations: ReadonlyMap<string, WorkspaceTarget>;
    pending: ReadonlyMap<string, PendingDependencies>;
    batches: ReadonlyMap<string, Set<string>>;
    unavailable: ReadonlyMap<string, Set<string>>;
    registrations: ReadonlyMap<string, NpmDependencyTarget[]>;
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
    const workspaceMembers = new Map<string, WorkspaceTarget>();
    let explicitTargets: NpmDependencyTarget[] | undefined;
    let defaultTargets: string[] = [];
    let topology: WorkspaceTopology | undefined;
    let error: string | undefined;
    if (packages.size || installation?.topology.isMonorepo) {
        try {
            const hasRecordedTargets = items.some(item => manifest?.components[item.name]?.npmDependencyTargets);
            const workspace = hasRecordedTargets
                ? await WorkspaceTopologyEngine.resolveTopology(context.cwd, context.fs, { fresh: true })
                : installation?.topology ?? await WorkspaceTopologyEngine.resolveTopology(context.cwd, context.fs);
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
            const root = { packageRoot: workspace.workspaceRoot };
            destinations.set('.', root);
            if (workspace.isMonorepo) {
                const rootPackage = await context.fs.readJson<{ name?: unknown }>(path.join(workspace.workspaceRoot, 'package.json')).catch(() => undefined);
                if (rootPackage) {
                    const packageName = typeof rootPackage.name === 'string' && rootPackage.name ? rootPackage.name : undefined;
                    workspaceMembers.set('.', { ...root, packageName });
                }
            }
            for (const pkg of workspace.packages.values()) {
                const target = { packageRoot: pkg.rootDir, packageName: pkg.name };
                const label = workspaceRelativeTarget(workspace, target);
                workspaceMembers.set(label, target);
                destinations.set(label, target);
            }
            const selectedTargets = installation?.targets ?? [defaultTarget];
            for (const target of selectedTargets) {
                const label = workspaceRelativeTarget(workspace, target);
                const workspaceMember = installation ? workspaceMembers.get(label) : undefined;
                destinations.set(label, installation && label === '.' ? root : workspaceMember ?? target);
            }
            defaultTargets = [...new Set(selectedTargets.map(target => workspaceRelativeTarget(workspace, target)))];
            if (installation && workspace.isMonorepo && defaultTargets.length) {
                explicitTargets = defaultTargets.map(label => {
                    const packageName = (label === '.' ? workspaceMembers : destinations).get(label)?.packageName;
                    return { path: label, ...(packageName ? { packageName } : {}) };
                });
            }
        } catch (cause) {
            error = cause instanceof Error ? cause.message : String(cause);
        }
    }

    const pending = new Map<string, PendingDependencies>();
    const registrations = new Map<string, NpmDependencyTarget[]>();
    const batches = new Map<string, Set<string>>();
    const unavailable = new Map<string, Set<string>>();
    const unassigned = new Set(packages);
    const resolveRoute = (label: string, workspace: boolean, recorded?: NpmDependencyTarget): DependencyRoute => {
        const route = { path: label, workspace };
        if (recorded) {
            const member = workspaceMembers.get(label);
            const legacyRoot = label === '.' && recorded.packageName === undefined;
            if (!topology?.isMonorepo || !member || (!legacyRoot && member.packageName !== recorded.packageName)) {
                const name = recorded.packageName ? ` for "${recorded.packageName}"` : '';
                return { ...route, error: `Recorded workspace dependency destination "${label}"${name} is unavailable. Restore that workspace member at the recorded path to retry.` };
            }
        } else if (topology && !destinations.has(label)) {
            return { ...route, error: `Workspace dependency destination "${label}" was not found in "${topology.workspaceRoot}".` };
        }
        return route;
    };
    const defaultRoutes = defaultTargets.map(label => resolveRoute(label, topology?.isMonorepo === true));
    const schedule = (dependency: string, routes: readonly DependencyRoute[]) => {
        for (const route of routes) {
            const batchMap = route.error ? unavailable : batches;
            const key = route.error ?? route.path;
            const batch = batchMap.get(key) ?? new Set<string>();
            batch.add(dependency);
            batchMap.set(key, batch);
        }
    };
    for (const item of items) {
        const previous = manifest?.components[item.name];
        const recordedTargets = previous?.npmDependencyTargets;
        const recordedByPath = new Map(recordedTargets?.map(target => [target.path, target]));
        const componentRoutes = installation ? defaultRoutes
            : recordedTargets?.map(target => resolveRoute(target.path, true, target)) ?? defaultRoutes;
        const newRoutes = componentRoutes.filter(route => !recordedByPath.has(route.path));
        if (explicitTargets) {
            const registered = new Map(recordedByPath);
            for (const target of explicitTargets) {
                if (!registered.get(target.path)?.packageName) registered.set(target.path, target);
            }
            const targets = [...registered.values()];
            if (!isDeepStrictEqual(recordedTargets, targets)) registrations.set(item.name, targets);
        }
        const previousRoutes = new Map(Object.entries(previous?.pendingNpmDependencyTargets ?? {}));
        const selected = packagesByComponent?.get(item.name);
        const dependencies: PendingDependencies = new Map();
        for (const dependency of item.dependencies) {
            const attempted = packages.has(dependency) && (!packagesByComponent || selected?.has(dependency));
            const pendingRoutes = previousRoutes.get(dependency)?.map(label => resolveRoute(label, true, recordedByPath.get(label)));
            if (attempted) {
                let routes = componentRoutes;
                if (pendingRoutes?.length) {
                    const pendingPaths = new Set(pendingRoutes.map(route => route.path));
                    routes = installation
                        ? [...pendingRoutes, ...newRoutes.filter(route => !pendingPaths.has(route.path))]
                        : pendingRoutes;
                }
                schedule(dependency, routes);
                unassigned.delete(dependency);
                dependencies.set(dependency, routes);
            } else if (previous?.pendingNpmDependencies?.includes(dependency)) {
                dependencies.set(dependency, pendingRoutes ?? []);
            }
        }
        if (dependencies.size || previous?.pendingNpmDependencies?.length) pending.set(item.name, dependencies);
    }
    for (const dependency of unassigned) schedule(dependency, defaultRoutes);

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
    return { topology, destinations, pending, batches, unavailable, registrations, classicYarnRoot, error };
}

export function pendingDependencyStates(plan: DependencyPlan): Map<string, PendingNpmInstallState> {
    return new Map([...plan.pending].map(([component, dependencies]) => {
        const targets = Object.fromEntries([...dependencies].flatMap(([dependency, routes]) => {
            const labels = routes.filter(route => route.workspace).map(route => route.path);
            return labels.length ? [[dependency, labels]] : [];
        }));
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

export function dependencyPlanningError(plan: DependencyPlan): string | undefined {
    if (plan.error) return plan.error;
    return [...plan.unavailable.keys()].join('\n') || undefined;
}

export function plannedDependencyCommands(plan: DependencyPlan): string[] {
    const { topology } = plan;
    if (!topology || plan.error) return [];
    return [...plan.batches].flatMap(([destination, dependencies]) => {
        const target = plan.destinations.get(destination);
        return target ? [PackageManagerAdapter.getManualInstallCommand(topology.packageManager, [...dependencies], ...routeArguments(plan, target))] : [];
    });
}

export async function installPlannedDependencies(plan: DependencyPlan): Promise<DependencyOutcome> {
    const { topology } = plan;
    if (plan.error !== undefined) return { error: plan.error, completed: false };
    if (!topology || (!plan.batches.size && !plan.unavailable.size)) {
        return { error: 'No npm dependency installation destination was resolved.', completed: false };
    }
    const failures = [...plan.unavailable.keys()];
    const pendingPackages = new Set([...plan.unavailable.values()].flatMap(dependencies => [...dependencies]));
    const manualCommands: string[] = [];
    let completed = false;
    for (const [destination, dependencySet] of plan.batches) {
        const target = plan.destinations.get(destination);
        if (!target) continue;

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
                if (!remaining?.some(route => !route.error && route.path === destination)) continue;
                const remainingTargets = remaining.filter(route => route.error || route.path !== destination);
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
