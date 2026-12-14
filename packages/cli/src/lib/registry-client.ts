import path from 'path';
import { fileURLToPath } from 'node:url';
import { DiskFileSystemAdapter, type FileSystemAdapter } from './fs/index.js';
import {
    INDEX_FILENAME,
    MANIFEST_FILENAME,
    REGISTRY_ITEM_SCHEMA_URL,
    RegistryIntegrityMismatchError,
    isRegistryItemFile,
    validateRegistryItem,
} from 'brutx-shared-vue';
import type { BaselineRegistrySelection, RegistryItem, RegistryItemSnapshot, RegistryManifestSummary, RegistrySnapshot, TrustedPublicKey } from './types.js';
import {
    DEFAULT_REGISTRY_SOURCES,
} from './constants.js';
import { CliError } from './error.js';
import { logger } from './logger.js';
import {
    createDefaultCacheStorage,
    isRegistryCacheReadOnly,
    type CacheStorage,
    type CacheReadResult,
} from './storage/cache-storage.js';
import { isOfflineMode } from './offline-scope.js';
import { resilientFetch } from './resilience/resilient-fetch.js';
import { RegistrySourceTracker } from './resilience/source-tracker.js';
import { hedgedRace, HedgedRaceWinnerAbort } from './resilience/hedged-race.js';
import { buildAuthHeaders, getRegistryManifestRequest, isHttpUrl, missingRegistryBaseSource, resolveRegistrySources } from './registry-source.js';
import { verifyManifestIntegrityAndSignature, loadTrustedPublicKeys } from './signature.js';
import type {
    RegistryClientOptions,
    ResolvedComponentPlan,
    FetchItemOptions,
    ResolveComponentOptions,
    ListComponentsOptions,
    HttpFetcher,
} from './registry-types.js';

const GITHUB_RAW_URL_PATTERN = /^https:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/([^/]+)\/(.*)$/;
const LATEST_RELEASE_PATH = /\/releases\/latest\/download(?=\/|$)/;
const FIXED_RELEASE_PATH = /\/releases\/download\/([^/]+)(?=\/|$)/;
const VERSION_PATH = /\/(v?\d+\.\d+(?:\.\d+)?(?:-[a-zA-Z0-9._-]+)?)$/;
const RAW_COMMIT_REF = /^[a-f0-9]{40}$/i;

interface RegistrySourceSelection {
    source: string;
    baseSource?: string;
    version?: string;
}

interface RegistryComponentSpecifier {
    name: string;
    version?: string;
}

interface RegistryItemRequest {
    key: string;
    name: string;
    sources: RegistrySourceSelection[];
    requestedTag?: string;
}

function trimTrailingSeparators(source: string, separators = '/'): string {
    let end = source.length;
    while (end > 0 && separators.includes(source[end - 1])) end--;
    return source.slice(0, end);
}

function sameRegistrySource(left: string, right: string): boolean {
    const pathSeparators = '/\\';
    return trimTrailingSeparators(left, pathSeparators) === trimTrailingSeparators(right, pathSeparators);
}

function resolveLocalRegistryDirectory(source: string): string {
    if (source.startsWith('file://')) {
        try {
            return fileURLToPath(source);
        } catch {
            return path.resolve(source.replace(/^file:\/\//, ''));
        }
    }
    return path.resolve(source);
}

function registeredLocalItemNames(names: unknown[], metadata: string): string[] {
    const components = new Set<string>();
    for (const name of names) {
        if (typeof name !== 'string' || !name.trim() || !isRegistryItemFile(`${name}.json`) || components.has(name)) {
            throw new CliError(`Invalid registry component name in ${metadata}: ${String(name)}.`, { code: 'INVALID_REGISTRY' });
        }
        assertSafeComponentName(name);
        components.add(name);
    }
    return [...components].sort();
}

function getItemRequestKey(name: string, sources: readonly RegistrySourceSelection[]): string {
    return JSON.stringify([name, sources.map(({ source, version, baseSource }) => [source, version, baseSource])]);
}

/**
 * 解析说明符为名称与版本号。
 */
export function parseComponentSpecifier(specifier: string): RegistryComponentSpecifier {
    const trimmed = specifier.trim();
    if (trimmed.length === 0) {
        throw new CliError('Component specifier cannot be empty.', { code: 'INVALID_REGISTRY' });
    }

    const separator = trimmed.indexOf('@', 1);
    const name = separator < 0 ? trimmed : trimmed.slice(0, separator);
    const version = separator < 0 ? undefined : trimmed.slice(separator + 1);
    if (version === '' || version?.includes('@') || (name.startsWith('@') && !/^@[^/]+\/.+/.test(name))) {
        throw new CliError(`Invalid component specifier "${specifier}". Use name[@version] or @scope/name[@version].`, {
            code: 'INVALID_REGISTRY',
        });
    }

    return { name, version };
}

export function assertSafeComponentName(name: string): void {
    if (
        name.length === 0 ||
        name === '.' ||
        name === '..' ||
        path.isAbsolute(name) ||
        name.includes('\\') ||
        name.includes('/../') ||
        name.startsWith('../') ||
        name.endsWith('/..')
    ) {
        throw new CliError(
            `Security Error: Path traversal detected in component name "${name}".`,
            { code: 'PATH_UNSAFE', exitCode: 2 }
        );
    }
}

function normalizeRegistryTag(version: string): string {
    return version.startsWith('v') ? version : `v${version}`;
}

function requestedRegistryTag(version?: string): string | undefined {
    return version && version !== 'latest' ? normalizeRegistryTag(version) : undefined;
}

export function isRegistryVersionAlias(
    version: string,
    installedVersion: string,
    baseSource: string | undefined,
    installedSource: string,
): boolean {
    const tag = requestedRegistryTag(version);
    if (!tag || tag !== requestedRegistryTag(installedVersion)) return false;
    if (fixedRegistryReference(installedSource)?.tag === tag) return true;
    if (!baseSource) return false;

    const selection = selectRegistrySource(baseSource.trim(), version);
    return selection?.baseSource !== undefined && sameRegistrySource(selection.source, installedSource);
}

function recordedBaseSource({ registryBaseSource, registrySource, version }: BaselineRegistrySelection): string | undefined {
    if (!registryBaseSource) return undefined;
    const selected = selectRegistrySource(registryBaseSource, version);
    return selected?.baseSource && sameRegistrySource(selected.source, registrySource) ? selected.baseSource : undefined;
}

export function getInstalledRegistryRequest(
    specifier: string,
    entry: BaselineRegistrySelection | undefined,
    registryOverride?: string,
    acrossVersions = false,
): { specifier: string; sourceOverride?: string; retainedSelection?: BaselineRegistrySelection } {
    if (!entry || registryOverride !== undefined) return { specifier, sourceOverride: registryOverride };

    const { name, version } = parseComponentSpecifier(specifier);
    const installedTag = requestedRegistryTag(entry.version);
    const baseSource = recordedBaseSource(entry);
    const fixedTag = fixedRegistryReference(entry.registrySource)?.tag;
    const requestedTag = requestedRegistryTag(version);
    if (version !== undefined && baseSource) return { specifier, sourceOverride: baseSource };
    if (fixedTag && !baseSource && (version !== undefined || acrossVersions) && requestedTag !== fixedTag) {
        throw missingRegistryBaseSource(name, entry.registrySource);
    }
    const samePin = installedTag !== undefined && (version === entry.version || (requestedTag === installedTag && fixedTag === installedTag));
    if ((!acrossVersions && version === undefined) || samePin) {
        return {
            specifier: name,
            sourceOverride: entry.registrySource,
            retainedSelection: { ...entry, registryBaseSource: baseSource },
        };
    }
    if (fixedTag && requestedTag === fixedTag) return { specifier, sourceOverride: entry.registrySource };
    if (installedTag && supportsVersionSelection(entry.registrySource) && !baseSource) {
        throw missingRegistryBaseSource(name, entry.registrySource);
    }
    return { specifier, sourceOverride: baseSource ?? entry.registrySource };
}

function assertMatchingRegistryTags(name: string, firstTag?: string, secondTag?: string): void {
    if (firstTag && secondTag && firstTag !== secondTag) {
        throw new CliError(
            `Component "${name}" was requested at conflicting versions ${firstTag} and ${secondTag}.`,
            { code: 'INVALID_REGISTRY' },
        );
    }
}

function conflictingRegistrySources(name: string, first: string, second: string): CliError {
    return new CliError(
        `Component "${name}" was resolved from conflicting registries ${first} and ${second}.`,
        { code: 'INVALID_REGISTRY' },
    );
}

function mergeRegistrySnapshots(previous: RegistryItemSnapshot | undefined, next: RegistryItemSnapshot): RegistryItemSnapshot {
    if (!previous) return next;

    const { name } = next.item;
    assertMatchingRegistryTags(name, requestedRegistryTag(previous.version), requestedRegistryTag(next.version));
    if (!sameRegistrySource(previous.source, next.source)) {
        throw conflictingRegistrySources(name, previous.source, next.source);
    }
    if (previous.baseSource && next.baseSource && !sameRegistrySource(previous.baseSource, next.baseSource)) {
        throw new CliError(
            `Component "${name}" was resolved with conflicting base registries ${previous.baseSource} and ${next.baseSource}.`,
            { code: 'INVALID_REGISTRY' },
        );
    }

    if (Boolean(previous.baseSource) !== Boolean(next.baseSource)) return next.baseSource ? next : previous;
    if (Boolean(previous.version) !== Boolean(next.version)) return next.version ? next : previous;
    return getItemRequestKey(name, [next]) < getItemRequestKey(name, [previous]) ? next : previous;
}

export function collectRegistryComponentRequests(
    specifiers: readonly string[],
): Map<string, RegistryComponentSpecifier & { specifier: string }> {
    const requests = new Map<string, RegistryComponentSpecifier & { specifier: string }>();
    for (const specifier of specifiers) {
        const { name, version } = parseComponentSpecifier(specifier);
        const previous = requests.get(name);
        const previousTag = requestedRegistryTag(previous?.version);
        const tag = requestedRegistryTag(version);
        assertMatchingRegistryTags(name, previousTag, tag);
        if (!previous || (!previousTag && tag) || (tag && version && previous.version && version < previous.version)) {
            requests.set(name, { name, version, specifier });
        }
    }
    return requests;
}

interface ManifestSummaryInternal extends RegistryManifestSummary {
    name?: string;
    schemaVersion?: number;
    releaseTag?: string;
    gitCommit?: string | null;
    digest?: string;
    itemCount?: number;
    itemIntegrities?: Record<string, string>;
    trusted: boolean;
}

function fixedRegistryReference(source: string): { tag: string; version?: string } | undefined {
    if (!isHttpUrl(source)) return undefined;
    const releaseVersion = source.match(FIXED_RELEASE_PATH)?.[1];
    if (releaseVersion) {
        return {
            tag: normalizeRegistryTag(releaseVersion),
            version: releaseVersion === 'latest' ? undefined : releaseVersion,
        };
    }
    const rawRef = source.match(GITHUB_RAW_URL_PATTERN)?.[3];
    if (rawRef) {
        if (VERSION_PATH.test(`/${rawRef}`)) return { tag: normalizeRegistryTag(rawRef), version: rawRef };
        return RAW_COMMIT_REF.test(rawRef) ? { tag: normalizeRegistryTag(rawRef) } : undefined;
    }
    const version = trimTrailingSeparators(source).match(VERSION_PATH)?.[1];
    return version === undefined ? undefined : { tag: normalizeRegistryTag(version), version };
}

function supportsVersionSelection(source: string): boolean {
    return isHttpUrl(source) && !DEFAULT_REGISTRY_SOURCES.some(defaultSource => sameRegistrySource(defaultSource, source));
}

function selectRegistrySource(baseSource: string, version?: string): RegistrySourceSelection | undefined {
    const tag = requestedRegistryTag(version);
    if (!supportsVersionSelection(baseSource)) {
        return { source: baseSource };
    }

    const fixed = fixedRegistryReference(baseSource);
    if (fixed) {
        if (tag && fixed.tag !== tag) return undefined;
        return { source: baseSource, version: tag ? version : fixed.version };
    }
    if (!tag) return { source: baseSource };

    const rawPath = baseSource.match(GITHUB_RAW_URL_PATTERN);
    let source: string;
    if (LATEST_RELEASE_PATH.test(baseSource)) {
        source = baseSource.replace(LATEST_RELEASE_PATH, `/releases/download/${tag}`);
    } else if (rawPath) {
        const [, owner, repo, , rest] = rawPath;
        source = `https://raw.githubusercontent.com/${owner}/${repo}/${tag}/${rest}`;
    } else {
        source = `${trimTrailingSeparators(baseSource)}/${tag}`;
    }

    return {
        source,
        version,
        ...(!sameRegistrySource(source, baseSource) ? { baseSource } : {}),
    };
}

function isSignalCancellation(error: unknown, signal?: AbortSignal): boolean {
    if (!signal?.aborted) return false;
    let candidate: unknown = error;
    while (candidate !== undefined) {
        if (candidate === signal.reason) return true;
        if (!(candidate instanceof Error)) return false;
        if (candidate.name === 'AbortError') return true;
        candidate = (candidate as Error & { cause?: unknown }).cause;
    }
    return false;
}

const defaultHttpFetcher: HttpFetcher = (url: string, init?: RequestInit): Promise<Response> => {
    const rawHeaders = init?.headers;
    let headers: Record<string, string> | undefined;
    if (rawHeaders) {
        if (rawHeaders instanceof Headers) {
            headers = Object.fromEntries(rawHeaders.entries());
        } else if (Array.isArray(rawHeaders)) {
            headers = Object.fromEntries(rawHeaders);
        } else {
            headers = { ...(rawHeaders as Record<string, string>) };
        }
    }
    return resilientFetch(url, {
        headers,
        signal: init?.signal as AbortSignal | undefined,
    });
};

export class RegistryClient {
    public readonly sources: readonly string[];
    public readonly requireSignature: boolean;
    public readonly trustedPublicKeys?: readonly TrustedPublicKey[];
    public readonly offline: boolean;
    public readonly useCache: boolean;
    public readonly fs: FileSystemAdapter;
    public readonly cache: CacheStorage;
    public readonly fetcher: HttpFetcher;
    public readonly tracker: RegistrySourceTracker;

    private readonly manifestCache = new Map<string, ManifestSummaryInternal | null>();
    private readonly inflightManifests = new Map<string, Promise<ManifestSummaryInternal | null>>();
    private readonly inflightItems = new Map<string, Promise<{ item: RegistryItem; source: string }>>();
    private readonly lastHitSources = new Map<string, string>();

    public getLastHitSource(name: string): string | undefined {
        return this.lastHitSources.get(name);
    }

    public constructor(options?: RegistryClientOptions) {
        this.sources = options?.sources && options.sources.length > 0
            ? [...options.sources]
            : [...DEFAULT_REGISTRY_SOURCES];
        this.requireSignature = options?.requireSignature ?? false;
        this.trustedPublicKeys = options?.trustedPublicKeys ?? loadTrustedPublicKeys();
        this.offline = options?.offline ?? isOfflineMode();
        this.useCache = options?.useCache ?? (process.env.BRUTX_NO_CACHE !== '1');
        this.fs = options?.fsAdapter ?? new DiskFileSystemAdapter();
        this.cache = options?.cacheStorage ?? createDefaultCacheStorage(this.fs);
        this.fetcher = options?.httpFetcher ?? defaultHttpFetcher;
        this.tracker = options?.tracker ?? new RegistrySourceTracker();
    }

    /**
     * 获取单个组件完整元数据及命中源信息。
     */
    public async fetchItemWithMeta(
        specifier: string,
        options?: FetchItemOptions,
    ): Promise<RegistryItemSnapshot> {
        return this.fetchRequest(this.createItemRequest(parseComponentSpecifier(specifier), options), options);
    }

    private createItemRequest(
        { name, version }: RegistryComponentSpecifier,
        options?: FetchItemOptions,
        parent?: RegistrySourceSelection,
    ): RegistryItemRequest {
        assertSafeComponentName(name);
        const requestedTag = requestedRegistryTag(version);
        if (parent?.version && !parent.baseSource && requestedTag
            && requestedTag !== requestedRegistryTag(parent.version)) {
            throw missingRegistryBaseSource(name, parent.source);
        }
        const baseSources = options?.sourceOverride === undefined ? this.sources : resolveRegistrySources(null, options.sourceOverride);
        const selections = parent
            ? [requestedTag && (!parent.version || parent.baseSource)
                ? selectRegistrySource(parent.baseSource ?? parent.source, version)
                : parent]
            : baseSources.map(source => selectRegistrySource(source, version));
        const sources = selections.filter(source => source !== undefined);
        if (!sources.length) throw missingRegistryBaseSource(name, parent?.source ?? baseSources[0]!);

        return {
            key: getItemRequestKey(name, sources),
            name,
            sources,
            requestedTag,
        };
    }

    private async fetchRequest(
        request: RegistryItemRequest,
        options?: FetchItemOptions,
    ): Promise<RegistryItemSnapshot> {
        const { name, sources } = request;
        const effectiveSources = [...new Set(sources.map(selection => selection.source))];
        const fetchItem = () => this.fetchWithSourcesPipeline(name, effectiveSources, options);
        const result = options?.signal
            ? await fetchItem()
            : await this.dedupeInflight(name, JSON.stringify(effectiveSources), fetchItem, options?.useCache ?? this.useCache);
        const selection = sources.find(candidate => candidate.source === result.source)!;
        return {
            ...result,
            ...(selection.version === undefined ? {} : { version: selection.version }),
            ...(selection.baseSource === undefined ? {} : { baseSource: selection.baseSource }),
        };
    }

    /**
     * 获取单个组件完整元数据。
     */
    public async fetchItem(specifier: string, options?: FetchItemOptions): Promise<RegistryItem> {
        const { item } = await this.fetchItemWithMeta(specifier, options);
        return item;
    }

    /**
     * 多源阶梯竞速与离线回退管线。
     */
    private async fetchWithSourcesPipeline(
        name: string,
        sources: readonly string[],
        options?: FetchItemOptions,
    ): Promise<{ item: RegistryItem; source: string }> {
        const signal = options?.signal;
        if (sources.length === 0) {
            throw new CliError('No registry source available.', { code: 'REGISTRY_FETCH_FAILED' });
        }

        if (this.offline) {
            let firstError: CliError | null = null;
            for (const source of sources) {
                try {
                    const item = await this.fetchSingleSource(name, source, options);
                    this.lastHitSources.set(name, source);
                    return { item, source };
                } catch (error) {
                    if (firstError === null && error instanceof CliError) {
                        firstError = error;
                    }
                }
            }
            throw new CliError(
                `All ${sources.length} registry source(s) unavailable in offline mode. Pre-cache components while online.`,
                { code: 'REGISTRY_OFFLINE_UNAVAILABLE', cause: firstError }
            );
        }

        if (sources.length === 1) {
            const source = sources[0];
            try {
                const item = await this.fetchSingleSource(name, source, options);
                this.lastHitSources.set(name, source);
                return { item, source };
            } catch (err) {
                if (!isSignalCancellation(err, signal)) {
                    this.tracker.recordFailure(source);
                }
                throw err;
            }
        }

        const rankedSources = this.tracker.rankSources([...sources]);
        const raceResult = await hedgedRace<RegistryItem>(
            rankedSources,
            async (source, sourceSignal) => {
                const attemptStartedAt = Date.now();
                try {
                    return await this.fetchSingleSource(name, source, { ...options, signal: sourceSignal ?? signal });
                } catch (err) {
                    if (isSignalCancellation(err, signal)) {
                        throw err;
                    }
                    if (
                        sourceSignal.reason instanceof HedgedRaceWinnerAbort &&
                        isSignalCancellation(err, sourceSignal)
                    ) {
                        this.tracker.recordCanceledByWinner(source, Date.now() - attemptStartedAt);
                    } else {
                        this.tracker.recordFailure(source);
                    }
                    throw err;
                }
            },
            { parentSignal: signal },
        );

        this.tracker.recordSuccess(raceResult.winningSource, raceResult.durationMs);
        this.lastHitSources.set(name, raceResult.winningSource);

        return {
            item: raceResult.result,
            source: raceResult.winningSource,
        };
    }

    /**
     * 从单一源（本地或远程）拉取单个组件。
     */
    private async fetchSingleSource(
        name: string,
        source: string,
        options?: FetchItemOptions,
    ): Promise<RegistryItem> {
        if (isHttpUrl(source)) {
            return await this.fetchRemoteHttp(name, source, options);
        }
        return await this.fetchLocalDisk(name, source);
    }

    /**
     * 本地文件源读取。
     */
    private async fetchLocalDisk(name: string, source: string): Promise<RegistryItem> {
        const data = await this.readLocalDisk<RegistryItem>(name, resolveLocalRegistryDirectory(source));
        this.validateItemIntegrity(data, name);
        return data;
    }

    private async readLocalDisk<T>(name: string, sourceResolved: string): Promise<T> {
        const filePath = path.resolve(sourceResolved, `${name}.json`);

        if (!filePath.startsWith(sourceResolved + path.sep)) {
            throw new CliError(
                `Security Error: Path traversal detected in component name "${name}".`,
                { code: 'PATH_UNSAFE', exitCode: 2 }
            );
        }

        if (!(await this.fs.pathExists(filePath))) {
            throw new CliError(
                `Component "${name}" not found in local registry: ${filePath}`,
                { code: 'COMPONENT_NOT_FOUND' }
            );
        }

        let realFilePath: string;
        try {
            realFilePath = await this.fs.realpath(filePath);
        } catch {
            throw new CliError(
                `Component "${name}" not found in local registry: ${filePath}`,
                { code: 'COMPONENT_NOT_FOUND' }
            );
        }

        let realSource: string;
        try {
            realSource = await this.fs.realpath(sourceResolved);
        } catch {
            realSource = sourceResolved;
        }

        const relativeFilePath = path.relative(realSource, realFilePath);
        if (relativeFilePath === '' || relativeFilePath.startsWith('..') || path.isAbsolute(relativeFilePath)) {
            throw new CliError(
                `Security Error: Path traversal detected in component name "${name}".`,
                { code: 'PATH_UNSAFE', exitCode: 2 }
            );
        }

        return this.fs.readJson<T>(realFilePath);
    }

    /**
     * 远程 HTTP 源拉取（304 缓存协商 + 签名/完整性交叉校验）。
     */
    private async fetchRemoteHttp(
        name: string,
        source: string,
        options?: FetchItemOptions,
    ): Promise<RegistryItem> {
        const signal = options?.signal;
        const effectiveUseCache = options?.useCache ?? this.useCache;
        let cachedEntry: CacheReadResult<RegistryItem> | null = null;
        let manifestSummary: ManifestSummaryInternal | null = null;
        let currentRegistryVersion: string | undefined;

        if (!this.offline) {
            manifestSummary = await this.fetchManifestSummary(source, signal);
            currentRegistryVersion = manifestSummary?.registryVersion;
        }

        if (effectiveUseCache) {
            cachedEntry = await this.cache.get<RegistryItem>(name, source);
        }
        const cachedVersionMatches = !currentRegistryVersion || !cachedEntry ||
            cachedEntry.registryVersion === currentRegistryVersion;

        if (cachedEntry) {
            const offlineOk = this.offline && cachedVersionMatches;
            const onlineFresh = !cachedEntry.expired && cachedVersionMatches;

            if (offlineOk || onlineFresh) {
                if (offlineOk) {
                    logger.info(`[OFFLINE CACHE HIT] ${name} (source: ${source})`);
                }
                this.verifyManifestItemCrossCheck(cachedEntry.data, name, manifestSummary);
                this.validateItemIntegrity(cachedEntry.data, name);
                return cachedEntry.data;
            }
        }

        if (this.offline) {
            throw new CliError(`Component "${name}" not cached in offline mode (source: ${source}).`, {
                code: 'REGISTRY_OFFLINE_UNAVAILABLE',
            });
        }

        const url = `${source}/${name}.json`;
        const headers: Record<string, string> = {
            ...buildAuthHeaders(source),
        };

        if (effectiveUseCache && cachedEntry && cachedVersionMatches) {
            if (cachedEntry.etag) headers['If-None-Match'] = cachedEntry.etag;
            if (cachedEntry.lastModified) headers['If-Modified-Since'] = cachedEntry.lastModified;
        }

        let res = await this.fetcher(url, { headers, signal });

        if (res.status === 304 && cachedEntry && cachedVersionMatches) {
            await this.cache.touch(name, source);
            this.verifyManifestItemCrossCheck(cachedEntry.data, name, manifestSummary);
            this.validateItemIntegrity(cachedEntry.data, name);
            return cachedEntry.data;
        }

        if (res.status === 304 && cachedEntry && !cachedVersionMatches) {
            res = await this.fetcher(url, { headers: buildAuthHeaders(source), signal });
        }

        if (res.status === 304) {
            throw new CliError(`Registry returned 304 without a matching cached component "${name}".`, {
                code: 'REGISTRY_FETCH_FAILED',
            });
        }

        if (!res.ok) {
            if (res.status === 404) {
                throw new CliError(
                    `Component "${name}" not found in registry: ${res.statusText}`,
                    { code: 'COMPONENT_NOT_FOUND' }
                );
            }
            throw new CliError(
                `Failed to fetch component "${name}" from registry: ${res.statusText}`,
                { code: 'REGISTRY_FETCH_FAILED' }
            );
        }

        const data = await res.json() as RegistryItem;
        this.validateItemIntegrity(data, name);
        this.verifyManifestItemCrossCheck(data, name, manifestSummary);

        if (effectiveUseCache) {
            const etag = res.headers.get('etag') ?? undefined;
            const lastModified = res.headers.get('last-modified') ?? undefined;
            await this.cache.set(name, source, data, {
                etag,
                lastModified,
                registryVersion: currentRegistryVersion,
            }).catch(() => {});
        }

        return data;
    }

    /**
     * 获取指定源的不可变快照（操作级会话冻结）。
     */
    public async getSnapshot(source?: string, signal?: AbortSignal): Promise<RegistrySnapshot | null> {
        const targetSource = source ?? this.sources[0];
        if (!targetSource) return null;
        const summary = await this.fetchManifestSummary(targetSource, signal);
        if (!summary || !summary.name || summary.schemaVersion === undefined || summary.gitCommit === undefined
            || summary.itemCount === undefined || !summary.itemIntegrities) return null;
        return {
            source: targetSource,
            resolvedUrl: targetSource,
            name: summary.name,
            schemaVersion: summary.schemaVersion,
            registryVersion: summary.registryVersion,
            ...(summary.releaseTag === undefined ? {} : { releaseTag: summary.releaseTag }),
            gitCommit: summary.gitCommit,
            digest: summary.digest ?? summary.integrity,
            itemCount: summary.itemCount,
            itemIntegrities: new Map(Object.entries(summary.itemIntegrities)),
            trusted: summary.trusted,
        };
    }

    /**
     * 拉取与校验 Manifest 摘要（操作级会话单次拉取并冻结）。
     */
    private async fetchManifestSummary(source: string, signal?: AbortSignal): Promise<ManifestSummaryInternal | null> {
        if (this.manifestCache.has(source)) {
            return this.manifestCache.get(source)!;
        }

        const fetchAndFreeze: (requestSignal?: AbortSignal) => Promise<ManifestSummaryInternal | null> = async (requestSignal?: AbortSignal): Promise<ManifestSummaryInternal | null> => {
            const result: ManifestSummaryInternal | null = await this.doFetchManifestSummary(source, requestSignal);
            if (!this.manifestCache.has(source)) {
                this.manifestCache.set(source, result);
            }
            return this.manifestCache.get(source)!;
        };

        if (signal) {
            return fetchAndFreeze(signal);
        }

        if (this.inflightManifests.has(source)) {
            return await this.inflightManifests.get(source)!;
        }

        const fetchPromise: Promise<ManifestSummaryInternal | null> = (async (): Promise<ManifestSummaryInternal | null> => {
            try {
                return await fetchAndFreeze();
            } finally {
                this.inflightManifests.delete(source);
            }
        })();

        this.inflightManifests.set(source, fetchPromise);
        return await fetchPromise;
    }

    private async doFetchManifestSummary(source: string, signal?: AbortSignal): Promise<ManifestSummaryInternal | null> {
        try {
            const { url, headers } = getRegistryManifestRequest(source);
            const res = await this.fetcher(url, { headers, signal });
            if (!res.ok) {
                if (this.requireSignature) {
                    throw new CliError(
                        `Strict signature verification requires valid manifest, but failed to fetch: HTTP ${res.status} ${res.statusText}`,
                        { code: 'REGISTRY_SIGNATURE_INVALID' }
                    );
                }
                return null;
            }
            const manifest = await res.json() as {
                name?: string;
                schemaVersion?: number;
                registryVersion?: string;
                releaseTag?: string;
                gitCommit?: string | null;
                digest?: string;
                integrity?: string;
                signature?: string;
                keyId?: string;
                itemCount?: number;
                items?: Record<string, { integrity?: string }>;
            };

            if (typeof manifest.registryVersion !== 'string' || manifest.registryVersion.length === 0) {
                if (this.requireSignature) {
                    throw new CliError('Strict signature verification failed: manifest missing registryVersion.', {
                        code: 'REGISTRY_SIGNATURE_INVALID',
                    });
                }
                return null;
            }
            if (typeof manifest.integrity !== 'string' || manifest.integrity.length === 0) {
                if (this.requireSignature) {
                    throw new CliError('Strict signature verification failed: manifest missing integrity.', {
                        code: 'REGISTRY_SIGNATURE_INVALID',
                    });
                }
                return null;
            }

            const signatureValid = verifyManifestIntegrityAndSignature(
                manifest,
                this.trustedPublicKeys as TrustedPublicKey[] | undefined,
                this.requireSignature,
            );
            if (!signatureValid && this.requireSignature) {
                throw new CliError(
                    'Manifest signature verification failed. The manifest may have been tampered with.',
                    { code: 'REGISTRY_SIGNATURE_INVALID' }
                );
            }

            const items = manifest.items && typeof manifest.items === 'object' && !Array.isArray(manifest.items)
                ? Object.entries(manifest.items) : undefined;
            const itemIntegrities = items?.flatMap(([name, item]) =>
                typeof item?.integrity === 'string' && item.integrity.length ? [[name, item.integrity] as const] : []);

            const summary: ManifestSummaryInternal = {
                name: typeof manifest.name === 'string' ? manifest.name : undefined,
                schemaVersion: typeof manifest.schemaVersion === 'number' && Number.isInteger(manifest.schemaVersion)
                    && manifest.schemaVersion > 0 ? manifest.schemaVersion : undefined,
                registryVersion: manifest.registryVersion,
                releaseTag: typeof manifest.releaseTag === 'string' && manifest.releaseTag ? manifest.releaseTag : undefined,
                gitCommit: manifest.gitCommit === null || (typeof manifest.gitCommit === 'string' && manifest.gitCommit)
                    ? manifest.gitCommit : undefined,
                digest: typeof manifest.digest === 'string' && manifest.digest ? manifest.digest : undefined,
                integrity: manifest.integrity,
                itemCount: manifest.itemCount === items?.length && manifest.itemCount === itemIntegrities?.length
                    ? manifest.itemCount : undefined,
                itemIntegrities: itemIntegrities && Object.fromEntries(itemIntegrities),
                trusted: signatureValid,
            };
            return summary;
        } catch (error) {
            if (signal?.aborted) throw error;
            if (error instanceof CliError && error.code === 'REGISTRY_SIGNATURE_INVALID') {
                throw error;
            }
            if (this.requireSignature) {
                throw new CliError(
                    `Strict signature verification requires valid manifest: ${error instanceof Error ? error.message : String(error)}`,
                    { code: 'REGISTRY_SIGNATURE_INVALID', cause: error }
                );
            }
            return null;
        }
    }

    /**
     * 组件自身 integrity 校验。
     */
    private validateItemIntegrity(item: RegistryItem, expectedName: string): void {
        try {
            validateRegistryItem(item, { name: expectedName });
        } catch (error) {
            if (error instanceof RegistryIntegrityMismatchError) {
                throw new CliError(
                    `Component "${expectedName}" integrity check failed: ${error.message}`,
                    { code: 'REGISTRY_INTEGRITY_FAILED', exitCode: 1 }
                );
            }
            throw new CliError(
                `Component "${expectedName}" schema validation failed: ${error instanceof Error ? error.message : String(error)}`,
                { code: 'REGISTRY_FETCH_FAILED', exitCode: 1 }
            );
        }
    }

    /**
     * 与 Manifest items 声明的 integrity 交叉校验。
     */
    private verifyManifestItemCrossCheck(
        item: RegistryItem,
        itemName: string,
        manifestSummary: ManifestSummaryInternal | null,
    ): void {
        const itemIntegrities = manifestSummary?.itemIntegrities;
        if (!itemIntegrities || !Object.hasOwn(itemIntegrities, itemName)) return;
        const declaredIntegrity = itemIntegrities[itemName];

        if (item.integrity !== declaredIntegrity) {
            throw new CliError(
                `Security Error: Cross-check failed for component "${itemName}". ` +
                `Manifest declared integrity "${declaredIntegrity}", but received "${item.integrity ?? '<missing>'}".`,
                { code: 'REGISTRY_INTEGRITY_FAILED', exitCode: 1 }
            );
        }
    }

    /**
     * 请求去重。
     */
    private dedupeInflight(
        name: string,
        sourceKey: string,
        fn: () => Promise<{ item: RegistryItem; source: string }>,
        effectiveUseCache: boolean,
    ): Promise<{ item: RegistryItem; source: string }> {
        const cacheMode = effectiveUseCache ? isRegistryCacheReadOnly() ? 'read-only' : 'read-write' : 'disabled';
        const key: string = `${name}::${sourceKey}::cache=${cacheMode}`;
        const existing: Promise<{ item: RegistryItem; source: string }> | undefined = this.inflightItems.get(key);
        if (existing) {
            return existing;
        }

        const promise: Promise<{ item: RegistryItem; source: string }> = fn().finally(() => {
            this.inflightItems.delete(key);
        });

        this.inflightItems.set(key, promise);
        return promise;
    }

    /**
     * 并发加载依赖图并执行拓扑排序，被依赖组件排在依赖它们的组件之前。
     */
    public async resolve(
        specifiers: readonly string[],
        options?: ResolveComponentOptions,
    ): Promise<ResolvedComponentPlan> {
        const dependencies = new Set<string>();
        const devDependencies = new Set<string>();
        const registryDependencies = new Set<string>();

        interface ResolvedNode {
            readonly request: RegistryItemRequest;
            readonly snapshot: RegistryItemSnapshot;
            readonly dependencies: RegistryItemRequest[];
        }

        interface TraversalFrame {
            readonly key: string;
            dependencyIndex: number;
        }

        const pins = new Map<string, RegistryItemRequest>();
        const registerPin = (request: RegistryItemRequest): void => {
            if (!request.requestedTag) return;
            const previous = pins.get(request.name);
            assertMatchingRegistryTags(request.name, previous?.requestedTag, request.requestedTag);
            if (!previous) pins.set(request.name, request);
        };
        const selectRequest = (request: RegistryItemRequest) => request.requestedTag ? request : pins.get(request.name) ?? request;
        const snapshotsByKey = new Map<string, RegistryItemSnapshot>();
        const requestForSource = (name: string, selection: RegistrySourceSelection, version?: string): RegistryItemRequest => ({
            name,
            key: getItemRequestKey(name, [selection]),
            sources: [selection],
            requestedTag: requestedRegistryTag(version ?? selection.version),
        });
        const rootRequests = Array.from(collectRegistryComponentRequests(specifiers).values(), specifier => {
            const snapshot = options?.rootSnapshots?.get(specifier.name);
            if (!snapshot) return this.createItemRequest(specifier, options);
            const { source, baseSource, version } = snapshot;
            const request = requestForSource(specifier.name, { source, baseSource, version }, specifier.version);
            snapshotsByKey.set(request.key, snapshot);
            return request;
        });
        rootRequests.forEach(registerPin);

        const nodes = new Map<string, ResolvedNode>();
        // 更深层的依赖可以指定版本，先保留读取错误，最终只报告选中路径上的错误。
        const loadErrors = new Map<string, unknown>();
        const loadNode = async (request: RegistryItemRequest): Promise<ResolvedNode> => {
            const snapshot = snapshotsByKey.get(request.key) ?? await this.fetchRequest(request, options);
            snapshotsByKey.set(request.key, snapshot);
            const { item, ...parent } = snapshot;
            const dependencies = item.registryDependencies.map(specifier => {
                const dependency = parseComponentSpecifier(specifier);
                const request = this.createItemRequest(dependency, options, parent);
                const installed = options?.installedSelections?.get(dependency.name);
                if (!installed) return request;

                const target = request.sources[0]!;
                const pin = requestedRegistryTag(installed.version);
                const recordedBase = recordedBaseSource(installed);
                const installedBase = recordedBase ?? (pin ? undefined : installed.registrySource);
                const targetBase = target.baseSource ?? (target.version ? undefined : target.source);
                const sameSource = sameRegistrySource(installed.registrySource, target.source)
                    || (installedBase !== undefined && targetBase !== undefined && sameRegistrySource(installedBase, targetBase));
                if (!sameSource && options?.sourceOverride === undefined) {
                    if (pin && !installedBase) throw missingRegistryBaseSource(dependency.name, installed.registrySource);
                    throw new CliError(
                        `Component "${dependency.name}" was resolved from conflicting registries ${installed.registrySource} and ${target.source}. Select the desired registry with --registry.`,
                        { code: 'INVALID_REGISTRY' },
                    );
                }

                if (!pin || options?.acrossVersions) return request;
                assertMatchingRegistryTags(dependency.name, pin, requestedRegistryTag(dependency.version));
                if (!sameSource) {
                    return this.createItemRequest({ ...dependency, version: installed.version }, options, parent);
                }
                return requestForSource(dependency.name, {
                    source: installed.registrySource,
                    baseSource: recordedBase,
                    version: installed.version,
                });
            });
            return { request, snapshot, dependencies };
        };

        let pending = rootRequests;
        while (pending.length > 0) {
            const requestsByKey = new Map<string, RegistryItemRequest>();
            for (const candidate of pending) {
                const request = selectRequest(candidate);
                if (!nodes.has(request.key) && !loadErrors.has(request.key)) {
                    requestsByKey.set(request.key, request);
                }
            }
            const requests = [...requestsByKey.values()];
            const results = await Promise.allSettled(requests.map(loadNode));
            options?.signal?.throwIfAborted();
            const loaded: ResolvedNode[] = [];
            results.forEach((result, index) => {
                if (result.status === 'rejected') {
                    loadErrors.set(requests[index]!.key, result.reason);
                    return;
                }
                const node = result.value;
                nodes.set(node.request.key, node);
                loaded.push(node);
                if (selectRequest(node.request).key === node.request.key) node.dependencies.forEach(registerPin);
            });
            pending = loaded.flatMap(node =>
                selectRequest(node.request).key === node.request.key ? node.dependencies : [selectRequest(node.request)],
            );
        }

        const visited: Set<string> = new Set();
        const activePath: string[] = [];
        const activePathIndices: Map<string, number> = new Map();
        const itemSnapshots = new Map<string, RegistryItemSnapshot>();

        const selectDependencyKey = (request: RegistryItemRequest): string => {
            const selected = selectRequest(request);
            if (selected.key === request.key) return selected.key;

            const bound = request.sources[0]!;
            const resolved = snapshotsByKey.get(selected.key);
            if (resolved && !sameRegistrySource(bound.source, resolved.source)
                && !sameRegistrySource(bound.baseSource ?? bound.source, resolved.baseSource ?? resolved.source)) {
                throw conflictingRegistrySources(request.name, bound.source, resolved.source);
            }
            return selected.key;
        };

        for (const root of rootRequests) {
            const rootKey = selectRequest(root).key;
            if (visited.has(rootKey)) {
                continue;
            }

            const traversal: TraversalFrame[] = [{ key: rootKey, dependencyIndex: 0 }];
            activePathIndices.set(rootKey, 0);
            activePath.push(rootKey);

            while (traversal.length > 0) {
                const frame: TraversalFrame = traversal[traversal.length - 1]!;
                if (loadErrors.has(frame.key)) throw loadErrors.get(frame.key);
                const node = nodes.get(frame.key)!;

                if (frame.dependencyIndex < node.dependencies.length) {
                    const dependencyKey = selectDependencyKey(node.dependencies[frame.dependencyIndex]!);
                    frame.dependencyIndex += 1;

                    const cycleStartIndex: number | undefined = activePathIndices.get(dependencyKey);
                    if (cycleStartIndex !== undefined) {
                        const cycleKeys: string[] = [...activePath.slice(cycleStartIndex), dependencyKey];
                        const cycleNames: string[] = cycleKeys.map(
                            (key: string): string => nodes.get(key)!.snapshot.item.name,
                        );
                        throw new CliError(
                            `Circular dependency detected: ${cycleNames.join(' -> ')}`,
                            { code: 'INVALID_REGISTRY' },
                        );
                    }

                    if (visited.has(dependencyKey)) {
                        continue;
                    }

                    activePathIndices.set(dependencyKey, activePath.length);
                    activePath.push(dependencyKey);
                    traversal.push({ key: dependencyKey, dependencyIndex: 0 });
                    continue;
                }

                const { snapshot } = node;
                const { item } = snapshot;
                itemSnapshots.set(item.name, mergeRegistrySnapshots(itemSnapshots.get(item.name), snapshot));

                item.registryDependencies.forEach(dependency => registryDependencies.add(dependency));
                (item.dependencies ?? []).forEach((dependency: string): void => {
                    dependencies.add(dependency);
                });
                (item.devDependencies ?? []).forEach((dependency: string): void => {
                    devDependencies.add(dependency);
                });

                visited.add(frame.key);
                activePathIndices.delete(frame.key);
                activePath.pop();
                traversal.pop();
            }
        }

        return {
            items: Array.from(itemSnapshots.values(), snapshot => snapshot.item),
            hitSources: new Map(Array.from(itemSnapshots, ([name, snapshot]) => [name, snapshot.source])),
            itemSnapshots,
            npmDependencies: Array.from(dependencies).sort(),
            npmDevDependencies: Array.from(devDependencies).sort(),
            registryDependencies: Array.from(registryDependencies).sort(),
        };
    }

    /**
     * 枚举组件名称。
     * 本地源优先使用组件索引或构建清单。
     * 远程 HTTP 源拉取 registry-manifest.json 提取 items 字段。
     */
    public async listComponents(options?: ListComponentsOptions): Promise<readonly string[]> {
        const targetSource = options?.source ?? this.sources[0];
        if (isHttpUrl(targetSource)) {
            if (this.offline) {
                const cachedManifest = await this.cache.get<{ items?: Record<string, unknown> }>('registry-manifest', targetSource);
                if (cachedManifest && cachedManifest.data?.items && typeof cachedManifest.data.items === 'object') {
                    return Object.keys(cachedManifest.data.items).sort();
                }
                throw new CliError(`Offline mode enabled: registry manifest not available in cache for "${targetSource}".`, {
                    code: 'REGISTRY_OFFLINE_UNAVAILABLE',
                });
            }

            const summary = await this.fetchManifestSummary(targetSource, options?.signal);
            if (summary?.itemIntegrities && summary.itemCount !== undefined) {
                return Object.keys(summary.itemIntegrities).sort();
            }

            throw new CliError('Remote registry does not support listing components.', {
                code: 'REGISTRY_LIST_UNSUPPORTED',
            });
        }

        const sourceResolved = resolveLocalRegistryDirectory(targetSource);
        if (!(await this.fs.pathExists(sourceResolved))) {
            throw new CliError(`Registry directory not found: ${sourceResolved}`, {
                code: 'INVALID_REGISTRY',
            });
        }

        if (await this.fs.pathExists(path.join(sourceResolved, INDEX_FILENAME))) {
            const index = await this.readLocalDisk<{ items?: { name?: unknown }[] }>(path.basename(INDEX_FILENAME, '.json'), sourceResolved);
            if (!Array.isArray(index?.items)) {
                throw new CliError(`Invalid registry index in ${sourceResolved}: "items" must be an array.`, { code: 'INVALID_REGISTRY' });
            }
            return registeredLocalItemNames(index.items.map(item => item?.name), INDEX_FILENAME);
        }
        if (await this.fs.pathExists(path.join(sourceResolved, MANIFEST_FILENAME))) {
            const manifest = await this.readLocalDisk<{ items?: Record<string, unknown>; itemCount?: number }>(
                path.basename(MANIFEST_FILENAME, '.json'), sourceResolved,
            );
            if (!manifest?.items || typeof manifest.items !== 'object' || Array.isArray(manifest.items)
                || Object.keys(manifest.items).length !== manifest.itemCount) {
                throw new CliError(`Invalid registry manifest in ${sourceResolved}: "items" must match "itemCount".`, { code: 'INVALID_REGISTRY' });
            }
            return registeredLocalItemNames(Object.keys(manifest.items), MANIFEST_FILENAME);
        }

        const entries = await this.fs.readdir(sourceResolved, { withFileTypes: true });
        const candidates = entries.filter(entry => (entry.isFile() || entry.isSymbolicLink()) && isRegistryItemFile(entry.name));
        const names = await Promise.all(candidates.map(async entry => {
            const name = path.basename(entry.name, '.json');
            const item = await this.readLocalDisk<Partial<RegistryItem>>(name, sourceResolved);
            if (item?.$schema === REGISTRY_ITEM_SCHEMA_URL || (typeof item?.type === 'string' && item.type.startsWith('registry:'))) return name;
            return undefined;
        }));
        return names.filter(name => name !== undefined).sort();
    }
}

/** 判定是否为“组件在注册表中不存在”（404 或本地文件缺失）的精准守卫（支持展开 cause 链） */
export function isComponentNotFoundError(error: unknown): boolean {
    let current = error;
    while (current) {
        if (current instanceof CliError && current.code === 'COMPONENT_NOT_FOUND') {
            return true;
        }
        if (current instanceof Error && current.cause && current.cause !== current) {
            current = current.cause;
        } else {
            break;
        }
    }
    return false;
}

/** 判定是否为安全类错误（签名无效、完整性篡改、路径穿越） */
export function isRegistrySecurityError(error: unknown): boolean {
    if (error instanceof CliError) {
        return error.code === 'REGISTRY_SIGNATURE_INVALID' ||
            error.code === 'REGISTRY_INTEGRITY_FAILED' ||
            error.code === 'PATH_UNSAFE' ||
            error.code === 'PATH_UNSAFE_AFTER_WRITE';
    }
    return false;
}
