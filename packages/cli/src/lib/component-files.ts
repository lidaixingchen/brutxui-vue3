import path from 'path';
import { SfcAstEngine } from 'brutx-shared-vue/ast';
import { getModuleSpecifierPath } from 'brutx-shared-vue/module-resolver';
import { registryImportAlias } from './project-imports.js';
import type { ProjectContext } from './project-context.js';
import type { BrutxManifest, RegistryItem } from './types.js';

export interface PlannedComponentSource {
    componentName: string;
    content: string;
}

async function projectTemplateAssets(
    context: ProjectContext,
    file: RegistryItem['files'][number],
    absolutePath: string,
): Promise<ReadonlyMap<string, string>> {
    const projected = new Map<string, string>();
    if (!file.path.endsWith('.vue')) return projected;
    const analysis = SfcAstEngine.analyzeModules(file.content, file.path);
    if (analysis.completeness === 'invalid') return projected;
    const assets = analysis.dependencies
        .filter(reference => reference.isTemplateAsset && registryImportAlias(reference.specifier));
    await Promise.all(assets.map(async ({ specifier }) => {
        const canonical = getModuleSpecifierPath(specifier);
        const target = await context.resolveTargetPath(canonical.slice('@/'.length));
        const relative = path.relative(path.dirname(absolutePath), target).split(path.sep).join('/');
        const relativeSpecifier = relative.startsWith('../') ? relative : `./${relative}`;
        projected.set(specifier, relativeSpecifier + specifier.slice(canonical.length));
    }));
    return projected;
}

export async function projectRegistryFiles(context: ProjectContext, files: RegistryItem['files']) {
    return Promise.all(files.map(async file => {
        const absolutePath = await context.resolveTargetPath(file.path.replace(/\\/g, '/'));
        const templateAssets = await projectTemplateAssets(context, file, absolutePath);
        const imports: Record<string, string> = {};
        const content = context.transformImports(file.content, file.path, (original, projected) => {
            imports[original] = projected;
        }, templateAssets);
        return {
            registryPath: file.path,
            absolutePath,
            relativePath: context.toRelativePosixPath(absolutePath),
            content,
            imports,
        };
    }));
}

export function resolveInstalledFile(context: Pick<ProjectContext, 'cwd'>, filePath: string): string {
    return path.resolve(context.cwd, filePath.replace(/\\/g, '/'));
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
