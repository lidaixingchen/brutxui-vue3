import path from 'path';
import { isCssStylesheet, isStyleReference, SfcAstEngine } from 'brutx-shared-vue/ast';
import { decodeStyleAssetPath, encodeStyleAssetPath, getModuleSpecifierPath } from 'brutx-shared-vue/module-resolver';
import { REGISTRY_PATH_PREFIXES } from './constants.js';
import { registryImportAlias, registryImportProjectionKey } from './project-imports.js';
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

async function projectAssetPaths(
    context: ProjectContext,
    file: RegistryItem['files'][number],
    absolutePath: string,
): Promise<ReadonlyMap<string, string>> {
    const projected = new Map<string, string>();
    if (!file.path.endsWith('.vue') && !isCssStylesheet(file.path)) return projected;
    const analysis = SfcAstEngine.analyzeModules(file.content, file.path);
    if (analysis.completeness === 'invalid') return projected;
    const assets = new Map(analysis.references
        .filter(reference => (reference.kind === 'template-asset' || isStyleReference(reference.kind))
            && registryImportAlias(reference.specifier))
        .map(reference => [registryImportProjectionKey(reference), reference]));
    await Promise.all([...assets].map(async ([key, { kind, specifier }]) => {
        const canonical = getModuleSpecifierPath(specifier);
        const registryPath = canonical.slice('@/'.length);
        const isCssUrl = kind === 'style-asset';
        const target = await context.resolveTargetPath(isCssUrl ? decodeStyleAssetPath(registryPath) : registryPath);
        const relative = relativeImportPath(absolutePath, target);
        projected.set(key, (isCssUrl ? encodeStyleAssetPath(relative) : relative) + specifier.slice(canonical.length));
    }));
    return projected;
}

async function resolveLibDirectory(context: ProjectContext): Promise<string | null> {
    return context.hasExactUtilsAlias()
        ? context.resolveTargetPath(REGISTRY_PATH_PREFIXES.lib)
        : null;
}

export async function projectRegistryFile(
    context: ProjectContext,
    file: RegistryItem['files'][number],
    absolutePath: string,
    libDirectory: string | null | Promise<string | null> = resolveLibDirectory(context),
) {
    const [assetPaths, libPath] = await Promise.all([projectAssetPaths(context, file, absolutePath), libDirectory]);
    const imports: Record<string, string> = {};
    const content = context.transformImports(file.content, file.path, (original, projected) => {
        imports[original] = projected;
    }, {
        assetPaths,
        libImportDirectory: libPath ? relativeImportPath(absolutePath, libPath) : undefined,
    });
    return {
        registryPath: file.path,
        absolutePath,
        relativePath: context.toRelativePosixPath(absolutePath),
        content,
        imports,
    };
}

export async function projectRegistryFiles(context: ProjectContext, files: RegistryItem['files']) {
    const libDirectory = await resolveLibDirectory(context);
    return Promise.all(files.map(async file => {
        const absolutePath = await context.resolveTargetPath(file.path.replace(/\\/g, '/'));
        return projectRegistryFile(context, file, absolutePath, libDirectory);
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
