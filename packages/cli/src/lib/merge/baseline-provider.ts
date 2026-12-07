import { isCssStylesheet, isStyleReference, SfcAstEngine } from 'brutx-shared-vue/ast';
import type { FileSystemAdapter } from '../fs/index.js';
import type { ProjectContext } from '../project-context.js';
import type { BaselineRegistrySelection, BrutxManifest, InstalledComponentManifest, RegistryItem } from '../types.js';
import {
    getBaselineRelativePath,
    getInstalledComponentIdentity,
    readManifest,
    type BaselineRecovery,
} from '../manifest.js';
import { resolveInstalledFile } from '../component-files.js';
import { registryImportAlias, registryImportProjectionKey } from '../project-imports.js';
import { logger } from '../logger.js';

const MODULE_SOURCE_PATTERN = /\.(?:vue|[cm]?[jt]s|[jt]sx)$/iu;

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

function replayInstalledImports(
    relativePath: string,
    file: RegistryItem['files'][number],
    imports: Readonly<Record<string, string>> | undefined,
): string {
    if (!MODULE_SOURCE_PATTERN.test(file.path) && !isCssStylesheet(file.path) && Object.keys(imports ?? {}).length === 0) {
        return file.content;
    }
    const transformed = SfcAstEngine.transform(file.content, reference => {
        const { specifier } = reference;
        const key = registryImportProjectionKey(reference);
        if (imports && Object.hasOwn(imports, key)) return imports[key];
        if (!registryImportAlias(specifier) || isStyleReference(reference.kind)) return specifier;
        throw new Error(`No installed import recorded for "${specifier}" in ${relativePath}.`);
    }, file.path);
    const errors = transformed.diagnostics.filter(diagnostic => diagnostic.severity === 'error');
    if (errors.length > 0) {
        const details = errors.map(({ code, message }) => `${code}: ${message}`).join('\n');
        throw new Error(`Unable to replay installed imports for "${file.path}":\n${details}`);
    }
    return transformed.code;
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
        return {
            projectPaths,
            read: async (relativePath: string): Promise<string | undefined> => {
                const recorded = recordedPaths.get(relativePath);
                const canonical = getBaselineRelativePath(entry.name, relativePath);
                for (const candidate of new Set([recorded, canonical])) {
                    if (!candidate) continue;
                    const absolutePath = resolveInstalledFile(context, candidate);
                    await context.assertSafePath(absolutePath);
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
        const { projectPaths, read } = this.localBaselines(context, entry);
        const result = { componentName, version: entry.version, registrySource, files, projectPaths };

        const missingPaths = new Set<string>();
        const fileErrors = new Map<string, string>();
        for (const relativePath of projectPaths) {
            if (options.repairPaths && !options.repairPaths.has(relativePath)) continue;
            try {
                const content = await read(relativePath);
                if (content === undefined) missingPaths.add(relativePath);
                else files.set(relativePath, content);
            } catch (error) {
                if (!options.repairPaths) throw error;
                fileErrors.set(relativePath, error instanceof Error ? error.message : String(error));
                missingPaths.add(relativePath);
            }
        }

        if (missingPaths.size === 0) return { ...result, status: 'ready' };

        const recoveryGroups = new Map<string, { selection: BaselineRegistrySelection; paths: Set<string> }>();
        const baselineSources = new Map(Object.entries(entry.baselineSources ?? {}).map(([filePath, source]) =>
            [context.toRelativePosixPath(resolveInstalledFile(context, filePath)), source] as const,
        ));
        const baselineProjections = new Map(Object.entries(entry.baselineProjections ?? {}).map(([filePath, projection]) =>
            [context.toRelativePosixPath(resolveInstalledFile(context, filePath)), projection] as const,
        ));
        for (const relativePath of missingPaths) {
            if (!baselineProjections.has(relativePath)) {
                fileErrors.set(relativePath, `No installed registry projection recorded for ${relativePath}.`);
                continue;
            }
            const selection = baselineSources.get(relativePath) ?? entry;
            const key = JSON.stringify([selection.registrySource, selection.registryBaseSource, selection.version, selection.integrity]);
            const group = recoveryGroups.get(key) ?? { selection, paths: new Set<string>() };
            group.paths.add(relativePath);
            recoveryGroups.set(key, group);
        }

        if (recoveryGroups.size) {
            logger.warn(`Baseline for "${componentName}" missing in .brutx/baselines/, falling back to registry fetch...`);
        }
        let message: string | undefined;
        let rawItem: RegistryItem | undefined;
        const recovered: Array<{ relativePath: string; content: string }> = [];
        const client = options.offline === undefined ? context.registry : context.getRegistryClient({ offline: options.offline });
        for (const { selection, paths } of recoveryGroups.values()) {
            let item: RegistryItem;
            try {
                item = this.itemFetcher
                    ? await this.itemFetcher(componentName, selection.registrySource, useCache, fsAdapter)
                    : await client.fetchItem(componentName, { sourceOverride: selection.registrySource, useCache });
            } catch (error) {
                message = error instanceof Error ? error.message : String(error);
                continue;
            }
            if (selection.integrity !== item.integrity) {
                message = `Component "${componentName}" integrity mismatch at ${selection.registrySource}. Expected ${selection.integrity}, got ${item.integrity}.`;
                continue;
            }

            const rawFiles = new Map(item.files.map(file => [file.path, file]));
            for (const relativePath of paths) {
                const { registryPath, imports } = baselineProjections.get(relativePath)!;
                const rawFile = rawFiles.get(registryPath);
                if (!rawFile) {
                    fileErrors.set(relativePath, `The installed registry path "${registryPath}" is unavailable.`);
                    continue;
                }
                try {
                    const content = replayInstalledImports(relativePath, rawFile, imports);
                    files.set(relativePath, content);
                    missingPaths.delete(relativePath);
                    fileErrors.delete(relativePath);
                    recovered.push({ relativePath, content });
                } catch (error) {
                    fileErrors.set(relativePath, error instanceof Error ? error.message : String(error));
                }
            }
            rawItem ??= item;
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
