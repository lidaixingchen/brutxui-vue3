import { beforeEach, describe, expect, it } from 'vitest';
import { MemoryFileSystemAdapter } from 'brutx-shared-vue/fs';
import { computeRegistryIntegrity } from 'brutx-shared-vue';
import { RegistryClient } from '../src/lib/registry-client.js';
import type { HttpFetcher, ResolvedComponentPlan } from '../src/lib/registry-types.js';
import { CacheStorage } from '../src/lib/storage/cache-storage.js';
import type { RegistryItem } from '../src/lib/types.js';

const REGISTRY_URL: string = 'https://registry.example.com';
const CACHE_ENTRY_LIMIT: number = 100;
const CACHE_BYTE_LIMIT: number = 10_485_760;
const CACHE_TTL_MS: number = 3_600_000;
const RESOLUTION_HANG_GUARD_MS: number = 8_000;
const EXPECTED_SINGLE_REQUEST_COUNT: number = 1;
const EXPECTED_CONCURRENT_BRANCHES: number = 2;
const HTTP_OK_STATUS: number = 200;
const HTTP_NOT_FOUND_STATUS: number = 404;

function createRegistryItem(name: string, registryDependencies: readonly string[] = []): RegistryItem {
    const item: Omit<RegistryItem, 'integrity'> = {
        $schema: 'https://ui.shadcn.com/schema/registry-item.json',
        name,
        type: 'registry:ui',
        title: name,
        description: `${name} component`,
        dependencies: [],
        registryDependencies: [...registryDependencies],
        files: [{
            path: `components/ui/${name}/${name}.vue`,
            content: `<template>${name}</template>`,
            type: 'registry:ui',
        }],
        tailwind: {},
        cssVars: {},
    };
    return { ...item, integrity: computeRegistryIntegrity(item.files) };
}

function createJsonResponse(item: RegistryItem): Response {
    return new Response(JSON.stringify(item), { status: HTTP_OK_STATUS });
}

describe('RegistryClient dependency graph resolution', (): void => {
    let memoryFs: MemoryFileSystemAdapter;
    let cacheStorage: CacheStorage;

    beforeEach((): void => {
        memoryFs = new MemoryFileSystemAdapter();
        cacheStorage = new CacheStorage({
            fs: memoryFs,
            cacheDir: '/cache',
            maxEntries: CACHE_ENTRY_LIMIT,
            maxBytes: CACHE_BYTE_LIMIT,
            defaultTtl: CACHE_TTL_MS,
            disabled: false,
            offline: false,
        });
    });

    function createClient(
        httpFetcher: HttpFetcher,
        sources: readonly string[] = [REGISTRY_URL],
    ): RegistryClient {
        return new RegistryClient({
            sources,
            fsAdapter: memoryFs,
            cacheStorage,
            httpFetcher,
        });
    }

    it('rejects cross-branch dependency cycles without waiting on sibling subtrees', async (): Promise<void> => {
        const itemA: RegistryItem = createRegistryItem('a', ['b', 'c']);
        const itemB: RegistryItem = createRegistryItem('b', ['c']);
        const itemC: RegistryItem = createRegistryItem('c', ['b']);
        const items: readonly RegistryItem[] = [itemA, itemB, itemC];
        const requestCounts: Map<string, number> = new Map();
        const httpFetcher: HttpFetcher = async (url: string): Promise<Response> => {
            const item: RegistryItem | undefined = items.find(
                (candidate: RegistryItem): boolean => url.endsWith(`/${candidate.name}.json`),
            );
            if (!item) {
                return new Response('Not Found', { status: HTTP_NOT_FOUND_STATUS });
            }
            requestCounts.set(item.name, (requestCounts.get(item.name) ?? 0) + 1);
            return createJsonResponse(item);
        };
        const client: RegistryClient = createClient(httpFetcher);

        await expect(client.resolve(['a'])).rejects.toMatchObject({
            code: 'INVALID_REGISTRY',
            message: expect.stringContaining('Circular dependency detected'),
        });
        expect(requestCounts).toEqual(new Map([
            ['a', EXPECTED_SINGLE_REQUEST_COUNT],
            ['b', EXPECTED_SINGLE_REQUEST_COUNT],
            ['c', EXPECTED_SINGLE_REQUEST_COUNT],
        ]));
    }, RESOLUTION_HANG_GUARD_MS);

    it('reports a simple dependency cycle', async (): Promise<void> => {
        const itemA: RegistryItem = createRegistryItem('cycle-a', ['cycle-b']);
        const itemB: RegistryItem = createRegistryItem('cycle-b', ['cycle-a']);
        const items: readonly RegistryItem[] = [itemA, itemB];
        const httpFetcher: HttpFetcher = async (url: string): Promise<Response> => {
            const item: RegistryItem | undefined = items.find(
                (candidate: RegistryItem): boolean => url.endsWith(`/${candidate.name}.json`),
            );
            return item ? createJsonResponse(item) : new Response('Not Found', { status: HTTP_NOT_FOUND_STATUS });
        };
        const client: RegistryClient = createClient(httpFetcher);

        await expect(client.resolve(['cycle-a'])).rejects.toMatchObject({
            code: 'INVALID_REGISTRY',
            message: expect.stringContaining('cycle-a -> cycle-b -> cycle-a'),
        });
    }, RESOLUTION_HANG_GUARD_MS);

    it('loads a shared diamond dependency once and returns dependencies first', async (): Promise<void> => {
        const itemA: RegistryItem = createRegistryItem('diamond-a', ['diamond-b', 'diamond-c']);
        const itemB: RegistryItem = createRegistryItem('diamond-b', ['diamond-d']);
        const itemC: RegistryItem = createRegistryItem('diamond-c', ['diamond-d']);
        const itemD: RegistryItem = createRegistryItem('diamond-d');
        const items: readonly RegistryItem[] = [itemA, itemB, itemC, itemD];
        const requestCounts: Map<string, number> = new Map();
        const httpFetcher: HttpFetcher = async (url: string): Promise<Response> => {
            const item: RegistryItem | undefined = items.find(
                (candidate: RegistryItem): boolean => url.endsWith(`/${candidate.name}.json`),
            );
            if (!item) {
                return new Response('Not Found', { status: HTTP_NOT_FOUND_STATUS });
            }
            requestCounts.set(item.name, (requestCounts.get(item.name) ?? 0) + 1);
            return createJsonResponse(item);
        };
        const client: RegistryClient = createClient(httpFetcher);

        const result: ResolvedComponentPlan = await client.resolve(['diamond-a']);

        expect(result.items.map((item: RegistryItem): string => item.name)).toEqual([
            'diamond-d',
            'diamond-b',
            'diamond-c',
            'diamond-a',
        ]);
        expect(requestCounts).toEqual(new Map([
            ['diamond-a', EXPECTED_SINGLE_REQUEST_COUNT],
            ['diamond-b', EXPECTED_SINGLE_REQUEST_COUNT],
            ['diamond-c', EXPECTED_SINGLE_REQUEST_COUNT],
            ['diamond-d', EXPECTED_SINGLE_REQUEST_COUNT],
        ]));
        expect(result.hitSources.get('diamond-a')).toBe(REGISTRY_URL);
    }, RESOLUTION_HANG_GUARD_MS);

    it('inherits the winning source and resolves dependency version specifiers', async (): Promise<void> => {
        const baseSource: string = 'https://raw.githubusercontent.com/org/repo/main/registry';
        const versionedSource: string = 'https://raw.githubusercontent.com/org/repo/v2.0.0/registry';
        const itemRoot: RegistryItem = createRegistryItem('versioned-root', ['versioned-dep@2.0.0']);
        const itemDependency: RegistryItem = createRegistryItem('versioned-dep');
        const requestedUrls: string[] = [];
        const httpFetcher: HttpFetcher = async (url: string): Promise<Response> => {
            requestedUrls.push(url);
            if (url.endsWith('/versioned-root.json')) {
                return createJsonResponse(itemRoot);
            }
            if (url.endsWith('/versioned-dep.json')) {
                return createJsonResponse(itemDependency);
            }
            return new Response('Not Found', { status: HTTP_NOT_FOUND_STATUS });
        };
        const client: RegistryClient = createClient(httpFetcher, [baseSource]);

        const result: ResolvedComponentPlan = await client.resolve(['versioned-root']);

        expect(requestedUrls).toContain(`${baseSource}/versioned-root.json`);
        expect(requestedUrls).toContain(`${versionedSource}/versioned-dep.json`);
        expect(result.hitSources.get('versioned-dep')).toBe(versionedSource);
    }, RESOLUTION_HANG_GUARD_MS);

    it.each([
        { roots: ['button@1.2.0', 'alert'], dependency: 'button' },
        { roots: ['button@1.2.0', 'alert'], dependency: 'button@latest' },
        { roots: ['alert', 'button@1.2.0'], dependency: 'button' },
        { roots: ['button', 'alert'], dependency: 'button@1.2.0' },
        { roots: ['alert', 'button'], dependency: 'button@1.2.0' },
    ])('uses the pinned dependency closure for $roots and $dependency', async ({ roots, dependency }) => {
        const baseSource = 'https://raw.githubusercontent.com/org/repo/main/registry';
        const pinnedSource = baseSource.replace('/main/', '/v1.2.0/');
        const pinnedButton = {
            ...createRegistryItem('button', ['pinned-icon']),
            dependencies: ['pinned-package'],
        };
        const latestButton = createRegistryItem('button', ['latest-icon']);
        const icon = createRegistryItem('pinned-icon');
        const bridge = createRegistryItem('bridge', [dependency]);
        const alert = createRegistryItem('alert', ['bridge']);
        const items = new Map([
            [`${baseSource}/button.json`, latestButton],
            [`${pinnedSource}/button.json`, pinnedButton],
            [`${pinnedSource}/pinned-icon.json`, icon],
            [`${baseSource}/bridge.json`, bridge],
            [`${baseSource}/alert.json`, alert],
        ]);
        const requestedItems: string[] = [];
        const client = createClient(async url => {
            if (url.endsWith('/registry-manifest.json')) return new Response(null, { status: HTTP_NOT_FOUND_STATUS });
            requestedItems.push(url);
            const item = items.get(url);
            return item ? createJsonResponse(item) : new Response(null, { status: HTTP_NOT_FOUND_STATUS });
        }, [baseSource]);

        const result = await client.resolve(roots);

        expect(result.items).toEqual([icon, pinnedButton, bridge, alert]);
        expect(result.registryDependencies).toEqual(['bridge', dependency, 'pinned-icon']);
        expect(result.npmDependencies).toEqual(['pinned-package']);
        if (dependency === 'button' || dependency === 'button@latest') {
            expect(requestedItems.filter(url => url.endsWith('/button.json'))).toEqual([`${pinnedSource}/button.json`]);
        }
        expect(result.hitSources.get('button')).toBe(pinnedSource);
        expect(result.itemSnapshots.get('button')).toEqual({
            item: pinnedButton,
            source: pinnedSource,
            baseSource,
            version: '1.2.0',
        });
    });

    it('rejects different explicit versions for the same component before fetching', async () => {
        const source = 'https://raw.githubusercontent.com/org/repo/main/registry';
        const client = createClient(async () => {
            throw new Error('Unexpected registry request');
        }, [source]);

        await expect(client.resolve(['button@1.0.0', 'button@v2.0.0'])).rejects.toMatchObject({
            code: 'INVALID_REGISTRY',
            message: 'Component "button" was requested at conflicting versions v1.0.0 and v2.0.0.',
        });
    });

    it.each([['button', 'card@v1.2.0'], ['card@v1.2.0', 'button']])(
        'preserves the inherited fixed registry version for roots %s and %s',
        async (first, second) => {
            const source = 'https://example.test/private/releases/download/v1.2.0';
            const button = createRegistryItem('button');
            const card = createRegistryItem('card', ['button']);
            const items = new Map([
                [`${source}/button.json`, button],
                [`${source}/card.json`, card],
            ]);
            const client = createClient(async url => {
                const item = items.get(url);
                return item ? createJsonResponse(item) : new Response(null, { status: HTTP_NOT_FOUND_STATUS });
            }, [source]);
            const result = await client.resolve([first, second]);

            expect(result.items.map(item => item.name)).toEqual(['button', 'card']);
            expect(result.itemSnapshots.get('button')).toEqual({ item: button, source, version: 'v1.2.0' });
        },
    );

    it('requires a base registry for a dependency pinned to a different version than its parent', async () => {
        const source = 'https://example.test/private/releases/download/v1.2.0';
        const card = createRegistryItem('card', ['button@2.0.0']);
        const client = createClient(async url => url === `${source}/card.json`
            ? createJsonResponse(card) : new Response(null, { status: HTTP_NOT_FOUND_STATUS }), [source]);

        await expect(client.resolve(['card'])).rejects.toMatchObject({
            code: 'INVALID_REGISTRY',
            message: `Component "button" uses registry source ${source} without a recorded base registry. Pass --registry <base-registry> to select a different version.`,
        });
    });

    it('inherits the parent snapshot for @latest with a recorded registry base', async () => {
        const baseSource = 'https://example.test/private/releases/latest/download';
        const pinnedSource = 'https://example.test/private/releases/download/v1.2.0';
        const card = createRegistryItem('card', ['button@latest']);
        const button = createRegistryItem('button');
        const items = new Map([
            [`${pinnedSource}/card.json`, card],
            [`${pinnedSource}/button.json`, button],
        ]);
        const client = createClient(async url => {
            const item = items.get(url);
            return item ? createJsonResponse(item) : new Response(null, { status: HTTP_NOT_FOUND_STATUS });
        }, [baseSource]);

        const result = await client.resolve(['card@1.2.0']);

        expect(result.items).toEqual([button, card]);
        expect(result.itemSnapshots.get('button')).toEqual({ item: button, source: pinnedSource, baseSource, version: '1.2.0' });
    });

    it.each([['card', 'button@2.0.0'], ['button@2.0.0', 'card']])(
        'rejects an explicit root from another registry for %s and %s',
        async (first, second) => {
            const left = 'https://example.test/left/releases/latest/download';
            const leftPinned = 'https://example.test/left/releases/download/v2.0.0';
            const right = 'https://example.test/right/releases/latest/download';
            const rightPinned = 'https://example.test/right/releases/download/v2.0.0';
            const items = new Map([
                [`${left}/card.json`, createRegistryItem('card', ['bridge'])],
                [`${left}/bridge.json`, createRegistryItem('bridge', ['button'])],
                [`${left}/button.json`, createRegistryItem('button')],
                [`${rightPinned}/button.json`, createRegistryItem('button')],
            ]);
            const requestedUrls: string[] = [];
            const client = createClient(async url => {
                requestedUrls.push(url);
                const item = items.get(url);
                return item ? createJsonResponse(item) : new Response(null, { status: HTTP_NOT_FOUND_STATUS });
            }, [left, right]);

            await expect(client.resolve([first, second])).rejects.toMatchObject({
                code: 'INVALID_REGISTRY',
                message: `Component "button" was resolved from conflicting registries ${left} and ${rightPinned}.`,
            });
            expect(requestedUrls).toContain(`${leftPinned}/button.json`);
            expect(requestedUrls).toContain(`${rightPinned}/button.json`);
        },
    );

    it('rejects the same explicit dependency version when it resolves from distinct registries', async () => {
        const left = 'https://example.test/left/releases/download/v1.2.0';
        const right = 'https://example.test/right/releases/download/v1.2.0';
        const dependency = createRegistryItem('button');
        const client = createClient(async url => [left, right].some(source => url === `${source}/button.json`)
            ? createJsonResponse(dependency) : new Response(null, { status: HTTP_NOT_FOUND_STATUS }));
        const rootSnapshots = new Map([
            ['left', { item: createRegistryItem('left', ['button@1.2.0']), source: left }],
            ['right', { item: createRegistryItem('right', ['button@v1.2.0']), source: right }],
        ]);

        await expect(client.resolve(['left', 'right'], { rootSnapshots })).rejects.toMatchObject({
            code: 'INVALID_REGISTRY',
            message: `Component "button" was resolved from conflicting registries ${left} and ${right}.`,
        });
    });

    it('loads independent dependency branches concurrently', async (): Promise<void> => {
        const itemA: RegistryItem = createRegistryItem('parallel-a', ['parallel-b', 'parallel-c']);
        const itemB: RegistryItem = createRegistryItem('parallel-b');
        const itemC: RegistryItem = createRegistryItem('parallel-c');
        const items: readonly RegistryItem[] = [itemA, itemB, itemC];
        const branchNames: Set<string> = new Set();
        let releaseBranches: (() => void) | undefined;
        const branchesReady: Promise<void> = new Promise<void>((resolve: () => void): void => {
            releaseBranches = resolve;
        });
        const httpFetcher: HttpFetcher = async (url: string): Promise<Response> => {
            const item: RegistryItem | undefined = items.find(
                (candidate: RegistryItem): boolean => url.endsWith(`/${candidate.name}.json`),
            );
            if (!item) {
                return new Response('Not Found', { status: HTTP_NOT_FOUND_STATUS });
            }
            if (item.name === itemB.name || item.name === itemC.name) {
                branchNames.add(item.name);
                if (branchNames.size === EXPECTED_CONCURRENT_BRANCHES) {
                    releaseBranches?.();
                }
                await branchesReady;
            }
            return createJsonResponse(item);
        };
        const client: RegistryClient = createClient(httpFetcher);

        const result: ResolvedComponentPlan = await client.resolve(['parallel-a']);

        expect(branchNames).toEqual(new Set(['parallel-b', 'parallel-c']));
        expect(result.items.map((item: RegistryItem): string => item.name)).toEqual([
            'parallel-b',
            'parallel-c',
            'parallel-a',
        ]);
    }, RESOLUTION_HANG_GUARD_MS);
});
