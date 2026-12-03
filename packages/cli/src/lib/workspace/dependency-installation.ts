import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import type { NpmDependencyRegistration, PendingNpmInstallState } from '../manifest.js';
import { observeOperationCancellation, OperationCancelled } from '../operation-cancellation.js';
import type { ProjectContext } from '../project-context.js';
import type { BrutxManifest, NpmDependencyTarget, NpmDependencyWorkspace, RegistryItem, WorkspaceTopology } from '../types.js';
import { PackageManagerAdapter, type CommandExecutionSpec } from './package-manager-adapter.js';
import { findWorkspaceMember, type WorkspaceTarget } from './target-resolver.js';
import { WorkspaceTopologyEngine } from './topology-engine.js';

export interface WorkspaceDependencyInstallation {
    readonly topology: WorkspaceTopology;
    readonly targets: readonly WorkspaceTarget[];
    readonly allowPendingRegistration?: boolean;
}

interface WorkspaceScope {
    topology: WorkspaceTopology;
    rootPackage?: WorkspaceTarget;
}

interface DependencyDestination {
    scope: WorkspaceScope;
    target: WorkspaceTarget;
    key: string;
}

interface DependencyRoute {
    path: string;
    workspace: boolean;
    destination?: DependencyDestination;
    registration?: { scope: WorkspaceScope; target: NpmDependencyTarget };
    error?: string;
}

type PendingDependencies = Map<string, readonly DependencyRoute[]>;

interface DependencyBatch {
    destination: DependencyDestination;
    dependencies: Set<string>;
}

interface DependencyCommand {
    command: CommandExecutionSpec;
    packages: string[];
    workspaceTarget?: string;
}

interface DependencyPlan {
    packages: string[];
    pending: ReadonlyMap<string, PendingDependencies>;
    batches: ReadonlyMap<string, DependencyCommand>;
    unavailable: ReadonlyMap<string, Set<string>>;
    registrations: ReadonlyMap<string, NpmDependencyRegistration>;
}

interface DependencyOutcome {
    cancellation?: OperationCancelled;
    manualCommand?: string;
    error?: string;
    pendingPackages?: string[];
    completed: boolean;
}

function relativePath(root: string, target: string): string {
    return path.relative(root, target).split(path.sep).join('/') || '.';
}

function destination(scope: WorkspaceScope, target: WorkspaceTarget): DependencyDestination {
    return { scope, target, key: JSON.stringify([scope.topology.workspaceRoot, target.packageRoot]) };
}

async function readScope(context: ProjectContext, topology: WorkspaceTopology): Promise<WorkspaceScope> {
    const root = topology.workspaceRoot;
    const pkg = await context.fs.readJson<{ name?: unknown }>(path.join(root, 'package.json')).catch(() => undefined);
    const packageName = typeof pkg?.name === 'string' && pkg.name ? pkg.name : undefined;
    return { topology, rootPackage: pkg && { packageRoot: root, packageName } };
}

function getWorkspaceTarget(scope: WorkspaceScope, label: string): WorkspaceTarget | undefined {
    if (!scope.topology.isMonorepo) return undefined;
    if (label === '.') return scope.rootPackage;
    const member = findWorkspaceMember(scope.topology, path.resolve(scope.topology.workspaceRoot, label));
    return member?.relativeDir === label ? { packageRoot: member.rootDir, packageName: member.name } : undefined;
}

function matchesTarget(recorded: NpmDependencyTarget, target: WorkspaceTarget | undefined): target is WorkspaceTarget {
    return target !== undefined && target.packageName === recorded.packageName;
}

function recordedRoute(label: string, scope?: WorkspaceScope, recorded?: NpmDependencyTarget, rootError?: string): DependencyRoute {
    const target = scope && getWorkspaceTarget(scope, label);
    const packageName = target?.packageName;
    if (!rootError && scope && target && (!recorded || matchesTarget(recorded, target))) {
        return {
            path: label,
            workspace: true,
            destination: destination(scope, target),
            registration: { scope, target: { path: label, ...(packageName ? { packageName } : {}) } },
        };
    }
    const name = recorded?.packageName ? ` for "${recorded.packageName}"` : '';
    const location = scope ? ` in "${scope.topology.workspaceRoot}"` : '';
    return {
        path: label,
        workspace: true,
        error: rootError ?? `Recorded workspace dependency destination "${label}"${name} is unavailable${location}. Restore that workspace member at the recorded path to retry.`,
    };
}

async function resolveDefaultRoutes(
    context: ProjectContext, scope: WorkspaceScope, installation?: WorkspaceDependencyInstallation, targetPackageName?: string,
): Promise<DependencyRoute[]> {
    const { topology, rootPackage } = scope;
    const root = { packageRoot: topology.workspaceRoot };
    if (!topology.isMonorepo) return [{ path: '.', workspace: false, destination: destination(scope, root) }];

    const selected = installation?.targets;
    if (selected) {
        const targets = new Map(selected.map(target => [relativePath(root.packageRoot, target.packageRoot), target]));
        return [...targets].map(([label, { packageName }]) => {
            const selectedTarget = label === '.' && packageName === undefined ? undefined : { path: label, packageName };
            const route = recordedRoute(label, scope, selectedTarget);
            if (selectedTarget?.packageName) route.registration = { scope, target: selectedTarget };
            return route;
        });
    }
    if (targetPackageName) {
        const member = [...topology.packages.values()].find(item => item.name === targetPackageName);
        if (rootPackage?.packageName === targetPackageName) return [recordedRoute('.', scope)];
        if (member) return [recordedRoute(member.relativeDir, scope)];
        return [{ path: '.', workspace: false, error: `Workspace dependency destination "${targetPackageName}" was not found in "${root.packageRoot}".` }];
    }
    const calling = await WorkspaceTopologyEngine.findCallingDirectory(context.cwd, topology, context.fs);
    const member = findWorkspaceMember(topology, calling);
    if (member) return [recordedRoute(member.relativeDir, scope)];
    if (calling === root.packageRoot) return [recordedRoute('.', scope)];

    return [{ path: '.', workspace: false, error: `The project directory "${calling}" does not belong to a workspace package.` }];
}

function workspaceIdentity(context: ProjectContext, scope: WorkspaceScope): NpmDependencyTarget {
    const { topology, rootPackage } = scope;
    return {
        path: relativePath(context.cwd, topology.workspaceRoot),
        ...(rootPackage?.packageName ? { packageName: rootPackage.packageName } : {}),
    };
}

async function buildBatch(context: ProjectContext, { destination: { scope, target }, dependencies }: DependencyBatch): Promise<DependencyCommand> {
    const { topology } = scope;
    const { workspaceRoot, packageManager, isMonorepo } = topology;
    let classicYarnRoot: boolean | undefined;
    if (isMonorepo && packageManager === 'yarn' && target.packageRoot === workspaceRoot) {
        const packageJson = await context.fs.readJson<{ packageManager?: string }>(path.join(workspaceRoot, 'package.json'));
        const major = /^yarn@(\d+)/.exec(packageJson.packageManager ?? '')?.[1];
        classicYarnRoot = major === undefined
            ? (await context.fs.readFile(path.join(workspaceRoot, 'yarn.lock'))).includes('# yarn lockfile v1')
            : major === '1';
    }
    return {
        command: PackageManagerAdapter.buildInstallCommand(packageManager, [...dependencies], {
            ...target, workspaceRoot: isMonorepo ? workspaceRoot : undefined, classicYarnRoot,
        }),
        packages: [...dependencies],
        workspaceTarget: isMonorepo ? target.packageRoot : undefined,
    };
}

export async function planDependencyInstallation(
    context: ProjectContext,
    items: readonly RegistryItem[],
    manifest: BrutxManifest | null,
    packages: ReadonlySet<string>,
    packagesByComponent: ReadonlyMap<string, ReadonlySet<string>> | undefined,
    installation?: WorkspaceDependencyInstallation,
    targetPackageName?: string,
    retainedComponents?: ReadonlySet<string>,
): Promise<DependencyPlan> {
    const pending = new Map<string, PendingDependencies>();
    const registrations = new Map<string, NpmDependencyRegistration>();
    const batches = new Map<string, DependencyBatch>();
    const unavailable = new Map<string, Set<string>>();
    const scopes = new Map<string, Promise<WorkspaceScope>>();
    const unassigned = new Set(packages);
    const scheduledPackages = new Set<string>();

    const scopeAt = (root: string) => {
        let scope = scopes.get(root);
        if (!scope) {
            scope = WorkspaceTopologyEngine.resolveTopology(root, context.fs, { fresh: true }).then(topology => readScope(context, topology));
            scopes.set(root, scope);
        }
        return scope;
    };
    let defaultSelection: Promise<{ scope?: WorkspaceScope; routes: DependencyRoute[] }> | undefined;
    const getDefault = (): Promise<{ scope?: WorkspaceScope; routes: DependencyRoute[] }> => defaultSelection ??= (async () => {
        try {
            const selected = installation?.topology;
            const scope = selected
                ? await scopeAt(selected.workspaceRoot)
                : await readScope(context, await WorkspaceTopologyEngine.resolveTopology(context.cwd, context.fs, { fresh: true }));
            if (selected?.isMonorepo && (!scope.topology.isMonorepo || scope.topology.workspaceRoot !== selected.workspaceRoot)) {
                throw new Error(`Workspace "${selected.workspaceRoot}" is unavailable. Restore the selected workspace to retry.`);
            }
            const routes = await resolveDefaultRoutes(context, scope, installation, targetPackageName);
            return { scope, routes };
        } catch (cause) {
            const error = cause instanceof Error ? cause.message : String(cause);
            return { routes: [{ path: '.', workspace: false, error }] };
        }
    })();

    const resolveRecordedScope = async (identity: NpmDependencyTarget) => {
        const root = path.resolve(context.cwd, identity.path);
        if (await WorkspaceTopologyEngine.findWorkspaceRoot(root, context.fs) === root) {
            const candidate = await scopeAt(root);
            if (candidate.topology.isMonorepo && candidate.topology.workspaceRoot === root
                && candidate.rootPackage?.packageName === identity.packageName) {
                return { scope: candidate };
            }
        }
        const name = identity.packageName ? ` for "${identity.packageName}"` : '';
        return { error: `Recorded dependency workspace "${root}"${name} is unavailable or has changed identity. Restore the recorded workspace to retry.` };
    };

    const schedule = (dependency: string, routes: readonly DependencyRoute[]) => {
        for (const route of routes) {
            if (route.error) {
                const batch = unavailable.get(route.error) ?? new Set<string>();
                batch.add(dependency);
                unavailable.set(route.error, batch);
            } else if (route.destination) {
                const { key } = route.destination;
                const batch = batches.get(key) ?? { destination: route.destination, dependencies: new Set<string>() };
                batch.dependencies.add(dependency);
                batches.set(key, batch);
            }
        }
    };
    for (const item of items) {
        const previous = manifest?.components[item.name];
        const recordedTargets = previous?.npmDependencyTargets;
        const recordedByPath = new Map(recordedTargets?.map(target => [target.path, target]));
        const selected = packagesByComponent?.get(item.name);
        const attempts = item.dependencies.some(dependency => packages.has(dependency) && (!packagesByComponent || selected?.has(dependency)));
        const identity = previous?.npmDependencyWorkspace;
        const recordedScope = identity && (attempts || installation?.topology.isMonorepo)
            ? await resolveRecordedScope(identity).catch((error: unknown) => ({
                scope: undefined, error: error instanceof Error ? error.message : String(error),
            }))
            : undefined;
        const selectedDefault = (installation && (attempts || installation.topology.isMonorepo)) || (!recordedTargets && attempts)
            ? await getDefault()
            : undefined;
        const defaultRoutes = selectedDefault?.routes ?? [];
        const savedRoot = recordedScope?.scope?.topology.workspaceRoot;
        const selectedRoot = selectedDefault?.scope?.topology.workspaceRoot;
        const rootConflict = installation && savedRoot && selectedRoot && savedRoot !== selectedRoot
            ? `Component "${item.name}" records dependency targets in "${savedRoot}". Use that workspace to retry; the current selection is in "${selectedRoot}".`
            : undefined;
        const rootError = recordedScope?.error ?? rootConflict ?? (installation && recordedTargets && !selectedRoot ? defaultRoutes[0]?.error : undefined);
        const useRecorded = recordedTargets && (!installation || rootError);
        const routeFor = (label: string) => recordedRoute(label, recordedScope?.scope ?? (!recordedTargets ? selectedDefault?.scope : undefined), recordedByPath.get(label), rootError);
        const previousRoutes = new Map(Object.entries(previous?.pendingNpmDependencyTargets ?? {}));
        const recoveryError = `Component "${item.name}" has pending workspace dependency paths without registered package identities. Select the intended workspace and package explicitly to retry. Use ` +
            '`brutx-vue add <component> --filter <package>` from that workspace.';
        const selectedRoutes = useRecorded
            ? recordedTargets.map(target => routeFor(target.path))
            : defaultRoutes.map(route => recordedByPath.has(route.path) ? routeFor(route.path) : route);
        const explicitSelection = installation ? installation.allowPendingRegistration !== false : !recordedTargets && targetPackageName !== undefined;
        const canRegisterPending = !rootError && explicitSelection
            && selectedRoutes.some(route => route.workspace && route.destination);
        const unregisteredPendingPaths = new Set([...previousRoutes.values()].flat().filter(label => !recordedByPath.has(label)));
        const componentRoutes = !recordedTargets && unregisteredPendingPaths.size && !canRegisterPending
            ? [{ path: '.', workspace: false, error: recoveryError }]
            : selectedRoutes;
        const newRoutes = componentRoutes.filter(route => !recordedByPath.has(route.path));
        const retained = retainedComponents?.has(item.name);
        const newWorkspaceRoutes = retained && (installation || targetPackageName)
            ? newRoutes.filter(route => route.workspace)
            : [];
        const dependencies: PendingDependencies = new Map();
        for (const dependency of item.dependencies) {
            const attempted = packages.has(dependency) && (!packagesByComponent || selected?.has(dependency));
            const pendingPaths = previousRoutes.get(dependency);
            const wasPending = previous?.pendingNpmDependencies?.includes(dependency);
            if (!attempted) {
                if (wasPending) dependencies.set(dependency, pendingPaths?.map(label => ({ path: label, workspace: true })) ?? []);
                continue;
            }
            unassigned.delete(dependency);
            let routes = newWorkspaceRoutes;
            if (retained && !wasPending) {
                if (!routes.length) continue;
            } else {
                const pendingRoutes = pendingPaths?.flatMap(label => {
                    if (recordedByPath.has(label)) return [routeFor(label)];
                    if (canRegisterPending) return [];
                    return [recordedRoute(label, undefined, undefined, rootError ?? recoveryError)];
                });
                routes = pendingRoutes?.length
                    ? (installation && !rootError) || canRegisterPending
                        ? [...pendingRoutes, ...newRoutes.filter(route => !pendingRoutes.some(pendingRoute => pendingRoute.path === route.path))]
                        : pendingRoutes
                    : componentRoutes;
            }
            schedule(dependency, routes);
            scheduledPackages.add(dependency);
            dependencies.set(dependency, routes);
        }
        const registrationRoutes = [
            ...(installation ? componentRoutes.filter(route => canRegisterPending || !unregisteredPendingPaths.has(route.path)) : []),
            ...[...dependencies.values()].flat(),
        ];
        const targetRegistrations = registrationRoutes.flatMap(route => route.registration ? [route.registration] : []);
        const registrationScope = targetRegistrations[0]?.scope;
        if (registrationScope) {
            const registered = new Map(recordedByPath);
            for (const { target } of targetRegistrations) {
                registered.set(target.path, target);
            }
            const targets = [...registered.values()];
            const workspace: NpmDependencyWorkspace = {
                ...workspaceIdentity(context, registrationScope),
                ...(!installation && (!identity || identity.pendingOnly) ? { pendingOnly: true } : {}),
            };
            if (!isDeepStrictEqual(recordedTargets, targets) || !isDeepStrictEqual(identity, workspace)) {
                registrations.set(item.name, { targets, workspace });
            }
        }
        if (dependencies.size || previous?.pendingNpmDependencies?.length) pending.set(item.name, dependencies);
    }
    if (unassigned.size) {
        const { routes } = await getDefault();
        for (const dependency of unassigned) {
            schedule(dependency, routes);
            scheduledPackages.add(dependency);
        }
    }

    const commands = new Map<string, DependencyCommand>();
    for (const [key, batch] of batches) {
        try {
            commands.set(key, await buildBatch(context, batch));
        } catch (error) {
            unavailable.set(error instanceof Error ? error.message : String(error), batch.dependencies);
        }
    }
    return { packages: [...packages].filter(dependency => scheduledPackages.has(dependency)), pending, batches: commands, unavailable, registrations };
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

export function dependencyPlanningError(plan: DependencyPlan): string | undefined {
    return [...plan.unavailable.keys()].join('\n') || undefined;
}

export function plannedDependencyCommands(plan: DependencyPlan): string[] {
    return [...plan.batches.values()].map(({ command }) => PackageManagerAdapter.getManualInstallCommand(command));
}

export async function installPlannedDependencies(plan: DependencyPlan): Promise<DependencyOutcome> {
    if (!plan.batches.size && !plan.unavailable.size) {
        return { error: 'No npm dependency installation destination was resolved.', completed: false };
    }
    const failures = [...plan.unavailable.keys()];
    const pendingPackages = new Set([...plan.unavailable.values()].flatMap(dependencies => [...dependencies]));
    const manualCommands: string[] = [];
    let completed = false;
    for (const [key, { command, packages, workspaceTarget }] of plan.batches) {
        try {
            observeOperationCancellation()?.throwIfAborted();
            await PackageManagerAdapter.executeInstall(command);
        } catch (error) {
            if (error instanceof OperationCancelled) return { cancellation: error, completed };
            const message = error instanceof Error ? error.message : String(error);
            failures.push(workspaceTarget ? `"${workspaceTarget}": ${message}` : message);
            for (const dependency of packages) pendingPackages.add(dependency);
            manualCommands.push(PackageManagerAdapter.getManualInstallCommand(command));
            continue;
        }

        completed = true;
        for (const dependencies of plan.pending.values()) {
            for (const dependency of packages) {
                const remaining = dependencies.get(dependency);
                if (!remaining?.some(route => route.destination?.key === key)) continue;
                const remainingTargets = remaining.filter(route => route.destination?.key !== key);
                if (remainingTargets.length) dependencies.set(dependency, remainingTargets);
                else dependencies.delete(dependency);
            }
        }
    }
    return {
        ...(failures.length ? { error: failures.join('\n'), pendingPackages: [...pendingPackages] } : {}),
        ...(manualCommands.length ? { manualCommand: manualCommands.join('\n') } : {}),
        completed,
    };
}
