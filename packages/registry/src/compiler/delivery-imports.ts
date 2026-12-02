import path from 'node:path';
import { DEFAULT_LIB_EXCLUDE, SHARED_DEPENDENCIES, VUE_RUNTIME_PACKAGE, type RegistryItem } from 'brutx-shared-vue';
import { isCssStylesheet, isStyleReference, SfcAstEngine } from 'brutx-shared-vue/ast';
import { createModuleResolver, isModuleDeclarationFile } from 'brutx-shared-vue/module-resolver';
import { toPosixPath } from 'brutx-shared-vue/path';
import { requiresRuntimeModule } from './ast-rewriter.js';

export const MODULE_SOURCE_PATTERN = /\.(?:vue|[cm]?[jt]sx?)$/u;
const NPM_PACKAGE_NAME_PATTERN = /^(?:@[a-z\d._-]+\/[a-z\d._-]+|[a-z\d-][a-z\d._-]*)$/iu;

export function isDeliverySource(filename: string): boolean {
    return isCssStylesheet(filename) || MODULE_SOURCE_PATTERN.test(filename);
}

export type DeliveryItem = Pick<RegistryItem, 'name' | 'files' | 'dependencies' | 'registryDependencies'>;

export function getDeclaredPackageName(specifier: string): string {
    const versionSeparator = specifier.indexOf('@', 1);
    return versionSeparator < 0 ? specifier : specifier.slice(0, versionSeparator);
}

export function findUndeliveredRegistryImports(
    item: DeliveryItem,
    items?: ReadonlyMap<string, DeliveryItem>,
): string[] {
    return analyzeRegistryDeliveryImports(item, items).errors;
}

export function analyzeRegistryDeliveryImports(
    item: DeliveryItem,
    items: ReadonlyMap<string, DeliveryItem> = new Map(),
) {
    const rootDir = path.resolve('registry-item');
    const files = new Set([...DEFAULT_LIB_EXCLUDE].map(file => toPosixPath(path.resolve(rootDir, 'lib', file))));
    const packages = new Set<string>([VUE_RUNTIME_PACKAGE, ...SHARED_DEPENDENCIES]);
    const pending = [item];
    const included = new Set([item.name]);
    for (const entry of pending) {
        for (const file of entry.files) files.add(toPosixPath(path.resolve(rootDir, file.path)));
        for (const specifier of entry.dependencies) packages.add(getDeclaredPackageName(specifier));
        for (const name of entry.registryDependencies) {
            const dependency = items.get(name);
            if (dependency && !included.has(name)) {
                included.add(name);
                pending.push(dependency);
            }
        }
    }

    const resolver = createModuleResolver({
        rootDir,
        aliases: [{ find: '@', replacement: rootDir }],
        fileExists: filename => files.has(filename),
    });

    const errors: string[] = [];
    const assets: { importer: string; target: string }[] = [];
    for (const file of item.files) {
        if (!isDeliverySource(file.path)) continue;
        const filename = path.resolve(rootDir, file.path);
        const isDeclaration = isModuleDeclarationFile(filename);
        const checkedReferences = new Set<string>();
        for (const reference of SfcAstEngine.analyzeModules(file.content, file.path).references) {
            const isTemplateAsset = reference.kind === 'template-asset';
            const isStyle = isStyleReference(reference.kind);
            const isAsset = isTemplateAsset || isStyle;
            const mode = isStyle ? reference.kind : isTemplateAsset ? 'asset' : requiresRuntimeModule(reference) ? 'runtime' : 'type';
            const checksLocalDelivery = isAsset || reference.isTypeOnly;
            const checksNpmDependency = mode === 'runtime' && !isDeclaration;
            if (!checksLocalDelivery && !checksNpmDependency) continue;
            const key = `${mode}\0${checksLocalDelivery}\0${reference.specifier}`;
            if (checkedReferences.has(key)) continue;
            checkedReferences.add(key);
            const resolution = resolver.resolve(filename, reference.specifier, mode);
            if (resolution.kind === 'internal') {
                if (isAsset && resolution.resolvedPath) {
                    assets.push({
                        importer: file.path,
                        target: toPosixPath(path.relative(rootDir, resolution.resolvedPath)),
                    });
                }
                continue;
            }
            const { startLine, startColumn } = reference.range;
            const location = `file "${file.path}:${startLine}:${startColumn}"`;
            if (isStyle && resolution.kind === 'external' && resolution.packageName
                && NPM_PACKAGE_NAME_PATTERN.test(resolution.packageName) && packages.has(resolution.packageName)) continue;
            if (resolution.kind === 'external' && (!isAsset || reference.specifier.startsWith('/'))) {
                const { packageName, isNodeBuiltin } = resolution;
                if (checksNpmDependency && packageName && !isNodeBuiltin && NPM_PACKAGE_NAME_PATTERN.test(packageName)
                    && !packages.has(packageName)) {
                    errors.push(
                        `${location} imports runtime module "${reference.specifier}", ` +
                        `but npm package "${packageName}" is not declared in the Registry installation for "${item.name}". ` +
                        'Declare it in the entry dependencies or in its registryDependencies closure.',
                    );
                }
                continue;
            }
            if (!checksLocalDelivery) continue;
            if (isAsset) {
                const description = isStyle ? 'style asset' : 'template asset';
                errors.push(
                    `${location} references ${description} "${reference.specifier}", ` +
                    `but it does not resolve within the Registry installation for "${item.name}".`,
                );
                continue;
            }
            if (mode === 'runtime') {
                errors.push(
                    `${location} requires runtime module "${reference.specifier}" with verbatimModuleSyntax, ` +
                    `but it does not resolve within the Registry installation for "${item.name}". ` +
                    'Deliver executable source or use an import type or export type declaration.',
                );
                continue;
            }
            errors.push(
                `${location} references type module "${reference.specifier}", ` +
                `but it does not resolve within the Registry installation for "${item.name}". ` +
                'Use a module delivered by this entry or its registryDependencies, or move the type to shared "types/".',
            );
        }
    }
    return { errors, assets };
}
