import fs from 'node:fs';
import path from 'node:path';
import { isComponentSourceDirectory, isComponentSourceFile } from 'brutx-shared-vue/scan';
import { registryPublicationDirectory } from '../emitters/snapshot-publication.js';
import { isLocaleSourceFile } from '../compiler/locale-sources.js';
import type { CompilerPaths } from '../compiler/types.js';

export const WATCH_DEBOUNCE_MS = 100;
export const WATCHED_EXTENSIONS = new Set([
    '.vue', '.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs', '.json', '.css',
]);

interface WatchInputs {
    directories: string[];
    files: string[];
}

function watchRoot(input: string): string {
    let directory = path.dirname(input);
    while (!fs.existsSync(directory)) {
        const parent = path.dirname(directory);
        if (parent === directory) break;
        directory = parent;
    }
    return directory;
}

function containsPath(directory: string, candidate: string): boolean {
    const relative = path.relative(directory, candidate);
    return !path.isAbsolute(relative) && relative !== '..' && !relative.startsWith(`..${path.sep}`);
}

function realPath(filename: string): string | undefined {
    try {
        return fs.realpathSync.native(filename);
    } catch {
        return undefined;
    }
}

function readLink(filename: string): string | undefined {
    try {
        return fs.readlinkSync(filename);
    } catch {
        return undefined;
    }
}

function matchesComponentSource(directory: string, filename: string, renamed: boolean): boolean {
    const segments = path.relative(directory, filename).split(path.sep);
    const basename = segments.pop()!;
    if (!segments.every(isComponentSourceDirectory)) return false;
    if (segments.length > 0 && isComponentSourceFile([...segments.slice(1), basename].join(path.sep))) return true;
    if (!renamed || !isComponentSourceDirectory(basename)) return false;
    try {
        return fs.statSync(filename, { throwIfNoEntry: false })?.isDirectory() === true;
    } catch {
        return false;
    }
}

function matchesLocaleSource(directory: string, filename: string, renamed: boolean): boolean {
    const segments = path.relative(directory, filename).split(path.sep);
    const basename = segments.pop()!;
    if (!segments.every(isComponentSourceDirectory)) return false;
    if (isLocaleSourceFile(basename)) return true;
    if (!renamed || !isComponentSourceDirectory(basename)) return false;
    try {
        return fs.lstatSync(filename, { throwIfNoEntry: false })?.isDirectory() === true;
    } catch {
        return false;
    }
}

export interface WatcherOptions {
    debounceMs?: number;
    onRebuild: (inputs: Set<string>) => Promise<void>;
    additionalInputs?: WatchInputs;
}

export class RegistryWatcher {
    private watchers: fs.FSWatcher[] = [];
    private dependencyWatchers = new Map<string, fs.FSWatcher>();
    private watchRoots = new Map<string, boolean>();
    private buildInputs = new Set<string>();
    private deferredEvents = new Map<string, boolean>();
    private debounceTimer: NodeJS.Timeout | null = null;
    private started = false;
    private isBuilding = false;
    private pendingChange = false;
    private debounceMs: number;

    constructor(
        private paths: CompilerPaths,
        private options: WatcherOptions
    ) {
        this.debounceMs = options.debounceMs ?? WATCH_DEBOUNCE_MS;
    }

    public async start({ buildInitially = false } = {}): Promise<void> {
        if (this.started) return;
        this.started = true;

        const componentsDir = path.resolve(this.paths.componentsDir);
        const localesDir = path.resolve(this.paths.localesDir);
        const toolDirectories = new Set((this.options.additionalInputs?.directories ?? []).map(directory => path.resolve(directory)));
        const directories = [
            componentsDir,
            this.paths.composablesDir,
            localesDir,
            this.paths.libDir,
            this.paths.directivesDir,
            this.paths.typesDir,
            ...toolDirectories,
        ];
        const files = [
            this.paths.manifestPath,
            this.paths.apiContractPath,
            path.resolve(path.dirname(this.paths.manifestPath), 'package.json'),
            ...(this.options.additionalInputs?.files ?? []),
        ];

        // 监听输入的祖先，目录或文件被替换时可继续收到新路径上的事件。
        const inputsByRoot = new Map<string, WatchInputs>();
        for (const [kind, inputs] of [['directories', directories], ['files', files]] as const) {
            for (const input of inputs) {
                if (!input) continue;
                const target = path.resolve(input);
                const root = watchRoot(target);
                const targets = inputsByRoot.get(root) ?? { directories: [], files: [] };
                targets[kind].push(target);
                inputsByRoot.set(root, targets);
            }
        }
        for (const [root, targets] of inputsByRoot) {
            const recursive = targets.directories.length > 0
                || targets.files.some(file => path.dirname(file) !== root);
            this.watchRoots.set(root, recursive);
            this.watch(root, recursive, (eventType, filename) => {
                const changed = path.resolve(root, filename);
                if (this.isBuildOutput(changed)) return false;
                const renamed = eventType === 'rename';
                if (targets.files.some(file => changed === file
                    || (renamed && containsPath(changed, file)))) return true;
                if (this.matchesBuildInput(changed, renamed)) return true;
                if (targets.directories.some(directory => {
                    if (renamed && containsPath(changed, directory)) return true;
                    if (!containsPath(directory, changed)) return false;
                    if (directory === componentsDir && matchesComponentSource(directory, changed, renamed)) return true;
                    if (directory === localesDir && matchesLocaleSource(directory, changed, renamed)) return true;
                    return toolDirectories.has(directory) && !/\.(test|spec)\.[^.]+$/u.test(changed)
                        && (WATCHED_EXTENSIONS.has(path.extname(changed)) || (renamed && !path.extname(changed)));
                })) return true;
                if (this.isBuilding) this.deferredEvents.set(changed, renamed || this.deferredEvents.get(changed) === true);
                return false;
            });
        }

        process.on('SIGINT', this.stop);
        process.on('SIGTERM', this.stop);
        if (buildInitially) await this.triggerRebuild(true);
        if (this.started) {
            console.log(`\n👀 Watching for changes (debounce ${this.debounceMs}ms). Press Ctrl+C to stop.\n`);
        }
    }

    public stop = (): void => {
        this.started = false;
        this.pendingChange = false;
        process.off('SIGINT', this.stop);
        process.off('SIGTERM', this.stop);
        if (this.debounceTimer) clearTimeout(this.debounceTimer);
        this.debounceTimer = null;
        for (const watcher of this.watchers) {
            watcher.close();
        }
        this.watchers = [];
        for (const watcher of this.dependencyWatchers.values()) watcher.close();
        this.dependencyWatchers.clear();
        this.watchRoots.clear();
        this.buildInputs.clear();
        this.deferredEvents.clear();
    };

    private isBuildOutput(filename: string): boolean {
        const outputDir = path.resolve(this.paths.outputDir);
        const parent = path.dirname(outputDir);
        return containsPath(outputDir, filename)
            || containsPath(registryPublicationDirectory(outputDir), filename)
            || filename === path.join(parent, '.registry-cache.json')
            || filename === path.join(parent, 'bench.json');
    }

    private matchesBuildInput(filename: string, renamed: boolean): boolean {
        if (this.buildInputs.has(filename)) return true;
        return renamed && [...this.buildInputs].some(input => containsPath(filename, input));
    }

    private collectSourceTargets(inputs: Set<string>): void {
        const sourceRoot = path.dirname(path.resolve(this.paths.componentsDir));
        const directories = [
            sourceRoot,
            path.resolve(sourceRoot, '../public'),
            this.paths.composablesDir,
            this.paths.directivesDir,
            this.paths.libDir,
            this.paths.localesDir,
            this.paths.typesDir,
        ];
        const roots = directories.filter((directory): directory is string => Boolean(directory)).map(directory => {
            const logical = path.resolve(directory);
            return { logical, physical: realPath(logical) ?? logical };
        });
        const realDirectories = new Map<string, string | undefined>();
        const realDirectory = (directory: string) => {
            if (!realDirectories.has(directory)) realDirectories.set(directory, realPath(directory));
            return realDirectories.get(directory);
        };

        for (const input of inputs) {
            if (!roots.some(({ logical }) => containsPath(logical, input))) continue;
            const parent = realDirectory(path.dirname(input));
            if (!parent) continue;
            // 读取链接自身可保留暂时不存在的目标路径。
            const target = path.resolve(parent, readLink(input) ?? path.basename(input));
            const canonicalParent = realDirectory(path.dirname(target));
            const physical = canonicalParent ? path.join(canonicalParent, path.basename(target)) : target;
            const root = roots.find(({ physical: directory }) => containsPath(directory, physical));
            if (root) {
                inputs.add(path.resolve(root.logical, path.relative(root.physical, physical)));
            } else if (!canonicalParent && roots.some(({ logical }) => containsPath(logical, target))) {
                inputs.add(target);
            }
        }
    }

    private updateBuildInputs(inputs: Set<string>, succeeded: boolean): void {
        if (!this.started) return;
        const buildInputs = new Set([...inputs].map(input => path.resolve(input)));
        this.collectSourceTargets(buildInputs);
        if (succeeded) this.buildInputs.clear();
        for (const filename of buildInputs) {
            if (!this.isBuildOutput(filename)) this.buildInputs.add(filename);
        }

        const extraRoots = new Set<string>();
        for (const input of this.buildInputs) {
            const covered = [...this.watchRoots].some(([root, recursive]) =>
                recursive ? containsPath(root, input) : path.dirname(input) === root);
            if (!covered) extraRoots.add(watchRoot(input));
        }
        for (const [root, watcher] of this.dependencyWatchers) {
            if (!extraRoots.has(root)) {
                watcher.close();
                this.dependencyWatchers.delete(root);
            }
        }
        for (const root of extraRoots) {
            if (this.dependencyWatchers.has(root)) continue;
            const watcher = this.watch(root, true, (eventType, filename) =>
                this.matchesBuildInput(path.resolve(root, filename), eventType === 'rename'), false);
            if (watcher) this.dependencyWatchers.set(root, watcher);
        }

        for (const [filename, renamed] of this.deferredEvents) {
            if (this.matchesBuildInput(filename, renamed)) this.pendingChange = true;
        }
    }

    private watch(
        directory: string,
        recursive: boolean,
        matches: (eventType: string, filename: string) => boolean,
        permanent = true,
    ): fs.FSWatcher | undefined {
        const reportError = (error: unknown) => {
            console.warn(`  Failed to watch ${directory}: ${error instanceof Error ? error.message : error}`);
        };
        try {
            const watcher = fs.watch(directory, { recursive }, (eventType, filename) => {
                if (filename && matches(eventType, filename)) this.handleFileChange();
            });
            watcher.on('error', reportError);
            if (permanent) this.watchers.push(watcher);
            console.log(`  Watching ${path.relative(process.cwd(), directory) || '.'}/`);
            return watcher;
        } catch (error) {
            reportError(error);
            return undefined;
        }
    }

    private handleFileChange(): void {
        if (!this.started) return;
        this.pendingChange = true;
        this.scheduleRebuild();
    }

    private scheduleRebuild(): void {
        if (!this.started || this.isBuilding || !this.pendingChange) return;
        if (this.debounceTimer) clearTimeout(this.debounceTimer);
        this.debounceTimer = setTimeout(() => {
            this.debounceTimer = null;
            void this.triggerRebuild();
        }, this.debounceMs);
    }

    private async triggerRebuild(initial = false): Promise<void> {
        if (this.isBuilding) return;
        this.pendingChange = false;
        this.isBuilding = true;

        const startTime = Date.now();
        const inputs = new Set<string>();
        let succeeded = false;
        try {
            if (!initial) console.log('\n🔄 Change detected, rebuilding...');
            await this.options.onRebuild(inputs);
            succeeded = true;
            if (this.started && !initial) {
                const elapsed = Date.now() - startTime;
                console.log(`✅ Rebuild complete in ${elapsed}ms. Watching for more changes...`);
            }
        } catch (error) {
            if (this.started) {
                console.error(initial ? '❌ Initial build failed:' : '❌ Rebuild failed:', error instanceof Error ? error.message : error);
                console.log('  (watch mode continues, fix the error and save again)');
            }
        } finally {
            this.updateBuildInputs(inputs, succeeded);
            this.deferredEvents.clear();
            this.isBuilding = false;
            this.scheduleRebuild();
        }
    }
}
