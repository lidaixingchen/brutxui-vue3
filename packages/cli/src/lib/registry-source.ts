import { MANIFEST_FILENAME } from 'brutx-shared-vue';
import { DEFAULT_REGISTRY_SOURCES } from './constants.js';
import { isOfflineMode } from './storage/cache-storage.js';
import { CliError } from './error.js';
import { logger } from './logger.js';
import { hedgedRace } from './resilience/hedged-race.js';
import { fetchWithOriginScopedHeaders } from './resilience/resilient-fetch.js';
import { RegistrySourceTracker } from './resilience/source-tracker.js';
import type { FileSystemAdapter } from './fs/index.js';
import type { BrutalistConfig, InstalledComponentManifest, RegistryItemSnapshot, RegistrySourceStatus } from './types.js';

/**
 * 多 registry 源与离线韧性
 *
 * 解析优先级（高 → 低）：
 *   1. 命令行 --registry（覆盖整个源列表）
 *   2. components.json 的 registries 数组（主源 + 镜像）
 *   3. DEFAULT_REGISTRY_SOURCES（GitHub Release 资产，releases/latest/download）
 *
 * 离线模式（BRUTX_OFFLINE=1 或 --offline）：
 *   - 不发网络请求，只读缓存
 *   - TTL 过期也复用（但调用方必须通过 integrity 校验）
 *   - 默认多源下依次尝试各源缓存，全部未命中才抛 REGISTRY_OFFLINE_UNAVAILABLE
 *
 * 认证：
 *   - BRUTX_REGISTRY_TOKEN → 注入 Authorization: Bearer <token>
 *   - BRUTX_REGISTRY_HEADERS → JSON 格式额外 header（覆盖 token）
 *   - 仅对 http(s):// 源生效；本地文件源不注入
 */

const TOKEN_ENV = 'BRUTX_REGISTRY_TOKEN';
const HEADERS_ENV = 'BRUTX_REGISTRY_HEADERS';
const OFFLINE_ENV = 'BRUTX_OFFLINE';
const REGISTRY_PROBE_TIMEOUT_MS = 10000;

export const defaultRegistrySourceTracker = new RegistrySourceTracker();

export function resetRegistrySourceTracker(): void {
    defaultRegistrySourceTracker.reset();
}

/**
 * 返回按优先级排列的 registry 源列表。
 * - override 非空时只返回 [override]
 * - 否则取 config.registries（过滤空串）
 * - 都没有时返回 DEFAULT_REGISTRY_SOURCES 副本（GitHub Release 资产）
 */
export function resolveRegistrySources(
    config: BrutalistConfig | null,
    override?: string,
): string[] {
    if (override !== undefined) {
        const trimmed = override.trim();
        if (trimmed.length === 0) {
            // 显式传空串（如 --registry ''）是参数错误，静默回退默认源会掩盖问题
            throw new CliError('Registry override cannot be empty.', { code: 'INVALID_REGISTRY' });
        }
        return [trimmed];
    }
    const fromConfig = config?.registries?.filter(url => typeof url === 'string' && url.length > 0);
    if (fromConfig && fromConfig.length > 0) {
        return fromConfig;
    }
    return [...DEFAULT_REGISTRY_SOURCES];
}

export function missingRegistryBaseSource(name: string, source: string): CliError {
    return new CliError(
        `Component "${name}" uses registry source ${source} without a recorded base registry. Pass --registry <base-registry> to select a different version.`,
        { code: 'INVALID_REGISTRY' },
    );
}

export function hasDependencyDeclarationChanges(
    installed: { dependencies?: readonly string[]; registryDependencies?: readonly string[] },
    target: { dependencies?: readonly string[]; registryDependencies?: readonly string[] },
): boolean {
    const differ = (before: readonly string[] = [], after: readonly string[] = []) => {
        const existing = new Set(before);
        return existing.size !== new Set(after).size || after.some(dependency => !existing.has(dependency));
    };
    return differ(installed.dependencies, target.dependencies)
        || differ(installed.registryDependencies, target.registryDependencies);
}

export function isRegistrySelectionOnlyUpdate(
    entry: InstalledComponentManifest | undefined,
    snapshot: RegistryItemSnapshot | undefined,
): boolean {
    if (!entry || !snapshot || entry.pendingFiles?.length || entry.integrity !== snapshot.item.integrity) return false;

    const installedVersion = entry.version ?? 'latest';
    const selectedVersion = snapshot.version ?? 'latest';
    return (installedVersion !== 'latest' || selectedVersion !== 'latest')
        && (installedVersion !== selectedVersion || entry.registrySource !== snapshot.source
            || entry.registryBaseSource !== snapshot.baseSource);
}

/**
 * 全局离线开关：BRUTX_OFFLINE=1 或显式 --offline 均激活。
 */
export function isOfflineRequested(flagValue?: boolean): boolean {
    return flagValue === true || isOfflineMode();
}

/**
 * 为指定 registry URL 注入认证 header。
 *
 * 规则：
 *   - BRUTX_REGISTRY_HEADERS 若可解析为 JSON 对象，则完全替代默认 token header
 *   - 否则 BRUTX_REGISTRY_TOKEN 作为 Bearer token 注入
 *   - 仅对 http(s):// 源生效；本地路径源不注入
 *   - 公共 registry 也会注入（用户若设了 token，视为希望走认证）
 */
export function buildAuthHeaders(registryUrl: string): Record<string, string> {
    if (!isHttpUrl(registryUrl)) return {};

    const headersEnv = process.env[HEADERS_ENV];
    if (headersEnv) {
        try {
            const parsed = JSON.parse(headersEnv);
            if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
                // 显式校验值类型：数字/布尔/嵌套对象会被 Headers 隐式 stringify 成
                // "3"/"[object Object]"，产生非预期 header，故过滤并告警
                const headers: Record<string, string> = {};
                for (const [key, value] of Object.entries(parsed)) {
                    if (typeof value === 'string') {
                        headers[key] = value;
                    } else {
                        logger.warn(`Header "${key}" ignored: value must be a string.`);
                    }
                }
                return headers;
            }
        } catch {
            logger.debug(`BRUTX_REGISTRY_HEADERS is not valid JSON, falling back to BRUTX_REGISTRY_TOKEN.`);
        }
    }

    const token = process.env[TOKEN_ENV];
    if (token) {
        return { Authorization: `Bearer ${token}` };
    }
    return {};
}

export function isHttpUrl(str: string): boolean {
    return str.startsWith('http://') || str.startsWith('https://');
}

export function getRegistryManifestRequest(source: string, authenticate = true) {
    return {
        url: `${source}/${MANIFEST_FILENAME}`,
        headers: authenticate ? buildAuthHeaders(source) : {},
    };
}

export async function probeRegistrySource(
    source: string,
    config: BrutalistConfig | null,
    fs: FileSystemAdapter,
): Promise<RegistrySourceStatus> {
    if (!isHttpUrl(source)) {
        const reachable = await fs.pathExists(source);
        return { url: source, reachable, error: reachable ? undefined : 'Local registry path does not exist' };
    }

    const start = Date.now();
    try {
        const { url, headers } = getRegistryManifestRequest(source, config?.registries?.includes(source) ?? false);
        const response = await fetchWithOriginScopedHeaders(url, {
            method: 'HEAD', headers, signal: AbortSignal.timeout(REGISTRY_PROBE_TIMEOUT_MS),
        });
        return {
            url: source,
            reachable: response.ok,
            latencyMs: Date.now() - start,
            error: response.ok ? undefined : `HTTP ${response.status} ${response.statusText}`,
        };
    } catch (error) {
        return {
            url: source,
            reachable: false,
            latencyMs: Date.now() - start,
            error: error instanceof Error ? error.message : String(error),
        };
    }
}

export interface FetchWithSourcesOptions {
    readonly offline?: boolean;
    readonly tracker?: RegistrySourceTracker;
    readonly signal?: AbortSignal;
}

/**
 * 多源并发阶梯竞速与离线 fallback 执行器：
 *
 * - 离线模式：不触网，对每个源尝试读缓存；缓存未命中即抛 REGISTRY_OFFLINE_UNAVAILABLE
 * - 在线模式：基于状态机动态重排，通过 hedgedRace 阶梯并发竞速，首胜锁定并级联 abort 其余连接
 * - 全部失败时抛出聚合错误（包含签名篡改与完整性优先级透出）
 */
export async function fetchWithSources<T>(
    sources: string[],
    fetcher: (source: string, signal?: AbortSignal) => Promise<T>,
    options: FetchWithSourcesOptions = {},
): Promise<{ result: T; source: string }> {
    if (sources.length === 0) {
        throw new CliError('No registry source available.', { code: 'REGISTRY_FETCH_FAILED' });
    }

    if (options.offline) {
        // 离线模式：fetcher 实现必须先查缓存再触网，离线时不应触网。
        // 默认多源下，组件可能缓存在任一源（如 CDN 镜像），故 REGISTRY_OFFLINE_UNAVAILABLE
        // 不立即冒泡——依次尝试各源缓存，全部未命中才抛 REGISTRY_OFFLINE_UNAVAILABLE。
        let firstError: CliError | null = null;
        for (const source of sources) {
            try {
                const result = await fetcher(source);
                return { result, source };
            } catch (error) {
                // 其他错误在离线模式下同样视为该源不可用，尝试下一个
                if (firstError === null && error instanceof CliError) {
                    firstError = error;
                }
                logger.debug(`Offline source ${source} failed: ${error instanceof Error ? error.message : String(error)}`);
            }
        }
        throw new CliError(
            `All ${sources.length} registry source(s) unavailable in offline mode. ` +
            `Pre-cache components by running list --check-updates while online.`,
            { code: 'REGISTRY_OFFLINE_UNAVAILABLE', cause: firstError }
        );
    }

    const tracker = options.tracker ?? defaultRegistrySourceTracker;
    const rankedSources = tracker.rankSources(sources);

    logger.debug(`[Resilience] Starting hedged race across ${rankedSources.length} source(s): ${rankedSources.join(', ')}`);

    const raceResult = await hedgedRace<T>(
        rankedSources,
        async (source, signal) => {
            return await fetcher(source, signal);
        },
        { parentSignal: options.signal },
    );

    tracker.recordSuccess(raceResult.winningSource, raceResult.durationMs);
    logger.debug(`[Resilience] Source "${raceResult.winningSource}" won the race in ${raceResult.durationMs}ms`);

    if (raceResult.winningSource !== sources[0]) {
        logger.warn(`Primary registry source failed, fell back to: ${raceResult.winningSource}`);
    }

    return {
        result: raceResult.result,
        source: raceResult.winningSource,
    };
}

/**
 * 临时设置 BRUTX_OFFLINE 环境变量（用于把 --offline 标志透传给底层 getItem 路径）。
 * 返回还原函数，调用方在 finally 中调用以恢复原值。
 *
 * 这是为了避免在所有调用链上新增 offline 参数（侵入性太大）。
 * 底层 cache.ts / registry.ts 通过 isOfflineMode() 读取该环境变量。
 */
// 嵌套离线作用域的引用计数：多个 withOfflineScope(true) 并发/嵌套时，
// 只有最外层还原才恢复原环境变量，避免"写-删-写"互相覆盖导致状态残留
let offlineScopeCount = 0;

export function withOfflineScope(offline: boolean): () => void {
    if (!offline) return () => {};
    const previous = offlineScopeCount === 0 ? process.env[OFFLINE_ENV] : undefined;
    offlineScopeCount++;
    process.env[OFFLINE_ENV] = '1';
    return () => {
        // 防重入：重复调用同一 restore 不再递减，避免计数变负导致状态残留
        if (offlineScopeCount <= 0) return;
        offlineScopeCount--;
        if (offlineScopeCount === 0) {
            if (previous === undefined) delete process.env[OFFLINE_ENV];
            else process.env[OFFLINE_ENV] = previous;
        }
    };
}
