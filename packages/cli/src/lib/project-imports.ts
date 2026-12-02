import path from 'node:path';
import { isStyleReference, SfcAstEngine, type ImportRewriteContext } from 'brutx-shared-vue/ast';
import { getModuleFileExtension, getModuleSpecifierPath, isModuleExtensionSubstitution } from 'brutx-shared-vue/module-resolver';
import { REGISTRY_PATH_PREFIXES } from './constants.js';
import type { AliasConfig } from './types.js';

const importPrefixes = {
    assets: `@/${REGISTRY_PATH_PREFIXES.assets}`,
    components: `@/${REGISTRY_PATH_PREFIXES.components}`,
    composables: `@/${REGISTRY_PATH_PREFIXES.composables}`,
    lib: `@/${REGISTRY_PATH_PREFIXES.lib}`,
    types: `@/${REGISTRY_PATH_PREFIXES.types}`,
    locales: `@/${REGISTRY_PATH_PREFIXES.locales}`,
    directives: `@/${REGISTRY_PATH_PREFIXES.directives}`,
} as const;
type ImportPrefix = keyof typeof importPrefixes;
const importPrefixKeys = Object.keys(importPrefixes) as ImportPrefix[];
const UTILS_IMPORT = `${importPrefixes.lib}utils`;
const UTILS_FILE_EXTENSION = '.ts';

export interface RegistryImportProjectionOptions {
    assetPaths?: ReadonlyMap<string, string>;
    exactUtilsAlias?: boolean;
    libImportDirectory?: string;
}

export function registryImportAlias(specifier: string): ImportPrefix | 'utils' | undefined {
    if (specifier.startsWith(UTILS_IMPORT)) {
        const modulePath = getModuleSpecifierPath(specifier);
        if (modulePath === UTILS_IMPORT) return 'utils';
        const extension = getModuleFileExtension(modulePath);
        if (modulePath === UTILS_IMPORT + extension
            && (extension === UTILS_FILE_EXTENSION || isModuleExtensionSubstitution(extension, UTILS_FILE_EXTENSION))) {
            return 'utils';
        }
    }
    return importPrefixKeys.find(key => specifier.startsWith(importPrefixes[key]));
}

function projectUtilsImport(specifier: string, alias: string, exact: boolean): string {
    if (exact) return alias + specifier.slice(getModuleSpecifierPath(specifier).length);
    const suffix = specifier.slice(UTILS_IMPORT.length);
    const target = suffix.startsWith('.') && alias.endsWith(UTILS_FILE_EXTENSION)
        ? alias.slice(0, -UTILS_FILE_EXTENSION.length)
        : alias;
    return target + suffix;
}

export function registryImportProjectionKey({ specifier, kind }: Pick<ImportRewriteContext, 'specifier' | 'kind'>): string {
    if (isStyleReference(kind)) return `${kind}:${specifier}`;
    return kind === 'template-asset' ? `template:${specifier}` : specifier;
}

export function transformRegistryImports(
    content: string,
    filename: string,
    aliases: AliasConfig,
    sharedBase: string | undefined,
    record?: (original: string, projected: string) => void,
    parentAlias = path.posix.dirname,
    { assetPaths, exactUtilsAlias = false, libImportDirectory }: RegistryImportProjectionOptions = {},
): string {
    const composables = aliases.composables ?? aliases.utils.replace(/\/utils$/, '/composables');
    const composablesParent = parentAlias(composables);
    const targets = {
        assets: sharedBase ? `${sharedBase}/assets` : `${composablesParent}/assets`,
        utils: sharedBase ? `${sharedBase}/utils` : aliases.utils,
        components: aliases.components,
        composables: sharedBase ? `${sharedBase}/hooks` : composables,
        lib: libImportDirectory ?? (sharedBase ? `${sharedBase}/lib` : parentAlias(aliases.utils)),
        types: sharedBase ? `${sharedBase}/types` : `${composablesParent}/types`,
        locales: aliases.locales ?? `${composablesParent}/locales`,
        directives: aliases.directives ?? `${composablesParent}/directives`,
    };
    return SfcAstEngine.transformImports(content, reference => {
        const { specifier, kind } = reference;
        const alias = registryImportAlias(specifier);
        if (!alias) return specifier;
        const key = registryImportProjectionKey(reference);
        const projectedAsset = assetPaths?.get(key);
        if (isStyleReference(kind) && projectedAsset === undefined) return specifier;
        const projected = projectedAsset ?? (alias === 'utils'
            ? projectUtilsImport(specifier, targets.utils, exactUtilsAlias)
            : `${targets[alias]}/${specifier.slice(importPrefixes[alias].length)}`);
        record?.(key, projected);
        return projected;
    }, filename);
}
