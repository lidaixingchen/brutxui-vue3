import type { CURRENT_CONFIG_VERSION, DEFAULT_CONFIG_STYLE } from './constants.js';

export type RegistryFileType =
    | 'registry:ui'
    | 'registry:hook'
    | 'registry:lib'
    | 'registry:directive';

export interface RegistryFile {
    path: string;
    content: string;
    type: RegistryFileType;
}

export type ComponentCategory =
    | 'action'
    | 'data-display'
    | 'feedback'
    | 'form'
    | 'layout'
    | 'navigation'
    | 'overlay'
    | 'utility'
    | 'visual-effect'
    | 'marketing';

export interface RegistryItem {
    $schema?: string;
    name: string;
    type: RegistryFileType;
    title: string;
    description: string;
    category?: ComponentCategory;
    examples?: string[];
    status?: 'stable' | 'legacy' | 'deprecated';
    replacement?: string;
    dependencies: string[];
    devDependencies?: string[];
    registryDependencies: string[];
    files: RegistryFile[];
    tailwind: Record<string, unknown>;
    cssVars: Record<string, unknown>;
    integrity: string;
}

export interface RegistryItemSnapshot {
    item: RegistryItem;
    source: string;
    version?: string;
    baseSource?: string;
}


export type ProjectType =
    | 'vite-vue'
    | 'vite-vue-src'
    | 'nuxt'
    | 'unknown';

export type PackageManager = 'pnpm' | 'yarn' | 'bun' | 'npm';

/**
 * 受信任的 manifest 签名公钥。
 * publicKey 为 base64 编码的 SPKI DER 格式 Ed25519 公钥。
 * status 用于标识密钥生命周期，便于轮换与撤销审计。
 */
export interface TrustedPublicKey {
    keyId: string;
    /** base64 编码的 SPKI DER 格式公钥 */
    publicKey: string;
    /** 密钥状态：active / rotated / revoked */
    status?: 'active' | 'rotated' | 'revoked';
    /** 备注（来源、用途等） */
    note?: string;
}

export interface TsConfig {
    compilerOptions?: {
        baseUrl?: string;
        paths?: Record<string, string[]>;
    };
}

/**
 * 路径别名配置（components.json 的 aliases 字段）。
 *
 * 路径语义约定：
 * - 推荐写法为 `@/` 或 `~/` 前缀别名（如默认值 '@/components'、'@/lib/utils'），
 *   由 resolveAliasPath 依据 tsconfig paths 或项目类型（src/ 根）解析；
 * - 也支持相对项目根的普通路径（如 'src/components'），此时直接相对 cwd 解析；
 * - 禁止通配符（`*`）与绝对路径（`/` 开头）：仅 tsconfig paths 的 key 侧使用 `*`，
 *   本字段为字面别名值，解析结果必须落在项目目录内，否则 resolveAliasPath 抛错。
 */
export interface AliasConfig {
    /** 组件目录别名，如 '@/components' */
    components: string;
    /** 工具函数目录别名，如 '@/lib/utils' */
    utils: string;
    /** 组合式函数目录别名，如 '@/composables' */
    composables: string;
    /** 语言包目录别名，如 '@/locales'（可选） */
    locales?: string;
    /** 自定义指令目录别名，如 '@/directives'（可选） */
    directives?: string;
}

export interface TailwindConfig {
    config: string;
    css: string;
    tokensFile?: string;
}

export type WorkspaceMode = 'standalone' | 'shared-package' | 'app-local' | 'hybrid';

export interface WorkspacePackageInfo {
    readonly name: string;
    readonly rootDir: string;
    readonly relativeDir: string;
    readonly isRoot: boolean;
    readonly role: 'shared-ui' | 'shared-utils' | 'app' | 'tooling' | 'unknown';
    readonly hasComponentsConfig: boolean;
    readonly packageJson: Record<string, unknown>;
}

export interface WorkspaceTopology {
    readonly isMonorepo: boolean;
    readonly workspaceRoot: string;
    readonly packageManager: PackageManager;
    readonly packages: ReadonlyMap<string, WorkspacePackageInfo>;
    readonly sharedUiPackage?: WorkspacePackageInfo;
    readonly sharedUtilsPackage?: WorkspacePackageInfo;
}

export interface BrutalistWorkspaceConfig {
    readonly mode?: WorkspaceMode;
    readonly targetPackage?: string;
    readonly sharedUtilsPackage?: string;
    readonly installDependenciesTo?: 'targetPackage' | 'caller' | 'both';
}

export interface BrutalistConfig {
    $schema: string;
    $version: typeof CURRENT_CONFIG_VERSION;
    style: typeof DEFAULT_CONFIG_STYLE;
    tailwind: TailwindConfig;
    aliases: AliasConfig;
    sharedBase?: string;
    workspace?: BrutalistWorkspaceConfig;
    /**
     * 多 registry 源：主源 + 镜像列表，CLI 按序 fallback。
     * 未配置时回退到 DEFAULT_REGISTRY_SOURCES。
     * 命令行 --registry 临时覆盖整个列表。
     */
    registries?: string[];
    /**
     * 严格签名模式：为 true 时强制 manifest 签名校验。
     * 优先级低于 BRUTX_REQUIRE_SIGNATURE 环境变量与 --require-signature flag，
     * 用于团队在项目中声明强制验签，旧版本 components.json 缺省时静默兼容。
     */
    requireSignature?: boolean;
    /**
     * 项目级追加信任公钥：在官方 Root 公钥之外追加信任。
     * 未配置时回退到 BRUTX_REGISTRY_PUBLIC_KEYS 环境变量，再回退到官方内置公钥。
     */
    trustedPublicKeys?: TrustedPublicKey[];
    /**
     * 自定义诊断规则插件列表。
     * 支持本地相对路径（如 "./scripts/my-rule.ts"）或 npm 包（如 "@org/brutx-rules"）。
     */
    plugins?: string[];
    /**
     * 规则严重级别调优与开关映射表。
     * 键为 ruleId（如 "tailwind.tokens" 或 "custom.no-global-store"），
     * 值为 "off"（禁用）、"warn"（警告）或 "error"（错误）。
     */
    rules?: Record<string, RuleSeverity>;
}

export type RuleSeverity = 'off' | 'warn' | 'error';

/**
 * 解析后的 registry 源描述。
 * 用于 doctor 健康检查与日志输出。
 */
export interface RegistrySourceStatus {
    url: string;
    reachable: boolean;
    /** 离线模式下跳过探测时为 true。 */
    skipped?: boolean;
    latencyMs?: number;
    error?: string;
}

export interface InitOptions {
    yes?: boolean;
    defaults?: boolean;
    cwd?: string;
    force?: boolean;
    silent?: boolean;
    vscode?: boolean;
    workspaceRoot?: string;
    packageManager?: PackageManager;
}

export type CreateTemplate = 'default' | 'nuxt';

export interface CreateOptions {
    template?: CreateTemplate;
    packageManager?: PackageManager;
    cwd?: string;
    yes?: boolean;
}

/**
 * 各命令共享的 CLI 选项基础接口（单一来源）。
 * cwd/silent/registry/cache/offline/json/dryRun 等公共字段在此声明一次，
 * 命令特有字段在各命令接口中声明并 extends 本接口，避免逐命令重复导致漂移。
 */
export interface BaseCommandOptions {
    /** 工作目录，默认 process.cwd() */
    cwd?: string;
    /** 静默模式：抑制输出与交互提示 */
    silent?: boolean;
    /** registry 源覆盖（HTTP URL 或本地目录路径） */
    registry?: string;
    /** 是否使用缓存（默认 true；false 时强制直连 registry） */
    cache?: boolean;
    /** 离线模式：只读缓存、禁止网络请求 */
    offline?: boolean;
    /** JSON 结构化输出 */
    json?: boolean;
    /** 演练模式：模拟执行但不实际写入磁盘 */
    dryRun?: boolean;
}

export interface AddOptions extends BaseCommandOptions {
    all?: boolean;
    overwrite?: boolean;
    merge?: boolean;
    path?: string;
    yes?: boolean;
    vscode?: boolean;
    filter?: string;
    shared?: boolean;
}

export type ReporterType = 'pretty' | 'github' | 'json' | 'sarif' | 'junit';
export type FailOnLevel = 'error' | 'warn' | 'drift';

export interface DoctorOptions extends BaseCommandOptions {
    fix?: boolean;
    yes?: boolean;
    fixOnly?: string;
    category?: string;
    rule?: string;
    reporter?: ReporterType;
    ci?: boolean;
    failOn?: FailOnLevel;
    outputFile?: string;
    /** 生成用户项目 SBOM（CycloneDX 格式）后退出，不运行常规检查 */
    sbom?: boolean;
    /** SBOM 输出文件路径，默认 ./brutx-sbom.json */
    sbomOutput?: string;
}

export interface DiffOptions extends BaseCommandOptions {
    components?: string[];
    all?: boolean;
}

export interface UpdateOptions extends BaseCommandOptions {
    components?: string[];
    all?: boolean;
    yes?: boolean;
    acrossVersions?: boolean;
    ours?: boolean;
    theirs?: boolean;
    force?: boolean;
    ci?: boolean;
}

export interface ListOptions extends BaseCommandOptions {
    checkUpdates?: boolean;
}

/** info 命令选项：无特有字段，直接复用公共选项 */
export type InfoOptions = BaseCommandOptions;

export interface RemoveOptions extends BaseCommandOptions {
    yes?: boolean;
}

/**
 * 从 InstalledComponentManifest（单一事实来源）派生的、Info 消费的字段子集。
 * 本地手工组件可能无 manifest 记录，故共享字段在 Info 中一律可选（Partial 化）；
 * 新增 Manifest 字段且 Info 需要消费时，扩展本 Pick 而非在 Info 中重复声明，
 * 避免两处并行结构字段漂移（字段名与必填性以 Manifest 为准）。
 */
type ManifestInfoFields = Pick<
    InstalledComponentManifest,
    | 'registrySource'
    | 'integrity'
    | 'installedAt'
    | 'category'
    | 'examples'
    | 'status'
    | 'replacement'
    | 'registryDependencies'
    | 'version'
>;

export interface InstalledComponentInfo extends Partial<ManifestInfoFields> {
    name: string;
    files: string[];
    dependencies: string[];
    latestIntegrity?: string;
    updateAvailable?: boolean;
    updateCheckError?: string;
    manifestFiles?: string[];
    pendingFiles?: string[];
    pendingNpmDependencies?: string[];
    managed?: boolean;
}

/** 受支持的 manifest 版本（显式字面量联合，新增版本时手动扩展，如 `1 | 2`）。 */
export type ManifestVersion = 1;

/**
 * 当前受支持的 .brutx/manifest.json 版本。
 * 类型锚定 ManifestVersion 联合：新增版本时同步扩展联合，并在 manifest.ts 解析层实现对应迁移/校验。
 */
export const MANIFEST_VERSION: ManifestVersion = 1 as const;

export interface BrutxManifest {
    version: ManifestVersion;
    components: Record<string, InstalledComponentManifest>;
}

export interface RegistrySnapshot {
    readonly source: string;
    readonly resolvedUrl: string;
    readonly name: string;
    readonly schemaVersion: number;
    readonly registryVersion: string;
    readonly releaseTag?: string;
    readonly gitCommit: string | null;
    readonly digest: string;
    readonly itemCount: number;
    readonly itemIntegrities: ReadonlyMap<string, string>;
    readonly trusted: boolean;
}

export interface BaselineRegistrySelection {
    registrySource: string;
    /** 通过版本说明符选择版本时的基准注册表源 */
    registryBaseSource?: string;
    version?: string;
    integrity: string;
}

export interface BaselineFileProjection {
    readonly registryPath: string;
    readonly imports?: Readonly<Record<string, string>>;
}

export interface PendingMergeConflict {
    kind: 'markers' | 'deleted';
    /** 产生冲突时的项目路径投影，用于合并解决冲突后的后续上游变更。 */
    upstream?: string;
}

export interface NpmDependencyTarget {
    path: string;
    packageName?: string;
}

export interface NpmDependencyWorkspace extends NpmDependencyTarget {
    /** 默认安装的目标身份保存至待安装依赖全部处理完成。 */
    pendingOnly?: true;
}

export type InstalledFileSource = 'baseline' | 'snapshot' | 'unavailable';

export interface InstalledComponentManifest extends BaselineRegistrySelection {
    name: string;
    /** 项目相对路径对应的实际安装内容来源。早期记录可缺省，无法确证的旧归属标为 unavailable。 */
    installedFiles?: Record<string, InstalledFileSource>;
    installedAt: string;
    files: string[];
    dependencies: string[];
    registryDependencies: string[];
    category?: RegistryItem['category'];
    examples: string[];
    status?: RegistryItem['status'];
    replacement?: string;
    baselines?: Record<string, string>;
    /** 仍待应用所选注册表版本的项目相对路径。 */
    pendingFiles?: string[];
    mergeConflicts?: Record<string, PendingMergeConflict>;
    /** 上次明确保留本地删除时，对应文件的上游投影内容。 */
    acceptedDeletions?: Record<string, string>;
    /** 工作区根相对于组件清单所属项目的路径及根包名称。 */
    npmDependencyWorkspace?: NpmDependencyWorkspace;
    /** 组件的 npm 依赖安装目标，路径相对于工作区根目录。 */
    npmDependencyTargets?: NpmDependencyTarget[];
    pendingNpmDependencies?: string[];
    /** 对尚未装齐的 npm 依赖，记录余下目标包相对于工作区根目录的路径。 */
    pendingNpmDependencyTargets?: Record<string, string[]>;
    /** 与组件当前注册表版本不同的逐文件基线来源。 */
    baselineSources?: Record<string, BaselineRegistrySelection>;
    /** 安装基线的逐文件注册表路径与原始导入投影。 */
    baselineProjections?: Record<string, BaselineFileProjection>;
}

export type CheckStatus = 'pass' | 'warn' | 'error';

export enum FixId {
    InjectCssTokens = 'inject-css-tokens',
    CreateComponentsDir = 'create-components-dir',
    CreateUtilsFile = 'create-utils-file',
    AddCnFunction = 'add-cn-function',
    RestoreIntegrity = 'restore-integrity',
    RemoveOrphans = 'remove-orphans',
}

export interface CheckResult {
    name: string;
    status: CheckStatus;
    message: string;
    fixId?: FixId;
    fixDescription?: string;
    componentName?: string;
}

export type DiffFileStatus = 'unchanged' | 'modified' | 'added' | 'removed';

export interface FileDiff {
    path: string;
    status: DiffFileStatus;
    patch?: string;
}

export type DiffComponentStatus = 'up-to-date' | 'modified' | 'not-installed' | 'local-only' | 'registry-unreachable';
export type DiffIntegrityStatus = 'unknown' | 'current' | 'outdated';

export interface DiffResult {
    component: string;
    status: DiffComponentStatus;
    files: FileDiff[];
    dependencyDeclarationsChanged?: boolean;
    installedIntegrity?: string;
    latestIntegrity?: string;
    integrityStatus?: DiffIntegrityStatus;
    registrySource?: string;
    installedAt?: string;
    registryError?: string;
}

/**
 * registry-manifest.json 的摘要（CLI 侧消费的字段子集）。
 * 用于缓存版本绑定：registry 版本变化时旧缓存条目自动跳过。
 * integrity 为必填契约：manifest 自身完整性哈希（v2.2 补强），
 * CLI 拉取后必须先校验，缺失即视为无效 manifest（解析层降级为不信任）。
 */
export interface RegistryManifestSummary {
    registryVersion: string;
    integrity: string;
}
