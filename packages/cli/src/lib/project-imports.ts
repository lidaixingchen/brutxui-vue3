import path from 'node:path';
import { SfcAstEngine } from 'brutx-shared-vue/ast';
import { REGISTRY_PATH_PREFIXES } from './constants.js';
import type { AliasConfig } from './types.js';

const UTILS_IMPORT = '@/lib/utils';
const importPrefixes = {
    components: `@/${REGISTRY_PATH_PREFIXES.components}`,
    composables: `@/${REGISTRY_PATH_PREFIXES.composables}`,
    lib: `@/${REGISTRY_PATH_PREFIXES.lib}`,
    types: `@/${REGISTRY_PATH_PREFIXES.types}`,
    locales: `@/${REGISTRY_PATH_PREFIXES.locales}`,
    directives: `@/${REGISTRY_PATH_PREFIXES.directives}`,
} as const;
type ImportPrefix = keyof typeof importPrefixes;
const importPrefixKeys = Object.keys(importPrefixes) as ImportPrefix[];

export function registryImportAlias(specifier: string): ImportPrefix | 'utils' | undefined {
    if (specifier === UTILS_IMPORT) return 'utils';
    return importPrefixKeys.find(key => specifier.startsWith(importPrefixes[key]));
}

export function transformRegistryImports(
    content: string,
    filename: string,
    aliases: AliasConfig,
    sharedBase: string | undefined,
    record?: (original: string, projected: string) => void,
    parentAlias = path.posix.dirname,
): string {
    const composables = aliases.composables ?? aliases.utils.replace(/\/utils$/, '/composables');
    const composablesParent = parentAlias(composables);
    const targets = {
        utils: sharedBase ? `${sharedBase}/utils` : aliases.utils,
        components: aliases.components,
        composables: sharedBase ? `${sharedBase}/hooks` : composables,
        lib: sharedBase ? `${sharedBase}/lib` : parentAlias(aliases.utils),
        types: sharedBase ? `${sharedBase}/types` : `${composablesParent}/types`,
        locales: aliases.locales ?? `${composablesParent}/locales`,
        directives: aliases.directives ?? `${composablesParent}/directives`,
    };
    return SfcAstEngine.transformImports(content, ({ specifier }) => {
        const alias = registryImportAlias(specifier);
        if (!alias) return specifier;
        const projected = alias === 'utils' ? targets.utils : `${targets[alias]}/${specifier.slice(importPrefixes[alias].length)}`;
        record?.(specifier, projected);
        return projected;
    }, filename);
}
