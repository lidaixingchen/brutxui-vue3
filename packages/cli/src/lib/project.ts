import { DiskFileSystemAdapter, type FileSystemAdapter } from './fs/index.js';
import { transformRegistryImports } from './project-imports.js';
import type { BrutalistConfig } from './types.js';
import { ProjectContext } from './project-context.js';

const defaultDiskFs = new DiskFileSystemAdapter();

export {
    clearProjectTypeCache,
    detectProjectType,
    detectWorkspaceRoot,
    detectPackageManager,
    resolveTsConfigExtendsPath,
    readTsConfigFile,
    readTsConfig,
    findTailwindConfig,
    findCssFile,
    getAliasFromTsConfig,
    getDefaultAliases,
} from './env-detector.js';

export async function resolveAliasPath(alias: string, cwd: string, fsAdapter: FileSystemAdapter = defaultDiskFs): Promise<string> {
    const ctx = await ProjectContext.loadUninitialized(cwd, { fs: fsAdapter });
    return ctx.resolveAliasPath(alias);
}

export async function resolveUtilsFilePath(
    config: { sharedBase?: string; aliases: { utils: string } },
    cwd: string,
    fsAdapter: FileSystemAdapter = defaultDiskFs
): Promise<string> {
    const ctx = await ProjectContext.loadUninitialized(cwd, { configOverride: config as BrutalistConfig, fs: fsAdapter });
    return ctx.resolveUtilsFilePath();
}

export function extractScriptBlocks(content: string): Array<{ start: number; end: number; code: string }> {
    return ProjectContext.extractScriptBlocks(content);
}

export function resolveImportAlias(content: string, config: BrutalistConfig, filename = 'component.vue'): string {
    return transformRegistryImports(content, filename, config.aliases, config.sharedBase, undefined,
        alias => alias.replace(/\/[^/]+$/, ''));
}

export { assertSafePath, isSafePath, verifyWrittenPath } from './security.js';
