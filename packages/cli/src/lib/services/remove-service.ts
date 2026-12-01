import path from 'path';
import { isDeepStrictEqual } from 'node:util';
import { extractModuleSpecifiers } from 'brutx-shared-vue/ast';
import { getModuleSpecifierPath } from 'brutx-shared-vue/module-resolver';
import { getTsConfigBaseUrlCandidate, getTsConfigPathCandidates, readTsConfig, type ResolvedTsConfig } from '../env-detector.js';
import type { BrutxManifest, InstalledComponentManifest } from '../types.js';
import { parseComponentSpecifier } from '../registry-client.js';
import { getInstalledComponentIdentity, readManifest, removeInstalledComponents } from '../manifest.js';
import { collectComponentFilePaths, collectInstalledFilePaths, collectPendingComponentFilePaths, resolveInstalledFile, type PlannedComponentSource } from '../component-files.js';
import { scanComponentFiles } from '../component-scanner.js';
import { CliError } from '../error.js';
import { logger } from '../logger.js';
import type { FileSystemAdapter } from '../fs/file-system-adapter.js';
import type { ProjectContext } from '../project-context.js';

const SCRIPT_EXTENSIONS = ['.ts', '.js', '.mts', '.mjs', '.cts', '.cjs'] as const;
const COMPONENT_FILE_EXTENSIONS = [...SCRIPT_EXTENSIONS, '.vue', '.tsx', '.jsx'] as const;
/** 声明文件后缀需整体剥离：`foo.d.ts` 不能被常规 `.ts` 剥离成 `foo.d`。 */
const DECLARATION_FILE_SUFFIXES = ['.d.ts', '.d.mts', '.d.cts'] as const;
const RELATIVE_IMPORT = /^(?:\.{1,2})(?:[/\\]|$)/;

export interface RemovePreparation {
    installed: string[];
    toRemove: string[];
    notFound: string[];
    remaining: string[];
    dependents: Map<string, string[]>;
    dependencyCheckFailures: string[];
    orphanedFiles: string[];
    confirmation: RemoveConfirmation;
}

interface RemoveConfirmation {
    readonly components: ReadonlyMap<string, {
        readonly identity: ReturnType<typeof getInstalledComponentIdentity>;
        readonly directory: string;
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

/**
 * 剥离 alias 前缀（如 `@/composables/` 或 legacy 的 `composables/`），
 * 返回相对 alias 根目录的路径；相对导入或无法识别的 specifier（如 ~/...）返回 null，
 * 避免按文件名猜测解析到无关的同名文件。
 */
function stripAliasPrefix(specifier: string, aliasDir: string): string | null {
    const strip = (rel: string): string | null => {
        const clean = getModuleSpecifierPath(rel);
        // 规范化后判断：只拦截会解析到基础目录本身或目录之外的路径
        // （''、'.'、'./' 会落到目录本身；'..' 前缀会逃逸出目录），
        // 放行 path.join 会安全规范化的中间 . 段（如 @/hooks/foo/./bar）。
        const normalized = path.posix.normalize(clean);
        if (normalized === '' || normalized === '.' || normalized === '..' || normalized.startsWith('../')) return null;
        return clean;
    };
    const prefix = `@/${aliasDir}/`;
    if (specifier.startsWith(prefix)) {
        return strip(specifier.slice(prefix.length));
    }
    const legacyPrefix = `${aliasDir}/`;
    if (specifier.startsWith(legacyPrefix)) {
        return strip(specifier.slice(legacyPrefix.length));
    }
    return null;
}

interface ImportGraph {
    byComponent: Map<string, Set<string>>;
    byImporterFile: Map<string, Map<string, string>>;
}

function indexImports(graph: ImportGraph, componentName: string, importerFile: string, specifiers: Iterable<string>): void {
    for (const specifier of specifiers) {
        const importers = graph.byComponent.get(specifier) ?? new Set<string>();
        importers.add(componentName);
        graph.byComponent.set(specifier, importers);
        const files = graph.byImporterFile.get(specifier) ?? new Map<string, string>();
        files.set(importerFile, componentName);
        graph.byImporterFile.set(specifier, files);
    }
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
): Promise<string | null> {
    const extension = path.extname(candidate);
    const alternatives = SOURCE_EXTENSIONS_BY_IMPORT_EXTENSION[extension] ?? [];
    const base = candidate.slice(0, candidate.length - extension.length);
    const lookups = [
        candidate,
        ...alternatives.map(ext => `${base}${ext}`),
        ...COMPONENT_FILE_EXTENSIONS.map(ext => `${candidate}${ext}`),
        ...DECLARATION_FILE_SUFFIXES.map(ext => `${candidate}${ext}`),
        ...COMPONENT_FILE_EXTENSIONS.map(ext => path.join(candidate, `index${ext}`)),
    ];
    for (const file of lookups) {
        if (plannedSources.has(file) || (await fs.stat(file).catch(() => null))?.isFile()) return file;
    }
    return null;
}

async function findReferencedPaths(
    context: ProjectContext,
    tsConfig: ResolvedTsConfig | null,
    importGraph: ImportGraph,
    paths: ReadonlySet<string>,
    plannedSources: ReadonlyMap<string, PlannedComponentSource>,
    onReference?: (target: string, importers: Iterable<string>) => void,
): Promise<Set<string>> {
    const referenced = new Set<string>();
    const config = context.requireConfig();
    const importRoots = [
        ...Object.values(config.aliases),
        path.posix.dirname(config.aliases.utils),
        config.sharedBase,
    ].filter((root): root is string => Boolean(root && root !== '.'));

    const resolvePaths = async (candidates: string[], importers: Iterable<string>): Promise<boolean> => {
        for (const candidate of candidates) {
            if (!await context.isSafePath(candidate)) continue;
            const file = await resolveImportFile(candidate, context.fs, plannedSources);
            if (!file) continue;
            if (paths.has(file) && await context.isSafePath(file)) {
                referenced.add(file);
                onReference?.(file, importers);
            }
            return true;
        }
        return false;
    };

    for (const [specifier, importers] of importGraph.byComponent) {
        const cleanSpecifier = getModuleSpecifierPath(specifier);
        if (RELATIVE_IMPORT.test(cleanSpecifier)) {
            for (const [importer, owner] of importGraph.byImporterFile.get(specifier) ?? []) {
                await resolvePaths([path.resolve(path.dirname(importer), cleanSpecifier)], [owner]);
            }
            continue;
        }
        const mappedPaths = getTsConfigPathCandidates(cleanSpecifier, context.cwd, tsConfig);
        if (await resolvePaths(mappedPaths, importers)) continue;
        const baseUrlPath = getTsConfigBaseUrlCandidate(cleanSpecifier, context.cwd, tsConfig);
        if (baseUrlPath && await resolvePaths([baseUrlPath], importers)) continue;

        if (mappedPaths.length === 0 && (cleanSpecifier.startsWith('@/') || cleanSpecifier.startsWith('~/')
            || importRoots.some(root => cleanSpecifier === root || cleanSpecifier.startsWith(`${root}/`)))) {
            const candidate = await context.resolveAliasPath(cleanSpecifier, tsConfig).catch(() => null);
            if (candidate) await resolvePaths([candidate], importers);
        }
    }
    return referenced;
}

export async function findFilesReferencedByInstalledComponents(
    context: ProjectContext,
    manifest: BrutxManifest | null,
    paths: readonly string[],
    excludedComponents: ReadonlySet<string>,
    plannedSources: ReadonlyMap<string, PlannedComponentSource> = new Map(),
    excludedPaths: readonly string[] = [],
): Promise<Set<string>> {
    if (paths.length === 0) return new Set();

    const tsConfig = await readTsConfig(context.cwd, context.fs);
    const candidates = new Set(paths);
    const importGraph: ImportGraph = { byComponent: new Map(), byImporterFile: new Map() };
    const seen = new Set([...paths, ...plannedSources.keys()]);
    const isSource = (file: string) => COMPONENT_FILE_EXTENSIONS.some(ext => ext === path.extname(file));
    const indexSource = async (importer: string): Promise<void> => {
        if (excludedPaths.some(target => isInsideDirectory(importer, target))) return;
        if (!isSource(importer) || !await context.isSafePath(importer) || !await context.fs.pathExists(importer)) return;
        const content = await context.fs.readFile(importer, 'utf-8');
        indexImports(importGraph, importer, importer, extractModuleSpecifiers(content, importer));
    };

    for (const [name, entry] of Object.entries(manifest?.components ?? {})) {
        for (const file of entry.files) {
            const importer = resolveInstalledFile(context, file);
            if (!seen.has(importer) && !excludedComponents.has(name)) await indexSource(importer);
            // 清单覆盖已安装文件的归属，扫描手写源码时跳过待移除或替换的旧内容。
            if (excludedComponents.has(name)) continue;
            seen.add(importer);
        }
    }
    for (const [name, entry] of Object.entries(manifest?.components ?? {})) {
        if (!excludedComponents.has(name)) continue;
        for (const file of entry.files) seen.add(resolveInstalledFile(context, file));
    }
    for (const [importer, { componentName, content }] of plannedSources) {
        if (isSource(importer)) indexImports(importGraph, componentName, importer, extractModuleSpecifiers(content, importer));
    }
    for (const file of await scanComponentFiles(context.cwd, context.fs)) {
        const importer = path.join(context.cwd, file);
        if (seen.has(importer)) continue;
        await indexSource(importer);
    }
    const referenced = new Set<string>();
    while (candidates.size > 0 && importGraph.byComponent.size > 0) {
        const resolved = await findReferencedPaths(context, tsConfig, importGraph, candidates, plannedSources);
        importGraph.byComponent.clear();
        importGraph.byImporterFile.clear();
        // 被保留的共享文件也可能导入其他候选文件。
        for (const file of resolved) {
            referenced.add(file);
            candidates.delete(file);
            await indexSource(file);
        }
    }
    return referenced;
}

async function scanComponentImports(context: ProjectContext, names: ReadonlySet<string>): Promise<ImportGraph> {
    const graph: ImportGraph = { byComponent: new Map(), byImporterFile: new Map() };
    for (const name of names) {
        const directory = await context.resolveComponentDir(name);
        if (!await context.fs.pathExists(directory)) continue;
        for (const file of await scanComponentFiles(directory, context.fs)) {
            if (!COMPONENT_FILE_EXTENSIONS.some(ext => ext === path.extname(file))) continue;
            const fullPath = path.join(directory, file);
            const content = await context.fs.readFile(fullPath, 'utf-8');
            indexImports(graph, name, fullPath, extractModuleSpecifiers(content, fullPath));
        }
    }
    return graph;
}

async function resolveScriptFile(baseDir: string, fileName: string, fsAdapter: FileSystemAdapter): Promise<string | null> {
    for (const ext of SCRIPT_EXTENSIONS) {
        const candidate = path.join(baseDir, fileName + ext);
        if (await fsAdapter.pathExists(candidate)) {
            return candidate;
        }
    }
    const noExtCandidate = path.join(baseDir, fileName);
    if (await fsAdapter.pathExists(noExtCandidate)) {
        return noExtCandidate;
    }
    return null;
}

async function findOrphanedFiles(
    context: ProjectContext,
    legacyComponents: ReadonlySet<string>,
    importMap: Map<string, Set<string>>
): Promise<string[]> {
    const config = context.requireConfig();
    const composablesPath = await context.resolveAliasPath(config.aliases.composables);
    const utilsAlias = config.aliases.utils;
    const utilsDir = path.dirname(utilsAlias);
    const utilsPath = await context.resolveAliasPath(utilsDir);
    const localesPath = path.join(path.dirname(composablesPath), 'locales');
    const directivesPath = path.join(path.dirname(composablesPath), 'directives');

    const sharedBasePath = config.sharedBase
        ? await context.resolveAliasPath(config.sharedBase)
        : null;
    const sharedHooksPath = sharedBasePath ? path.join(sharedBasePath, 'hooks') : null;
    const sharedLibPath = sharedBasePath ? path.join(sharedBasePath, 'lib') : null;

    const orphaned: string[] = [];

    const tryResolve = async (basePath: string | null, specifier: string, aliasDir: string): Promise<string | null> => {
        if (!basePath || !await context.fs.pathExists(basePath)) return null;
        const relativePath = stripAliasPrefix(specifier, aliasDir);
        if (relativePath === null) return null;
        return resolveScriptFile(basePath, relativePath, context.fs);
    };

    for (const [importPath, importers] of importMap) {
        const wasOnlyUsedByRemoved = [...importers].every(c => legacyComponents.has(c));
        if (!wasOnlyUsedByRemoved) continue;

        if (importPath.startsWith('.')) continue;

        const isComposable = importPath.includes('/composables/')
            || (sharedHooksPath !== null && importPath.includes('/hooks/'));
        const isLocale = importPath.includes('/locales/');
        const isDirective = importPath.includes('/directives/');
        const isUtils = importPath.includes('/lib/') && !importPath.endsWith('/utils');

        if (!isComposable && !isLocale && !isDirective && !isUtils) continue;

        let resolvedPath: string | null = null;

        if (isComposable) {
            if (sharedHooksPath && importPath.includes('/hooks/')) {
                resolvedPath = await tryResolve(sharedHooksPath, importPath, 'hooks');
            }
            if (!resolvedPath) {
                resolvedPath = await tryResolve(composablesPath, importPath, 'composables');
            }
        }

        if (!resolvedPath && isLocale) {
            resolvedPath = await tryResolve(localesPath, importPath, 'locales');
        }

        if (!resolvedPath && isDirective) {
            resolvedPath = await tryResolve(directivesPath, importPath, 'directives');
        }

        if (!resolvedPath && isUtils) {
            resolvedPath = await tryResolve(sharedLibPath, importPath, 'lib');
            if (!resolvedPath) {
                resolvedPath = await tryResolve(utilsPath, importPath, 'lib');
            }
        }

        if (resolvedPath) {
            if (!await context.isSafePath(resolvedPath)) continue;
            orphaned.push(resolvedPath);
        }
    }

    return [...new Set(orphaned)];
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
        const graph: ImportGraph = { byComponent: new Map(), byImporterFile: new Map() };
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
        const files = new Set([
            ...owners.keys(),
            ...(await scanComponentFiles(context.cwd, context.fs)).map(file => path.join(context.cwd, file)),
        ]);
        for (const file of files) {
            if (removedFiles.has(file) || !COMPONENT_FILE_EXTENSIONS.some(ext => ext === path.extname(file))
                || !await context.isSafePath(file) || !await context.fs.pathExists(file)) continue;
            const content = await context.fs.readFile(file, 'utf-8');
            const specifiers = extractModuleSpecifiers(content, file);
            const importerNames = owners.get(file) ?? [directories.find(([, dir]) => isInsideDirectory(file, dir))?.[0]
                ?? context.toRelativePosixPath(file)];
            for (const name of importerNames) indexImports(graph, name, file, specifiers);
        }
        const tsConfig = await readTsConfig(context.cwd, context.fs);
        await findReferencedPaths(context, tsConfig, graph, new Set(removedFiles.keys()), new Map(), (file, importers) => {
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
    const componentPath = await context.resolveComponentDir(componentName);

    if (!await context.fs.pathExists(componentPath)) {
        return null;
    }

    const manifest = await readManifest(context.cwd, context.fs);
    if (manifest && !Object.hasOwn(manifest.components, componentName)) return null;
    const protectedPaths = retainedPaths ?? collectRemovalPaths(context, manifest, new Set([componentName])).retainedPaths;
    return (await planComponentDirectoryRemoval(context, componentPath, protectedPaths, manifest?.components[componentName])).fileCount;
}

async function getDirectoryEntries(directory: string, fs: FileSystemAdapter): Promise<Set<string>> {
    const entries = new Set<string>();
    if (!await fs.pathExists(directory)) return entries;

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

async function getOrphansWithoutCurrentReferences(
    context: ProjectContext,
    manifest: BrutxManifest | null,
    paths: readonly string[],
    removedPaths: readonly string[],
): Promise<string[]> {
    // 组件目录中保留的项目文件仍可能引用外部辅助文件。
    const referenced = await findFilesReferencedByInstalledComponents(
        context, manifest, paths, new Set(), undefined, removedPaths,
    );
    return paths.filter(file => !referenced.has(file));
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

async function findRemovalOrphanCandidates(
    context: ProjectContext,
    ownedPaths: ReadonlySet<string>,
    retainedPaths: ReadonlySet<string>,
    removedPaths: readonly string[],
    legacyNames: ReadonlySet<string>,
): Promise<string[]> {
    const files = new Set(ownedPaths);
    if (legacyNames.size > 0) {
        const imports = await scanComponentImports(context, legacyNames);
        for (const file of await findOrphanedFiles(context, legacyNames, imports.byComponent)) files.add(file);
    }
    const candidates: string[] = [];
    for (const file of files) {
        if (retainedPaths.has(file) || removedPaths.some(target => isInsideDirectory(file, target))) continue;
        if (await context.isSafePath(file) && (await context.fs.lstat(file).catch(() => null))?.isFile()) candidates.push(file);
    }
    return candidates;
}

export async function prepareRemoveComponents(
    context: ProjectContext,
    components: string[],
    manifest: BrutxManifest | null = null,
    useCache: boolean = true
): Promise<RemovePreparation> {
    manifest ??= await readManifest(context.cwd, context.fs);
    const installed = await context.getInstalledComponentNames();
    const removable = manifest ? new Set(Object.keys(manifest.components)) : new Set(installed);
    const toRemove = [...new Set(components.filter(name => removable.has(name)))];
    const notFound = components.filter(name => !removable.has(name));
    const remaining = installed.filter(name => !toRemove.includes(name));
    const removedNames = new Set(toRemove);
    const { ownedPaths, retainedPaths } = collectRemovalPaths(context, manifest, removedNames);

    const confirmedComponents = await Promise.all(toRemove.map(async (name) => {
        const directory = await context.resolveComponentDir(name);
        const entries = await getDirectoryEntries(directory, context.fs).catch(() => null);
        const identity = getInstalledComponentIdentity(manifest?.components[name]);
        return [name, { identity, directory, entries }] as const;
    }));
    const confirmedPlans = await Promise.all(confirmedComponents.map(([name, { directory }]) =>
        planComponentDirectoryRemoval(context, directory, retainedPaths, manifest?.components[name]).catch(() => null),
    ));
    const removedPaths = confirmedPlans.flatMap(plan => plan?.targets.map(target => target.path) ?? []);
    const legacyNames = new Set(manifest ? [] : toRemove);

    const candidates = await findRemovalOrphanCandidates(context, ownedPaths, retainedPaths, removedPaths, legacyNames);
    const confirmedOrphans = await getOrphansWithoutCurrentReferences(context, manifest, candidates, removedPaths);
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
                if (isInsideDirectory(file, target.path)) recordRemoval(file, name);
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
        const removedNames = new Set(componentsToRemove.filter(name =>
            options.confirmation || !manifest || Object.hasOwn(manifest.components, name),
        ));
        const { ownedPaths, retainedPaths } = collectRemovalPaths(context, manifest, removedNames);
        for (const file of options.confirmation?.retainedPaths ?? []) retainedPaths.add(file);
        const componentPlans = await Promise.all([...removedNames].map(async name => {
            const directory = await context.resolveComponentDir(name);
            const entry = manifest?.components[name];
            if (options.confirmation) {
                const confirmed = options.confirmation.components.get(name);
                const confirmedEntries = confirmed?.entries;
                const identity = getInstalledComponentIdentity(entry);
                if ((manifest && !Object.hasOwn(manifest.components, name))
                    || !confirmed || !confirmedEntries || !isDeepStrictEqual(confirmed.identity, identity)
                    || confirmed.directory !== directory
                    || [...await getDirectoryEntries(directory, context.fs)].some(entry => !confirmedEntries.has(entry))) {
                    throw new CliError(`Component "${name}" changed while removal was pending. Run remove again.`, { code: 'ACTION_CONFLICT' });
                }
            }
            const plan = await planComponentDirectoryRemoval(context, directory, retainedPaths, entry);
            return { name, plan };
        }));
        const removedPaths = componentPlans.flatMap(({ plan }) => plan.targets.map(target => target.path));
        const requestedOrphans = new Set(orphanedFiles.map(file => path.resolve(file)));
        const legacyNames = manifest ? new Set<string>() : removedNames;
        const orphanCandidates = options.removeOrphaned && requestedOrphans.size > 0
            ? await findRemovalOrphanCandidates(context, ownedPaths, retainedPaths, removedPaths, legacyNames)
            : [];
        const candidates = orphanCandidates.filter(file => requestedOrphans.has(file)
            && (!options.confirmation || options.confirmation.orphanedFiles.has(file)));
        const removableOrphans = await getOrphansWithoutCurrentReferences(context, manifest, candidates, removedPaths);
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
        const rollbackFailures = await transaction.rollback();
        return Promise.reject(Object.assign(error instanceof Error ? error : new Error(String(error)), {
            rollbackFailures,
        }));
    }
}

async function planComponentDirectoryRemoval(
    context: ProjectContext,
    directory: string,
    retainedPaths: ReadonlySet<string>,
    entry: InstalledComponentManifest | undefined,
): Promise<ComponentRemovalPlan> {
    const { fs } = context;
    const ownedFiles = entry && collectComponentFilePaths(context, entry);
    const ownedDirectories = new Set<string>();
    for (const file of ownedFiles ?? []) {
        for (let dir = path.dirname(file); isInsideDirectory(dir, directory); dir = path.dirname(dir)) {
            ownedDirectories.add(dir);
            if (dir === directory) break;
        }
    }

    async function collect(dir: string): Promise<ComponentRemovalPlan> {
        const targets: ComponentRemovalPlan['targets'] = [];
        let fileCount = 0;
        if (retainedPaths.has(dir) || (ownedFiles && !ownedDirectories.has(dir))) return { targets, fileCount };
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
            } else if (!ownedFiles || ownedFiles.has(target)) {
                targets.push({ path: target, recursive: false });
                if (item.isFile()) fileCount++;
            } else {
                wholeDirectory = false;
            }
        }
        if (wholeDirectory && (!ownedFiles || targets.length > 0)) {
            return { targets: [{ path: dir, recursive: true }], fileCount };
        }
        return { targets, fileCount };
    }

    if (!await fs.pathExists(directory) || (ownedFiles && !(await fs.lstat(directory)).isDirectory())) {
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

