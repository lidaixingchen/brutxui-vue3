import path from 'path';
import { isDeepStrictEqual } from 'node:util';
import { isCssStylesheet, isStyleReference, SfcAstEngine, type ModuleReferenceKind } from 'brutx-shared-vue/ast';
import { decodeStyleAssetPath, getModuleSpecifierPath } from 'brutx-shared-vue/module-resolver';
import { getTsConfigBaseUrlCandidate, getTsConfigPathCandidates, readTsConfig, type ResolvedTsConfig } from '../env-detector.js';
import type { BrutxManifest, InstalledComponentManifest } from '../types.js';
import { parseComponentSpecifier } from '../registry-client.js';
import { getInstalledComponentIdentity, readManifest, removeInstalledComponents } from '../manifest.js';
import { collectComponentFilePaths, collectInstalledFilePaths, collectPendingComponentFilePaths, resolveInstalledFile, type PlannedComponentSource } from '../component-files.js';
import { scanComponentFiles } from '../component-scanner.js';
import { CliError } from '../error.js';
import { FileTransactionError, formatTransactionCause, settleFailedTransaction } from '../transaction-failure.js';
import { logger } from '../logger.js';
import type { FileSystemAdapter } from '../fs/file-system-adapter.js';
import type { ProjectContext } from '../project-context.js';

const SCRIPT_EXTENSIONS = ['.ts', '.js', '.mts', '.mjs', '.cts', '.cjs'] as const;
const MODULE_FILE_EXTENSIONS = [...SCRIPT_EXTENSIONS, '.vue', '.tsx', '.jsx'] as const;
/** 声明文件后缀需整体剥离：`foo.d.ts` 不能被常规 `.ts` 剥离成 `foo.d`。 */
const DECLARATION_FILE_SUFFIXES = ['.d.ts', '.d.mts', '.d.cts'] as const;
const RELATIVE_IMPORT = /^(?:\.{1,2})(?:[/\\]|$)/;
const REMOTE_REFERENCE = /^(?:[a-z][a-z\d+.-]*:|\/\/)/iu;

export interface RemovePreparation {
    installed: string[];
    toRemove: string[];
    notFound: string[];
    unmanaged: string[];
    remaining: string[];
    dependents: Map<string, string[]>;
    dependencyCheckFailures: string[];
    orphanedFiles: string[];
    confirmation: RemoveConfirmation;
}

interface RemoveConfirmation {
    readonly components: ReadonlyMap<string, {
        readonly identity: ReturnType<typeof getInstalledComponentIdentity>;
        readonly directory: string | undefined;
        readonly entries: ReadonlySet<string> | null;
    }>;
    readonly retainedPaths: ReadonlySet<string>;
    readonly orphanedFiles: ReadonlySet<string>;
}

interface ComponentRemovalPlan {
    targets: { path: string; recursive: boolean }[];
    fileCount: number;
}

export interface RemoveExecutionResult {
    totalRemoved: number;
    orphanedRemoved: number;
}

export interface RemoveExecutionOptions {
    removeOrphaned: boolean;
    /** 通过准备结果校验交互确认期间的安装记录与文件范围。 */
    confirmation?: RemoveConfirmation;
    onRemoveComponent?: (componentName: string, fileCount: number) => void;
}

function isInsideDirectory(filePath: string, directoryPath: string): boolean {
    const relative = path.relative(directoryPath, filePath);
    return relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

type Reference = { readonly kind: ModuleReferenceKind; readonly specifier: string };
type SourceReferences = { readonly owners: Iterable<string>; readonly references: readonly Reference[] };
type ReferenceGraph = Map<string, SourceReferences>;

function isModuleSource(file: string): boolean {
    return MODULE_FILE_EXTENSIONS.some(extension => extension === path.extname(file));
}

function isReferenceSource(file: string): boolean {
    return isModuleSource(file) || isCssStylesheet(file);
}

async function findProjectSourcePaths(context: ProjectContext): Promise<string[]> {
    const files = await scanComponentFiles(context.cwd, context.fs);
    return [
        await context.resolveStyleFilePath(),
        ...files.filter(isReferenceSource).map(file => path.join(context.cwd, file)),
    ];
}

function isAssetReference(kind: ModuleReferenceKind): boolean {
    return kind === 'template-asset' || isStyleReference(kind);
}

function indexSource(graph: ReferenceGraph, file: string, content: string, owners: Iterable<string>): void {
    const { references } = SfcAstEngine.analyzeModules(content, file);
    const unique = new Map(references.map(reference => [`${reference.kind}\0${reference.specifier}`, reference]));
    if (unique.size > 0) graph.set(file, { owners, references: [...unique.values()] });
}

async function indexProjectSource(
    graph: ReferenceGraph,
    context: ProjectContext,
    file: string,
    owners: Iterable<string>,
): Promise<void> {
    if (!isReferenceSource(file) || !await context.isSafePath(file)
        || !(await context.fs.stat(file).catch(() => null))?.isFile()) return;
    indexSource(graph, file, await context.fs.readFile(file, 'utf-8'), owners);
}

const SOURCE_EXTENSIONS_BY_IMPORT_EXTENSION: Readonly<Record<string, readonly string[]>> = {
    '.js': ['.ts', '.tsx', '.d.ts'],
    '.jsx': ['.tsx'],
    '.mjs': ['.mts', '.d.mts'],
    '.cjs': ['.cts', '.d.cts'],
};

async function resolveImportFile(
    candidate: string,
    fs: FileSystemAdapter,
    plannedSources: ReadonlyMap<string, PlannedComponentSource>,
    exact: boolean,
): Promise<string | null> {
    const extension = path.extname(candidate);
    const alternatives = SOURCE_EXTENSIONS_BY_IMPORT_EXTENSION[extension] ?? [];
    const base = candidate.slice(0, candidate.length - extension.length);
    const lookups = exact ? [candidate] : [
        candidate,
        ...alternatives.map(ext => `${base}${ext}`),
        ...MODULE_FILE_EXTENSIONS.map(ext => `${candidate}${ext}`),
        ...DECLARATION_FILE_SUFFIXES.map(ext => `${candidate}${ext}`),
        ...MODULE_FILE_EXTENSIONS.map(ext => path.join(candidate, `index${ext}`)),
    ];
    for (const file of lookups) {
        if (plannedSources.has(file) || (await fs.stat(file).catch(() => null))?.isFile()) return file;
    }
    return null;
}

async function findReferencedPaths(
    context: ProjectContext,
    tsConfig: ResolvedTsConfig | null,
    graph: ReferenceGraph,
    paths: ReadonlySet<string>,
    plannedSources: ReadonlyMap<string, PlannedComponentSource>,
    recordReference: (file: string, kind: ModuleReferenceKind, owners: Iterable<string>) => void,
): Promise<void> {
    const config = context.requireConfig();
    const importRoots = [
        ...Object.values(config.aliases),
        path.posix.dirname(config.aliases.utils),
        config.sharedBase,
    ].filter((root): root is string => Boolean(root && root !== '.'));
    const resolvedCandidates = new Map<string, Promise<string | null>>();
    const resolvePath = (candidate: string, exact: boolean): Promise<string | null> => {
        const key = `${exact}\0${candidate}`;
        let lookup = resolvedCandidates.get(key);
        if (!lookup) {
            lookup = context.isSafePath(candidate).then(safe =>
                safe ? resolveImportFile(candidate, context.fs, plannedSources, exact) : null,
            );
            resolvedCandidates.set(key, lookup);
        }
        return lookup;
    };
    const resolvePaths = async (candidates: string[], exact: boolean): Promise<string | null> => {
        for (const candidate of candidates) {
            const file = await resolvePath(candidate, exact);
            if (file) return file;
        }
        return null;
    };

    const resolve = async (importer: string, sourcePath: string, kind: ModuleReferenceKind): Promise<string | null> => {
        const isAsset = isAssetReference(kind);
        const localPath = path.resolve(path.dirname(importer), sourcePath);
        if (RELATIVE_IMPORT.test(sourcePath)) {
            return resolvePath(localPath, isAsset);
        }
        if (kind === 'style-asset') {
            const local = await resolvePath(localPath, true);
            if (local) return local;
        }

        const mappedPaths = getTsConfigPathCandidates(sourcePath, context.cwd, tsConfig);
        const mapped = await resolvePaths(mappedPaths, isAsset);
        if (mapped) return mapped;
        if (!isAsset) {
            const baseUrl = getTsConfigBaseUrlCandidate(sourcePath, context.cwd, tsConfig);
            const based = baseUrl && await resolvePath(baseUrl, false);
            if (based) return based;
        }
        if (mappedPaths.length === 0 && (sourcePath.startsWith('@/') || sourcePath.startsWith('~/')
            || importRoots.some(root => sourcePath === root || sourcePath.startsWith(`${root}/`)))) {
            const alias = await context.resolveAliasPath(sourcePath, tsConfig).catch(() => null);
            return alias ? resolvePath(alias, isAsset) : null;
        }
        return null;
    };

    const identities = new Map<string, Promise<string | null>>();
    const fileIdentity = (file: string): Promise<string | null> => {
        let identity = identities.get(file);
        if (!identity) {
            identity = context.isSafePath(file).then(safe => safe ? context.fs.realpath(file).catch(() => file) : null);
            identities.set(file, identity);
        }
        return identity;
    };
    const pathsByIdentity = new Map<string, string[]>();
    for (const file of paths) {
        const identity = await fileIdentity(file);
        if (!identity) continue;
        const candidates = pathsByIdentity.get(identity) ?? [];
        candidates.push(file);
        pathsByIdentity.set(identity, candidates);
    }

    for (const [importer, { owners, references }] of graph) {
        for (const { kind, specifier } of references) {
            if (REMOTE_REFERENCE.test(specifier)) continue;
            const modulePath = getModuleSpecifierPath(specifier);
            const sourcePath = kind === 'style-asset' ? decodeStyleAssetPath(modulePath) : modulePath;
            // 项目可调整 publicDir，根 URL 的两类候选均可能由构建器使用。
            const resolved = isAssetReference(kind) && sourcePath.startsWith('/')
                ? await Promise.all([
                    resolvePath(path.join(context.cwd, 'public', sourcePath), true),
                    resolvePath(path.join(context.cwd, sourcePath), true),
                ])
                : [await resolve(importer, sourcePath, kind)];
            for (const file of resolved) {
                if (!file) continue;
                const identity = await fileIdentity(file);
                if (!identity) continue;
                for (const target of pathsByIdentity.get(identity) ?? []) recordReference(target, kind, owners);
            }
        }
    }
}

export async function findFilesReferencedByInstalledComponents(
    context: ProjectContext,
    manifest: BrutxManifest | null,
    paths: readonly string[],
    excludedComponents: ReadonlySet<string>,
    plannedSources: ReadonlyMap<string, PlannedComponentSource> = new Map(),
    canRetain: (file: string, kind: ModuleReferenceKind) => boolean = () => true,
): Promise<Set<string>> {
    if (paths.length === 0) return new Set();

    const tsConfig = await readTsConfig(context.cwd, context.fs);
    const candidates = new Set(paths);
    const graph: ReferenceGraph = new Map();
    const seen = new Set([...paths, ...plannedSources.keys()]);
    const recorded = collectInstalledFilePaths(context, manifest, new Set());
    const retained = collectInstalledFilePaths(context, manifest, excludedComponents);
    const sources = new Set([...retained, ...await findProjectSourcePaths(context)]);
    for (const importer of sources) {
        // 已替换的文件使用计划内容，候选文件只在被保留的源码引用后参与扫描。
        if (seen.has(importer) || (recorded.has(importer) && !retained.has(importer))) continue;
        await indexProjectSource(graph, context, importer, [importer]);
    }
    for (const [importer, { componentName, content }] of plannedSources) {
        if (isReferenceSource(importer)) indexSource(graph, importer, content, [componentName]);
    }

    const referenced = new Set<string>();
    while (candidates.size > 0 && graph.size > 0) {
        const next = new Set<string>();
        await findReferencedPaths(context, tsConfig, graph, candidates, plannedSources, (file, kind) => {
            if (canRetain(file, kind)) next.add(file);
        });
        graph.clear();
        for (const file of next) {
            referenced.add(file);
            candidates.delete(file);
            if (!plannedSources.has(file)) await indexProjectSource(graph, context, file, [file]);
        }
    }
    return referenced;
}

async function getDependents(
    context: ProjectContext,
    remaining: readonly string[],
    removedNames: ReadonlySet<string>,
    manifest: BrutxManifest | null,
    useCache: boolean,
    removedFiles: ReadonlyMap<string, ReadonlySet<string>>,
): Promise<{ dependents: Map<string, string[]>; failures: string[] }> {
    const dependents = new Map<string, Set<string>>();
    const addDependent = (target: string, importer: string) => {
        if (!removedNames.has(target) || removedNames.has(importer)) return;
        const importers = dependents.get(target) ?? new Set<string>();
        importers.add(importer);
        dependents.set(target, importers);
    };

    const failures: string[] = [];
    await Promise.all(remaining.map(async name => {
        const entry = manifest?.components[name];
        try {
            const dependencies = entry?.registryDependencies
                ?? (await context.registry.fetchItem(name, { useCache })).registryDependencies;
            for (const specifier of dependencies) addDependent(parseComponentSpecifier(specifier).name, name);
        } catch (error) {
            failures.push(name);
            logger.debug(`Failed to fetch registry item for "${name}" during dependency check: ${error instanceof Error ? error.message : String(error)}`);
        }
    }));

    if (removedFiles.size > 0) {
        const graph: ReferenceGraph = new Map();
        const directories = await Promise.all(remaining.map(async name => [name, await context.resolveComponentDir(name)] as const));
        const owners = new Map<string, Set<string>>();
        for (const name of remaining) {
            for (const recorded of manifest?.components[name]?.files ?? []) {
                const file = resolveInstalledFile(context, recorded);
                const names = owners.get(file) ?? new Set<string>();
                names.add(name);
                owners.set(file, names);
            }
        }
        const files = new Set([...owners.keys(), ...await findProjectSourcePaths(context)]);
        for (const file of files) {
            if (removedFiles.has(file)) continue;
            const importerNames = owners.get(file) ?? [directories.find(([, dir]) => isInsideDirectory(file, dir))?.[0]
                ?? context.toRelativePosixPath(file)];
            await indexProjectSource(graph, context, file, importerNames);
        }
        const tsConfig = await readTsConfig(context.cwd, context.fs);
        await findReferencedPaths(context, tsConfig, graph, new Set(removedFiles.keys()), new Map(), (file, _kind, importers) => {
            for (const target of removedFiles.get(file) ?? []) {
                for (const importer of importers) addDependent(target, importer);
            }
        });
    }

    return {
        dependents: new Map([...dependents].map(([name, importers]) => [name, [...importers].sort()])),
        failures: failures.sort(),
    };
}

export async function countComponentFiles(
    context: ProjectContext,
    componentName: string,
    retainedPaths?: ReadonlySet<string>,
): Promise<number | null> {
    const manifest = await readManifest(context.cwd, context.fs);
    if (!manifest || !Object.hasOwn(manifest.components, componentName)) return null;
    const entry = manifest.components[componentName];
    const componentPath = await resolveRecordedComponentDir(context, entry);
    const protectedPaths = retainedPaths ?? collectRemovalPaths(context, manifest, new Set([componentName])).retainedPaths;
    return (await planComponentDirectoryRemoval(context, componentPath, protectedPaths, entry)).fileCount;
}

async function getDirectoryEntries(directory: string | undefined, fs: FileSystemAdapter): Promise<Set<string>> {
    const entries = new Set<string>();
    if (!directory || !(await fs.lstat(directory).catch(() => null))?.isDirectory()) return entries;

    async function collect(current: string): Promise<void> {
        entries.add(current);
        for (const entry of await fs.readdir(current, { withFileTypes: true })) {
            const target = path.join(current, entry.name);
            if (entry.isDirectory()) await collect(target);
            else entries.add(target);
        }
    }

    await collect(directory);
    return entries;
}

function collectRemovalPaths(context: ProjectContext, manifest: BrutxManifest | null, removedNames: ReadonlySet<string>) {
    const retainedPaths = collectInstalledFilePaths(context, manifest, removedNames);
    const entries = Object.entries(manifest?.components ?? {});
    const ownedPaths = new Set(entries.flatMap(([name, entry]) =>
        removedNames.has(name) ? [...collectComponentFilePaths(context, entry)] : [],
    ));
    for (const [name, entry] of entries) {
        for (const file of collectPendingComponentFilePaths(context, entry)) {
            if (!removedNames.has(name) || !ownedPaths.has(file)) retainedPaths.add(file);
        }
    }
    return { ownedPaths, retainedPaths };
}

async function findRemovalReferences(
    context: ProjectContext,
    manifest: BrutxManifest | null,
    ownedPaths: ReadonlySet<string>,
    retainedPaths: Set<string>,
    directoryTargets: readonly string[],
    requestedOrphans?: ReadonlySet<string>,
): Promise<string[]> {
    const directoryFiles = new Set<string>();
    const orphans: string[] = [];
    for (const file of ownedPaths) {
        if (retainedPaths.has(file)) continue;
        if (directoryTargets.some(target => isInsideDirectory(file, target))) {
            directoryFiles.add(file);
        } else if ((!requestedOrphans || requestedOrphans.has(file)) && await context.isSafePath(file)
            && (await context.fs.lstat(file).catch(() => null))?.isFile()) {
            orphans.push(file);
        }
    }

    const referenced = await findFilesReferencedByInstalledComponents(
        context,
        manifest,
        [...directoryFiles, ...orphans],
        new Set(),
        undefined,
        // 目录内的组件模块依赖由卸载告警处理，资源引用则参与文件保留。
        (file, kind) => !directoryFiles.has(file) || !isModuleSource(file) || isAssetReference(kind),
    );
    for (const file of referenced) retainedPaths.add(file);
    return orphans.filter(file => !referenced.has(file));
}

export async function prepareRemoveComponents(
    context: ProjectContext,
    components: string[],
    manifest: BrutxManifest | null = null,
    useCache: boolean = true
): Promise<RemovePreparation> {
    manifest ??= await readManifest(context.cwd, context.fs);
    const installed = await context.getInstalledComponentNames();
    const registered = manifest?.components ?? {};
    const toRemove = [...new Set(components.filter(name => Object.hasOwn(registered, name)))];
    const discovered = new Set(installed);
    const unmanaged = components.filter(name => !Object.hasOwn(registered, name) && discovered.has(name));
    const notFound = components.filter(name => !Object.hasOwn(registered, name) && !discovered.has(name));
    const remaining = installed.filter(name => !toRemove.includes(name));
    const removedNames = new Set(toRemove);
    const { ownedPaths, retainedPaths } = collectRemovalPaths(context, manifest, removedNames);

    const confirmedComponents = await Promise.all(toRemove.map(async (name) => {
        const entry = registered[name];
        const directory = await resolveRecordedComponentDir(context, entry);
        const entries = await getDirectoryEntries(directory, context.fs).catch(() => null);
        const identity = getInstalledComponentIdentity(entry);
        return [name, { identity, directory, entries }] as const;
    }));
    const confirmedPlans = await Promise.all(confirmedComponents.map(([name, { directory }]) =>
        planComponentDirectoryRemoval(context, directory, retainedPaths, registered[name]).catch(() => null),
    ));
    const removedPaths = confirmedPlans.flatMap(plan => plan?.targets.map(target => target.path) ?? []);
    const confirmedOrphans = await findRemovalReferences(context, manifest, ownedPaths, retainedPaths, removedPaths);
    const removedFiles = new Map<string, Set<string>>();
    const recordRemoval = (file: string, name: string) => {
        const names = removedFiles.get(file) ?? new Set<string>();
        names.add(name);
        removedFiles.set(file, names);
    };
    const externalCandidates = new Set(confirmedOrphans);
    for (const [index, [name, { entries }]] of confirmedComponents.entries()) {
        for (const target of confirmedPlans[index]?.targets ?? []) {
            for (const file of target.recursive ? entries ?? [] : [target.path]) {
                if (isInsideDirectory(file, target.path) && !retainedPaths.has(file)) recordRemoval(file, name);
            }
        }
        for (const recorded of manifest?.components[name]?.files ?? []) {
            const file = resolveInstalledFile(context, recorded);
            if (externalCandidates.has(file)) recordRemoval(file, name);
        }
    }
    const { dependents, failures: dependencyCheckFailures } = toRemove.length > 0
        ? await getDependents(context, remaining, removedNames, manifest, useCache, removedFiles)
        : { dependents: new Map<string, string[]>(), failures: [] as string[] };
    return {
        installed,
        toRemove,
        notFound,
        unmanaged,
        remaining,
        dependents,
        dependencyCheckFailures,
        orphanedFiles: confirmedOrphans,
        confirmation: {
            components: new Map(confirmedComponents),
            retainedPaths,
            orphanedFiles: new Set(confirmedOrphans),
        },
    };
}

export async function removeComponents(
    context: ProjectContext,
    componentsToRemove: string[],
    orphanedFiles: string[] = [],
    options: RemoveExecutionOptions = { removeOrphaned: true }
): Promise<RemoveExecutionResult> {
    const transaction = context.createTransaction();

    try {
        await transaction.lockProjectWrites();
        const manifest = await readManifest(context.cwd, context.fs);
        const registered = manifest?.components ?? {};
        const removedNames = new Set(componentsToRemove.filter(name => {
            if (Object.hasOwn(registered, name)) return true;
            if (options.confirmation) throw removalConflict(name);
            return false;
        }));
        const { ownedPaths, retainedPaths } = collectRemovalPaths(context, manifest, removedNames);
        for (const file of options.confirmation?.retainedPaths ?? []) retainedPaths.add(file);
        const componentDirectories = await Promise.all([...removedNames].map(async name => {
            const entry = registered[name];
            const directory = await resolveRecordedComponentDir(context, entry);
            if (options.confirmation) {
                const confirmed = options.confirmation.components.get(name);
                const confirmedEntries = confirmed?.entries;
                const identity = getInstalledComponentIdentity(entry);
                if (!confirmed || !confirmedEntries || !isDeepStrictEqual(confirmed.identity, identity)
                    || confirmed.directory !== directory
                    || [...await getDirectoryEntries(directory, context.fs)].some(entry => !confirmedEntries.has(entry))) {
                    throw removalConflict(name);
                }
            }
            return { name, directory, entry };
        }));
        const planDirectories = () => Promise.all(componentDirectories.map(async ({ name, directory, entry }) => ({
            name,
            plan: await planComponentDirectoryRemoval(context, directory, retainedPaths, entry),
        })));
        let componentPlans = await planDirectories();
        const removedPaths = componentPlans.flatMap(({ plan }) => plan.targets.map(target => target.path));
        const requestedOrphans = new Set(options.removeOrphaned ? orphanedFiles.map(file => path.resolve(file))
            .filter(file => !options.confirmation || options.confirmation.orphanedFiles.has(file)) : []);
        const previousRetentions = retainedPaths.size;
        const removableOrphans = await findRemovalReferences(context, manifest, ownedPaths, retainedPaths, removedPaths, requestedOrphans);
        if (retainedPaths.size !== previousRetentions) componentPlans = await planDirectories();
        const componentRemovalCounts = await awaitConcurrentResults(
            componentPlans.map(async ({ name, plan }) => {
                for (const target of plan.targets) {
                    await transaction.remove(target.path, { recursive: target.recursive });
                }
                if (plan.targets.length > 0) options.onRemoveComponent?.(name, plan.fileCount);
                return plan.fileCount;
            })
        );
        const totalRemoved = componentRemovalCounts.reduce((sum, count) => sum + count, 0);
        await awaitConcurrentResults(removableOrphans.map(file => transaction.remove(file, { recursive: false })));

        await removeInstalledComponents(context.cwd, [...removedNames], { transaction }, context.fs);
        await transaction.commit();

        return {
            totalRemoved,
            orphanedRemoved: removableOrphans.length,
        };
    } catch (error) {
        const failure = await settleFailedTransaction(transaction);
        const message = formatTransactionCause(error);
        throw new FileTransactionError(message, error, failure);
    }
}

function removalConflict(name: string): CliError {
    return new CliError(`Component "${name}" changed while removal was pending. Run remove again.`, { code: 'ACTION_CONFLICT' });
}

async function resolveRecordedComponentDir(context: ProjectContext, entry: InstalledComponentManifest): Promise<string | undefined> {
    const root = await context.resolveComponentsDir();
    const direct = path.resolve(root, entry.name);
    const ui = path.resolve(root, 'ui', entry.name);
    const recorded = collectComponentFilePaths(context, entry);
    for (const directory of [ui, direct]) {
        if ([...recorded].some(file => file !== directory && isInsideDirectory(file, directory))) {
            await context.assertSafePath(directory, root);
            return directory;
        }
    }
    return undefined;
}

async function planComponentDirectoryRemoval(
    context: ProjectContext,
    directory: string | undefined,
    retainedPaths: ReadonlySet<string>,
    entry: InstalledComponentManifest,
): Promise<ComponentRemovalPlan> {
    const { fs } = context;
    if (!directory) return { targets: [], fileCount: 0 };
    const ownedFiles = collectComponentFilePaths(context, entry);
    const ownedDirectories = new Set<string>();
    for (const file of ownedFiles) {
        for (let dir = path.dirname(file); isInsideDirectory(dir, directory); dir = path.dirname(dir)) {
            ownedDirectories.add(dir);
            if (dir === directory) break;
        }
    }

    async function collect(dir: string): Promise<ComponentRemovalPlan> {
        const targets: ComponentRemovalPlan['targets'] = [];
        let fileCount = 0;
        if (retainedPaths.has(dir) || !ownedDirectories.has(dir)) return { targets, fileCount };
        let wholeDirectory = ![...retainedPaths].some(file => isInsideDirectory(file, dir));
        for (const item of await fs.readdir(dir, { withFileTypes: true })) {
            const target = path.join(dir, item.name);
            if (retainedPaths.has(target)) {
                wholeDirectory = false;
            } else if (item.isDirectory()) {
                const child = await collect(target);
                if (child.targets[0]?.path !== target) wholeDirectory = false;
                targets.push(...child.targets);
                fileCount += child.fileCount;
            } else if (ownedFiles.has(target)) {
                targets.push({ path: target, recursive: false });
                if (item.isFile()) fileCount++;
            } else {
                wholeDirectory = false;
            }
        }
        if (wholeDirectory && targets.length > 0) {
            return { targets: [{ path: dir, recursive: true }], fileCount };
        }
        return { targets, fileCount };
    }

    if (!ownedDirectories.has(directory) || !(await fs.lstat(directory).catch(() => null))?.isDirectory()) {
        return { targets: [], fileCount: 0 };
    }
    return collect(directory);
}

async function awaitConcurrentResults<T>(tasks: Promise<T>[]): Promise<T[]> {
    let firstFailure: unknown;
    let hasFailed = false;
    const observedTasks = tasks.map((task) => task.catch((error: unknown) => {
        if (!hasFailed) {
            hasFailed = true;
            firstFailure = error;
        }
        throw error;
    }));
    const results = await Promise.allSettled(observedTasks);

    if (hasFailed) {
        throw firstFailure;
    }

    return results.map((result) => {
        if (result.status === 'fulfilled') {
            return result.value;
        }
        throw result.reason;
    });
}

