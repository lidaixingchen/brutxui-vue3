import path from 'path';
import { SfcAstEngine } from 'brutx-shared-vue/ast';
import { getInstalledRegistryRequest, parseComponentSpecifier } from '../registry-client.js';
import { diffLines } from 'diff';
import type {
    DiffComponentStatus,
    DiffIntegrityStatus,
    DiffResult,
    FileDiff,
    InstalledComponentManifest,
    RegistryItem,
    RegistryItemSnapshot,
} from '../types.js';
import { hasDependencyDeclarationChanges, resolveRegistrySources } from '../registry-source.js';
import { REGISTRY_PATH_PREFIXES } from '../constants.js';
import { readManifest } from '../manifest.js';
import { ProjectContext } from '../project-context.js';
import { collectComponentFilePaths, createRegistryDeliveryProjection, projectRegistryFile, projectRegistryFiles, resolveInstalledFile } from '../component-files.js';
import { isRegistryRelativeReference, registryImportProjectionKey } from '../project-imports.js';

function normalizeLineEndings(content: string): string {
    return content.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
}

function discoveredComponentFilePath(registryPath: string, componentName: string): string {
    const normalizedRegistry = registryPath.replace(/\\/g, '/');
    const prefix = `${REGISTRY_PATH_PREFIXES.components}ui/${componentName}`;
    if (normalizedRegistry.startsWith(`${prefix}/`)) return normalizedRegistry.slice(prefix.length + 1);
    if (normalizedRegistry.startsWith(`${prefix}.`)) return normalizedRegistry.slice(prefix.lastIndexOf('/') + 1);
    return normalizedRegistry;
}

function generateUnifiedDiff(
    filePath: string,
    oldContent: string,
    newContent: string
): string {
    const normalizedOld = normalizeLineEndings(oldContent);
    const normalizedNew = normalizeLineEndings(newContent);

    const changes = diffLines(normalizedOld, normalizedNew);
    const diffLines_: string[] = [];
    diffLines_.push(`--- registry/${filePath}`);
    diffLines_.push(`+++ local/${filePath}`);

    for (const part of changes) {
        const lines = part.value.split('\n').filter((line, i, arr) => !(i === arr.length - 1 && line === ''));
        for (const line of lines) {
            if (part.added) {
                diffLines_.push(`+${line}`);
            } else if (part.removed) {
                diffLines_.push(`-${line}`);
            } else {
                diffLines_.push(` ${line}`);
            }
        }
    }

    return diffLines_.join('\n');
}

export async function getInstalledComponents(
    context: ProjectContext
): Promise<string[]> {
    return context.getInstalledComponentNames();
}

async function getLocalComponentFiles(
    context: ProjectContext,
    componentPath: string | undefined,
    recordedPaths?: ReadonlySet<string>,
): Promise<Map<string, string>> {
    const files = new Map<string, string>();

    const isFile = (file: string) => context.fs.stat(file).then(stat => stat.isFile()).catch(() => false);
    if (recordedPaths) {
        for (const absolutePath of recordedPaths) {
            if (await context.isSafePath(absolutePath) && await isFile(absolutePath)) {
                files.set(absolutePath, context.toRelativePosixPath(absolutePath));
            }
        }
        return files;
    }

    async function walkDir(dir: string, relativeBase: string): Promise<void> {
        const entries = await context.fs.readdir(dir, { withFileTypes: true });
        for (const entry of entries) {
            const fullPath = path.join(dir, entry.name);
            const relativePath = path.join(relativeBase, entry.name);

            if (entry.isDirectory()) {
                await walkDir(fullPath, relativePath);
            } else if (await context.isSafePath(fullPath) && await isFile(fullPath)) {
                files.set(fullPath, relativePath.split(path.sep).join('/'));
            }
        }
    }

    if (componentPath && (await context.fs.stat(componentPath).catch(() => null))?.isDirectory()) {
        await walkDir(componentPath, '');
    }
    return files;
}

function getIntegrityMetadata(
    snapshot: RegistryItemSnapshot | undefined,
    manifestEntry?: InstalledComponentManifest
): Pick<DiffResult, 'installedIntegrity' | 'latestIntegrity' | 'integrityStatus' | 'registrySource' | 'installedAt'> {
    const installedIntegrity = manifestEntry?.integrity;
    const registryItem = snapshot?.item;
    const latestIntegrity = typeof registryItem?.integrity === 'string'
        ? registryItem.integrity
        : undefined;

    let integrityStatus: DiffIntegrityStatus = 'unknown';
    if (installedIntegrity && latestIntegrity) {
        integrityStatus = manifestEntry?.pendingFiles?.length || installedIntegrity !== latestIntegrity ? 'outdated' : 'current';
    }

    return {
        installedIntegrity,
        latestIntegrity,
        integrityStatus,
        registrySource: snapshot?.source,
        installedAt: manifestEntry?.installedAt,
    };
}

export async function diffComponent(
    context: ProjectContext,
    componentSpecifier: string,
    registryOverride?: string,
    manifestEntry?: InstalledComponentManifest,
    shouldCache = true,
    onRegistryItem?: (snapshot: RegistryItemSnapshot) => void,
): Promise<DiffResult> {
    const { name: componentName } = parseComponentSpecifier(componentSpecifier);
    const config = context.requireConfig();
    const manifest = manifestEntry ? null : await readManifest(context.cwd, context.fs);
    const entry = manifest && Object.hasOwn(manifest.components, componentName)
        ? manifest.components[componentName]
        : manifestEntry;
    let registryItem: RegistryItem | null;
    let registryError: Error | null = null;

    const request = getInstalledRegistryRequest(componentSpecifier, entry, registryOverride);
    const source = request.sourceOverride;
    const client = source !== undefined
        ? context.getRegistryClient({ sources: resolveRegistrySources(config, source) })
        : context.getRegistryClient();
    let snapshot: RegistryItemSnapshot | undefined;
    try {
        snapshot = await client.fetchItemWithMeta(request.specifier, { useCache: shouldCache });
        registryItem = snapshot.item;
    } catch (error) {
        registryItem = null;
        registryError = error instanceof Error ? error : new Error(String(error));
    }

    if (snapshot) onRegistryItem?.(snapshot);

    const recordedPaths = entry && collectComponentFilePaths(context, entry);
    const componentPath = entry ? undefined : await context.resolveComponentDir(componentName);
    const localFiles = await getLocalComponentFiles(context, componentPath, recordedPaths);
    let discoveryPath = componentPath;
    if (componentPath && localFiles.size === 0) {
        const directPath = path.resolve(await context.resolveComponentsDir(), componentName);
        if (directPath !== componentPath) {
            discoveryPath = directPath;
            for (const [file, relativePath] of await getLocalComponentFiles(context, directPath)) {
                localFiles.set(file, relativePath);
            }
        }
    }

    if (!registryItem) {
        let status: DiffComponentStatus;
        if (registryError) {
            status = 'registry-unreachable';
        } else if (entry || localFiles.size > 0) {
            status = 'local-only';
        } else {
            status = 'not-installed';
        }
        return {
            component: componentName,
            status,
            files: [],
            registryError: registryError?.message,
            ...getIntegrityMetadata(snapshot, entry),
        };
    }

    const fileDiffs: FileDiff[] = [];

    const installedProjections = new Map<string, Array<{
        absolutePath: string;
        imports: Readonly<Record<string, string>> | undefined;
    }>>();
    for (const [file, projection] of Object.entries(entry?.baselineProjections ?? {})) {
        const absolutePath = resolveInstalledFile(context, file);
        if (!recordedPaths?.has(absolutePath)) continue;
        const registryPath = projection.registryPath.replace(/\\/g, '/');
        const placements = installedProjections.get(registryPath) ?? [];
        placements.push({ absolutePath, imports: projection.imports });
        installedProjections.set(registryPath, placements);
    }
    const matchedPaths = new Set<string>();
    const historicalTargets = new Map<string, Set<string>>();
    for (const [registryPath, placements] of installedProjections) {
        const paths = placements.map(placement => placement.absolutePath).filter(absolutePath => localFiles.has(absolutePath));
        if (paths.length > 0) historicalTargets.set(registryPath, new Set(paths));
    }
    let deliveryProjection = createRegistryDeliveryProjection(context, [registryItem])(registryItem);
    const needsDependencyFiles = snapshot && registryItem.registryDependencies?.length && registryItem.files.some(file =>
        SfcAstEngine.analyzeModules(file.content, file.path).references.some(reference =>
            isRegistryRelativeReference(reference) && !deliveryProjection.resolveRelativeImport(file.path, reference)));
    if (snapshot && needsDependencyFiles) {
        let deliveryItems: readonly RegistryItem[] = [registryItem];
        const deliveryManifest = manifest ?? await readManifest(context.cwd, context.fs).catch(() => null);
        const installedSelections = new Map(Object.entries(deliveryManifest?.components ?? {}));
        try {
            const resolved = await client.resolve([request.specifier], {
                rootSnapshots: new Map([[componentName, snapshot]]),
                sourceOverride: request.sourceOverride,
                useCache: shouldCache,
                installedSelections,
            });
            deliveryItems = resolved.items;
            deliveryProjection = createRegistryDeliveryProjection(context, deliveryItems)(registryItem);
        } catch {
            // 已记录的投影仍可用于比较当前条目。
        }
        for (const dependency of deliveryItems) {
            if (dependency.name === componentName) continue;
            const installedDependency = installedSelections.get(dependency.name);
            if (!installedDependency) continue;
            const dependencyPaths = collectComponentFilePaths(context, installedDependency);
            for (const [file, { registryPath }] of Object.entries(installedDependency.baselineProjections ?? {})) {
                const absolutePath = resolveInstalledFile(context, file);
                if (!dependencyPaths.has(absolutePath) || !await context.isSafePath(absolutePath)) continue;
                const normalized = registryPath.replace(/\\/g, '/');
                const paths = historicalTargets.get(normalized) ?? new Set<string>();
                paths.add(absolutePath);
                historicalTargets.set(normalized, paths);
            }
        }
    }
    const installedRelativeTargets = new Map([...historicalTargets].flatMap(([registryPath, paths]) =>
        paths.size === 1 ? [[registryPath, [...paths][0]] as const] : []));
    const reproject = { ...deliveryProjection, installedRelativeTargets };
    const projectedFiles = await projectRegistryFiles(context, registryItem.files, reproject);
    for (const [index, projected] of projectedFiles.entries()) {
        const { registryPath, absolutePath } = projected;
        const placements = installedProjections.get(registryPath.replace(/\\/g, '/')) ?? [];
        const installed = placements.find(placement => placement.absolutePath === absolutePath)
            ?? (placements.length === 1 ? placements[0] : undefined);
        const targetPath = installed?.absolutePath ?? absolutePath;
        const addedPath = entry ? context.toRelativePosixPath(targetPath) : registryPath;
        let localPath: string | undefined;
        if (entry) {
            if (localFiles.has(targetPath)) localPath = targetPath;
        } else if ((await context.fs.stat(targetPath).catch(() => null))?.isFile()) {
            localPath = targetPath;
        } else if (discoveryPath) {
            const discoveredPath = path.resolve(discoveryPath, discoveredComponentFilePath(registryPath, componentName));
            if (localFiles.has(discoveredPath)) localPath = discoveredPath;
        }
        if (!localPath) {
            fileDiffs.push({ path: addedPath, status: 'added' });
            continue;
        }
        const registryFile = registryItem.files[index];
        const { content, imports } = localPath === absolutePath
            ? projected
            : await projectRegistryFile(context, registryFile, localPath, reproject);
        const recordedImports = installed?.imports;
        const upstreamContent = recordedImports
            ? SfcAstEngine.transformImports(registryFile.content, reference => {
                const key = registryImportProjectionKey(reference);
                if (Object.hasOwn(recordedImports, key)) return recordedImports[key];
                if (Object.hasOwn(imports, key)) return imports[key];
                return reference.specifier;
            }, registryPath)
            : content;
        matchedPaths.add(localPath);

        let localContent: string;
        try {
            localContent = await context.fs.readFile(localPath, 'utf-8');
        } catch (error) {
            if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') {
                fileDiffs.push({
                    path: addedPath,
                    status: 'added',
                });
                continue;
            }
            throw error;
        }
        if (normalizeLineEndings(localContent) === normalizeLineEndings(upstreamContent)) {
            fileDiffs.push({
                path: registryPath,
                status: 'unchanged',
            });
        } else {
            fileDiffs.push({
                path: registryPath,
                status: 'modified',
                patch: generateUnifiedDiff(
                    registryPath,
                    upstreamContent,
                    localContent
                ),
            });
        }
    }

    for (const [absolutePath, relativePath] of localFiles) {
        if (!matchedPaths.has(absolutePath)) {
            fileDiffs.push({
                path: relativePath,
                status: 'removed',
            });
        }
    }

    const dependencyDeclarationsChanged = entry
        ? hasDependencyDeclarationChanges(entry, registryItem)
        : undefined;
    const hasFileChanges = fileDiffs.some((f) => f.status !== 'unchanged');

    return {
        component: componentName,
        status: hasFileChanges || dependencyDeclarationsChanged ? 'modified' : 'up-to-date',
        files: fileDiffs,
        ...(dependencyDeclarationsChanged === undefined ? {} : { dependencyDeclarationsChanged }),
        ...getIntegrityMetadata(snapshot, entry),
    };
}

export async function diffComponents(
    context: ProjectContext,
    componentNames: string[],
    getRegistrySource: (componentName: string) => string | undefined,
    getManifestEntry: (componentName: string) => InstalledComponentManifest | undefined,
    useCache: boolean = true
): Promise<DiffResult[]> {
    return Promise.all(
        componentNames.map(component => diffComponent(
            context,
            component,
            getRegistrySource(component),
            getManifestEntry(component),
            useCache
        ))
    );
}

export const diffAllComponents = diffComponents;
