import path from 'path';
import { isStyleReference, SfcAstEngine, transformImportsInternal, type ModuleReference } from 'brutx-shared-vue/ast';
import { decodeStyleAssetPath, encodeStyleAssetPath, getModuleFileExtension, getModuleSpecifierPath } from 'brutx-shared-vue/module-resolver';
import { REGISTRY_IMPORT_ROOT, REGISTRY_UTILS_EXTENSION } from './constants.js';
import { createRegistryImportAliasProjection, registryImportAlias, registryImportProjectionKey } from './project-imports.js';
import type { ProjectContext } from './project-context.js';
import type { BrutxManifest, InstalledComponentManifest, RegistryItem } from './types.js';

export interface PlannedComponentSource {
    componentName: string;
    content: string;
}

function relativeImportPath(importer: string, target: string): string {
    const relative = path.relative(path.dirname(importer), target).split(path.sep).join('/');
    if (!relative) return '.';
    return relative === '..' || relative.startsWith('../') ? relative : `./${relative}`;
}

async function projectImportPaths(
    context: ProjectContext,
    references: readonly ModuleReference[],
    absolutePath: string,
): Promise<ReadonlyMap<string, string>> {
    const projected = new Map<string, string>();
    const unique = new Map(references.filter(reference => reference.kind !== 'require')
        .map(reference => [registryImportProjectionKey(reference), reference]));
    const { aliases, sharedBase } = context.requireConfig();
    const exactUtilsAlias = context.hasExactUtilsAlias();
    const projectAlias = createRegistryImportAliasProjection(aliases, sharedBase, undefined, { exactUtilsAlias });
    await Promise.all([...unique].map(async ([key, { kind, specifier }]) => {
        const alias = registryImportAlias(specifier);
        if (!alias) return;
        const canonical = getModuleSpecifierPath(specifier);
        const suffix = specifier.slice(canonical.length);
        const registryPath = canonical.slice(REGISTRY_IMPORT_ROOT.length);
        const isCssUrl = kind === 'style-asset';
        const installedFile = await context.resolveTargetPath(isCssUrl ? decodeStyleAssetPath(registryPath) : registryPath);
        const isAsset = kind === 'template-asset' || isStyleReference(kind);
        const target = alias === 'utils' && !isAsset
            ? installedFile.slice(0, -REGISTRY_UTILS_EXTENSION.length) + getModuleFileExtension(canonical)
            : installedFile;
        if (!isAsset) {
            const candidate = projectAlias(specifier, alias);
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
) {
    const analysis = SfcAstEngine.analyzeModules(file.content, file.path);
    const imports: Record<string, string> = {};
    let content = file.content;
    if (analysis.completeness !== 'invalid' && analysis.references.length > 0) {
        const projectedPaths = await projectImportPaths(context, analysis.references, absolutePath);
        content = transformImportsInternal({ source: file.content, filename: file.path }, analysis.references, reference => {
            const key = registryImportProjectionKey(reference);
            const projected = projectedPaths.get(key);
            if (projected !== undefined) imports[key] = projected;
            return projected;
        }).code;
    }
    return {
        registryPath: file.path,
        absolutePath,
        relativePath: context.toRelativePosixPath(absolutePath),
        content,
        imports,
    };
}

export async function projectRegistryFiles(context: ProjectContext, files: RegistryItem['files']) {
    return Promise.all(files.map(async file => {
        const absolutePath = await context.resolveTargetPath(file.path.replace(/\\/g, '/'));
        return projectRegistryFile(context, file, absolutePath);
    }));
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
