import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { COMPONENT_METADATA } from 'brutx-shared-vue';
import { getDefaultPaths, runBuild, type RunnerOptions } from '../src/runner/build-runner.js';
import { runBuildInWorker } from '../src/runner/watch-runner.js';
import { RegistryWatcher } from '../src/runner/watcher.js';
import { DiskFileSystemAdapter } from '../src/fs/disk-fs.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function getFixturePaths(root: string) {
    const src = path.join(root, 'src');
    return {
        componentsDir: path.join(src, 'components'),
        composablesDir: path.join(src, 'composables'),
        directivesDir: path.join(src, 'directives'),
        libDir: path.join(src, 'lib'),
        localesDir: path.join(src, 'locales'),
        typesDir: path.join(src, 'types'),
        manifestPath: path.join(root, 'registry-manifest.json'),
        outputDir: path.join(root, 'registry'),
    };
}

function runFixtureBuild(
    paths: ReturnType<typeof getFixturePaths>,
    inputs: Set<string>,
    fs?: DiskFileSystemAdapter,
) {
    return runBuild({
        paths,
        fs,
        metadata: { button: COMPONENT_METADATA.button },
        publicProjection: {
            button: { componentId: 'button', exports: [
                { source: './Button.vue', sourceName: 'default', publicName: 'Button', kind: 'value' },
            ] },
        },
        useLiveManifest: true,
    }, inputs);
}

describe('RegistryWatcher', () => {
    const paths = getDefaultPaths();
    const uiDirectory = path.dirname(paths.manifestPath);
    const uiSources = path.dirname(paths.componentsDir);
    const sharedDirectory = path.resolve(__dirname, '../../shared');
    const registryDirectory = path.resolve(__dirname, '..');
    const debounceMs = 10;
    const emitRename = new Map<string, (filename: string, event?: fs.WatchEventType) => void>();
    const close = vi.fn();
    const onRebuild = vi.fn<(inputs: Set<string>) => Promise<void>>();
    let watcher: RegistryWatcher;

    beforeEach(() => {
        vi.useFakeTimers();
        vi.spyOn(fs, 'watch').mockImplementation((target, _options, listener) => {
            if (listener) emitRename.set(String(target), (filename, event = 'rename') => listener(event, filename));
            return Object.assign(new EventEmitter(), { close }) as fs.FSWatcher;
        });
        onRebuild.mockReset().mockResolvedValue(undefined);
        close.mockClear();
        watcher = new RegistryWatcher(paths, {
            debounceMs,
            onRebuild,
            additionalInputs: {
                directories: [path.join(sharedDirectory, 'src'), path.join(registryDirectory, 'src')],
                files: [],
            },
        });
    });

    afterEach(() => {
        watcher.stop();
        emitRename.clear();
        vi.restoreAllMocks();
        vi.useRealTimers();
    });

    it('coalesces shared sources and atomically replaced UI build inputs', async () => {
        await watcher.start();
        const emitUiRename = emitRename.get(uiDirectory)!;
        emitUiRename('exports-manifest.json');
        emitRename.get(uiSources)!(path.join('components', 'kanban', 'kanban.test.ts'));
        emitRename.get(registryDirectory)!(path.join('registry', 'index.json'));
        await vi.advanceTimersByTimeAsync(debounceMs);
        expect(onRebuild).not.toHaveBeenCalled();

        emitRename.get(sharedDirectory)!(path.join('src', 'components.ts'));
        emitUiRename('registry-manifest.json');
        emitUiRename('api-contract.ts');
        emitUiRename('package.json');
        await vi.advanceTimersByTimeAsync(debounceMs);
        expect(onRebuild).toHaveBeenCalledTimes(1);

        for (const [index, file] of ['registry-manifest.json', 'api-contract.ts', 'package.json'].entries()) {
            emitUiRename(file);
            await vi.advanceTimersByTimeAsync(debounceMs);
            expect(onRebuild).toHaveBeenCalledTimes(index + 2);
        }
    });

    it('observes tracked files inside a replaced input directory from its ancestor', async () => {
        const existsSync = fs.existsSync;
        vi.spyOn(fs, 'existsSync').mockImplementation(target => target !== paths.typesDir && existsSync(target));
        onRebuild.mockImplementation(async inputs => {
            inputs.add(path.join(paths.typesDir!, 'example.ts'));
        });
        await watcher.start();
        const emitSourceRename = emitRename.get(uiSources)!;
        emitSourceRename('types');
        await vi.advanceTimersByTimeAsync(debounceMs);
        expect(onRebuild).toHaveBeenCalledTimes(1);

        emitSourceRename(path.join('types', 'example.ts'));
        await vi.advanceTimersByTimeAsync(debounceMs);
        expect(onRebuild).toHaveBeenCalledTimes(2);
    });

    it('observes tracked resources and missing candidates across builds', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const asset = path.join('components', 'button', 'icon.svg');
        const missing = path.join('lib', 'data.payload');
        const build = Promise.withResolvers<void>();
        onRebuild.mockImplementationOnce(async inputs => {
            await build.promise;
            inputs.add(path.join(uiSources, asset));
        });
        const started = watcher.start({ buildInitially: true });
        const emit = emitRename.get(uiSources)!;
        emit(asset, 'change');
        build.resolve();
        await started;
        onRebuild.mockImplementation(async inputs => {
            inputs.add(path.join(uiSources, asset));
        });
        await vi.advanceTimersByTimeAsync(debounceMs);
        expect(onRebuild).toHaveBeenCalledTimes(2);

        emit(path.join('components', 'button', 'unrelated.svg'), 'change');
        emit(path.join('components', 'button', 'replacement.svg'));
        emitRename.get(registryDirectory)!(path.join('registry', 'button.json'), 'change');
        await vi.advanceTimersByTimeAsync(debounceMs);
        expect(onRebuild).toHaveBeenCalledTimes(2);

        emit(asset, 'change');
        await vi.advanceTimersByTimeAsync(debounceMs);
        expect(onRebuild).toHaveBeenCalledTimes(3);
        emit(asset);
        await vi.advanceTimersByTimeAsync(debounceMs);
        expect(onRebuild).toHaveBeenCalledTimes(4);

        onRebuild.mockImplementationOnce(async inputs => {
            inputs.add(path.join(uiSources, missing));
            throw new Error('Missing resource');
        });
        emit(asset);
        await vi.advanceTimersByTimeAsync(debounceMs);
        expect(onRebuild).toHaveBeenCalledTimes(5);
        emit(missing);
        await vi.advanceTimersByTimeAsync(debounceMs);
        expect(onRebuild).toHaveBeenCalledTimes(6);

        emit(missing, 'change');
        await vi.advanceTimersByTimeAsync(debounceMs);
        expect(onRebuild).toHaveBeenCalledTimes(6);
    });

    it.each(['initial build', 'rebuild'])('recovers from an invalid source directory removed after the %s', async phase => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const root = fs.mkdtempSync(path.join(os.tmpdir(), 'brutx-watch-source-'));
        const src = path.join(root, 'src');
        const fixturePaths = getFixturePaths(root);
        const source = path.join(fixturePaths.componentsDir, 'button', 'Button.vue');
        const invalidDir = path.join(path.dirname(source), 'repair-probe');
        const invalidVue = path.join(invalidDir, 'Invalid.vue');
        const output = path.join(fixturePaths.outputDir, 'button.json');
        const invalidTemplate = '<template><div></template>';
        const originalTemplate = '<template><div>Original source</div></template>';
        const savedTemplate = '<template><div>Updated source</div></template>';
        const moveInInvalidSource = () => {
            fs.mkdirSync(invalidDir);
            fs.writeFileSync(invalidVue, invalidTemplate);
        };
        onRebuild.mockImplementation(inputs => runFixtureBuild(fixturePaths, inputs));
        watcher = new RegistryWatcher(fixturePaths, { debounceMs, onRebuild });

        try {
            fs.mkdirSync(path.dirname(source), { recursive: true });
            fs.writeFileSync(source, originalTemplate);
            if (phase === 'initial build') moveInInvalidSource();
            await watcher.start({ buildInitially: true });
            const emit = emitRename.get(src)!;
            const emitDirectoryRename = () => emit(path.relative(src, invalidDir));
            const waitForBuild = async () => {
                const previousBuilds = onRebuild.mock.calls.length;
                await vi.advanceTimersByTimeAsync(debounceMs);
                expect(onRebuild).toHaveBeenCalledTimes(previousBuilds + 1);
                return onRebuild.mock.results.at(-1)!.value;
            };

            if (phase === 'rebuild') {
                expect(fs.readFileSync(output, 'utf-8')).toContain(originalTemplate);
                moveInInvalidSource();
                emitDirectoryRename();
                await expect(waitForBuild()).rejects.toThrow('Invalid.vue');
            } else {
                await expect(onRebuild.mock.results.at(-1)?.value).rejects.toThrow('Invalid.vue');
            }

            fs.writeFileSync(source, savedTemplate);
            emit(path.relative(src, source), 'change');
            await expect(waitForBuild()).rejects.toThrow('Invalid.vue');
            if (phase === 'rebuild') {
                expect(fs.readFileSync(output, 'utf-8')).toContain(originalTemplate);
            } else {
                expect(fs.existsSync(output)).toBe(false);
            }

            fs.renameSync(invalidDir, path.join(root, 'repair-probe'));
            emitDirectoryRename();
            await waitForBuild();
            expect(fs.readFileSync(output, 'utf-8')).toContain(savedTemplate);
            expect(onRebuild.mock.lastCall![0].has(invalidVue)).toBe(false);

            const recoveredBuildCount = onRebuild.mock.calls.length;
            emitDirectoryRename();
            emit(path.relative(src, path.join(path.dirname(source), 'unrelated.svg')), 'change');
            await vi.advanceTimersByTimeAsync(debounceMs);
            expect(onRebuild).toHaveBeenCalledTimes(recoveredBuildCount);
        } finally {
            watcher.stop();
            fs.rmSync(root, { recursive: true, force: true });
        }
    });

    it('rebuilds after replacing an invalid initial resolver configuration', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const root = fs.mkdtempSync(path.join(os.tmpdir(), 'brutx-watch-config-'));
        const fixturePaths = getFixturePaths(root);
        const config = path.join(root, 'tsconfig.json');
        const component = path.join(fixturePaths.componentsDir, 'button', 'Button.vue');
        onRebuild.mockImplementation(inputs => runFixtureBuild(fixturePaths, inputs));
        watcher = new RegistryWatcher(fixturePaths, { debounceMs, onRebuild });

        try {
            fs.mkdirSync(path.dirname(component), { recursive: true });
            fs.writeFileSync(component, '<template><div /></template>');
            fs.writeFileSync(path.join(root, 'src', 'env.d.ts'), 'export {};');
            fs.writeFileSync(config, '{ "compilerOptions": {');
            await watcher.start({ buildInitially: true });
            await expect(onRebuild.mock.results[0]?.value).rejects.toThrow('tsconfig.json');
            expect(onRebuild.mock.calls[0]?.[0]).toContain(config);

            const replacement = path.join(root, 'tsconfig.tmp');
            fs.writeFileSync(replacement, '{}');
            fs.renameSync(replacement, config);
            emitRename.get(root)!('tsconfig.json');
            await vi.advanceTimersByTimeAsync(debounceMs);
            expect(onRebuild).toHaveBeenCalledTimes(2);
            await onRebuild.mock.results[1]?.value;
            expect(fs.existsSync(path.join(fixturePaths.outputDir, 'button.json'))).toBe(true);
        } finally {
            watcher.stop();
            fs.rmSync(root, { recursive: true, force: true });
        }
    });

    it.each(['initial build', 'rebuild'])('replays a new external configuration saved during the %s', async phase => {
        const root = fs.mkdtempSync(path.join(os.tmpdir(), 'brutx-watch-config-handoff-'));
        const fixturePaths = getFixturePaths(path.join(root, 'ui'));
        const config = path.join(root, 'shared', 'base.json');
        const uiConfig = path.join(root, 'ui', 'tsconfig.json');
        const source = path.join(fixturePaths.componentsDir, 'button', 'Button.vue');
        const output = path.join(fixturePaths.outputDir, 'button.json');
        const reachedWrite = Promise.withResolvers<void>();
        const releaseWrite = Promise.withResolvers<void>();
        let pauseBuild = phase === 'initial build';

        class GatedDisk extends DiskFileSystemAdapter {
            async writeJson(filename: string, value: unknown, options?: { spaces?: number }): Promise<void> {
                if (pauseBuild && path.basename(filename) === 'button.json') {
                    pauseBuild = false;
                    reachedWrite.resolve();
                    await releaseWrite.promise;
                }
                return super.writeJson(filename, value, options);
            }
        }

        const writeConfig = (variant: string, filename = config) => {
            fs.writeFileSync(filename, JSON.stringify({ compilerOptions: {
                paths: { '~label': [`../ui/src/lib/${variant}.ts`] },
            } }));
        };
        const extendsConfig = { extends: '../shared/base.json' };
        const importsAlias = "<script setup>import { label } from '~label'</script><template>{{ label }}</template>";
        onRebuild.mockImplementation(inputs => runFixtureBuild(fixturePaths, inputs, new GatedDisk()));
        watcher = new RegistryWatcher(fixturePaths, { debounceMs, onRebuild });

        try {
            for (const directory of [path.dirname(source), path.dirname(config), fixturePaths.libDir]) {
                fs.mkdirSync(directory, { recursive: true });
            }
            fs.writeFileSync(path.join(fixturePaths.libDir, 'first.ts'), "export const label = 'first';");
            fs.writeFileSync(path.join(fixturePaths.libDir, 'second.ts'), "export const label = 'second';");
            fs.writeFileSync(source, phase === 'initial build' ? importsAlias : '<template><div /></template>');
            fs.writeFileSync(uiConfig, JSON.stringify(phase === 'initial build' ? extendsConfig : {}));
            writeConfig('first');

            let building = watcher.start({ buildInitially: true });
            if (phase === 'rebuild') {
                await building;
                pauseBuild = true;
                fs.writeFileSync(uiConfig, JSON.stringify(extendsConfig));
                fs.writeFileSync(source, importsAlias);
                emitRename.get(path.dirname(uiConfig))!('tsconfig.json');
                building = vi.advanceTimersByTimeAsync(debounceMs);
            }

            await reachedWrite.promise;
            expect(emitRename.has(path.dirname(config))).toBe(false);
            const replacement = `${config}.tmp`;
            writeConfig('second', replacement);
            fs.renameSync(replacement, config);
            releaseWrite.resolve();
            await building;
            await onRebuild.mock.results.at(-1)?.value;
            expect(fs.readFileSync(output, 'utf-8')).toContain('@/lib/first');

            const previousCount = onRebuild.mock.calls.length;
            await vi.advanceTimersByTimeAsync(debounceMs);
            expect(onRebuild).toHaveBeenCalledTimes(previousCount + 1);
            await onRebuild.mock.results.at(-1)?.value;
            expect(fs.readFileSync(output, 'utf-8')).toContain('@/lib/second');
            await vi.advanceTimersByTimeAsync(debounceMs * 3);
            expect(onRebuild).toHaveBeenCalledTimes(previousCount + 1);
        } finally {
            releaseWrite.resolve();
            watcher.stop();
            fs.rmSync(root, { recursive: true, force: true });
        }
    });

    it('rebuilds when a missing stylesheet package is installed at the workspace root', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const root = fs.mkdtempSync(path.join(os.tmpdir(), 'brutx-watch-style-'));
        const workspace = path.join(root, 'workspace');
        const project = path.join(workspace, 'packages', 'ui');
        const fixturePaths = getFixturePaths(project);
        const packageName = '@fixture/style';
        const npmManifest = path.join(workspace, 'node_modules', packageName, 'package.json');
        const component = path.join(fixturePaths.componentsDir, 'button', 'Button.vue');
        onRebuild.mockImplementation(inputs => runBuild({
            paths: fixturePaths,
            manifest: { button: { files: ['Button.vue'], composables: [], directives: [], lib: [] } },
            metadata: { button: { ...COMPONENT_METADATA.button, dependencies: [packageName] } },
            publicProjection: {
                componentId: 'button',
                exports: [{ source: './Button.vue', sourceName: 'default', publicName: 'Button', kind: 'value' }],
            },
        }, inputs));
        watcher = new RegistryWatcher(fixturePaths, { debounceMs, onRebuild });

        try {
            fs.mkdirSync(path.dirname(component), { recursive: true });
            fs.writeFileSync(path.join(workspace, 'pnpm-workspace.yaml'), 'packages:\n  - packages/*\n');
            fs.writeFileSync(component, '<template><div /></template><style>div { background: url(@fixture/style/icon.svg); }</style>');
            await watcher.start({ buildInitially: true });
            await onRebuild.mock.results[0]?.value;
            const initialInputs = onRebuild.mock.lastCall![0];
            expect(initialInputs).toContain(npmManifest);
            expect(initialInputs).toContain(path.join(project, 'node_modules', packageName, 'package.json'));
            expect(initialInputs).not.toContain(path.join(root, 'node_modules', packageName, 'package.json'));
            expect(emitRename.has(root)).toBe(false);

            fs.mkdirSync(path.dirname(npmManifest), { recursive: true });
            const writePackage = (exports: Record<string, string>) => fs.writeFileSync(npmManifest, JSON.stringify({ name: packageName, exports }));
            writePackage({});
            emitRename.get(workspace)!('node_modules');
            await vi.advanceTimersByTimeAsync(debounceMs);
            expect(onRebuild).toHaveBeenCalledTimes(2);
            await expect(onRebuild.mock.results[1]?.value).rejects.toThrow('Unable to resolve style reference');

            fs.writeFileSync(path.join(path.dirname(npmManifest), 'icon.svg'), '<svg />');
            writePackage({ './icon.svg': './icon.svg' });
            emitRename.get(path.dirname(npmManifest))!('package.json', 'change');
            await vi.advanceTimersByTimeAsync(debounceMs);
            expect(onRebuild).toHaveBeenCalledTimes(3);
            await onRebuild.mock.results[2]?.value;
        } finally {
            watcher.stop();
            fs.rmSync(root, { recursive: true, force: true });
        }
    });

    it('observes source link targets and drops old targets after a successful retarget', async () => {
        const root = fs.mkdtempSync(path.join(os.tmpdir(), 'brutx-watch-link-'));
        const src = path.join(root, 'src');
        const fixturePaths = getFixturePaths(root);
        const linked = path.join(fixturePaths.libDir, 'linked.ts');
        const first = path.join(src, 'first.ts');
        const second = path.join(src, 'second.ts');
        onRebuild.mockImplementation(async inputs => {
            inputs.add(linked);
        });
        watcher = new RegistryWatcher(fixturePaths, { debounceMs, onRebuild });

        try {
            fs.mkdirSync(fixturePaths.libDir, { recursive: true });
            fs.writeFileSync(first, 'export const first = true;');
            fs.symlinkSync(path.relative(fixturePaths.libDir, first), linked, 'file');
            await watcher.start({ buildInitially: true });
            const emit = emitRename.get(src)!;
            emit(path.relative(src, first), 'change');
            await vi.advanceTimersByTimeAsync(debounceMs);
            expect(onRebuild).toHaveBeenCalledTimes(2);

            fs.unlinkSync(linked);
            fs.symlinkSync(second, linked, 'file');
            emit(path.relative(src, linked));
            await vi.advanceTimersByTimeAsync(debounceMs);
            expect(onRebuild).toHaveBeenCalledTimes(3);

            emit(path.relative(src, first), 'change');
            await vi.advanceTimersByTimeAsync(debounceMs);
            expect(onRebuild).toHaveBeenCalledTimes(3);

            fs.writeFileSync(second, 'export const second = true;');
            emit(path.relative(src, second));
            await vi.advanceTimersByTimeAsync(debounceMs);
            expect(onRebuild).toHaveBeenCalledTimes(4);
        } finally {
            watcher.stop();
            fs.rmSync(root, { recursive: true, force: true });
        }
    });

    it('defers changes during the initial build, retries after failure, and cancels pending work on stop', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const initial = Promise.withResolvers<void>();
        onRebuild.mockReturnValueOnce(initial.promise);
        const signalListeners = [process.listenerCount('SIGINT'), process.listenerCount('SIGTERM')];
        const started = watcher.start({ buildInitially: true });
        const emitSharedRename = emitRename.get(sharedDirectory)!;
        emitSharedRename(path.join('src', 'components.ts'));
        emitSharedRename(path.join('src', 'design-tokens.ts'));
        await vi.advanceTimersByTimeAsync(debounceMs);
        expect(onRebuild).toHaveBeenCalledTimes(1);

        initial.reject(new Error('Invalid build input'));
        await started;
        await vi.advanceTimersByTimeAsync(debounceMs);
        expect(onRebuild).toHaveBeenCalledTimes(2);

        emitSharedRename(path.join('src', 'components.ts'));
        watcher.stop();
        await vi.advanceTimersByTimeAsync(debounceMs);
        expect(onRebuild).toHaveBeenCalledTimes(2);
        expect(close).toHaveBeenCalledTimes(emitRename.size);
        expect([process.listenerCount('SIGINT'), process.listenerCount('SIGTERM')]).toEqual(signalListeners);
    });
});

it.each([
    { runner: 'main', build: runBuild },
    { runner: 'worker', build: runBuildInWorker },
])('replays an npm asset saved before the first subscription in the $runner process', async ({ build }) => {
    const debounceMs = 20;
    const quietPeriodMs = 350;
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'brutx-watch-missing-asset-'));
    const paths = getFixturePaths(path.join(root, 'packages/ui'));
    const component = path.join(paths.componentsDir, 'button', 'Button.vue');
    const packageName = '@fixture/style';
    const packageDir = path.join(root, 'node_modules', packageName);
    const asset = 'icon.svg';
    const absoluteAsset = path.join(packageDir, asset);
    const artifact = path.join(paths.outputDir, 'button.json');
    const options: RunnerOptions = {
        paths,
        manifest: { button: { files: ['Button.vue'], composables: [], directives: [], lib: [] } },
        metadata: { button: { ...COMPONENT_METADATA.button, dependencies: [packageName] } },
        publicProjection: {
            button: { componentId: 'button', exports: [
                { source: './Button.vue', sourceName: 'default', publicName: 'Button', kind: 'value' },
            ] },
        },
    };
    let attempts = 0;
    const onRebuild = vi.fn(async (inputs: Set<string>) => {
        const attempt = ++attempts;
        try {
            await build(options, inputs);
        } catch (error) {
            if (attempt === 1) {
                expect(inputs.has(absoluteAsset)).toBe(true);
                fs.writeFileSync(absoluteAsset, '<svg />');
            }
            throw error;
        }
    });
    const watcher = new RegistryWatcher(paths, { debounceMs, onRebuild });
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
        fs.mkdirSync(path.dirname(component), { recursive: true });
        fs.mkdirSync(packageDir, { recursive: true });
        fs.writeFileSync(path.join(root, 'pnpm-workspace.yaml'), 'packages: [packages/*]');
        fs.writeFileSync(path.join(packageDir, 'package.json'), JSON.stringify({
            name: packageName, exports: { [`./${asset}`]: `./${asset}` },
        }));
        fs.writeFileSync(component, `<template><div /></template><style>div { background: url(${packageName}/${asset}); }</style>`);

        await watcher.start({ buildInitially: true });
        await expect(onRebuild.mock.results[0]?.value).rejects.toThrow('Unable to resolve style reference');
        await vi.waitFor(() => expect(fs.existsSync(artifact)).toBe(true), { timeout: 5000 });
        await expect(onRebuild.mock.results[1]?.value).resolves.toBeUndefined();
        await delay(quietPeriodMs);
        expect(onRebuild).toHaveBeenCalledTimes(2);
    } finally {
        watcher.stop();
        consoleError.mockRestore();
        fs.rmSync(root, { recursive: true, force: true });
    }
});

it.each([
    { timing: 'after initial build', build: runBuild },
    { timing: 'before initial build callback returns', build: runBuildInWorker },
])('publishes after a stylesheet package link is replaced $timing', async ({ build }) => {
    const debounceMs = 20;
    const quietPeriodMs = 350;
    const rebuildTimeoutMs = 5000;
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'brutx-watch-package-link-'));
    const fixturePaths = getFixturePaths(path.join(root, 'project'));
    const component = path.join(fixturePaths.componentsDir, 'button', 'Button.vue');
    const modules = path.join(path.dirname(fixturePaths.manifestPath), 'node_modules');
    const packageName = '@fixture/style';
    const installed = path.join(modules, packageName);
    const first = path.join(root, 'first');
    const second = path.join(root, 'second');
    const output = path.join(fixturePaths.outputDir, 'button.json');
    const asset = 'icon.svg';
    const writePackage = (directory: string, exports: Record<string, string>) => {
        fs.writeFileSync(path.join(directory, 'package.json'), JSON.stringify({ name: packageName, exports }));
    };
    const replacePackage = () => {
        const replacement = path.join(path.dirname(installed), 'replacement');
        fs.symlinkSync(second, replacement, 'dir');
        fs.renameSync(replacement, installed);
    };
    const buildOptions: RunnerOptions = {
        paths: fixturePaths,
        manifest: { button: { files: ['Button.vue'], composables: [], directives: [], lib: [] } },
        metadata: { button: { ...COMPONENT_METADATA.button, dependencies: [packageName] } },
        publicProjection: {
            button: { componentId: 'button', exports: [
                { source: './Button.vue', sourceName: 'default', publicName: 'Button', kind: 'value' },
            ] },
        },
    };
    const replaceBeforeCallbackReturns = build === runBuildInWorker;
    const releaseSecond = Promise.withResolvers<void>();
    const builtThird = Promise.withResolvers<void>();
    const releaseThird = Promise.withResolvers<void>();
    let attempts = 0;
    const onRebuild = vi.fn(async (inputs: Set<string>) => {
        const attempt = ++attempts;
        try {
            await build(buildOptions, inputs);
        } finally {
            if (attempt === 1 && replaceBeforeCallbackReturns) replacePackage();
        }
        if (attempt === 2) await releaseSecond.promise;
        if (attempt === 3) {
            builtThird.resolve();
            await releaseThird.promise;
        }
    });
    const watcher = new RegistryWatcher(fixturePaths, { debounceMs, onRebuild });
    const watch = vi.spyOn(fs, 'watch');
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    try {
        fs.mkdirSync(path.dirname(component), { recursive: true });
        fs.writeFileSync(component, `<template><div /></template><style>div { background: url(${packageName}/${asset}); }</style>`);
        fs.mkdirSync(path.dirname(installed), { recursive: true });
        fs.mkdirSync(first);
        fs.mkdirSync(second);
        writePackage(first, {});
        writePackage(second, { [`./${asset}`]: `./${asset}` });
        fs.writeFileSync(path.join(second, asset), '<svg />');
        fs.symlinkSync(first, installed, 'dir');

        await watcher.start({ buildInitially: true });
        await expect(onRebuild.mock.results[0]?.value).rejects.toThrow('Unable to resolve style reference');
        expect(fs.existsSync(output)).toBe(false);

        const initialTarget = fs.realpathSync.native(first);
        const oldSystemWatch = watch.mock.results.find((_, index) => watch.mock.calls[index]?.[0] === initialTarget)?.value;
        const closeOldWatch = oldSystemWatch && vi.spyOn(oldSystemWatch, 'close');
        if (!replaceBeforeCallbackReturns) replacePackage();

        await vi.waitFor(() => expect(fs.existsSync(output)).toBe(true), { timeout: rebuildTimeoutMs });
        fs.mkdirSync(path.join(second, 'unrelated'));
        await delay(quietPeriodMs);
        const updateAsset = () => fs.writeFileSync(path.join(second, asset), '<svg id="updated" />');
        if (replaceBeforeCallbackReturns) updateAsset();
        releaseSecond.resolve();
        await expect(onRebuild.mock.results[1]?.value).resolves.toBeUndefined();
        if (!replaceBeforeCallbackReturns) expect(closeOldWatch).toHaveBeenCalledOnce();

        fs.mkdirSync(path.join(path.dirname(installed), 'unrelated'));
        writePackage(first, { [`./${asset}`]: `./${asset}` });
        await delay(quietPeriodMs);
        if (!replaceBeforeCallbackReturns) {
            expect(onRebuild).toHaveBeenCalledTimes(2);
            updateAsset();
        }
        await vi.waitFor(() => expect(onRebuild).toHaveBeenCalledTimes(3), { timeout: rebuildTimeoutMs });
        await Promise.race([builtThird.promise, onRebuild.mock.results[2]?.value]);
        fs.writeFileSync(component, '<template><div>Updated after build</div></template>');
        await delay(quietPeriodMs);
        releaseThird.resolve();
        await expect(onRebuild.mock.results[2]?.value).resolves.toBeUndefined();
        await vi.waitFor(() => expect(fs.readFileSync(output, 'utf-8')).toContain('Updated after build'), { timeout: rebuildTimeoutMs });
        expect(onRebuild).toHaveBeenCalledTimes(4);
    } finally {
        releaseSecond.resolve();
        releaseThird.resolve();
        watcher.stop();
        watch.mockRestore();
        consoleError.mockRestore();
        fs.rmSync(root, { recursive: true, force: true });
    }
}, 20000);
