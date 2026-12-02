import path from 'node:path';
import { isStyleReference, SfcAstEngine, type ImportRewriteContext } from 'brutx-shared-vue/ast';
import { getModuleFileExtension, getModuleSpecifierPath, isModuleExtensionSubstitution } from 'brutx-shared-vue/module-resolver';
import { REGISTRY_IMPORT_ROOT, REGISTRY_PATH_PREFIXES, REGISTRY_UTILS_EXTENSION, REGISTRY_UTILS_MODULE } from './constants.js';
import type { AliasConfig } from './types.js';

const importPrefixes = {
    assets: `${REGISTRY_IMPORT_ROOT}${REGISTRY_PATH_PREFIXES.assets}`,
    components: `${REGISTRY_IMPORT_ROOT}${REGISTRY_PATH_PREFIXES.components}`,
    composables: `${REGISTRY_IMPORT_ROOT}${REGISTRY_PATH_PREFIXES.composables}`,
    lib: `${REGISTRY_IMPORT_ROOT}${REGISTRY_PATH_PREFIXES.lib}`,
    types: `${REGISTRY_IMPORT_ROOT}${REGISTRY_PATH_PREFIXES.types}`,
    locales: `${REGISTRY_IMPORT_ROOT}${REGISTRY_PATH_PREFIXES.locales}`,
    directives: `${REGISTRY_IMPORT_ROOT}${REGISTRY_PATH_PREFIXES.directives}`,
} as const;
type ImportPrefix = keyof typeof importPrefixes;
const importPrefixKeys = Object.keys(importPrefixes) as ImportPrefix[];
const UTILS_IMPORT = `${REGISTRY_IMPORT_ROOT}${REGISTRY_UTILS_MODULE}`;

export interface RegistryImportProjectionOptions {
    assetPaths?: ReadonlyMap<string, string>;
    exactUtilsAlias?: boolean;
    libImportDirectory?: string;
}

export function isRegistryUtilsModule(registryPath: string): boolean {
    if (registryPath === REGISTRY_UTILS_MODULE) return true;
    const extension = getModuleFileExtension(registryPath);
    return registryPath === REGISTRY_UTILS_MODULE + extension
        && (extension === REGISTRY_UTILS_EXTENSION || isModuleExtensionSubstitution(extension, REGISTRY_UTILS_EXTENSION));
}

export function registryImportAlias(specifier: string): ImportPrefix | 'utils' | undefined {
    if (specifier.startsWith(UTILS_IMPORT)
        && isRegistryUtilsModule(getModuleSpecifierPath(specifier).slice(REGISTRY_IMPORT_ROOT.length))) {
        return 'utils';
    }
    return importPrefixKeys.find(key => specifier.startsWith(importPrefixes[key]));
}

function projectUtilsImport(specifier: string, alias: string, exact: boolean): string {
    if (exact) return alias + specifier.slice(getModuleSpecifierPath(specifier).length);
    const suffix = specifier.slice(UTILS_IMPORT.length);
    const target = suffix.startsWith('.') && alias.endsWith(REGISTRY_UTILS_EXTENSION)
        ? alias.slice(0, -REGISTRY_UTILS_EXTENSION.length)
        : alias;
    return target + suffix;
}

export function registryImportProjectionKey({ specifier, kind }: Pick<ImportRewriteContext, 'specifier' | 'kind'>): string {
    if (isStyleReference(kind)) return `${kind}:${specifier}`;
    return kind === 'template-asset' ? `template:${specifier}` : specifier;
}

export function createRegistryImportAliasProjection(
    aliases: AliasConfig,
    sharedBase: string | undefined,
    parentAlias = path.posix.dirname,
    { exactUtilsAlias = false, libImportDirectory }: RegistryImportProjectionOptions = {},
): (specifier: string, alias: NonNullable<ReturnType<typeof registryImportAlias>>) => string {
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
    return (specifier, alias) => alias === 'utils'
        ? projectUtilsImport(specifier, targets.utils, exactUtilsAlias)
        : `${targets[alias]}/${specifier.slice(importPrefixes[alias].length)}`;
}

export function transformRegistryImports(
    content: string,
    filename: string,
    aliases: AliasConfig,
    sharedBase: string | undefined,
    record?: (original: string, projected: string) => void,
    parentAlias = path.posix.dirname,
    options: RegistryImportProjectionOptions = {},
): string {
    const projectAlias = createRegistryImportAliasProjection(aliases, sharedBase, parentAlias, options);
    return SfcAstEngine.transformImports(content, reference => {
        const { specifier, kind } = reference;
        const alias = registryImportAlias(specifier);
        if (!alias) return specifier;
        const key = registryImportProjectionKey(reference);
        const projectedAsset = options.assetPaths?.get(key);
        if (isStyleReference(kind) && projectedAsset === undefined) return specifier;
        const projected = projectedAsset ?? projectAlias(specifier, alias);
        record?.(key, projected);
        return projected;
    }, filename);
}
