import path from 'path';
import { isStyleReference, SfcAstEngine } from 'brutx-shared-vue/ast';
import type { FileSystemAdapter } from '../fs/index.js';
import type { ProjectContext } from '../project-context.js';
import type { BaselineRegistrySelection, BrutxManifest, InstalledComponentManifest, RegistryItem } from '../types.js';
import {
    getBaselineRelativePath,
    getInstalledComponentIdentity,
    readManifest,
    type BaselineRecovery,
} from '../manifest.js';
import { projectRegistryFiles, resolveInstalledFile } from '../component-files.js';
import { REGISTRY_PATH_PREFIXES } from '../constants.js';
import { registryImportAlias, registryImportProjectionKey } from '../project-imports.js';
import { logger } from '../logger.js';

export interface ComponentBaselineResult {
    componentName: string;
    version?: string;
    registrySource?: string;
    status: 'ready' | 'fallback-diff';
    files: Map<string, string>;
    projectPaths?: ReadonlySet<string>;
    recovery?: BaselineRecovery;
    rawItem?: RegistryItem;
    message?: string;
    fileErrors?: ReadonlyMap<string, string>;
}

export type RegistryItemFetcher = (
    name: string,
    source?: string,
    useCache?: boolean,
    fsAdapter?: FileSystemAdapter
) => Promise<RegistryItem>;

export interface BaselineProviderOptions {
    fs?: FileSystemAdapter;
    itemFetcher?: RegistryItemFetcher;
}

function findInstalledRegistryFile(
    relativePath: string,
    projectPaths: ReadonlySet<string>,
    projected: Awaited<ReturnType<typeof projectRegistryFiles>>,
    matchLegacyPath: boolean,
) {
    const exact = projected.filter(file => file.relativePath === relativePath);
    if (exact.length || !matchLegacyPath) return exact.length === 1 ? exact[0] : undefined;

    const legacy = projected.filter(file => {
        if (projectPaths.has(file.relativePath)) return false;
        const registryPath = path.posix.normalize(file.registryPath.replace(/\\/g, '/'));
        if (relativePath === registryPath) return true;
        if (!registryPath.includes('/') || projectPaths.has(registryPath)) return false;
        const suffix = registryPath.slice(registryPath.indexOf('/') + 1);
        const matches = (installedPath: string) => installedPath.endsWith(`/${registryPath}`)
            || (suffix.includes('/') && installedPath.endsWith(`/${suffix}`));
        return matches(relativePath) && [...projectPaths].filter(matches).length === 1;
    });
    return legacy.length === 1 ? legacy[0] : undefined;
}

function installedComponentsRoot(registryPath: string, installedPath: string): string | undefined {
    const canonical = registryPath.replace(/\\/g, '/');
    if (!canonical.startsWith(REGISTRY_PATH_PREFIXES.components)) return;
    const suffix = `/${canonical.slice(REGISTRY_PATH_PREFIXES.components.length)}`;
    if (installedPath.endsWith(suffix)) return installedPath.slice(0, -suffix.length);
}

async function restoreInstalledImports(
    context: ProjectContext,
    relativePath: string,
    file: Awaited<ReturnType<typeof projectRegistryFiles>>[number],
    rawContent: string,
    componentsRoots: ReadonlySet<string>,
): Promise<string> {
    if (!rawContent.includes('@/')) return rawContent;
    let importsComponents = false;
    SfcAstEngine.transformImports(rawContent, ({ kind, specifier }) => {
        if (isStyleReference(kind)) return specifier;
        const alias = registryImportAlias(specifier);
        if (alias && alias !== 'components') {
            throw new Error(`Could not determine the installed alias for "${specifier}" in ${relativePath}.`);
        }
        if (alias === 'components') importsComponents = true;
        return specifier;
    }, file.registryPath);
    if (!importsComponents) return rawContent;

    const config = context.requireConfig();
    const currentAlias = config.aliases.components;
    const currentRoot = context.toRelativePosixPath(await context.resolveAliasPath(currentAlias));
    const installedRoot = installedComponentsRoot(file.registryPath, relativePath)
        ?? (componentsRoots.size === 1 ? [...componentsRoots][0] : undefined);
    if (installedRoot === currentRoot) {
        return SfcAstEngine.transformImports(rawContent, reference => isStyleReference(reference.kind)
            ? reference.specifier
            : file.imports[registryImportProjectionKey(reference)] ?? reference.specifier, file.registryPath);
    }
    if (installedRoot !== undefined) {
        const relative = path.posix.relative(currentRoot, installedRoot);
        const components = path.posix.normalize(`${currentAlias}/${relative}`);
        const namespace = currentAlias.split('/')[0];
        if ((components === namespace || components.startsWith(`${namespace}/`))
            && context.toRelativePosixPath(await context.resolveAliasPath(components)) === installedRoot) {
            return SfcAstEngine.transformImports(rawContent, ({ kind, specifier }) => !isStyleReference(kind) && registryImportAlias(specifier) === 'components'
                ? `${components}${specifier.slice('@/components'.length)}` : specifier, file.registryPath);
        }
    }
    throw new Error(`Could not determine the installed components alias for ${relativePath}.`);
}

function replayInstalledImports(
    relativePath: string,
    file: RegistryItem['files'][number],
    imports: Readonly<Record<string, string>> | undefined,
): string {
    return SfcAstEngine.transformImports(file.content, reference => {
        const { specifier } = reference;
        if (!registryImportAlias(specifier)) return specifier;
        const key = registryImportProjectionKey(reference);
        if (imports && Object.hasOwn(imports, key)) return imports[key];
        if (isStyleReference(reference.kind)) return specifier;
        if (imports && Object.hasOwn(imports, specifier)) return imports[specifier];
        throw new Error(`No installed import recorded for "${specifier}" in ${relativePath}.`);
    }, file.path);
}

export class BaselineProvider {
    private readonly fsAdapter?: FileSystemAdapter;
    private readonly itemFetcher?: RegistryItemFetcher;

    constructor(options: BaselineProviderOptions = {}) {
        this.fsAdapter = options.fs;
        this.itemFetcher = options.itemFetcher;
    }

    localBaselines(
        context: ProjectContext,
        entry: InstalledComponentManifest,
        projectPaths: ReadonlySet<string> = new Set(entry.files.map(file =>
            context.toRelativePosixPath(resolveInstalledFile(context, file)),
        )),
    ) {
        const fs = this.fsAdapter ?? context.fs;
        const recordedPaths = new Map(Object.entries(entry.baselines ?? {}).map(([filePath, baselinePath]) =>
            [context.toRelativePosixPath(resolveInstalledFile(context, filePath)), baselinePath] as const,
        ));
        const basenameCounts = new Map<string, number>();
        for (const relativePath of projectPaths) {
            const basename = path.posix.basename(relativePath);
            basenameCounts.set(basename, (basenameCounts.get(basename) ?? 0) + 1);
        }
        const hasUniqueBasename = (basename: string) => basenameCounts.get(basename) === 1;

        return {
            projectPaths,
            hasUniqueBasename,
            read: async (relativePath: string): Promise<string | undefined> => {
                const basename = path.posix.basename(relativePath);
                const uniqueBasename = hasUniqueBasename(basename);
                const canonicalPath = getBaselineRelativePath(entry.name, relativePath);
                const legacyPath = getBaselineRelativePath(entry.name, basename);
                const candidates = new Set([
                    relativePath !== basename || uniqueBasename ? recordedPaths.get(relativePath) : undefined,
                    canonicalPath !== legacyPath || uniqueBasename ? canonicalPath : undefined,
                    uniqueBasename ? recordedPaths.get(basename) : undefined,
                    uniqueBasename ? legacyPath : undefined,
                ]);
                for (const candidate of candidates) {
                    if (!candidate) continue;
                    const absolutePath = resolveInstalledFile(context, candidate);
                    if (await fs.pathExists(absolutePath)) return fs.readFile(absolutePath, 'utf-8');
                }
            },
        };
    }

    async getComponentBaseline(
        context: ProjectContext,
        componentName: string,
        options: {
            useCache?: boolean;
            registrySource?: string;
            installedManifest?: BrutxManifest | null;
            repairPaths?: ReadonlySet<string>;
            offline?: boolean;
        } = {}
    ): Promise<ComponentBaselineResult> {
        const fsAdapter = this.fsAdapter ?? context.fs;
        const useCache = options.useCache !== false;
        const manifest = options.installedManifest === undefined
            ? await readManifest(context.cwd, fsAdapter).catch(() => null)
            : options.installedManifest;
        const entry = manifest?.components[componentName];
        const files = new Map<string, string>();

        if (!entry) return { componentName, files, status: 'fallback-diff' };

        const registrySource = entry.registrySource;
        const { projectPaths, hasUniqueBasename, read } = this.localBaselines(context, entry);
        const result = { componentName, version: entry.version, registrySource, files, projectPaths };

        const missingPaths = new Set<string>();
        const fileErrors = new Map<string, string>();
        const remember = (relativePath: string, content: string) => {
            files.set(relativePath, content);
            const basename = path.posix.basename(relativePath);
            if (hasUniqueBasename(basename)) files.set(basename, content);
        };
        for (const relativePath of projectPaths) {
            if (options.repairPaths && !options.repairPaths.has(relativePath)) continue;
            try {
                const content = await read(relativePath);
                if (content === undefined) missingPaths.add(relativePath);
                else remember(relativePath, content);
            } catch (error) {
                if (!options.repairPaths) throw error;
                fileErrors.set(relativePath, error instanceof Error ? error.message : String(error));
                missingPaths.add(relativePath);
            }
        }

        if (missingPaths.size === 0) return { ...result, status: 'ready' };

        logger.warn(`Baseline for "${componentName}" missing in .brutx/baselines/, falling back to registry fetch...`);
        const recoveryGroups = new Map<string, { selection: BaselineRegistrySelection; paths: Set<string> }>();
        const baselineSources = new Map(Object.entries(entry.baselineSources ?? {}).map(([filePath, source]) =>
            [context.toRelativePosixPath(resolveInstalledFile(context, filePath)), source] as const,
        ));
        const baselineProjections = new Map(Object.entries(entry.baselineProjections ?? {}).map(([filePath, projection]) =>
            [context.toRelativePosixPath(resolveInstalledFile(context, filePath)), projection] as const,
        ));
        for (const relativePath of missingPaths) {
            const selection = baselineSources.get(relativePath) ?? entry;
            const key = JSON.stringify([selection.registrySource, selection.registryBaseSource, selection.version, selection.integrity]);
            const group = recoveryGroups.get(key) ?? { selection, paths: new Set<string>() };
            group.paths.add(relativePath);
            recoveryGroups.set(key, group);
        }

        let message: string | undefined;
        let rawItem: RegistryItem | undefined;
        const recovered: Array<{ relativePath: string; content: string }> = [];
        const client = options.offline === undefined ? context.registry : context.getRegistryClient({ offline: options.offline });
        for (const { selection, paths } of recoveryGroups.values()) {
            const fetchTargets = [componentName];
            if (!selection.registryBaseSource && selection.version && selection.version !== 'latest') {
                fetchTargets.push(`${componentName}@${selection.version}`);
            }
            for (const fetchTarget of fetchTargets) {
                try {
                    const item = this.itemFetcher
                        ? await this.itemFetcher(fetchTarget, selection.registrySource, useCache, fsAdapter)
                        : await client.fetchItem(fetchTarget, { sourceOverride: selection.registrySource, useCache });
                    if (selection.integrity !== item.integrity) {
                        message = `Component "${componentName}@${selection.version}" integrity mismatch. Expected ${selection.integrity}, got ${item.integrity}.`;
                        continue;
                    }

                    const needsLegacyProjection = [...paths].some(relativePath => !baselineProjections.has(relativePath));
                    const projected = needsLegacyProjection ? await projectRegistryFiles(context, item.files) : [];
                    const componentsRoots = new Set<string>();
                    if (options.repairPaths) {
                        for (const installedPath of projectPaths) {
                            const match = findInstalledRegistryFile(installedPath, projectPaths, projected, true);
                            const root = match && installedComponentsRoot(match.registryPath, installedPath);
                            if (root !== undefined) componentsRoots.add(root);
                        }
                    }
                    const rawFiles = new Map(item.files.map(file => [file.path, file]));
                    for (const relativePath of paths) {
                        const recorded = baselineProjections.get(relativePath);
                        try {
                            let content: string;
                            if (recorded) {
                                const rawFile = rawFiles.get(recorded.registryPath);
                                if (!rawFile) continue;
                                content = replayInstalledImports(relativePath, rawFile, recorded.imports);
                            } else {
                                const file = findInstalledRegistryFile(relativePath, projectPaths, projected, Boolean(options.repairPaths));
                                if (!file) continue;
                                content = options.repairPaths
                                    ? await restoreInstalledImports(context, relativePath, file, rawFiles.get(file.registryPath)!.content, componentsRoots)
                                    : file.content;
                            }
                            remember(relativePath, content);
                            missingPaths.delete(relativePath);
                            fileErrors.delete(relativePath);
                            recovered.push({ relativePath, content });
                        } catch (error) {
                            fileErrors.set(relativePath, error instanceof Error ? error.message : String(error));
                        }
                    }
                    rawItem ??= item;
                    break;
                } catch {
                    // 历史源或版本不可用时继续尝试同一来源下的其他版本地址。
                }
            }
        }

        return {
            ...result,
            status: missingPaths.size === 0 ? 'ready' : 'fallback-diff',
            ...(missingPaths.size > 0 && message ? { message } : {}),
            ...(fileErrors.size ? { fileErrors } : {}),
            ...(recovered.length > 0 ? { recovery: {
                componentName,
                installedAt: entry.installedAt,
                identity: getInstalledComponentIdentity(entry)!,
                files: recovered,
            } } : {}),
            ...(rawItem ? { rawItem } : {}),
        };
    }
}
