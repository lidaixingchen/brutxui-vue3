import path from 'node:path';
import { DEFAULT_LIB_EXCLUDE, type RegistryItem } from 'brutx-shared-vue';
import { SfcAstEngine } from 'brutx-shared-vue/ast';
import { createModuleResolver } from 'brutx-shared-vue/module-resolver';
import { toPosixPath } from 'brutx-shared-vue/path';
import { requiresRuntimeModule } from './ast-rewriter.js';

export const MODULE_SOURCE_PATTERN = /\.(?:vue|[cm]?[jt]sx?)$/u;

type DeliveryItem = Pick<RegistryItem, 'name' | 'files' | 'registryDependencies'>;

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
    const pending = [item];
    const included = new Set([item.name]);
    for (const entry of pending) {
        for (const file of entry.files) files.add(toPosixPath(path.resolve(rootDir, file.path)));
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
    const templateAssets: { importer: string; target: string }[] = [];
    for (const file of item.files) {
        if (!MODULE_SOURCE_PATTERN.test(file.path)) continue;
        const filename = path.resolve(rootDir, file.path);
        const checkedReferences = new Set<string>();
        for (const reference of SfcAstEngine.analyzeModules(file.content, file.path).references) {
            const isTemplateAsset = reference.kind === 'template-asset';
            if (!reference.isTypeOnly && !isTemplateAsset) continue;
            const mode = isTemplateAsset ? 'asset' : requiresRuntimeModule(reference) ? 'runtime' : 'type';
            const key = `${mode}\0${reference.specifier}`;
            if (checkedReferences.has(key)) continue;
            checkedReferences.add(key);
            const resolution = resolver.resolve(filename, reference.specifier, mode);
            if (resolution.kind === 'internal') {
                if (isTemplateAsset && resolution.resolvedPath) {
                    templateAssets.push({
                        importer: file.path,
                        target: toPosixPath(path.relative(rootDir, resolution.resolvedPath)),
                    });
                }
                continue;
            }
            if (resolution.kind === 'external' && (mode !== 'asset' || reference.specifier.startsWith('/'))) continue;

            const { startLine, startColumn } = reference.range;
            const location = `file "${file.path}:${startLine}:${startColumn}"`;
            if (mode === 'asset') {
                errors.push(
                    `${location} references template asset "${reference.specifier}", ` +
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
    return { errors, templateAssets };
}
