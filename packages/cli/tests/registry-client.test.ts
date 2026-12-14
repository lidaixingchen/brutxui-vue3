import { describe, it, expect, beforeEach, vi } from 'vitest';
import { MemoryFileSystemAdapter } from 'brutx-shared-vue/fs';
import { DEPENDENCY_GRAPH_JSON_FILENAME, INDEX_FILENAME, MANIFEST_FILENAME, computeRegistryIntegrity, computeRegistryManifestIntegrity } from 'brutx-shared-vue';
import {
    RegistryClient,
    getInstalledRegistryRequest,
    isComponentNotFoundError,
    isRegistrySecurityError,
    parseComponentSpecifier,
} from '../src/lib/registry-client.js';
import { CacheStorage } from '../src/lib/storage/cache-storage.js';
import { CliError } from '../src/lib/error.js';
import { generateEd25519KeyPair, signManifestIntegrity } from '../src/lib/signature.js';
import { withOfflineScope } from '../src/lib/offline-scope.js';

function createMockItem(name: string, overrides: Record<string, unknown> = {}) {
    const files = (overrides.files as any) ?? [{
        path: `components/ui/${name}/${name}.vue`,
        content: `<template>${name}</template>`,
        type: 'registry:ui',
    }];
    const item = {
        $schema: 'https://ui.shadcn.com/schema/registry-item.json',
        name,
        type: 'registry:ui',
        title: name,
        description: `${name} component`,
        dependencies: [],
        devDependencies: [],
        registryDependencies: [],
        files,
        tailwind: {},
        cssVars: {},
        ...overrides,
    };
    return {
        ...item,
        integrity: (overrides.integrity as string) ?? computeRegistryIntegrity(item.files),
    };
}

describe('registry component specifiers', () => {
    it('keeps a recorded registry base across trailing path separators', () => {
        const registryBaseSource = 'https://registry.example.com/custom///';
        const entry = {
            registryBaseSource,
            registrySource: 'https://registry.example.com/custom/v1.2.0/\\/',
            version: '1.2.0',
            integrity: createMockItem('button').integrity,
        };
        expect(getInstalledRegistryRequest('button@2.0.0', entry)).toEqual({
            specifier: 'button@2.0.0', sourceOverride: registryBaseSource,
        });
    });

    it('recognizes a fixed version followed by repeated URL separators', () => {
        const entry = {
            registrySource: 'https://registry.example.com/custom/v1.2.0///',
            version: '1.2.0',
            integrity: createMockItem('button').integrity,
        };
        expect(() => getInstalledRegistryRequest('button@2.0.0', entry)).toThrow('without a recorded base registry');
    });

    it.each(['button@', 'button@1.2.0@2.0.0', '@scope', '@scope/button@@2.0.0'])('rejects %s', specifier => {
        expect(() => parseComponentSpecifier(specifier)).toThrow('Invalid component specifier');
    });

    it('preserves private and scoped names when selecting a version', () => {
        expect(parseComponentSpecifier('@private/Custom_Button@v1.2.0')).toEqual({
            name: '@private/Custom_Button', version: 'v1.2.0',
        });
    });
});

describe('RegistryClient Base Pipeline', () => {
    let memoryFs: MemoryFileSystemAdapter;
    let cacheStorage: CacheStorage;

    beforeEach(() => {
        memoryFs = new MemoryFileSystemAdapter();
        cacheStorage = new CacheStorage({
            fs: memoryFs,
            cacheDir: '/cache',
            maxEntries: 100,
            maxBytes: 10 * 1024 * 1024,
            defaultTtl: 3600000,
            disabled: false,
            offline: false,
        });
    });

    it('fetches component over HTTP mock fetcher (200 OK)', async () => {
        const item = createMockItem('button');
        const mockFetcher = vi.fn(async (url: string) => {
            if (url.endsWith('/button.json')) {
                return new Response(JSON.stringify(item), {
                    status: 200,
                    headers: { 'content-type': 'application/json' },
                });
            }
            return new Response('Not Found', { status: 404 });
        });

        const client = new RegistryClient({
            sources: ['https://registry.example.com'],
            fsAdapter: memoryFs,
            cacheStorage,
            httpFetcher: mockFetcher,
        });

        const result = await client.fetchItem('button');
        expect(result.name).toBe('button');
        expect(result.integrity).toBe(item.integrity);
        expect(mockFetcher).toHaveBeenCalledWith('https://registry.example.com/button.json', expect.anything());
    });

    it('handles HTTP 304 Not Modified conditional request', async () => {
        const item = createMockItem('card');
        const itemRequestHeaders: Record<string, string>[] = [];
        const revalidationCache = new CacheStorage({
            fs: memoryFs,
            cacheDir: '/cache-304',
            defaultTtl: 0,
        });

        const mockFetcher = vi.fn(async (url: string, init?: RequestInit) => {
            const headers = (init?.headers as Record<string, string>) ?? {};
            if (url.endsWith('/registry-manifest.json')) {
                return new Response('Not Found', { status: 404 });
            }
            if (url.endsWith('/card.json')) {
                itemRequestHeaders.push(headers);
                if (headers['If-None-Match'] === '"etag-123"') {
                    return new Response(null, { status: 304 });
                }
                return new Response(JSON.stringify(item), {
                    status: 200,
                    headers: { etag: '"etag-123"', 'content-type': 'application/json' },
                });
            }
            return new Response('Not Found', { status: 404 });
        });

        const client = new RegistryClient({
            sources: ['https://registry.example.com'],
            fsAdapter: memoryFs,
            cacheStorage: revalidationCache,
            httpFetcher: mockFetcher,
        });

        const first = await client.fetchItem('card');
        expect(first.name).toBe('card');

        const second = await client.fetchItem('card');
        expect(second.name).toBe('card');
        expect(second.integrity).toBe(item.integrity);
        expect(itemRequestHeaders).toHaveLength(2);
        expect(itemRequestHeaders[1]?.['If-None-Match']).toBe('"etag-123"');
    });

    it('fetches an unknown-version cache entry when the manifest declares a newer item', async () => {
        const source = 'https://registry.example.com';
        const oldItem = createMockItem('legacy-cache');
        const currentFiles = oldItem.files.map(file => ({ ...file, content: '<template>current</template>' }));
        const currentItem = createMockItem('legacy-cache', { files: currentFiles });
        const manifestBase = {
            name: 'brutx-registry',
            schemaVersion: 1,
            registryVersion: '2.0.0',
            items: { [currentItem.name]: { integrity: currentItem.integrity } },
        };
        const manifest = {
            ...manifestBase,
            integrity: computeRegistryManifestIntegrity(manifestBase),
        };
        const initialClient = new RegistryClient({
            sources: [source],
            fsAdapter: memoryFs,
            cacheStorage,
            httpFetcher: async (url: string) => url.endsWith('/registry-manifest.json')
                ? new Response('Not Found', { status: 404 })
                : new Response(JSON.stringify(oldItem), {
                    status: 200,
                    headers: { etag: '"legacy-etag"' },
                }),
        });

        await expect(initialClient.fetchItem(oldItem.name)).resolves.toMatchObject({
            integrity: oldItem.integrity,
        });
        await expect(cacheStorage.get(oldItem.name, source)).resolves.toMatchObject({
            etag: '"legacy-etag"',
            registryVersion: undefined,
        });

        const itemRequestValidators: Array<string | undefined> = [];
        let itemRequests = 0;
        const client = new RegistryClient({
            sources: [source],
            fsAdapter: memoryFs,
            cacheStorage,
            httpFetcher: async (url: string, init?: RequestInit) => {
                if (url.endsWith('/registry-manifest.json')) {
                    return new Response(JSON.stringify(manifest), { status: 200 });
                }
                itemRequests += 1;
                const headers = (init?.headers as Record<string, string>) ?? {};
                itemRequestValidators.push(headers['If-None-Match']);
                if (itemRequests === 1) return new Response(null, { status: 304 });
                return new Response(JSON.stringify(currentItem), {
                    status: 200,
                    headers: { etag: '"current-etag"' },
                });
            },
        });

        await expect(client.fetchItem(oldItem.name)).resolves.toMatchObject({
            integrity: currentItem.integrity,
        });
        expect(itemRequests).toBe(2);
        expect(itemRequestValidators).toEqual([undefined, undefined]);
        await expect(cacheStorage.get(oldItem.name, source)).resolves.toMatchObject({
            registryVersion: manifest.registryVersion,
            etag: '"current-etag"',
        });
    });

    it('resolves version-pinned specifier on GitHub raw source', async () => {
        const itemV1 = createMockItem('button', { version: '1.0.0' });
        const fetchedUrls: string[] = [];

        const mockFetcher = vi.fn(async (url: string) => {
            fetchedUrls.push(url);
            return new Response(JSON.stringify(itemV1), { status: 200 });
        });

        const client = new RegistryClient({
            sources: ['https://raw.githubusercontent.com/org/repo/main/registry'],
            fsAdapter: memoryFs,
            cacheStorage,
            httpFetcher: mockFetcher,
        });

        const result = await client.fetchItem('button@v1.0.0');
        expect(result.name).toBe('button');
        expect(fetchedUrls).toContain('https://raw.githubusercontent.com/org/repo/v1.0.0/registry/button.json');
    });

    it('fetches from local file system source and protects against path traversal', async () => {
        const localItem = createMockItem('badge');
        await memoryFs.ensureDir('/local-registry');
        await memoryFs.writeFile('/local-registry/badge.json', JSON.stringify(localItem, null, 2));

        const client = new RegistryClient({
            sources: ['/local-registry'],
            fsAdapter: memoryFs,
            cacheStorage,
        });

        const result = await client.fetchItem('badge');
        expect(result.name).toBe('badge');

        // 路径穿越拦截
        await expect(client.fetchItem('../secret')).rejects.toMatchObject({
            code: 'PATH_UNSAFE',
        });

        // 未知组件拦截
        await expect(client.fetchItem('missing')).rejects.toMatchObject({
            code: 'COMPONENT_NOT_FOUND',
        });
    });

    it('enforces Ed25519 signature verification in strict mode', async () => {
        const keyPair = generateEd25519KeyPair();
        const item = createMockItem('alert');

        const base = {
            name: 'brutx-registry',
            schemaVersion: 1,
            registryVersion: '1.0.0',
            items: { alert: { integrity: item.integrity } },
        };
        const integrity = computeRegistryManifestIntegrity(base);
        const manifest = {
            ...base,
            integrity,
            keyId: keyPair.keyId,
            signature: signManifestIntegrity(integrity, keyPair.privateKey).slice(0, -4) + 'XXXX',
        };

        const mockFetcher = vi.fn(async (url: string) => {
            if (url.endsWith('registry-manifest.json')) {
                return new Response(JSON.stringify(manifest), { status: 200 });
            }
            return new Response(JSON.stringify(item), { status: 200 });
        });

        const strictClient = new RegistryClient({
            sources: ['https://registry.example.com'],
            fsAdapter: memoryFs,
            cacheStorage,
            httpFetcher: mockFetcher,
            requireSignature: true,
            trustedPublicKeys: [keyPair],
        });

        await expect(strictClient.fetchItem('alert')).rejects.toMatchObject({
            code: 'REGISTRY_SIGNATURE_INVALID',
        });
    });

    it('respects offline mode by serving only from cache and rejecting misses without network calls', async () => {
        const cachedItem = createMockItem('cached-box');
        await cacheStorage.set('cached-box', 'https://registry.example.com', cachedItem);

        const mockFetcher = vi.fn(async () => new Response('network unreachable', { status: 500 }));

        const offlineClient = new RegistryClient({
            sources: ['https://registry.example.com'],
            fsAdapter: memoryFs,
            cacheStorage,
            httpFetcher: mockFetcher,
            offline: true,
        });

        // 缓存命中成功
        const hit = await offlineClient.fetchItem('cached-box');
        expect(hit.name).toBe('cached-box');
        expect(mockFetcher).not.toHaveBeenCalled();

        // 缓存未命中抛出 REGISTRY_OFFLINE_UNAVAILABLE 且不触网
        await expect(offlineClient.fetchItem('not-cached')).rejects.toMatchObject({
            code: 'REGISTRY_OFFLINE_UNAVAILABLE',
        });
        expect(mockFetcher).not.toHaveBeenCalled();
    });

    it('uses the asynchronous offline default and gives explicit client options priority', async () => {
        const item = createMockItem('button');
        const httpFetcher = vi.fn(async () => new Response(JSON.stringify(item)));
        const options = {
            sources: ['https://registry.example.com'],
            fsAdapter: memoryFs,
            cacheStorage,
            httpFetcher,
        };
        await withOfflineScope(true, async () => {
            const defaultClient = new RegistryClient(options);
            await expect(defaultClient.fetchItem('button')).rejects.toMatchObject({
                code: 'REGISTRY_OFFLINE_UNAVAILABLE',
            });
            expect(httpFetcher).not.toHaveBeenCalled();

            const explicitOnlineClient = new RegistryClient({ ...options, offline: false });
            await expect(explicitOnlineClient.fetchItem('button')).resolves.toMatchObject({ name: 'button' });
            expect(httpFetcher).toHaveBeenCalled();
        });
    });
});

describe('RegistryClient Dependencies & Listing', () => {
    let memoryFs: MemoryFileSystemAdapter;
    let cacheStorage: CacheStorage;

    beforeEach(() => {
        memoryFs = new MemoryFileSystemAdapter();
        cacheStorage = new CacheStorage({
            fs: memoryFs,
            cacheDir: '/cache',
            maxEntries: 100,
            maxBytes: 10 * 1024 * 1024,
            defaultTtl: 3600000,
            disabled: false,
            offline: false,
        });
    });

    it('topologically sorts dependencies and deduplicates shared components', async () => {
        const button = createMockItem('button', {
            dependencies: ['clsx'],
        });
        const popover = createMockItem('popover', {
            registryDependencies: ['button'],
            dependencies: ['@floating-ui/dom'],
        });
        const combobox = createMockItem('combobox', {
            registryDependencies: ['button', 'popover'],
            dependencies: ['@floating-ui/dom', 'fast-deep-equal'],
            devDependencies: ['@types/fast-deep-equal'],
        });

        const mockFetcher = vi.fn(async (url: string) => {
            if (url.endsWith('/combobox.json')) return new Response(JSON.stringify(combobox), { status: 200 });
            if (url.endsWith('/popover.json')) return new Response(JSON.stringify(popover), { status: 200 });
            if (url.endsWith('/button.json')) return new Response(JSON.stringify(button), { status: 200 });
            return new Response('Not Found', { status: 404 });
        });

        const client = new RegistryClient({
            sources: ['https://registry.example.com'],
            fsAdapter: memoryFs,
            cacheStorage,
            httpFetcher: mockFetcher,
        });

        const result = await client.resolve(['combobox']);
        expect(result.items.map(i => i.name)).toEqual(['button', 'popover', 'combobox']);
        expect(result.hitSources.get('button')).toBe('https://registry.example.com');
        expect(result.hitSources.get('combobox')).toBe('https://registry.example.com');
        expect(result.npmDependencies).toEqual(['@floating-ui/dom', 'clsx', 'fast-deep-equal']);
        expect(result.npmDevDependencies).toEqual(['@types/fast-deep-equal']);
        expect(result.registryDependencies).toEqual(['button', 'popover']);
    });

    it('detects and prevents circular dependencies with diagnostic path', async () => {
        const itemA = createMockItem('comp-a', { registryDependencies: ['comp-b'] });
        const itemB = createMockItem('comp-b', { registryDependencies: ['comp-a'] });

        const mockFetcher = vi.fn(async (url: string) => {
            if (url.endsWith('/comp-a.json')) return new Response(JSON.stringify(itemA), { status: 200 });
            if (url.endsWith('/comp-b.json')) return new Response(JSON.stringify(itemB), { status: 200 });
            return new Response('Not Found', { status: 404 });
        });

        const client = new RegistryClient({
            sources: ['https://registry.example.com'],
            fsAdapter: memoryFs,
            cacheStorage,
            httpFetcher: mockFetcher,
        });

        await expect(client.resolve(['comp-a'])).rejects.toMatchObject({
            code: 'INVALID_REGISTRY',
            message: expect.stringContaining('Circular dependency detected'),
        });
    });

    it.each([INDEX_FILENAME, MANIFEST_FILENAME, undefined])('discovers local registry items through %s', async metadata => {
        const source = '/custom-local-registry';
        await memoryFs.ensureDir(source);
        for (const name of ['button', 'dialog', 'registry-custom']) {
            await memoryFs.writeJson(`${source}/${name}.json`, createMockItem(name));
        }
        await memoryFs.writeJson(`${source}/${DEPENDENCY_GRAPH_JSON_FILENAME}`, { nodes: [], edges: [] });
        await memoryFs.writeJson(`${source}/settings.json`, { name: 'settings' });
        if (metadata === INDEX_FILENAME) {
            await memoryFs.writeJson(`${source}/${metadata}`, { items: [{ name: 'button' }] });
        } else if (metadata === MANIFEST_FILENAME) {
            await memoryFs.writeJson(`${source}/${metadata}`, { itemCount: 1, items: { button: { integrity: createMockItem('button').integrity } } });
        }

        const client = new RegistryClient({
            sources: [`file://${source}`],
            fsAdapter: memoryFs,
            cacheStorage,
        });

        const components = await client.listComponents();
        expect(components).toEqual(metadata ? ['button'] : ['button', 'dialog', 'registry-custom']);
    });

    it.each([true, false])('reports an invalid component payload with an index (%s)', async hasIndex => {
        const source = '/custom-local-registry';
        await memoryFs.ensureDir(source);
        if (hasIndex) await memoryFs.writeJson(`${source}/${INDEX_FILENAME}`, { items: [{ name: 'button' }] });
        await memoryFs.writeJson(`${source}/button.json`, { type: 'registry:ui' });
        const client = new RegistryClient({ sources: [source], fsAdapter: memoryFs, cacheStorage });

        const names = await client.listComponents();
        expect(names).toEqual(['button']);
        await expect(client.resolve(names)).rejects.toThrow('Component "button" schema validation failed');
    });

    it('lists components from remote registry manifest when available', async () => {
        const items = ['table', 'select', 'badge'].map(name => createMockItem(name));
        const manifestBase = {
            $schema: 'https://lidaixingchen.github.io/brutxui-vue3/registry-manifest.schema.json',
            name: 'brutx-registry',
            schemaVersion: 1,
            registryVersion: '1.0.0',
            buildTimestamp: null,
            gitCommit: null,
            itemCount: items.length,
            items: Object.fromEntries(items.map(item => [item.name, {
                integrity: item.integrity,
                fileCount: item.files.length,
                dependencies: item.dependencies,
                registryDependencies: item.registryDependencies,
            }])),
        };
        const manifest = { ...manifestBase, integrity: computeRegistryManifestIntegrity(manifestBase) };

        const mockFetcher = vi.fn(async (url: string) => {
            if (url.endsWith('registry-manifest.json')) {
                return new Response(JSON.stringify(manifest), { status: 200 });
            }
            return new Response('Not Found', { status: 404 });
        });

        const client = new RegistryClient({
            sources: ['https://registry.example.com'],
            fsAdapter: memoryFs,
            cacheStorage,
            httpFetcher: mockFetcher,
        });

        const components = await client.listComponents();
        expect(components).toEqual(['badge', 'select', 'table']);
        const snapshot = await client.getSnapshot();
        expect(snapshot).toMatchObject({
            name: manifest.name,
            schemaVersion: manifest.schemaVersion,
            gitCommit: null,
            digest: manifest.integrity,
            itemCount: items.length,
        });
        expect(snapshot).not.toHaveProperty('releaseTag');
        expect(mockFetcher).toHaveBeenCalledTimes(1);
    });

    it('requires build metadata to produce a registry snapshot', async () => {
        const client = new RegistryClient({
            sources: ['https://registry.example.com'],
            fsAdapter: memoryFs,
            cacheStorage,
            httpFetcher: async () => Response.json({ registryVersion: '1.0.0', integrity: 'manifest-digest' }),
        });

        await expect(client.getSnapshot()).resolves.toBeNull();
        await expect(client.listComponents()).rejects.toMatchObject({ code: 'REGISTRY_LIST_UNSUPPORTED' });
    });

    it('provides type guards for component not found and security errors', () => {
        const notFoundError = new CliError('Component missing', { code: 'COMPONENT_NOT_FOUND' });
        const signatureError = new CliError('Invalid signature', { code: 'REGISTRY_SIGNATURE_INVALID' });
        const integrityError = new CliError('Integrity mismatch', { code: 'REGISTRY_INTEGRITY_FAILED' });
        const pathError = new CliError('Path traversal', { code: 'PATH_UNSAFE' });
        const otherError = new CliError('Generic failure', { code: 'REGISTRY_FETCH_FAILED' });
        const regularError = new Error('Random error');

        expect(isComponentNotFoundError(notFoundError)).toBe(true);
        expect(isComponentNotFoundError(otherError)).toBe(false);
        expect(isComponentNotFoundError(regularError)).toBe(false);

        expect(isRegistrySecurityError(signatureError)).toBe(true);
        expect(isRegistrySecurityError(integrityError)).toBe(true);
        expect(isRegistrySecurityError(pathError)).toBe(true);
        expect(isRegistrySecurityError(notFoundError)).toBe(false);
        expect(isRegistrySecurityError(regularError)).toBe(false);
    });

    it('resolves diamond dependencies concurrently without false circular dependency errors', async () => {
        const itemD = createMockItem('d');
        const itemB = createMockItem('b', { registryDependencies: ['d'] });
        const itemC = createMockItem('c', { registryDependencies: ['d'] });
        const itemA = createMockItem('a', { registryDependencies: ['b', 'c'] });

        const mockFetcher = vi.fn(async (url: string) => {
            if (url.endsWith('/a.json')) return new Response(JSON.stringify(itemA), { status: 200 });
            if (url.endsWith('/b.json')) return new Response(JSON.stringify(itemB), { status: 200 });
            if (url.endsWith('/c.json')) return new Response(JSON.stringify(itemC), { status: 200 });
            if (url.endsWith('/d.json')) return new Response(JSON.stringify(itemD), { status: 200 });
            return new Response('Not Found', { status: 404 });
        });

        const client = new RegistryClient({
            sources: ['https://registry.example.com'],
            fsAdapter: memoryFs,
            cacheStorage,
            httpFetcher: mockFetcher,
        });

        const result = await client.resolve(['a']);
        expect(result.items.map(i => i.name)).toEqual(['d', 'b', 'c', 'a']);
    });

    it('deduplicates inflight requests between concurrent fetchItem and resolve', async () => {
        const item = createMockItem('shared-comp');
        let callCount = 0;
        const mockFetcher = vi.fn(async (url: string) => {
            if (url.endsWith('/shared-comp.json')) {
                callCount++;
                return new Response(JSON.stringify(item), { status: 200 });
            }
            return new Response('Not Found', { status: 404 });
        });

        const client = new RegistryClient({
            sources: ['https://registry.example.com'],
            fsAdapter: memoryFs,
            cacheStorage,
            httpFetcher: mockFetcher,
        });

        const [fetched, resolved] = await Promise.all([
            client.fetchItem('shared-comp'),
            client.resolve(['shared-comp']),
        ]);

        expect(fetched.name).toBe('shared-comp');
        expect(resolved.items[0].name).toBe('shared-comp');
        expect(callCount).toBe(1);
    });

    it('fails closed in strict signature mode when manifest fails to fetch', async () => {
        const mockFetcher = vi.fn(async (url: string) => {
            if (url.endsWith('/registry-manifest.json')) {
                return new Response('Server Error', { status: 500 });
            }
            return new Response('Not Found', { status: 404 });
        });

        const client = new RegistryClient({
            sources: ['https://registry.example.com'],
            fsAdapter: memoryFs,
            cacheStorage,
            httpFetcher: mockFetcher,
            requireSignature: true,
        });

        await expect(client.fetchItem('button')).rejects.toMatchObject({
            code: 'REGISTRY_SIGNATURE_INVALID',
        });
    });

    it('throws REGISTRY_OFFLINE_UNAVAILABLE in offline mode when listing uncached remote components', async () => {
        const mockFetcher = vi.fn();
        const client = new RegistryClient({
            sources: ['https://registry.example.com'],
            fsAdapter: memoryFs,
            cacheStorage,
            httpFetcher: mockFetcher,
            offline: true,
        });

        await expect(client.listComponents()).rejects.toMatchObject({
            code: 'REGISTRY_OFFLINE_UNAVAILABLE',
        });
        expect(mockFetcher).not.toHaveBeenCalled();
    });

    it('rejects tampered cached data during integrity validation on cache hit', async () => {
        const item = createMockItem('tampered-comp');
        const mockFetcher = vi.fn(async (url: string) => {
            if (url.endsWith('/tampered-comp.json')) {
                return new Response(JSON.stringify(item), { status: 200 });
            }
            return new Response('Not Found', { status: 404 });
        });

        const client = new RegistryClient({
            sources: ['https://registry.example.com'],
            fsAdapter: memoryFs,
            cacheStorage,
            httpFetcher: mockFetcher,
        });

        // 首次正常拉取并写入缓存
        await client.fetchItem('tampered-comp');

        // 直接篡改缓存中的数据内容
        const cached = await cacheStorage.get<any>('tampered-comp', 'https://registry.example.com');
        expect(cached).toBeDefined();
        cached!.data.files[0].content = '<template>malicious payload</template>';
        await cacheStorage.set('tampered-comp', 'https://registry.example.com', cached!.data);

        // 缓存命中时必须抛出 REGISTRY_INTEGRITY_FAILED
        await expect(client.fetchItem('tampered-comp')).rejects.toMatchObject({
            code: 'REGISTRY_INTEGRITY_FAILED',
        });
    });
});

