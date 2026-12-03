import { mkdtemp, readlink, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { computeRegistryIntegrity, computeRegistryManifestIntegrity, REGISTRY_ITEM_SCHEMA_URL, type RegistryItem } from 'brutx-shared-vue';
import { describe, expect, it, vi } from 'vitest';
import type { CompiledRegistryResult } from '../../src/compiler/types.js';
import { DiskFileSystemAdapter } from '../../src/fs/disk-fs.js';
import { MemoryFileSystemAdapter } from '../../src/fs/memory-fs.js';
import { DiskEmitter } from '../../src/emitters/disk-emitter.js';
import { buildRegistrySbom } from '../../src/emitters/sbom-generator.js';
import { readRegistrySnapshot } from '../../src/emitters/read-registry-snapshot.js';
import { readPublishedRegistry, registryPublicationDirectory } from '../../src/emitters/snapshot-publication.js';
import {
    DEPENDENCY_GRAPH_DOT_FILENAME,
    DEPENDENCY_GRAPH_JSON_FILENAME,
    INDEX_FILENAME,
    MANIFEST_FILENAME,
    REGISTRY_INDEX_SCHEMA_URL,
    REGISTRY_MANIFEST_SCHEMA_URL,
    SBOM_FILENAME,
    projectRegistryIndexItem,
} from '../../src/emitters/snapshot-contract.js';

const output = '/dist/registry';
const buttonFile = 'button.json';
const transaction = registryPublicationDirectory(output);
const candidate = path.join(transaction, 'candidate');
const previous = path.join(transaction, 'previous');

function makeResult(
    code: string,
    version: string,
    buildTimestamp: string | null = null,
    registryDependencies: RegistryItem[] = [],
): CompiledRegistryResult {
    const itemFiles: RegistryItem['files'] = [
        { path: 'components/ui/button/Button.vue', type: 'registry:ui', content: code },
    ];
    const button: RegistryItem = {
        $schema: REGISTRY_ITEM_SCHEMA_URL,
        name: 'button',
        type: 'registry:ui',
        title: 'Button',
        description: 'Button component',
        dependencies: [],
        registryDependencies: registryDependencies.map(item => item.name),
        files: itemFiles,
        tailwind: {},
        cssVars: {},
        integrity: computeRegistryIntegrity(itemFiles),
    };
    const items = [button, ...registryDependencies];
    const index = {
        $schema: REGISTRY_INDEX_SCHEMA_URL,
        name: 'brutx-ui-vue',
        schemaVersion: 1,
        registryVersion: version,
        homepage: 'https://github.com/lidaixingchen/brutxui-vue3',
        items: items.map(projectRegistryIndexItem),
    };
    const manifestData = {
        $schema: REGISTRY_MANIFEST_SCHEMA_URL,
        name: index.name,
        schemaVersion: index.schemaVersion,
        registryVersion: index.registryVersion,
        buildTimestamp,
        gitCommit: null,
        itemCount: index.items.length,
        items: Object.fromEntries([...items].sort((a, b) => a.name.localeCompare(b.name)).map(item => [item.name, {
            integrity: item.integrity,
            fileCount: item.files.length,
            dependencies: item.dependencies,
            registryDependencies: item.registryDependencies,
        }])),
    };
    const manifest = { ...manifestData, integrity: computeRegistryManifestIntegrity(manifestData) };
    return {
        index,
        manifest,
        sbom: buildRegistrySbom(index, manifest.integrity, { timestamp: buildTimestamp }),
        items: new Map(items.map(item => [item.name, item])),
        itemResults: [],
        cacheRecord: {},
        totalDurationMs: 0,
    };
}

const first = makeResult('<template><button /></template>', '0.1.0');
const next = makeResult('<template><button>New</button></template>', '0.2.0');
const badgeFiles: RegistryItem['files'] = [
    { path: 'components/ui/badge/Badge.vue', type: 'registry:ui', content: '<template><span /></template>' },
];
const badge: RegistryItem = {
    ...first.items.get('button')!,
    name: 'badge',
    files: badgeFiles,
    integrity: computeRegistryIntegrity(badgeFiles),
};

describe('DiskEmitter', () => {
    it('replaces a legacy directory with one validated snapshot', async () => {
        const fs = new MemoryFileSystemAdapter({ [path.join(output, 'stale.json')]: '{}' });
        const emitter = new DiskEmitter(fs);

        const { writtenCount, cleanedCount } = await emitter.emit(first, output);
        expect(writtenCount).toBe(first.items.size + 3);
        expect(cleanedCount).toBe(1);
        expect(await fs.readdir(output)).toEqual([buttonFile, INDEX_FILENAME, MANIFEST_FILENAME, SBOM_FILENAME]);
        expect((await readRegistrySnapshot(fs, output)).items.get('button')?.integrity).toBe(first.items.get('button')?.integrity);
    });

    it('refreshes requested dependency graphs and preserves caller entries when removing stale items', async () => {
        const fs = new MemoryFileSystemAdapter();
        const emitter = new DiskEmitter(fs);
        const callerEntries = {
            'robots.txt': 'caller resource',
            'nested.json/info.txt': 'caller directory',
            'nested/info.txt': 'caller directory',
        };
        const graphFile = path.join(output, DEPENDENCY_GRAPH_JSON_FILENAME);
        const dotFile = path.join(output, DEPENDENCY_GRAPH_DOT_FILENAME);
        await fs.writeFile(graphFile, '{}');
        await fs.writeFile(dotFile, 'digraph {}');
        const staleItem = 'stale.json';
        for (const [name, content] of Object.entries({ ...callerEntries, [staleItem]: '{}' })) {
            await fs.writeFile(path.join(output, name), content);
        }

        const withDependency = makeResult('<template><button /></template>', '0.1.0', null, [badge]);
        const result = await emitter.emit(withDependency, output);
        expect(result.cleanedCount).toBe(1);
        expect(result.writtenCount).toBe(withDependency.items.size + 5);
        expect(await fs.readJson(graphFile)).toEqual({
            nodes: [{ name: 'badge', inDegree: 1, outDegree: 0 }, { name: 'button', inDegree: 0, outDegree: 1 }],
            edges: [{ from: 'button', to: 'badge' }],
        });
        expect(await fs.readFile(dotFile)).toContain('"button" -> "badge"');
        for (const [name, content] of Object.entries(callerEntries)) {
            expect(await fs.readFile(path.join(output, name))).toBe(content);
        }
        expect(await fs.pathExists(path.join(output, staleItem))).toBe(false);
        expect([...(await readRegistrySnapshot(fs, output)).items.keys()]).toEqual(['button', 'badge']);
    });

    it('preserves published artifacts when a dependency graph cannot be regenerated', async () => {
        const fs = new MemoryFileSystemAdapter();
        const emitter = new DiskEmitter(fs);
        const graphFile = path.join(output, DEPENDENCY_GRAPH_JSON_FILENAME);
        const graph = '{}';
        await emitter.emit(first, output);
        await fs.writeFile(graphFile, graph);
        const publishedButton = await fs.readFile(path.join(output, buttonFile));
        const writeFile = fs.writeFile.bind(fs);
        const failure = new Error('Dependency graph could not be written');
        vi.spyOn(fs, 'writeFile').mockImplementation(async (filename, data, encoding) => {
            if (filename === path.join(candidate, DEPENDENCY_GRAPH_JSON_FILENAME)) throw failure;
            await writeFile(filename, data, encoding);
        });

        await expect(emitter.emit(next, output)).rejects.toThrow(failure);
        expect(await fs.readFile(graphFile)).toBe(graph);
        expect(await fs.readFile(path.join(output, buttonFile))).toBe(publishedButton);
    });

    it.each(['directory', 'symlink'])('keeps both graph paths intact when the JSON path is a %s', async entryType => {
        const fs = new MemoryFileSystemAdapter();
        const emitter = new DiskEmitter(fs);
        const dot = path.join(output, DEPENDENCY_GRAPH_DOT_FILENAME);
        const json = path.join(output, DEPENDENCY_GRAPH_JSON_FILENAME);
        const userFile = entryType === 'directory' ? path.join(json, 'notes.txt') : path.join(output, 'notes.txt');
        await emitter.emit(first, output);
        await fs.writeFile(dot, 'previous DOT');
        await fs.writeFile(userFile, 'user-owned notes');
        if (entryType === 'symlink') await fs.symlink(userFile, json);

        await expect(emitter.publishDependencyGraphs(output, async () => first.index.items))
            .rejects.toThrow('Dependency graph file conflicts with an existing entry');
        expect(await fs.readFile(dot)).toBe('previous DOT');
        expect(await fs.readFile(userFile)).toBe('user-owned notes');
        expect((await fs.lstat(json)).isSymbolicLink()).toBe(entryType === 'symlink');
    });

    it('preserves a regular graph alias and a dangling graph alias on a case-insensitive filesystem', async () => {
        const fs = new MemoryFileSystemAdapter({}, { caseSensitive: false });
        const emitter = new DiskEmitter(fs);
        const alias = path.join(output, 'Deps.Dot');
        const json = path.join(output, DEPENDENCY_GRAPH_JSON_FILENAME);
        const target = path.join(path.dirname(output), 'unwritten.txt');
        await emitter.emit(first, output);
        await fs.writeFile(alias, 'user graph');
        await fs.writeFile(json, 'previous JSON');

        const validate = async () => (await readRegistrySnapshot(fs, output)).index.items;
        await expect(emitter.publishDependencyGraphs(output, validate)).rejects.toThrow('Registry candidate path conflicts');
        expect(await fs.readFile(alias)).toBe('user graph');
        expect(await fs.readFile(json)).toBe('previous JSON');
        expect(await fs.readdir(output)).toContain('Deps.Dot');
        expect(await fs.pathExists(candidate)).toBe(false);

        await fs.remove(alias);
        await fs.symlink(target, alias);
        await expect(emitter.publishDependencyGraphs(output, validate)).rejects.toThrow('Registry candidate path conflicts');
        expect((await fs.lstat(alias)).isSymbolicLink()).toBe(true);
        expect(await fs.pathExists(target)).toBe(false);
        expect(await fs.readFile(json)).toBe('previous JSON');
    });

    it('keeps caller names that can coexist with graph, metadata and item files', async () => {
        const fs = new MemoryFileSystemAdapter({}, { caseSensitive: true });
        const emitter = new DiskEmitter(fs);
        const callerEntries = ['Deps.Dot', 'Deps.json', 'Index.json', 'Button.json'];
        await emitter.emit(first, output);
        for (const name of callerEntries) {
            await fs.writeFile(path.join(output, name), name);
        }

        await emitter.publishDependencyGraphs(output, async directory => (await readRegistrySnapshot(fs, directory)).index.items);
        await emitter.emit(next, output);

        for (const name of callerEntries) {
            expect(await fs.readFile(path.join(output, name))).toBe(name);
        }
        expect(await fs.readFile(path.join(output, DEPENDENCY_GRAPH_DOT_FILENAME))).toContain('digraph registry');
        expect(await fs.readJson(path.join(output, DEPENDENCY_GRAPH_JSON_FILENAME))).toMatchObject({ edges: [] });
        expect((await readRegistrySnapshot(fs, output)).index.registryVersion).toBe(next.index.registryVersion);
    });

    it('retains the published snapshot when new item and metadata names collide with caller names', async () => {
        const fs = new MemoryFileSystemAdapter({}, { caseSensitive: false });
        const emitter = new DiskEmitter(fs);
        const userItemFile = path.join(output, 'Badge.json');
        const userIndexFile = path.join(output, 'Index.json');
        const existingIndex = path.join(output, INDEX_FILENAME);
        const nextWithBadge = makeResult('<template><button /></template>', next.index.registryVersion, null, [badge]);
        await emitter.emit(first, output);
        await fs.writeFile(userItemFile, 'user item name');

        await expect(emitter.emit(nextWithBadge, output)).rejects.toThrow('Registry candidate path conflicts');
        expect(await fs.readFile(userItemFile)).toBe('user item name');
        expect((await fs.readJson<CompiledRegistryResult['index']>(existingIndex)).registryVersion).toBe(first.index.registryVersion);
        expect(await fs.pathExists(candidate)).toBe(false);

        await fs.remove(existingIndex);
        await fs.writeFile(userIndexFile, 'user metadata name');
        await expect(emitter.emit(next, output)).rejects.toThrow('Registry candidate path conflicts');
        expect(await fs.readFile(userIndexFile)).toBe('user metadata name');
        expect(await fs.readdir(output)).toContain('Index.json');
    });

    it('rejects generated item names that resolve to the same candidate path', async () => {
        const fs = new MemoryFileSystemAdapter({}, { caseSensitive: false });
        const emitter = new DiskEmitter(fs);
        const upperBadgeFiles = badgeFiles.map(file => ({ ...file, path: 'components/ui/Badge/Badge.vue' }));
        const upperBadge = { ...badge, name: 'Badge', files: upperBadgeFiles, integrity: computeRegistryIntegrity(upperBadgeFiles) };
        const conflicting = makeResult('<template><button /></template>', next.index.registryVersion, null, [badge, upperBadge]);
        await emitter.emit(first, output);

        await expect(emitter.emit(conflicting, output)).rejects.toThrow('Registry candidate path conflicts');
        expect((await readRegistrySnapshot(fs, output)).index.registryVersion).toBe(first.index.registryVersion);
        expect(await fs.pathExists(candidate)).toBe(false);
    });

    it('publishes both graphs in one snapshot after successful candidate writes', async () => {
        const fs = new MemoryFileSystemAdapter();
        const emitter = new DiskEmitter(fs);
        const dot = path.join(output, DEPENDENCY_GRAPH_DOT_FILENAME);
        const json = path.join(output, DEPENDENCY_GRAPH_JSON_FILENAME);
        const userFile = path.join(output, 'notes.txt');
        const userLink = path.join(output, 'notes-link.txt');
        await emitter.emit(first, output);
        await fs.writeFile(dot, 'previous DOT');
        await fs.writeFile(json, 'previous JSON');
        await fs.writeFile(userFile, 'user-owned notes');
        await fs.symlink('notes.txt', userLink);
        const publishedButton = await fs.readFile(path.join(output, buttonFile));
        const realWrite = fs.writeFile.bind(fs);
        const writes = vi.spyOn(fs, 'writeFile').mockImplementation(async (filename, data, encoding) => {
            if (filename === path.join(candidate, DEPENDENCY_GRAPH_JSON_FILENAME)) throw new Error('Second graph write failed');
            await realWrite(filename, data, encoding);
        });

        await expect(emitter.publishDependencyGraphs(output, async () => first.index.items))
            .rejects.toThrow('Second graph write failed');
        expect(writes.mock.calls.some(([name]) => name === path.join(candidate, DEPENDENCY_GRAPH_DOT_FILENAME))).toBe(true);
        expect(await fs.readFile(dot)).toBe('previous DOT');
        expect(await fs.readFile(json)).toBe('previous JSON');
        expect(await fs.pathExists(candidate)).toBe(false);

        writes.mockRestore();
        await expect(emitter.publishDependencyGraphs(output, async () => first.index.items)).resolves.toBe(output);
        expect(await fs.readFile(dot)).toContain('"button";');
        expect(await fs.readJson(json)).toEqual({ nodes: [{ name: 'button', inDegree: 0, outDegree: 0 }], edges: [] });
        expect(await fs.readFile(path.join(output, buttonFile))).toBe(publishedButton);
        expect((await fs.lstat(userLink)).isSymbolicLink()).toBe(true);
        expect(await fs.readFile(userLink)).toBe('user-owned notes');
    });

    it('rejects an item file missing from the published index', async () => {
        const fs = new MemoryFileSystemAdapter();
        await new DiskEmitter(fs).emit(first, output);
        await fs.writeFile(path.join(output, 'unindexed.json'), '{}');

        await expect(readRegistrySnapshot(fs, output)).rejects.toThrow(
            '[index.json] Missing entries for unindexed.json.',
        );
    });

    it.each([
        ['disk', DiskFileSystemAdapter],
        ['memory', MemoryFileSystemAdapter],
    ] as const)('preserves relocatable caller symlinks on %s', async (_backend, Adapter) => {
        const fs = new Adapter();
        const folder = await fs.mkdtemp(path.join(tmpdir(), 'brutx-registry-caller-links-'));
        const directory = path.join(folder, 'registry');
        const moved = path.join(folder, 'moved');
        const emitter = new DiskEmitter(fs);
        const target = 'assets/icon.svg';
        const nestedLink = 'nested/shortcut.svg';
        const rootLink = 'shortcut.svg';
        const danglingLink = 'nested/future.svg';
        const danglingTarget = 'assets/future.svg';
        const links = {
            [nestedLink]: `../${target}`,
            [rootLink]: `./${target}`,
            [danglingLink]: `../${danglingTarget}`,
        };
        const svg = '<svg />';
        const makeLink = (target: string, name: string) => {
            const link = path.join(directory, name);
            return fs instanceof MemoryFileSystemAdapter ? fs.symlink(target, link) : symlink(target, link, 'file');
        };
        try {
            await emitter.emit(first, directory);
            await fs.writeFile(path.join(directory, target), svg);
            await fs.ensureDir(path.join(directory, 'nested'));
            for (const [name, target] of Object.entries(links)) await makeLink(target, name);
            const diskTargets = fs instanceof DiskFileSystemAdapter
                ? await Promise.all(Object.keys(links).map(name => readlink(path.join(directory, name))))
                : undefined;

            await emitter.emit(next, directory);
            await fs.rename(directory, moved);

            for (const name of Object.keys(links)) {
                expect((await fs.lstat(path.join(moved, name))).isSymbolicLink()).toBe(true);
            }
            if (diskTargets) {
                expect(await Promise.all(Object.keys(links).map(name => readlink(path.join(moved, name))))).toEqual(diskTargets);
            }
            expect(await fs.readFile(path.join(moved, nestedLink))).toBe(svg);
            expect(await fs.readFile(path.join(moved, rootLink))).toBe(svg);
            expect(await fs.pathExists(path.join(moved, danglingLink))).toBe(false);
            await fs.writeFile(path.join(moved, danglingTarget), svg);
            expect(await fs.readFile(path.join(moved, danglingLink))).toBe(svg);
        } finally {
            await fs.remove(folder);
        }
    });

    it('rejects unindexed JSON links and removes them on rebuild', async () => {
        const folder = await mkdtemp(path.join(tmpdir(), 'brutx-registry-extra-links-'));
        const directory = path.join(folder, 'registry');
        const target = path.join(folder, 'external.json');
        const fs = new DiskFileSystemAdapter();
        const emitter = new DiskEmitter(fs);
        try {
            await emitter.emit(first, directory);
            await fs.writeFile(target, '{}');
            await symlink(target, path.join(directory, 'stale.json'), 'file');
            await symlink('missing.json', path.join(directory, 'dangling.json'), 'file');
            await fs.writeFile(path.join(directory, 'caller.json', 'data.txt'), 'caller data');

            await expect(readRegistrySnapshot(fs, directory)).rejects.toThrow(/Missing entries for (?=.*dangling\.json)(?=.*stale\.json)/u);
            expect((await emitter.emit(next, directory)).cleanedCount).toBe(2);
            expect(await fs.readdir(directory)).not.toContain('dangling.json');
            expect(await fs.readdir(directory)).not.toContain('stale.json');
            expect(await fs.readFile(target)).toBe('{}');
            expect(await fs.readFile(path.join(directory, 'caller.json', 'data.txt'))).toBe('caller data');
            expect((await readRegistrySnapshot(fs, directory)).items.get('button')?.integrity).toBe(next.items.get('button')?.integrity);
        } finally {
            await rm(folder, { recursive: true, force: true });
        }
    });

    it('preserves a caller directory that conflicts with a generated filename', async () => {
        const callerFile = path.join(output, buttonFile, 'owned.txt');
        const content = 'caller data inside a directory';
        const fs = new MemoryFileSystemAdapter({ [callerFile]: content });
        const emitter = new DiskEmitter(fs);

        await expect(emitter.emit(first, output)).rejects.toThrow('Registry output file conflicts');
        expect(await fs.readFile(callerFile)).toBe(content);
        expect(await fs.pathExists(path.join(output, INDEX_FILENAME))).toBe(false);
    });

    it('serializes same-adapter publishers and keeps successful output after a queued failure', async () => {
        const fs = new MemoryFileSystemAdapter();
        const emitter = new DiskEmitter(fs);
        await emitter.emit(first, output);
        let arrived!: () => void;
        let proceed!: () => void;
        const entered = new Promise<void>(resolve => { arrived = resolve; });
        const gate = new Promise<void>(resolve => { proceed = resolve; });

        const successful = emitter.build(output, async () => {
            arrived();
            await gate;
            return next;
        });
        await entered;
        const compile = vi.fn(async () => {
            throw new Error('queued build failed');
        });
        const failed = expect(new DiskEmitter(fs).build(path.join(output, '.'), compile)).rejects.toThrow('queued build failed');
        await new Promise<void>(resolve => { setImmediate(resolve); });
        expect(compile).not.toHaveBeenCalled();
        proceed();
        await successful;
        await failed;
        expect((await readRegistrySnapshot(fs, output)).items.get('button')?.integrity).toBe(next.items.get('button')?.integrity);
    });

    it('keeps the output symlink and restores its real target after an interrupted switch', async () => {
        const folder = await mkdtemp(path.join(tmpdir(), 'brutx-registry-link-'));
        const fs = new DiskFileSystemAdapter();
        try {
            const realParent = await fs.realpath(folder);
            const target = path.join(realParent, 'target');
            const alias = path.join(folder, 'alias');
            const emitter = new DiskEmitter(fs);
            await emitter.emit(first, target);
            await symlink(target, alias, process.platform === 'win32' ? 'junction' : 'dir');
            const recovery = path.join(registryPublicationDirectory(target), 'previous');
            await fs.rename(target, recovery);

            const restored = await readPublishedRegistry(fs, alias, dir => readRegistrySnapshot(fs, dir));
            expect(restored.items.get('button')?.integrity).toBe(first.items.get('button')?.integrity);
            await emitter.emit(next, alias);
            expect((await fs.lstat(alias)).isSymbolicLink()).toBe(true);
            expect((await readRegistrySnapshot(fs, target)).items.get('button')?.integrity).toBe(next.items.get('button')?.integrity);
        } finally {
            await rm(folder, { force: true, recursive: true });
        }
    });

    it('reads a stable published directory without creating transaction files', async () => {
        const fs = new MemoryFileSystemAdapter();
        await new DiskEmitter(fs).emit(first, output);
        const before = fs.dump();
        const ensureDir = vi.spyOn(fs, 'ensureDir');
        const snapshot = await readPublishedRegistry(fs, output, directory => readRegistrySnapshot(fs, directory));

        expect(snapshot.items.size).toBe(first.items.size);
        expect(ensureDir).not.toHaveBeenCalled();
        expect(fs.dump()).toEqual(before);
    });

    it('preserves a snapshot through candidate write and switch failures, then publishes on retry', async () => {
        const fs = new MemoryFileSystemAdapter();
        const emitter = new DiskEmitter(fs);
        await emitter.emit(first, output);
        await fs.writeFile(path.join(output, 'nested.json/info.txt'), 'unchanged on failure');
        const callerLink = path.join(output, 'nested.json/info-link.txt');
        await fs.symlink('./info.txt', callerLink);
        const baseline = fs.dump();

        const write = fs.writeJson.bind(fs);
        const writeFailure = vi.spyOn(fs, 'writeJson').mockImplementation(async (filename, data, options) => {
            if (filename === path.join(candidate, INDEX_FILENAME)) throw new Error('candidate write failed');
            await write(filename, data, options);
        });
        await expect(emitter.emit(next, output)).rejects.toThrow('candidate write failed');
        expect(fs.dump()).toEqual(baseline);
        writeFailure.mockRestore();

        const rename = fs.rename.bind(fs);
        const switchFailure = vi.spyOn(fs, 'rename').mockImplementation(async (from, to) => {
            if (from === candidate) throw new Error('candidate switch failed');
            await rename(from, to);
        });
        await expect(emitter.emit(next, output)).rejects.toThrow('candidate switch failed');
        expect(fs.dump()).toEqual(baseline);
        expect((await fs.lstat(callerLink)).isSymbolicLink()).toBe(true);
        expect(await fs.readFile(callerLink)).toBe('unchanged on failure');
        switchFailure.mockRestore();

        await emitter.emit(next, output);
        expect((await readRegistrySnapshot(fs, output)).items.get('button')?.integrity).toBe(next.items.get('button')?.integrity);
        expect(await fs.pathExists(previous)).toBe(false);
        expect(await fs.pathExists(candidate)).toBe(false);
    });

    it('restores the previous directory before work starts after an interrupted switch', async () => {
        const fs = new MemoryFileSystemAdapter();
        const emitter = new DiskEmitter(fs);
        await emitter.emit(first, output);
        const baseline = fs.dump();

        await fs.rename(output, previous);
        await fs.writeJson(path.join(candidate, buttonFile), next.items.get('button'));
        await expect(emitter.build(output, async () => {
            expect(fs.dump()).toEqual(baseline);
            throw new Error('compilation failed');
        })).rejects.toThrow('compilation failed');
        expect(fs.dump()).toEqual(baseline);
        await emitter.emit(next, output);
        expect((await readRegistrySnapshot(fs, output)).items.get('button')?.integrity).toBe(next.items.get('button')?.integrity);
    });

    it('refuses to publish a candidate containing a valid item from another snapshot', async () => {
        const fs = new MemoryFileSystemAdapter();
        const emitter = new DiskEmitter(fs);
        await emitter.emit(first, output);
        const baseline = fs.dump();
        const mixed = { ...next, items: first.items };
        await expect(emitter.emit(mixed, output)).rejects.toThrow(/\[button.json\].*does not match index.json/);
        expect(fs.dump()).toEqual(baseline);
    });

    it.each([
        ['./Missing.vue', 'Missing.vue'],
        ['@example/widgets/controls', 'npm package "@example/widgets"'],
    ])('refuses to publish a candidate missing the runtime dependency %s', async (specifier, message) => {
        const fs = new MemoryFileSystemAdapter();
        const emitter = new DiskEmitter(fs);
        await emitter.emit(first, output);
        const baseline = fs.dump();
        const broken = makeResult(
            `<script setup lang="ts">import "${specifier}";</script><template><button /></template>`,
            '0.2.0',
        );
        await expect(emitter.emit(broken, output)).rejects.toThrow(message);
        expect(fs.dump()).toEqual(baseline);
    });

    it('rejects a snapshot whose declared component dependency omits a script asset', async () => {
        const fs = new MemoryFileSystemAdapter();
        const cardFiles: RegistryItem['files'] = [
            { path: 'components/ui/card/Card.vue', type: 'registry:ui', content: '<template><div /></template>' },
        ];
        const card: RegistryItem = {
            ...first.items.get('button')!,
            name: 'card',
            title: 'Card',
            description: 'Card component',
            files: cardFiles,
            integrity: computeRegistryIntegrity(cardFiles),
        };
        const broken = makeResult(
            '<script setup>import icon from "@/components/ui/card/badge.svg?url"; void icon;</script>',
            '0.2.0',
            null,
            [card],
        );
        await fs.writeJson(path.join(output, INDEX_FILENAME), broken.index);
        await fs.writeJson(path.join(output, MANIFEST_FILENAME), broken.manifest);
        await fs.writeJson(path.join(output, SBOM_FILENAME), broken.sbom);
        for (const [name, item] of broken.items) await fs.writeJson(path.join(output, `${name}.json`), item);

        await expect(readRegistrySnapshot(fs, output)).rejects.toThrow(
            /\[button\.json\].*Button\.vue:.*imports runtime module "@\/components\/ui\/card\/badge\.svg\?url"/u,
        );
    });

    it.each([INDEX_FILENAME, MANIFEST_FILENAME, SBOM_FILENAME, buttonFile])(
        'rejects published snapshots with %s missing',
        async (filename) => {
            const fs = new MemoryFileSystemAdapter();
            await new DiskEmitter(fs).emit(first, output);
            await fs.remove(path.join(output, filename));
            await expect(readRegistrySnapshot(fs, output)).rejects.toThrow(`[${filename}]`);
        },
    );

    it('rejects an old SBOM and a stale timestamp with otherwise identical inputs', async () => {
        const fs = new MemoryFileSystemAdapter();
        const emitter = new DiskEmitter(fs);
        await emitter.emit(next, output);
        await fs.writeJson(path.join(output, SBOM_FILENAME), first.sbom);
        await expect(readRegistrySnapshot(fs, output)).rejects.toThrow('[registry-sbom.json]');

        const timestamped = makeResult('<template><button /></template>', '0.1.0', '2026-12-01T00:00:00.000Z');
        await emitter.emit(timestamped, output);
        await fs.writeJson(path.join(output, SBOM_FILENAME), first.sbom);
        await expect(readRegistrySnapshot(fs, output)).rejects.toThrow('[registry-sbom.json]');
    });

    it.each([
        ['legacy fields', { properties: undefined, manifestIntegrity: first.manifest.integrity, integrity: 'old' }],
        ['extra fields', { integrity: 'old' }],
        ['forged graph', { dependencies: [{ ref: 'brutx:item:button', dependsOn: ['npm:unknown'] }] }],
        ['valid but unrelated serial number', { serialNumber: 'urn:uuid:00000000-0000-5000-8000-000000000000' }],
        ['unrelated build tool', { metadata: { ...first.sbom.metadata, tools: { components: [] } } }],
    ])('rejects a published SBOM with %s', async (_label, change) => {
        const fs = new MemoryFileSystemAdapter();
        await new DiskEmitter(fs).emit(first, output);
        await fs.writeJson(path.join(output, SBOM_FILENAME), { ...first.sbom, ...change });

        await expect(readRegistrySnapshot(fs, output)).rejects.toThrow('[registry-sbom.json]');
    });
});
