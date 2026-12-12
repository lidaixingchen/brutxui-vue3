import path from 'path';
import { isStyleReference, requiresRuntimeModule, SfcAstEngine, transformImportsInternal, type ModuleReference } from 'brutx-shared-vue/ast';
import { decodeStyleAssetPath, encodeStyleAssetPath, getModuleFileExtension, getModuleSpecifierPath } from 'brutx-shared-vue/module-resolver';
import { REGISTRY_IMPORT_ROOT, REGISTRY_UTILS_MODULE } from './constants.js';
import { createRegistryImportAliasProjection, createRegistryRelativeImportResolver, isRegistryUtilsModule, registryImportAlias, registryImportProjectionKey, replaceUtilityExtension, utilityImportExtension, type RegistryRelativeImportResolver } from './project-imports.js';
import { CliError } from './error.js';
import { resolveWriteTarget, type WriteTarget } from './fs/write-target.js';
import { normalizeEol } from './merge/whitespace-normalizer.js';
import type { ProjectContext } from './project-context.js';
import { parseComponentSpecifier } from './registry-client.js';
import type { BrutxManifest, InstalledComponentManifest, RegistryItem } from './types.js';

export interface PlannedComponentSource {
    componentName: string;
    content: string;
}

export interface ProjectedRegistryFile {
    readonly registryPath: string;
    readonly destination: WriteTarget;
    readonly absolutePath: string;
    readonly relativePath: string;
    readonly content: string;
    readonly imports: Readonly<Record<string, string>>;
}

export type ProjectedRegistryFiles = readonly ProjectedRegistryFile[];

interface RegistryFileProjectionOptions {
    utilsPath?: string;
    resolveRelativeImport?: RegistryRelativeImportResolver;
    installedRelativeTargets?: ReadonlyMap<string, string>;
}

function relativeImportPath(importer: string, target: string): string {
    const relative = path.relative(path.dirname(importer), target).split(path.sep).join('/');
    if (!relative) return '.';
    return relative === '..' || relative.startsWith('../') ? relative : `./${relative}`;
}

function relativeModuleTarget(requestedPath: string, registryPath: string, installedFile: string): string {
    if (requestedPath === registryPath) return installedFile;
    if (requestedPath === path.posix.dirname(registryPath)) return path.dirname(installedFile);
    if (registryPath.startsWith(`${requestedPath}.`)) {
        return installedFile.slice(0, requestedPath.length - registryPath.length);
    }

    const installedExtension = getModuleFileExtension(installedFile);
    const stem = installedFile.slice(0, installedFile.length - installedExtension.length);
    return stem + getModuleFileExtension(requestedPath);
}

function resolveDeliveryPath(context: ProjectContext, registryPath: string, utilsPath?: string): Promise<string> {
    if (utilsPath && isRegistryUtilsModule(registryPath)) return Promise.resolve(utilsPath);
    return context.resolveTargetPath(registryPath);
}

async function projectImportPaths(
    context: ProjectContext,
    references: readonly ModuleReference[],
    registryImporter: string,
    absolutePath: string,
    { resolveRelativeImport, installedRelativeTargets, utilsPath }: RegistryFileProjectionOptions,
): Promise<ReadonlyMap<string, string>> {
    const projected = new Map<string, string>();
    const unique = new Map<string, ModuleReference>();
    for (const reference of references) {
        if (reference.kind === 'require') continue;
        const key = registryImportProjectionKey(reference);
        if (!unique.has(key) || requiresRuntimeModule(reference)) unique.set(key, reference);
    }
    const { aliases, sharedBase } = context.requireConfig();
    const exactUtilsAlias = context.hasExactUtilsAlias();
    const projectAlias = createRegistryImportAliasProjection(aliases, sharedBase, undefined, { exactUtilsAlias });
    const utilityAlias = projectAlias(`${REGISTRY_IMPORT_ROOT}${REGISTRY_UTILS_MODULE}`, 'utils');
    await Promise.all([...unique].map(async ([key, reference]) => {
        const { kind, specifier } = reference;
        const alias = registryImportAlias(specifier);
        const canonical = getModuleSpecifierPath(specifier);
        const suffix = specifier.slice(canonical.length);
        const isCssUrl = kind === 'style-asset';
        const isAsset = kind === 'template-asset' || isStyleReference(kind);
        if (!alias) {
            const relativeImport = resolveRelativeImport?.(registryImporter, reference);
            if (!relativeImport) return;
            const { authoredPath, requestedPath, registryPath } = relativeImport;
            const installedFile = installedRelativeTargets?.get(registryPath) ?? await resolveDeliveryPath(context, registryPath, utilsPath);
            const target = !isAsset && isRegistryUtilsModule(registryPath)
                ? replaceUtilityExtension(installedFile, utilityImportExtension(requestedPath, installedFile))
                : relativeModuleTarget(requestedPath, registryPath, installedFile);
            if (path.resolve(path.dirname(absolutePath), authoredPath) === target) return;
            const relative = relativeImportPath(absolutePath, target);
            projected.set(key, (isCssUrl ? encodeStyleAssetPath(relative) : relative) + suffix);
            return;
        }

        const registryPath = canonical.slice(REGISTRY_IMPORT_ROOT.length);
        const installedFile = await resolveDeliveryPath(context, isCssUrl ? decodeStyleAssetPath(registryPath) : registryPath, utilsPath);
        const utilityExtension = alias === 'utils' && !isAsset ? utilityImportExtension(canonical, installedFile) : undefined;
        const target = utilityExtension !== undefined
            ? replaceUtilityExtension(installedFile, utilityExtension)
            : installedFile;
        if (!isAsset) {
            const candidate = utilityExtension && !exactUtilsAlias
                ? replaceUtilityExtension(utilityAlias, utilityExtension) + suffix
                : projectAlias(specifier, alias);
            if ((alias === 'utils' && exactUtilsAlias)
                || await context.resolvesModuleAlias(getModuleSpecifierPath(candidate), target, installedFile)) {
                projected.set(key, candidate);
                return;
            }
        }
        const relative = relativeImportPath(absolutePath, target);
        projected.set(key, (isCssUrl ? encodeStyleAssetPath(relative) : relative) + suffix);
    }));
    return projected;
}

export async function projectRegistryFile(
    context: ProjectContext,
    file: RegistryItem['files'][number],
    absolutePath: string,
    options: RegistryFileProjectionOptions = {},
): Promise<ProjectedRegistryFile> {
    const analysis = SfcAstEngine.analyzeModules(file.content, file.path);
    const imports: Record<string, string> = {};
    let content = file.content;
    if (analysis.completeness !== 'invalid' && analysis.references.length > 0) {
        const projectedPaths = await projectImportPaths(context, analysis.references, file.path, absolutePath, options);
        content = transformImportsInternal({ source: file.content, filename: file.path }, analysis.references, reference => {
            const key = registryImportProjectionKey(reference);
            const projected = projectedPaths.get(key);
            if (projected !== undefined) imports[key] = projected;
            return projected;
        }).code;
    }
    return {
        registryPath: file.path,
        destination: await resolveWriteTarget(absolutePath, context.fs),
        absolutePath,
        relativePath: context.toRelativePosixPath(absolutePath),
        content,
        imports,
    };
}

export async function projectRegistryFiles(
    context: ProjectContext,
    files: RegistryItem['files'],
    options: RegistryFileProjectionOptions = {},
) {
    const resolveRelativeImport = options.resolveRelativeImport ?? createRegistryRelativeImportResolver(context.cwd, files.map(file => file.path));
    return Promise.all(files.map(async file => {
        const absolutePath = await resolveDeliveryPath(context, file.path.replace(/\\/g, '/'), options.utilsPath);
        return projectRegistryFile(context, file, absolutePath, { ...options, resolveRelativeImport });
    }));
}

export function recordDeliveryContent(
    targets: Map<string, string>,
    file: ProjectedRegistryFile,
    operation: 'add' | 'update',
    content = file.content,
    identity: 'logical' | 'physical' = 'physical',
): void {
    const { key, inode } = identity === 'logical' ? { key: file.absolutePath, inode: undefined } : file.destination;
    const previous = targets.get(key) ?? (inode ? targets.get(inode) : undefined);
    if (previous !== undefined && normalizeEol(previous) !== normalizeEol(content)) {
        throw new CliError(`Components in this ${operation} deliver different contents to "${file.relativePath}".`, {
            code: 'ACTION_CONFLICT',
        });
    }
    targets.set(key, content);
    if (inode) targets.set(inode, content);
}

export function createRegistryDeliveryProjection(context: ProjectContext, items: readonly RegistryItem[], utilsPath?: string) {
    const byName = new Map(items.map(item => [item.name, item] as const));
    return (item: RegistryItem) => {
        const pending = [item];
        const included = new Set([item.name]);
        const paths = new Set<string>();
        for (const entry of pending) {
            for (const file of entry.files) paths.add(file.path);
            for (const specifier of entry.registryDependencies ?? []) {
                const { name } = parseComponentSpecifier(specifier);
                const dependency = byName.get(name);
                if (!dependency || included.has(name)) continue;
                included.add(name);
                pending.push(dependency);
            }
        }
        return { utilsPath, resolveRelativeImport: createRegistryRelativeImportResolver(context.cwd, paths) };
    };
}

export function resolveInstalledFile(context: Pick<ProjectContext, 'cwd'>, filePath: string): string {
    return path.resolve(context.cwd, filePath.replace(/\\/g, '/'));
}

export function collectComponentFilePaths(
    context: Pick<ProjectContext, 'cwd'>,
    entry: InstalledComponentManifest,
): Set<string> {
    return new Set(entry.files.map(file => resolveInstalledFile(context, file)));
}

export function collectPendingComponentFilePaths(
    context: Pick<ProjectContext, 'cwd'>,
    entry: InstalledComponentManifest,
): Set<string> {
    return new Set([
        ...(entry.pendingFiles ?? []),
        ...Object.keys(entry.mergeConflicts ?? {}),
    ].map(file => resolveInstalledFile(context, file)));
}

export function collectFormerComponentFilePaths(
    context: Pick<ProjectContext, 'cwd'>,
    entry: InstalledComponentManifest,
): Set<string> {
    // 旧基线的文件名键无法定位原安装路径，完整的项目路径键和导入投影可以。
    const recorded = [
        ...Object.keys(entry.baselineProjections ?? {}),
        ...Object.keys(entry.baselines ?? {}).filter(file => /[/\\]/.test(file)),
    ];
    return new Set(recorded.map(file => resolveInstalledFile(context, file)));
}

export function collectInstalledFilePaths(
    context: Pick<ProjectContext, 'cwd'>,
    manifest: BrutxManifest | null,
    excludedComponents: ReadonlySet<string>,
): Set<string> {
    const files = new Set<string>();
    for (const [name, entry] of Object.entries(manifest?.components ?? {})) {
        if (excludedComponents.has(name)) continue;
        for (const filePath of entry.files) files.add(resolveInstalledFile(context, filePath));
    }
    return files;
}
