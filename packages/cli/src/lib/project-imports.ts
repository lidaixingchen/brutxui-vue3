import path from 'node:path';
import { DEFAULT_LIB_EXCLUDE } from 'brutx-shared-vue';
import { getModuleDependencyKind, getModuleDependencyResolutionMode, isStyleReference, SfcAstEngine, type ImportRewriteContext, type ModuleReference } from 'brutx-shared-vue/ast';
import { createModuleResolver, decodeStyleAssetPath, getModuleFileExtension, getModuleSpecifierPath, isModuleExtensionSubstitution } from 'brutx-shared-vue/module-resolver';
import { toPosixPath } from 'brutx-shared-vue/path';
import { REGISTRY_IMPORT_ROOT, REGISTRY_PATH_PREFIXES, REGISTRY_UTILS_EXTENSION, REGISTRY_UTILS_MODULE, UTILS_FILE_EXTENSIONS } from './constants.js';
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

export function utilityImportExtension(requestedPath: string, installedFile: string): string {
    const installedExtension = getModuleFileExtension(installedFile);
    if (!UTILS_FILE_EXTENSIONS.includes(installedExtension) || installedExtension === REGISTRY_UTILS_EXTENSION) {
        return getModuleFileExtension(requestedPath);
    }
    return installedExtension === '.mts' ? '.mjs' : installedExtension;
}

export function replaceUtilityExtension(filename: string, extension: string): string {
    const current = path.extname(filename);
    const stem = UTILS_FILE_EXTENSIONS.includes(current) ? filename.slice(0, -current.length) : filename;
    return stem + extension;
}

function projectUtilsImport(specifier: string, alias: string, exact: boolean): string {
    const requested = getModuleSpecifierPath(specifier);
    const suffix = specifier.slice(requested.length);
    const extension = utilityImportExtension(requested, alias);
    if (exact || !extension) return alias + suffix;
    return replaceUtilityExtension(alias, extension) + suffix;
}

export function registryImportProjectionKey({ specifier, kind }: Pick<ImportRewriteContext, 'specifier' | 'kind'>): string {
    if (isStyleReference(kind)) return `${kind}:${specifier}`;
    return kind === 'template-asset' ? `template:${specifier}` : specifier;
}

interface RegistryRelativeImport {
    authoredPath: string;
    requestedPath: string;
    registryPath: string;
}

export type RegistryRelativeImportResolver = (importer: string, reference: ModuleReference) => RegistryRelativeImport | undefined;

export function isRegistryRelativeReference({ kind, specifier }: Pick<ModuleReference, 'kind' | 'specifier'>): boolean {
    if (kind === 'require' || specifier.startsWith(REGISTRY_IMPORT_ROOT)) return false;
    const specifierPath = getModuleSpecifierPath(specifier);
    if (kind === 'style-asset') return !path.posix.isAbsolute(toPosixPath(decodeStyleAssetPath(specifierPath)));
    return /^\.{1,2}(?:\/|$)/u.test(toPosixPath(specifierPath));
}

export function createRegistryRelativeImportResolver(rootDir: string, filePaths: Iterable<string>): RegistryRelativeImportResolver {
    const paths = [...filePaths, ...[...DEFAULT_LIB_EXCLUDE].map(file => `${REGISTRY_PATH_PREFIXES.lib}${file}`)];
    const files = new Set(paths.map(file => toPosixPath(path.resolve(rootDir, toPosixPath(file)))));
    const resolver = createModuleResolver({ rootDir, fileExists: file => files.has(file) });
    return (importer, reference) => {
        const source = toPosixPath(importer);
        if (!registryImportAlias(REGISTRY_IMPORT_ROOT + source) || !isRegistryRelativeReference(reference)) return undefined;

        const { kind, specifier } = reference;
        const specifierPath = getModuleSpecifierPath(specifier);
        const authoredPath = toPosixPath(kind === 'style-asset' ? decodeStyleAssetPath(specifierPath) : specifierPath);
        const mode = getModuleDependencyResolutionMode(getModuleDependencyKind(reference));
        const resolved = resolver.resolve(path.resolve(rootDir, source), specifier, mode);
        if (resolved.kind !== 'internal' || !resolved.normalizedPath
            || !registryImportAlias(REGISTRY_IMPORT_ROOT + resolved.normalizedPath)) return undefined;

        return {
            authoredPath,
            requestedPath: path.posix.join(path.posix.dirname(source), authoredPath).replace(/\/$/u, ''),
            registryPath: resolved.normalizedPath,
        };
    };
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
