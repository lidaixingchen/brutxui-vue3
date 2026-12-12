import path from 'path';
import { DiskFileSystemAdapter, type FileSystemAdapter } from './fs/index.js';
import { SfcAstEngine } from 'brutx-shared-vue/ast';
import type {
    AliasConfig,
    BrutalistConfig,
    InstalledComponentInfo,
    PackageManager,
    ProjectType,
    TsConfig,
} from './types.js';
import { AuditLogStorage } from './storage/audit-storage.js';
import {
    CONFIG_FILES,
    CSS_LOCATIONS,
    REGISTRY_PATH_PREFIXES,
    UTILS_FILE_EXTENSIONS,
} from './constants.js';
import { CliError } from './error.js';
import { isSafePath } from './security.js';
import { FileTransaction } from './file-transaction.js';
import { RegistryClient } from './registry-client.js';
import type { RegistryClientOptions } from './registry-types.js';
import {
    detectProjectType,
    detectPackageManager,
    detectWorkspaceRoot,
    readTsConfig,
    clearProjectTypeCache,
    getTsConfigPathCandidates,
    type ResolvedTsConfig,
} from './env-detector.js';
import { ComponentScanner } from './component-scanner.js';
import { missingConfigError, readConfigOptional, validateBrutalistConfig } from './config.js';
import { isRegistryUtilsModule, transformRegistryImports, type RegistryImportProjectionOptions } from './project-imports.js';

const CONVENTIONAL_ALIAS = /^(@[^/]*|~)\//;

export interface ProjectUtilityFile {
    readonly path: string;
    readonly exists: boolean;
}

export interface ProjectEnvironmentInfo {
    projectType: ProjectType;
    packageManager: PackageManager;
    workspaceRoot: string | null;
    hasSrc: boolean;
    isNuxt: boolean;
}

interface ProjectResolutionState {
    readonly env: ProjectEnvironmentInfo;
    readonly tsConfig: ResolvedTsConfig | null;
}

export interface ProjectContextOptions {
    fs?: FileSystemAdapter;
    configOverride?: BrutalistConfig | null;
    optionalConfig?: boolean;
    registryClient?: RegistryClient;
}

function validateProjectConfigOverride(config: BrutalistConfig): void {
    try {
        validateBrutalistConfig(config);
    } catch (error) {
        throw new CliError(`Invalid project configuration: ${error instanceof Error ? error.message : String(error)}`, {
            code: 'CONFIG_INVALID',
            cause: error,
        });
    }
}

export class ProjectContext {
    readonly cwd: string;
    readonly fs: FileSystemAdapter;
    readonly auditLog: AuditLogStorage;

    private resolution: ProjectResolutionState;
    private readonly loadOptions: ProjectContextOptions;
    private _config?: BrutalistConfig;
    private _registryClient?: RegistryClient;
    private _aliasesCache?: AliasConfig;
    private _componentsDirCache?: string;

    private constructor(
        cwd: string,
        fsAdapter: FileSystemAdapter,
        env: ProjectEnvironmentInfo,
        tsConfig: ResolvedTsConfig | null,
        config: BrutalistConfig | undefined,
        options: ProjectContextOptions,
    ) {
        this.cwd = path.resolve(cwd);
        this.fs = fsAdapter;
        this.resolution = { env, tsConfig };
        this._config = config;
        this.loadOptions = { ...options, fs: fsAdapter };
        this._registryClient = options.registryClient;
        this.auditLog = new AuditLogStorage({ fs: fsAdapter, cwd: this.cwd });
    }

    get registry(): RegistryClient {
        return this.getRegistryClient();
    }

    public getRegistryClient(overrides?: Partial<RegistryClientOptions>): RegistryClient {
        if (!this._registryClient || overrides) {
            const client = new RegistryClient({
                sources: this._config?.registries,
                requireSignature: this._config?.requireSignature,
                trustedPublicKeys: this._config?.trustedPublicKeys,
                fsAdapter: this.fs,
                ...overrides,
            });
            if (!overrides) {
                this._registryClient = client;
            }
            return client;
        }
        return this._registryClient;
    }

    get config(): BrutalistConfig | undefined {
        return this._config;
    }

    get env(): ProjectEnvironmentInfo {
        return this.resolution.env;
    }

    get tsConfig(): ResolvedTsConfig | null {
        return this.resolution.tsConfig;
    }

    get isConfigured(): boolean {
        return this._config !== undefined;
    }

    requireConfig(): BrutalistConfig {
        if (!this._config) {
            throw missingConfigError(this.cwd);
        }
        return this._config;
    }

    static async load(cwd: string = process.cwd(), options: ProjectContextOptions = {}): Promise<ProjectContext> {
        const ctx = await this.loadUninitialized(cwd, options);
        ctx.requireConfig();
        return ctx;
    }

    static async loadUninitialized(cwd: string = process.cwd(), options: ProjectContextOptions = {}): Promise<ProjectContext> {
        const fsAdapter = options.fs ?? new DiskFileSystemAdapter();
        const resolvedCwd = path.resolve(cwd);

        const [projectType, packageManager, workspaceRoot, tsConfig] = await Promise.all([
            detectProjectType(resolvedCwd, fsAdapter),
            detectPackageManager(resolvedCwd, fsAdapter),
            detectWorkspaceRoot(resolvedCwd, fsAdapter),
            readTsConfig(resolvedCwd, fsAdapter),
        ]);

        const hasSrc = await fsAdapter.pathExists(path.join(resolvedCwd, 'src'));
        const isNuxt = projectType === 'nuxt';

        const env: ProjectEnvironmentInfo = {
            projectType,
            packageManager,
            workspaceRoot,
            hasSrc,
            isNuxt,
        };

        let config = options.configOverride ?? undefined;
        if (options.configOverride === undefined) {
            try {
                config = await readConfigOptional(resolvedCwd, fsAdapter) ?? undefined;
            } catch (error) {
                if (!options.optionalConfig || !(error instanceof CliError) || error.code !== 'CONFIG_INVALID') throw error;
            }
        }

        if (options.configOverride != null) validateProjectConfigOverride(options.configOverride);
        return new ProjectContext(resolvedCwd, fsAdapter, env, tsConfig, config, options);
    }

    /** 重新加载项目解析状态，并沿用调用方指定的配置来源。 */
    reload(): Promise<ProjectContext> {
        return ProjectContext.loadUninitialized(this.cwd, this.loadOptions);
    }

    bindConfig(config: BrutalistConfig, options: { source?: 'project' | 'override'; resolution?: ProjectResolutionState } = {}): void {
        validateProjectConfigOverride(config);
        this._config = config;
        this.loadOptions.configOverride = options.source === 'project' ? undefined : config;
        if (options.resolution) {
            const { env, tsConfig } = options.resolution;
            this.resolution = { env, tsConfig };
        }
        this.clearDerivedCaches();
    }

    private clearDerivedCaches(): void {
        this._registryClient = this.loadOptions.registryClient;
        this._aliasesCache = undefined;
        this._componentsDirCache = undefined;
    }

    async resolveTargetPath(registryPath: string): Promise<string> {
        const config = this.requireConfig();
        const sharedBase = config.sharedBase;
        let resolved: string;

        if (registryPath.startsWith(REGISTRY_PATH_PREFIXES.assets)) {
            const base = sharedBase ? await this.resolveAliasPath(sharedBase) : await this.resolveByProjectType('');
            resolved = path.join(base, registryPath);
        } else if (registryPath.startsWith(REGISTRY_PATH_PREFIXES.components)) {
            const relative = registryPath.slice(REGISTRY_PATH_PREFIXES.components.length);
            const aliasPath = await this.resolveAliasPath(config.aliases.components);
            resolved = path.join(aliasPath, relative);
        } else if (registryPath.startsWith(REGISTRY_PATH_PREFIXES.composables)) {
            const relative = registryPath.slice(REGISTRY_PATH_PREFIXES.composables.length);
            if (sharedBase) {
                const aliasPath = await this.resolveAliasPath(sharedBase);
                resolved = path.join(aliasPath, 'hooks', relative);
            } else {
                const aliasPath = await this.resolveAliasPath(config.aliases.composables);
                resolved = path.join(aliasPath, relative);
            }
        } else if (registryPath.startsWith(REGISTRY_PATH_PREFIXES.locales)) {
            const relative = registryPath.slice(REGISTRY_PATH_PREFIXES.locales.length);
            const composablesAlias = config.aliases.composables ?? config.aliases.utils.replace(/\/utils$/, '/composables');
            const localesAlias = config.aliases.locales ?? `${path.posix.dirname(composablesAlias)}/locales`;
            resolved = await this.resolveAliasPath(`${localesAlias}/${relative}`);
        } else if (registryPath.startsWith(REGISTRY_PATH_PREFIXES.directives)) {
            const relative = registryPath.slice(REGISTRY_PATH_PREFIXES.directives.length);
            const composablesAlias = config.aliases.composables ?? config.aliases.utils.replace(/\/utils$/, '/composables');
            const directivesAlias = config.aliases.directives ?? `${path.posix.dirname(composablesAlias)}/directives`;
            resolved = await this.resolveAliasPath(`${directivesAlias}/${relative}`);
        } else if (registryPath.startsWith(REGISTRY_PATH_PREFIXES.types)) {
            const relative = registryPath.slice(REGISTRY_PATH_PREFIXES.types.length);
            const aliasPath = sharedBase
                ? await this.resolveAliasPath(sharedBase)
                : path.dirname(await this.resolveAliasPath(config.aliases.composables));
            resolved = path.join(aliasPath, 'types', relative);
        } else if (isRegistryUtilsModule(registryPath)) {
            resolved = await this.resolveUtilsFilePath();
        } else if (registryPath.startsWith(REGISTRY_PATH_PREFIXES.lib)) {
            const relative = registryPath.slice(REGISTRY_PATH_PREFIXES.lib.length);
            if (sharedBase) {
                const aliasPath = await this.resolveAliasPath(sharedBase);
                resolved = path.join(aliasPath, 'lib', relative);
            } else {
                const aliasPath = await this.resolveAliasPath(config.aliases.utils);
                resolved = path.join(path.dirname(aliasPath), relative);
            }
        } else {
            resolved = path.join(this.cwd, registryPath);
        }

        await this.assertSafePath(resolved);
        return resolved;
    }

    async assertSafePath(targetPath: string, rootDir: string = this.cwd): Promise<void> {
        const isSafe = await isSafePath(targetPath, rootDir, this.fs);
        if (!isSafe) {
            const scopeLabel = rootDir === this.cwd ? 'project' : 'components';
            throw new CliError(`Security Error: Resolved path "${targetPath}" is outside the ${scopeLabel} directory.`, {
                code: 'PATH_UNSAFE',
                exitCode: 2,
            });
        }
    }

    async resolveComponentsDir(): Promise<string> {
        return this.resolveAliasPath(this.requireConfig().aliases.components);
    }

    async resolveComponentDir(componentName: string): Promise<string> {
        const componentsDir = await this.resolveComponentsDir();
        const target = path.resolve(componentsDir, componentName);
        await this.assertSafePath(target, componentsDir);

        const uiTarget = path.resolve(componentsDir, 'ui', componentName);
        if (await this.fs.pathExists(uiTarget)) {
            await this.assertSafePath(uiTarget, componentsDir);
            return uiTarget;
        }

        return target;
    }

    private async resolveUtilsBasePath(): Promise<string> {
        const config = this.requireConfig();
        return config.sharedBase
            ? path.join(await this.resolveAliasPath(config.sharedBase), 'utils')
            : this.resolveAliasPath(config.aliases.utils);
    }

    async resolveUtilsFilePath(): Promise<string> {
        return (await this.resolveProjectUtilityFile()).path;
    }

    async resolveProjectUtilityFile(): Promise<ProjectUtilityFile> {
        const basePath = await this.resolveUtilsBasePath();
        const hasExtension = UTILS_FILE_EXTENSIONS.includes(path.extname(basePath));
        const candidates = hasExtension
            ? [basePath]
            : UTILS_FILE_EXTENSIONS.map(extension => basePath + extension);
        for (const candidate of candidates) {
            if (await this.fs.pathExists(candidate)) {
                await this.assertSafePath(candidate);
                return { path: candidate, exists: true };
            }
        }
        const isJavaScriptProject = !hasExtension
            && await this.fs.pathExists(path.join(this.cwd, CONFIG_FILES.tsconfig[1]))
            && !await this.fs.pathExists(path.join(this.cwd, CONFIG_FILES.tsconfig[0]));
        const target = isJavaScriptProject ? basePath + '.js' : candidates[0];
        await this.assertSafePath(target);
        return { path: target, exists: false };
    }

    async resolveStyleFilePath(): Promise<string> {
        if (this._config?.tailwind?.css) {
            return this.resolveAliasPath(this._config.tailwind.css.trim());
        }
        const locations = CSS_LOCATIONS[this.env.projectType];
        for (const loc of locations) {
            const fullPath = path.join(this.cwd, loc);
            if (await this.fs.pathExists(fullPath)) {
                return fullPath;
            }
        }
        return path.join(this.cwd, locations[0] ?? 'src/index.css');
    }

    async resolveAliasPath(alias: string, tsConfig = this.tsConfig): Promise<string> {
        const candidates = getTsConfigPathCandidates(alias, this.cwd, tsConfig);
        let resolvedPath = candidates[0];
        for (const candidate of candidates) {
            if (await this.fs.pathExists(candidate)) {
                resolvedPath = candidate;
                break;
            }
        }

        if (resolvedPath === undefined) {
            const relativePath = alias.replace(CONVENTIONAL_ALIAS, '');
            resolvedPath = relativePath === alias
                ? path.resolve(this.cwd, alias)
                : await this.resolveByProjectType(relativePath);
        }
        await this.assertSafePath(resolvedPath);
        return resolvedPath;
    }

    private async resolveByProjectType(relativePath: string): Promise<string> {
        const projectTypeToBase: Record<ProjectType, string> = {
            'vite-vue-src': 'src',
            'vite-vue': '',
            nuxt: '',
            unknown: (await this.fs.pathExists(path.join(this.cwd, 'src'))) ? 'src' : '',
        };
        const base = projectTypeToBase[this.env.projectType];
        return path.join(this.cwd, base, relativePath);
    }

    hasExactUtilsAlias(): boolean {
        const { aliases, sharedBase } = this.requireConfig();
        const paths = this.tsConfig?.compilerOptions?.paths;
        return !sharedBase && paths !== undefined && Object.hasOwn(paths, aliases.utils)
            && getTsConfigPathCandidates(aliases.utils, this.cwd, this.tsConfig).length > 0;
    }

    async resolvesModuleAlias(specifier: string, target: string, installedFile = target): Promise<boolean> {
        const [mapped] = getTsConfigPathCandidates(specifier, this.cwd, this.tsConfig);
        if (mapped) return mapped === target || mapped === installedFile;

        const conventional = CONVENTIONAL_ALIAS.exec(specifier);
        if (conventional) {
            const prefix = conventional[0];
            // A declared alias can restrict the paths available under a conventional prefix.
            if (Object.keys(this.tsConfig?.compilerOptions?.paths ?? {}).some(key => key.startsWith(prefix))) return false;
            const implicit = await this.resolveByProjectType(specifier.slice(prefix.length));
            return implicit === target || implicit === installedFile;
        }

        return false;
    }

    transformImports(
        content: string,
        filename = 'component.vue',
        record?: (original: string, projected: string) => void,
        options?: Omit<RegistryImportProjectionOptions, 'exactUtilsAlias'>,
    ): string {
        const { aliases, sharedBase } = this.requireConfig();
        return transformRegistryImports(content, filename, aliases, sharedBase, record, undefined, {
            ...options,
            exactUtilsAlias: this.hasExactUtilsAlias(),
        });
    }

    resolveImportAlias(content: string, filename = 'component.vue'): string {
        return this.transformImports(content, filename);
    }

    async getInstalledComponentNames(): Promise<string[]> {
        const scanner = new ComponentScanner(this);
        return scanner.getInstalledNames();
    }

    async getInstalledComponentInfos(): Promise<InstalledComponentInfo[]> {
        const scanner = new ComponentScanner(this);
        return scanner.getInstalledInfos();
    }

    toRelativePosixPath(absolutePath: string): string {
        return path.relative(this.cwd, absolutePath).replace(/\\/g, '/');
    }

    async isSafePath(targetPath: string): Promise<boolean> {
        return isSafePath(targetPath, this.cwd, this.fs);
    }

    createTransaction(): FileTransaction {
        return new FileTransaction(this.fs, this.cwd);
    }

    // Static Helpers & Compatibility
    static extractScriptBlocks(content: string): Array<{ start: number; end: number; code: string }> {
        const desc = SfcAstEngine.parse(content);
        const blocks: Array<{ start: number; end: number; code: string }> = [];
        if (desc.isSfc && (desc.script || desc.scriptSetup)) {
            if (desc.script) blocks.push({ start: desc.script.startOffset, end: desc.script.endOffset, code: desc.script.content });
            if (desc.scriptSetup) blocks.push({ start: desc.scriptSetup.startOffset, end: desc.scriptSetup.endOffset, code: desc.scriptSetup.content });
        } else {
            blocks.push({ start: 0, end: content.length, code: content });
        }
        return blocks;
    }

    static clearProjectTypeCache(): void {
        clearProjectTypeCache();
    }

    static async detectProjectType(cwd: string, fsAdapter: FileSystemAdapter): Promise<ProjectType> {
        return detectProjectType(cwd, fsAdapter);
    }

    static async detectPackageManager(cwd: string, fsAdapter: FileSystemAdapter): Promise<PackageManager> {
        return detectPackageManager(cwd, fsAdapter);
    }

    static async detectWorkspaceRoot(cwd: string, fsAdapter: FileSystemAdapter): Promise<string | null> {
        return detectWorkspaceRoot(cwd, fsAdapter);
    }

    static async readTsConfig(cwd: string, fsAdapter: FileSystemAdapter): Promise<TsConfig | null> {
        return readTsConfig(cwd, fsAdapter);
    }
}
