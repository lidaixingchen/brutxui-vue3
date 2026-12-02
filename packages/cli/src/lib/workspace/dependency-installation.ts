import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import type { NpmDependencyRegistration, PendingNpmInstallState } from '../manifest.js';
import type { ProjectContext } from '../project-context.js';
import type { BrutxManifest, InstalledComponentManifest, NpmDependencyTarget, RegistryItem, WorkspaceTopology } from '../types.js';
import { PackageManagerAdapter, type CommandExecutionSpec } from './package-manager-adapter.js';
import { findWorkspaceMember, type WorkspaceTarget } from './target-resolver.js';
import { WorkspaceTopologyEngine } from './topology-engine.js';

export interface WorkspaceDependencyInstallation {
    readonly topology: WorkspaceTopology;
    readonly targets: readonly WorkspaceTarget[];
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
    pending: ReadonlyMap<string, PendingDependencies>;
    batches: ReadonlyMap<string, DependencyCommand>;
    unavailable: ReadonlyMap<string, Set<string>>;
    registrations: ReadonlyMap<string, NpmDependencyRegistration>;
}

interface DependencyOutcome {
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
    return target !== undefined && (target.packageName === recorded.packageName || (recorded.path === '.' && recorded.packageName === undefined));
}

function recordedRoute(label: string, scope?: WorkspaceScope, recorded?: NpmDependencyTarget, rootError?: string): DependencyRoute {
    const target = scope && getWorkspaceTarget(scope, label);
    if (!rootError && scope && target && (!recorded || matchesTarget(recorded, target))) {
        return { path: label, workspace: true, destination: destination(scope, target) };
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
        return [...targets].map(([label, target]) => recordedRoute(label, scope, {
            path: label,
            packageName: target.packageName,
        }));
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
): Promise<DependencyPlan> {
    const pending = new Map<string, PendingDependencies>();
    const registrations = new Map<string, NpmDependencyRegistration>();
    const batches = new Map<string, DependencyBatch>();
    const unavailable = new Map<string, Set<string>>();
    const scopes = new Map<string, Promise<WorkspaceScope>>();
    const unassigned = new Set(packages);
    const hasRecordedTargets = items.some(item => manifest?.components[item.name]?.npmDependencyTargets);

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
            const scope = selected && hasRecordedTargets
                ? await scopeAt(selected.workspaceRoot)
                : await readScope(context, selected ?? await WorkspaceTopologyEngine.resolveTopology(context.cwd, context.fs));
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

    let legacyRoots: Promise<string[]> | undefined;
    const findLegacyRoots = async (): Promise<string[]> => {
        const roots: string[] = [];
        let directory = context.cwd;
        for (;;) {
            const root = await WorkspaceTopologyEngine.findWorkspaceRoot(directory, context.fs);
            if (!root) return roots;
            roots.push(root);
            const parent = path.dirname(root);
            if (parent === root) return roots;
            directory = parent;
        }
    };
    const resolveRecordedScope = async (previous: InstalledComponentManifest, recorded: NpmDependencyTarget[]) => {
        const identity = previous.npmDependencyWorkspace;
        if (identity) {
            const root = path.resolve(context.cwd, identity.path);
            if (await WorkspaceTopologyEngine.findWorkspaceRoot(root, context.fs) === root) {
                const candidate = await scopeAt(root);
                if (candidate.topology.isMonorepo && candidate.topology.workspaceRoot === root
                    && candidate.rootPackage?.packageName === identity.packageName) {
                    return { scope: candidate, verified: true };
                }
            }
            const name = identity.packageName ? ` for "${identity.packageName}"` : '';
            return { error: `Recorded dependency workspace "${root}"${name} is unavailable or has changed identity. Restore the recorded workspace to retry.` };
        }

        const roots = await (legacyRoots ??= findLegacyRoots());
        // 在加载拓扑前，先用旧记录中的路径和名称排除无关的祖先工作区。
        const probable = roots.length < 2 ? roots : (await Promise.all(roots.map(async root => {
            for (const target of recorded) {
                if (target.path !== '.' && (path.posix.normalize(target.path) !== target.path
                    || target.path.startsWith('../') || target.path === '..' || path.isAbsolute(target.path) || target.path.includes('\\'))) continue;
                const pkg = await context.fs.readJson<{ name?: unknown }>(path.join(root, target.path, 'package.json')).catch(() => undefined);
                if (!pkg) continue;
                const name = typeof pkg.name === 'string' ? pkg.name : target.path === '.' ? undefined : path.basename(target.path);
                if (name === target.packageName || (target.path === '.' && target.packageName === undefined)) return root;
            }
            return undefined;
        }))).filter((root): root is string => root !== undefined);
        const candidates = await Promise.all(probable.map(scopeAt));
        const matching = candidates.filter(scope => recorded.some(target => matchesTarget(target, getWorkspaceTarget(scope, target.path))));
        if (matching.length === 1) return { scope: matching[0], verified: true };
        if (!matching.length && roots.length === 1) return { scope: candidates[0], verified: false };
        const reason = matching.length > 1 ? 'match more than one ancestor workspace' : 'could not be matched to an ancestor workspace';
        return { error: `The recorded dependency destinations for "${previous.name}" ${reason}. Restore a uniquely identifiable workspace to retry.` };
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
        const recordedScope = previous && recordedTargets && (attempts || installation?.topology.isMonorepo)
            ? await resolveRecordedScope(previous, recordedTargets).catch((error: unknown) => ({
                scope: undefined, verified: false, error: error instanceof Error ? error.message : String(error),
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
        const componentRoutes = useRecorded
            ? recordedTargets.map(target => routeFor(target.path))
            : defaultRoutes.map(route => recordedByPath.has(route.path) ? routeFor(route.path) : route);
        const newRoutes = componentRoutes.filter(route => !recordedByPath.has(route.path));
        const explicitRoutes = installation && !rootError ? componentRoutes.filter(route => route.workspace && route.destination) : [];
        const registrationScope = explicitRoutes[0]?.destination?.scope ?? (recordedScope?.verified ? recordedScope.scope : undefined);
        if (registrationScope) {
            const registered = new Map(recordedByPath);
            for (const route of explicitRoutes) {
                const packageName = route.destination?.target.packageName;
                if (!registered.get(route.path)?.packageName) registered.set(route.path, { path: route.path, ...(packageName ? { packageName } : {}) });
            }
            const targets = [...registered.values()];
            const workspace = workspaceIdentity(context, registrationScope);
            if (!isDeepStrictEqual(recordedTargets, targets) || !isDeepStrictEqual(previous?.npmDependencyWorkspace, workspace)) {
                registrations.set(item.name, { targets, workspace });
            }
        }
        const previousRoutes = new Map(Object.entries(previous?.pendingNpmDependencyTargets ?? {}));
        const dependencies: PendingDependencies = new Map();
        for (const dependency of item.dependencies) {
            const attempted = packages.has(dependency) && (!packagesByComponent || selected?.has(dependency));
            const pendingPaths = previousRoutes.get(dependency);
            if (attempted) {
                const pendingRoutes = pendingPaths?.map(routeFor);
                const routes = pendingRoutes?.length
                    ? installation && !rootError
                        ? [...pendingRoutes, ...newRoutes.filter(route => !pendingPaths?.includes(route.path))]
                        : pendingRoutes
                    : componentRoutes;
                schedule(dependency, routes);
                unassigned.delete(dependency);
                dependencies.set(dependency, routes);
            } else if (previous?.pendingNpmDependencies?.includes(dependency)) {
                dependencies.set(dependency, pendingPaths?.map(label => ({ path: label, workspace: true })) ?? []);
            }
        }
        if (dependencies.size || previous?.pendingNpmDependencies?.length) pending.set(item.name, dependencies);
    }
    if (unassigned.size) {
        const { routes } = await getDefault();
        for (const dependency of unassigned) schedule(dependency, routes);
    }

    const commands = new Map<string, DependencyCommand>();
    for (const [key, batch] of batches) {
        try {
            commands.set(key, await buildBatch(context, batch));
        } catch (error) {
            unavailable.set(error instanceof Error ? error.message : String(error), batch.dependencies);
        }
    }
    return { pending, batches: commands, unavailable, registrations };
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
            await PackageManagerAdapter.executeInstall(command);
        } catch (error) {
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
