import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import { mkdir, mkdtemp, readFile, rename, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { COMPONENT_METADATA, type RegistryItem } from 'brutx-shared-vue';
import { expect, it, vi } from 'vitest';
import { DiskFileSystemAdapter } from '../src/fs/disk-fs.js';
import { createRegistryCompiler, runBuild, type RunnerOptions } from '../src/runner/build-runner.js';
import { RegistryWatcher, WATCH_DEBOUNCE_MS } from '../src/runner/watcher.js';

function getFixturePaths(root: string) {
    const source = path.join(root, 'src');
    return {
        componentsDir: path.join(source, 'components'),
        composablesDir: path.join(source, 'composables'),
        directivesDir: path.join(source, 'directives'),
        libDir: path.join(source, 'lib'),
        localesDir: path.join(source, 'locales'),
        typesDir: path.join(source, 'types'),
        manifestPath: path.join(root, 'registry-manifest.json'),
        outputDir: path.join(root, 'registry'),
    };
}

it('publishes nested locale modules with resolved imports and path-sensitive cache inputs', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'brutx-registry-locale-'));
    const paths = getFixturePaths(root);
    const localeName = 'locale-zh-cn';
    const nestedLabel = path.join(paths.localesDir, 'deep', 'label.ts');
    const options: RunnerOptions = {
        paths,
        metadata: { button: COMPONENT_METADATA.button },
        useLiveManifest: true,
        publicProjection: {
            button: {
                componentId: 'button',
                exports: [{ source: './Button.vue', sourceName: 'default', publicName: 'Button', kind: 'value' }],
            },
        },
    };
    const readItem = async (name: string) => JSON.parse(await readFile(path.join(paths.outputDir, `${name}.json`), 'utf-8')) as RegistryItem;
    const fs = new DiskFileSystemAdapter();
    const reads = vi.spyOn(DiskFileSystemAdapter.prototype, 'readFile');

    try {
        await fs.writeFile(path.join(paths.componentsDir, 'button', 'Button.vue'), [
            '<script setup lang="ts">',
            'import { label } from "../../locales/deep/label";',
            '</script>',
            '<template><div>{{ label }}</div></template>',
        ].join('\n'));
        await fs.writeFile(path.join(root, 'tsconfig.json'), JSON.stringify({
            compilerOptions: { paths: { '@translations/*': ['./src/locales/*'] } },
        }));
        await fs.writeFile(path.join(paths.localesDir, 'label.ts'), 'export const label = "顶层";');
        await fs.writeFile(nestedLabel, [
            'import { prefix } from "./prefix";',
            'export { suffix } from "../shared/suffix";',
            'import { phrase } from "@translations/shared/phrase";',
            'export const label = prefix + phrase;',
        ].join('\r\n'));
        await fs.writeFile(path.join(paths.localesDir, 'deep', 'prefix.ts'), 'export const prefix = "你好";');
        await fs.writeFile(path.join(paths.localesDir, 'deep', 'index.ts'), 'export { label } from "./label";');
        const testFiles = ['deep/label.spec.ts', 'deep/label.test.ts', 'deep/__tests__/fixture.ts', 'deep/__snapshots__/fixture.ts'];
        for (const filename of testFiles) {
            await fs.writeFile(path.join(paths.localesDir, filename), 'import { it } from "vitest"; it("locale", () => {});');
        }
        await fs.writeFile(path.join(paths.localesDir, 'deep', 'label.json'), '{}');
        await fs.writeFile(path.join(paths.localesDir, 'shared', 'phrase.ts'), 'export const phrase = "世界";');
        await fs.writeFile(path.join(paths.localesDir, 'shared', 'suffix.ts'), 'export const suffix = "!";');

        const inputs = new Set<string>();
        await runBuild(options, inputs);
        expect(reads.mock.calls.filter(([filename]) => filename === nestedLabel)).toEqual([[nestedLabel, 'utf-8']]);
        expect(inputs).toContain(nestedLabel);
        expect(inputs).toContain(path.join(paths.localesDir, 'label.ts'));
        for (const filename of testFiles) expect(inputs).not.toContain(path.join(paths.localesDir, filename));
        expect((await readItem('button')).registryDependencies).toContain(localeName);
        const locale = await readItem(localeName);
        expect(locale.files.map(file => file.path)).toEqual([
            'locales/deep/index.ts',
            'locales/deep/label.ts',
            'locales/deep/prefix.ts',
            'locales/label.ts',
            'locales/shared/phrase.ts',
            'locales/shared/suffix.ts',
        ]);
        expect(locale.files.find(file => file.path === 'locales/deep/label.ts')?.content).toBe([
            'import { prefix } from "@/locales/deep/prefix";',
            'export { suffix } from "@/locales/shared/suffix";',
            'import { phrase } from "@/locales/shared/phrase";',
            'export const label = prefix + phrase;',
        ].join('\n'));

        const { compiler } = await createRegistryCompiler(options);
        const unchanged = await compiler.compileAll();
        expect(unchanged.itemResults.find(item => item.name === localeName)?.inputUnchanged).toBe(true);

        await rename(
            path.join(paths.localesDir, 'label.ts'),
            path.join(paths.localesDir, 'other-label.ts'),
        );
        const renamed = await compiler.compileAll();
        const renamedLocale = renamed.itemResults.find(item => item.name === localeName);
        expect(renamedLocale?.inputUnchanged).toBe(false);
        const renamedPaths = renamedLocale?.item.files.map(file => file.path);
        expect(renamedPaths).toContain('locales/other-label.ts');
        expect(renamedPaths).not.toContain('locales/label.ts');
    } finally {
        reads.mockRestore();
        await rm(root, { recursive: true, force: true });
    }
});

it('watches new nested locale inputs and directory renames', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'brutx-watch-locale-'));
    const paths = getFixturePaths(root);
    const watchedRoot = path.dirname(paths.localesDir);
    const emitters = new Map<string, (event: fs.WatchEventType, filename: string) => void>();
    const onRebuild = vi.fn(async (_inputs: Set<string>) => {});
    const watcher = new RegistryWatcher(paths, { onRebuild });
    vi.useFakeTimers();
    const watch = vi.spyOn(fs, 'watch').mockImplementation((directory, _options, listener) => {
        if (listener) emitters.set(String(directory), (event, filename) => listener(event, filename));
        return Object.assign(new EventEmitter(), { close: vi.fn() }) as fs.FSWatcher;
    });
    try {
        const localeFolder = path.join(paths.localesDir, 'group', 'translations.v1');
        await mkdir(path.dirname(localeFolder), { recursive: true });
        await watcher.start();
        const emit = emitters.get(watchedRoot)!;

        emit('change', 'locales/group/untracked.test.ts');
        emit('change', 'locales/group/untracked.spec.ts');
        emit('rename', 'locales/group/__tests__/fixture.ts');
        emit('rename', 'locales/group/__snapshots__/fixture.ts');
        await vi.advanceTimersByTimeAsync(WATCH_DEBOUNCE_MS);
        expect(onRebuild).not.toHaveBeenCalled();

        emit('rename', 'locales/group/index.ts');
        await vi.advanceTimersByTimeAsync(WATCH_DEBOUNCE_MS);
        expect(onRebuild).toHaveBeenCalledTimes(1);

        await mkdir(localeFolder);
        emit('rename', path.relative(watchedRoot, localeFolder));
        await vi.advanceTimersByTimeAsync(WATCH_DEBOUNCE_MS);
        expect(onRebuild).toHaveBeenCalledTimes(2);
    } finally {
        watcher.stop();
        watch.mockRestore();
        vi.useRealTimers();
        await rm(root, { recursive: true, force: true });
    }
});
