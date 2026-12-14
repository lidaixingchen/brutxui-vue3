import path from 'node:path';
import { parse as parseJsonc } from 'jsonc-parser';
import { VUE_RUNTIME_PACKAGE } from 'brutx-shared-vue';
import { isInsideDir, toPosixPath } from 'brutx-shared-vue/path';
import { resolveConfigExtends } from './tsconfig-extends.js';
import { hasApplicationSources, isAuxiliaryProjectPath, type TsConfigSourceScope } from './tsconfig-source-scope.js';
import { DiskFileSystemAdapter, type FileSystemAdapter } from './fs/index.js';
import type { ProjectType, TsConfig, AliasConfig, PackageManager } from './types.js';
import { CONFIG_FILES, CSS_LOCATIONS, DEFAULT_ALIASES, PNPM_WORKSPACE_MANIFEST } from './constants.js';

const defaultDiskFs = new DiskFileSystemAdapter();

interface ProjectTypeCacheEntry {
    result: ProjectType;
    packageJsonMtimeMs: number | null;
}

const projectTypeCache = new Map<string, ProjectTypeCacheEntry>();

export function clearProjectTypeCache(): void {
    projectTypeCache.clear();
}

async function hasAnyFile(cwd: string, files: readonly string[], fsAdapter: FileSystemAdapter = defaultDiskFs): Promise<boolean> {
    for (const file of files) {
        if (await fsAdapter.pathExists(path.join(cwd, file))) return true;
    }
    return false;
}

async function findFirstExisting(cwd: string, files: readonly string[], fsAdapter: FileSystemAdapter = defaultDiskFs): Promise<string | null> {
    for (const file of files) {
        if (await fsAdapter.pathExists(path.join(cwd, file))) {
            return file;
        }
    }
    return null;
}

async function getPackageJsonMtimeMs(cwd: string, fsAdapter: FileSystemAdapter = defaultDiskFs): Promise<number | null> {
    try {
        const stat = await fsAdapter.stat(path.join(cwd, 'package.json'));
        return stat.mtimeMs;
    } catch {
        return null;
    }
}

async function hasVueDependency(cwd: string, fsAdapter: FileSystemAdapter = defaultDiskFs): Promise<boolean> {
    try {
        const packageJson: Record<string, Record<string, string> | undefined> = await fsAdapter.readJson(path.join(cwd, 'package.json'));
        return Boolean(
            packageJson.dependencies?.[VUE_RUNTIME_PACKAGE] ||
                packageJson.devDependencies?.[VUE_RUNTIME_PACKAGE] ||
                packageJson.dependencies?.['nuxt'] ||
                packageJson.devDependencies?.['nuxt']
        );
    } catch {
        return false;
    }
}

export async function detectProjectType(cwd: string, fsAdapter: FileSystemAdapter = defaultDiskFs): Promise<ProjectType> {
    const packageJsonMtimeMs = await getPackageJsonMtimeMs(cwd, fsAdapter);
    const cached = projectTypeCache.get(cwd);
    if (packageJsonMtimeMs !== null && cached && cached.packageJsonMtimeMs === packageJsonMtimeMs) {
        return cached.result;
    }

    const hasNuxt = await hasAnyFile(cwd, CONFIG_FILES.nuxt, fsAdapter);
    const hasSrc = await fsAdapter.pathExists(path.join(cwd, 'src'));

    let result: ProjectType;
    if (hasNuxt) result = 'nuxt';
    else if (await hasVueDependency(cwd, fsAdapter)) result = hasSrc ? 'vite-vue-src' : 'vite-vue';
    else result = 'unknown';

    projectTypeCache.set(cwd, { result, packageJsonMtimeMs });
    return result;
}

export async function detectWorkspaceRoot(cwd: string, fsAdapter: FileSystemAdapter = defaultDiskFs): Promise<string | null> {
    let current = path.resolve(cwd);

    while (true) {
        if (await fsAdapter.pathExists(path.join(current, PNPM_WORKSPACE_MANIFEST))) {
            return current;
        }

        if (await fsAdapter.pathExists(path.join(current, 'lerna.json'))) {
            return current;
        }

        if (await fsAdapter.pathExists(path.join(current, 'turbo.json'))) {
            return current;
        }

        const pkgPath = path.join(current, 'package.json');
        if (await fsAdapter.pathExists(pkgPath)) {
            try {
                const pkg = await fsAdapter.readJson<Record<string, unknown>>(pkgPath);
                if (pkg.workspaces) {
                    return current;
                }
            } catch { /* ignore malformed package.json */ }
        }

        const parent = path.dirname(current);
        if (parent === current) break;
        current = parent;
    }

    return null;
}

export async function detectPackageManager(
    cwd: string,
    fsAdapter: FileSystemAdapter = defaultDiskFs,
    { searchParents = true, fallback = 'npm' }: { searchParents?: boolean; fallback?: PackageManager } = {},
): Promise<PackageManager> {
    const { packageManagerMarkers } = CONFIG_FILES;
    let current = path.resolve(cwd);

    while (true) {
        const pkgPath = path.join(current, 'package.json');
        if (await fsAdapter.pathExists(pkgPath)) {
            const pkg = await fsAdapter.readJson<{ packageManager?: unknown }>(pkgPath).catch(() => undefined);
            if (typeof pkg?.packageManager === 'string') {
                const name = /^(pnpm|npm|yarn|bun)@/.exec(pkg.packageManager)?.[1] as PackageManager | undefined;
                if (name) return name;
            }
        }

        if (await hasAnyFile(current, packageManagerMarkers.pnpm, fsAdapter)) return 'pnpm';
        if (await hasAnyFile(current, packageManagerMarkers.yarn, fsAdapter)) return 'yarn';
        if (await hasAnyFile(current, packageManagerMarkers.bun, fsAdapter)) return 'bun';
        if (await hasAnyFile(current, packageManagerMarkers.npm, fsAdapter)) return 'npm';

        const parent = path.dirname(current);
        if (!searchParents || parent === current) break;
        current = parent;
    }

    return fallback;
}

interface SourceCompilerOptions extends NonNullable<TsConfig['compilerOptions']> {
    allowJs?: boolean;
    checkJs?: boolean;
    outDir?: string;
    declarationDir?: string;
}

interface RawTsConfig extends TsConfig, TsConfigSourceScope {
    compilerOptions?: SourceCompilerOptions;
    extends?: string | string[];
    references?: { path: string }[];
}

export interface ResolvedTsConfig extends TsConfig {
    pathOrigins: { baseUrl?: string; paths?: string };
}

interface ParsedTsConfig extends ResolvedTsConfig, TsConfigSourceScope {
    compilerOptions?: SourceCompilerOptions;
    outputDirectories: Partial<Pick<SourceCompilerOptions, 'outDir' | 'declarationDir'>>;
    references: string[];
}

const CONFIG_DIR_TEMPLATE = '${configDir}';

function expandConfigDir(value: string, consumerDir: string): string {
    // TypeScript 识别路径开头的模板，替换其中拼写匹配的标记。
    if (!value.toLowerCase().startsWith(CONFIG_DIR_TEMPLATE.toLowerCase())) return value;
    return path.resolve(consumerDir, toPosixPath(value.replace(CONFIG_DIR_TEMPLATE, './')));
}

function resolveDeclaredConfigPath(value: string, configDir: string, consumerDir: string): string {
    return path.resolve(configDir, toPosixPath(expandConfigDir(value, consumerDir)));
}

function resolveTsConfigScope(configDir: string, consumerDir: string, scope: unknown): string[] | undefined {
    if (!Array.isArray(scope)) return undefined;
    return scope.flatMap(pattern => typeof pattern === 'string' ? [resolveDeclaredConfigPath(pattern, configDir, consumerDir)] : []);
}

export async function resolveTsConfigExtendsPath(extend: string, baseDir: string, fsAdapter: FileSystemAdapter = defaultDiskFs): Promise<string | null> {
    return resolveConfigExtends(extend, path.resolve(baseDir), fsAdapter);
}

export async function readTsConfigFile(configPath: string, visited: Set<string>, fsAdapter: FileSystemAdapter = defaultDiskFs): Promise<ParsedTsConfig | null> {
    const consumerDir = path.dirname(path.resolve(configPath));
    return readTsConfigLayer(configPath, visited, fsAdapter, consumerDir);
}

async function readTsConfigLayer(configPath: string, visited: Set<string>, fsAdapter: FileSystemAdapter, consumerDir: string): Promise<ParsedTsConfig | null> {
    let realPath: string;
    try {
        realPath = await fsAdapter.realpath(configPath);
    } catch {
        realPath = path.resolve(configPath);
    }
    if (visited.has(realPath)) return null;
    visited.add(realPath);

    let content: string;
    try {
        content = await fsAdapter.readFile(configPath, 'utf-8');
    } catch {
        return null;
    }
    const parsed = parseJsonc(content) as RawTsConfig | undefined;
    if (!parsed) return null;

    const mergedOptions: SourceCompilerOptions = {};
    const pathOrigins: ResolvedTsConfig['pathOrigins'] = {};
    const outputDirectories: ParsedTsConfig['outputDirectories'] = {};
    const configDir = path.dirname(path.resolve(configPath));
    let files: string[] | undefined;
    let include: string[] | undefined;
    let exclude: string[] | undefined;

    const extendsValue = parsed.extends;
    let extendsList: string[] | undefined;
    if (typeof extendsValue === 'string') {
        extendsList = [extendsValue];
    } else if (Array.isArray(extendsValue)) {
        extendsList = extendsValue;
    }
    if (extendsList) {
        for (const extend of extendsList) {
            const extendPath = await resolveTsConfigExtendsPath(extend, configDir, fsAdapter);
            if (!extendPath) continue;
            const base = await readTsConfigLayer(extendPath, new Set(visited), fsAdapter, consumerDir);
            if (base) {
                Object.assign(mergedOptions, base.compilerOptions);
                Object.assign(pathOrigins, base.pathOrigins);
                Object.assign(outputDirectories, base.outputDirectories);
                files = base.files ?? files;
                include = base.include ?? include;
                exclude = base.exclude ?? exclude;
            }
        }
    }

    Object.assign(mergedOptions, parsed.compilerOptions);
    const { baseUrl, paths } = parsed.compilerOptions ?? {};
    if (typeof baseUrl === 'string') {
        mergedOptions.baseUrl = expandConfigDir(baseUrl, consumerDir);
        pathOrigins.baseUrl = configDir;
    }
    if (paths) {
        mergedOptions.paths = Object.fromEntries(Object.entries(paths).map(([alias, targets]) => [
            alias,
            Array.isArray(targets) ? targets.map(target => typeof target === 'string' ? expandConfigDir(target, consumerDir) : target) : targets,
        ]));
        pathOrigins.paths = configDir;
    }
    for (const option of ['outDir', 'declarationDir'] as const) {
        const directory = parsed.compilerOptions?.[option];
        if (typeof directory === 'string') {
            const expanded = expandConfigDir(directory, consumerDir);
            mergedOptions[option] = expanded;
            outputDirectories[option] = path.resolve(configDir, toPosixPath(expanded));
        }
    }
    return {
        compilerOptions: mergedOptions,
        pathOrigins,
        outputDirectories,
        files: resolveTsConfigScope(configDir, consumerDir, parsed.files) ?? files,
        include: resolveTsConfigScope(configDir, consumerDir, parsed.include) ?? include,
        exclude: resolveTsConfigScope(configDir, consumerDir, parsed.exclude) ?? exclude,
        // Project references belong to the declaring project and are not inherited through extends.
        references: Array.isArray(parsed.references)
            ? parsed.references.flatMap(ref => typeof ref?.path === 'string' ? [path.resolve(configDir, toPosixPath(ref.path))] : [])
            : [],
    };
}

async function findReferencedApplication(
    cwd: string,
    entryPath: string,
    entry: ParsedTsConfig,
    fsAdapter: FileSystemAdapter,
): Promise<ResolvedTsConfig | undefined> {
    const references = [...entry.references];
    const visited = new Set([await fsAdapter.realpath(entryPath).catch(() => path.resolve(entryPath))]);
    let application: ParsedTsConfig | undefined;

    for (const reference of references) {
        const configPath = path.extname(reference) === '.json' ? reference : path.join(reference, CONFIG_FILES.tsconfig[0]);
        if (!isInsideDir(cwd, configPath) || isAuxiliaryProjectPath(path.relative(cwd, configPath))) continue;
        const config = await readTsConfigFile(configPath, visited, fsAdapter);
        if (!config) continue;

        const hasOwnScope = !!config.files?.length || !!config.include?.length;
        if (!hasOwnScope && config.references.length) {
            references.push(...config.references);
            continue;
        }
        const allowJs = config.compilerOptions?.allowJs ?? config.compilerOptions?.checkJs ?? path.basename(configPath) === 'jsconfig.json';
        const scope = { ...config, exclude: config.exclude ?? Object.values(config.outputDirectories) };
        if (await hasApplicationSources(cwd, path.dirname(configPath), scope, allowJs, fsAdapter)) {
            // Two application scopes give the CLI no basis for choosing where to install.
            if (application) return undefined;
            application = config;
        }
    }

    return application;
}

export async function readTsConfig(cwd: string, fsAdapter: FileSystemAdapter = defaultDiskFs): Promise<ResolvedTsConfig | null> {
    for (const configFile of CONFIG_FILES.tsconfig) {
        const configPath = path.join(cwd, configFile);

        if (!await fsAdapter.pathExists(configPath)) continue;

        const parsed = await readTsConfigFile(configPath, new Set<string>(), fsAdapter);
        if (!parsed) continue;
        if (parsed.compilerOptions?.paths !== undefined || parsed.references.length === 0) return parsed;

        return await findReferencedApplication(cwd, configPath, parsed, fsAdapter) ?? parsed;
    }

    return null;
}

export async function findTailwindConfig(cwd: string, fsAdapter: FileSystemAdapter = defaultDiskFs): Promise<string | null> {
    return findFirstExisting(cwd, CONFIG_FILES.tailwind, fsAdapter);
}

export async function findCssFile(cwd: string, projectType: ProjectType, fsAdapter: FileSystemAdapter = defaultDiskFs): Promise<string | null> {
    if (projectType === 'vite-vue' || projectType === 'vite-vue-src') {
        const { findViteStyleEntry } = await import('./frameworks/vite-style-entry.js');
        const entry = await findViteStyleEntry(cwd, fsAdapter);
        if (entry) return entry;
    }
    const locations = CSS_LOCATIONS[projectType];
    return findFirstExisting(cwd, locations, fsAdapter);
}

const CONVENTIONAL_ALIAS_PREFIXES = ['@', '~', '#'] as const;

function isBareSpecifier(specifier: string): boolean {
    return !path.isAbsolute(specifier) && !/^(?:\.{1,2})(?:[/\\]|$)/.test(specifier);
}

function getTsConfigBaseDirectory(cwd: string, tsConfig: ResolvedTsConfig | null): string | undefined {
    const baseUrl = tsConfig?.compilerOptions?.baseUrl;
    return baseUrl === undefined ? undefined : path.resolve(tsConfig?.pathOrigins.baseUrl ?? cwd, toPosixPath(baseUrl));
}

export function getTsConfigBaseUrlCandidate(specifier: string, cwd: string, tsConfig: ResolvedTsConfig | null): string | undefined {
    const baseDirectory = getTsConfigBaseDirectory(cwd, tsConfig);
    return baseDirectory && isBareSpecifier(specifier) ? path.resolve(baseDirectory, specifier) : undefined;
}

export function getTsConfigPathCandidates(specifier: string, cwd: string, tsConfig: ResolvedTsConfig | null): string[] {
    const paths = tsConfig?.compilerOptions?.paths;
    if (!paths || !isBareSpecifier(specifier)) return [];

    // TypeScript checks exact keys first and uses configuration order to break wildcard prefix ties.
    let targets = Object.hasOwn(paths, specifier) ? paths[specifier] : undefined;
    let wildcard: string | undefined;
    if (!targets) {
        let longestPrefix = -1;
        for (const [pattern, replacements] of Object.entries(paths)) {
            const split = pattern.indexOf('*');
            if (split <= longestPrefix || split !== pattern.lastIndexOf('*')) continue;
            const prefix = pattern.slice(0, split);
            const suffix = pattern.slice(split + 1);
            if (specifier.length < prefix.length + suffix.length || !specifier.startsWith(prefix) || !specifier.endsWith(suffix)) continue;

            targets = replacements;
            wildcard = specifier.slice(prefix.length, specifier.length - suffix.length);
            longestPrefix = split;
        }
    }

    if (!targets?.length) return [];
    const baseDir = getTsConfigBaseDirectory(cwd, tsConfig) ?? tsConfig?.pathOrigins.paths ?? cwd;
    return targets.flatMap(target => {
        const star = target.indexOf('*');
        if (star !== target.lastIndexOf('*')) return [];
        const candidate = wildcard && star >= 0
            ? target.slice(0, star) + wildcard + target.slice(star + 1)
            : target;
        return [path.resolve(baseDir, toPosixPath(candidate))];
    });
}

export async function getAliasFromTsConfig(cwd: string, fsAdapter: FileSystemAdapter = defaultDiskFs): Promise<AliasConfig | null> {
    const tsConfig = await readTsConfig(cwd, fsAdapter);
    const paths = tsConfig?.compilerOptions?.paths;

    if (!paths) return null;

    const wildcardPrefixes = Object.keys(paths)
        .filter(alias => alias.endsWith('/*') && alias.indexOf('*') === alias.length - 1)
        .map(alias => alias.slice(0, -'/*'.length))
        .filter(Boolean);
    const orderedPrefixes = new Set([
        ...CONVENTIONAL_ALIAS_PREFIXES.filter(prefix => wildcardPrefixes.includes(prefix)),
        ...wildcardPrefixes,
    ]);
    for (const prefix of orderedPrefixes) {
        const aliases: AliasConfig = {
            components: `${prefix}/components`,
            utils: `${prefix}/lib/utils`,
            composables: `${prefix}/composables`,
        };
        if (Object.values(aliases).every(alias => getTsConfigPathCandidates(alias, cwd, tsConfig).length > 0)) return aliases;
    }
    return null;
}

export async function getDefaultAliases(cwd: string, fsAdapter: FileSystemAdapter = defaultDiskFs): Promise<AliasConfig> {
    return await getAliasFromTsConfig(cwd, fsAdapter) ?? { ...DEFAULT_ALIASES };
}
