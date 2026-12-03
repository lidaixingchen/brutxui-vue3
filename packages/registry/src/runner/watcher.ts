import fs from 'node:fs';
import path from 'node:path';
import { isComponentSourceDirectory, isComponentSourceFile } from 'brutx-shared-vue/scan';
import { registryPublicationDirectory } from '../emitters/snapshot-publication.js';
import { RegistryBuildInputs, readPackageLinkTarget, samePackageLinkTarget, type PackageLinkTarget } from '../compiler/build-inputs.js';
import { isLocaleSourceFile } from '../compiler/locale-sources.js';
import type { CompilerPaths } from '../compiler/types.js';

export const WATCH_DEBOUNCE_MS = 100;
const WATCH_PACKAGE_LINK_INTERVAL_MS = 200;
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

function npmPackageDirectory(filename: string): string | undefined {
    const segments = filename.split(path.sep);
    const nameIndex = segments.lastIndexOf('node_modules') + 1;
    if (nameIndex === 0) return undefined;
    const packageEnd = segments[nameIndex]?.startsWith('@') ? nameIndex + 2 : nameIndex + 1;
    return packageEnd < segments.length ? segments.slice(0, packageEnd).join(path.sep) : undefined;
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
    private dependencyWatchers = new Map<string, { watcher: fs.FSWatcher; recursive: boolean }>();
    private packageLinkWatchers = new Map<string, { target: PackageLinkTarget | undefined; onChange: () => void }>();
    private watchRoots = new Map<string, boolean>();
    private buildInputs = new Set<string>();
    private dependencyTargets = new Set<string>();
    private deferredEvents = new Map<string, boolean>();
    private debounceTimer: NodeJS.Timeout | null = null;
    private started = false;
    private isBuilding = false;
    private pendingChange = false;
    private pendingPackageChanges = new Set<string>();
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
        this.pendingPackageChanges.clear();
        process.off('SIGINT', this.stop);
        process.off('SIGTERM', this.stop);
        if (this.debounceTimer) clearTimeout(this.debounceTimer);
        this.debounceTimer = null;
        for (const watcher of this.watchers) {
            watcher.close();
        }
        this.watchers = [];
        for (const { watcher } of this.dependencyWatchers.values()) watcher.close();
        this.dependencyWatchers.clear();
        this.updatePackageLinkWatchers(new Map());
        this.watchRoots.clear();
        this.buildInputs.clear();
        this.dependencyTargets.clear();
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
        if (this.dependencyTargets.has(filename)) return true;
        return renamed && [...this.dependencyTargets].some(input => containsPath(filename, input));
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

    private updateDependencyTargets(observedLinks: RegistryBuildInputs['packageLinks']): void {
        const targets = new Set(this.buildInputs);
        this.collectSourceTargets(targets);
        const packageLinks = new Map<string, PackageLinkTarget | undefined>();
        for (const input of this.buildInputs) {
            const directory = npmPackageDirectory(input);
            if (!directory) continue;
            if (!packageLinks.has(directory)) packageLinks.set(directory, readPackageLinkTarget(directory));
            const linkedPackage = packageLinks.get(directory);
            if (linkedPackage) {
                targets.delete(input);
                targets.add(path.resolve(linkedPackage.directory, path.relative(directory, input)));
            } else {
                targets.add(directory);
            }
        }
        this.updatePackageLinkWatchers(packageLinks);
        for (const directory of this.pendingPackageChanges) {
            if (!packageLinks.has(directory)) this.pendingPackageChanges.delete(directory);
        }
        // 构建返回时链接可能已改变，按解析器实际读取时的目标判断是否需要补建。
        for (const [directory, target] of packageLinks) {
            if (!observedLinks.has(directory)) continue;
            if (samePackageLinkTarget(observedLinks.get(directory), target)) {
                this.pendingPackageChanges.delete(directory);
            } else {
                this.pendingPackageChanges.add(directory);
            }
        }
        this.dependencyTargets = new Set([...targets].filter(filename => !this.isBuildOutput(filename)));
    }

    private updatePackageLinkWatchers(links: ReadonlyMap<string, PackageLinkTarget | undefined>): void {
        for (const [directory, { onChange }] of this.packageLinkWatchers) {
            if (links.get(directory)) continue;
            fs.unwatchFile(directory, onChange);
            this.packageLinkWatchers.delete(directory);
        }
        for (const [directory, target] of links) {
            if (!target) continue;
            const existing = this.packageLinkWatchers.get(directory);
            if (existing) {
                this.closeReplacedPackageWatchers(existing.target, target);
                existing.target = target;
                continue;
            }
            const onChange = () => {
                const current = this.packageLinkWatchers.get(directory);
                const next = readPackageLinkTarget(directory);
                if (!current || samePackageLinkTarget(current.target, next)) return;
                this.closeReplacedPackageWatchers(current.target, next);
                current.target = next;
                this.pendingPackageChanges.add(directory);
                this.scheduleRebuild();
            };
            // 比较包链接解析后的路径，捕获同名原子替换并忽略目标目录内的普通变化。
            fs.watchFile(directory, { interval: WATCH_PACKAGE_LINK_INTERVAL_MS }, onChange);
            this.packageLinkWatchers.set(directory, { target, onChange });
        }
    }

    private closeReplacedPackageWatchers(previous: PackageLinkTarget | undefined, next: PackageLinkTarget | undefined): void {
        if (!previous || next?.directory !== previous.directory || samePackageLinkTarget(previous, next)) return;
        for (const [root, { watcher }] of this.dependencyWatchers) {
            if (!containsPath(previous.directory, root)) continue;
            watcher.close();
            this.dependencyWatchers.delete(root);
        }
    }

    private updateBuildInputs(inputs: RegistryBuildInputs, succeeded: boolean): void {
        if (!this.started) return;
        if (succeeded) this.buildInputs.clear();
        for (const input of inputs) {
            const filename = path.resolve(input);
            if (!this.isBuildOutput(filename)) this.buildInputs.add(filename);
        }
        this.updateDependencyTargets(inputs.packageLinks);

        const extraRoots = new Map<string, boolean>();
        for (const input of this.dependencyTargets) {
            const covered = [...this.watchRoots].some(([root, recursive]) =>
                recursive ? containsPath(root, input) : path.dirname(input) === root);
            if (covered) continue;
            const root = watchRoot(input);
            extraRoots.set(root, path.dirname(input) !== root || extraRoots.get(root) === true);
        }
        for (const [root, { watcher, recursive }] of this.dependencyWatchers) {
            if (extraRoots.get(root) !== recursive) {
                watcher.close();
                this.dependencyWatchers.delete(root);
            }
        }
        for (const [root, recursive] of extraRoots) {
            if (this.dependencyWatchers.has(root)) continue;
            const watcher = this.watch(root, recursive, (eventType, filename) =>
                this.matchesBuildInput(path.resolve(root, filename), eventType === 'rename'), false);
            if (watcher) this.dependencyWatchers.set(root, { watcher, recursive });
        }

        for (const [filename, renamed] of this.deferredEvents) {
            if (this.matchesBuildInput(filename, renamed)) this.pendingChange = true;
        }
        if (inputs.hasFileChanges(filename => !this.isBuildOutput(filename))) this.pendingChange = true;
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
        if (!this.started || this.isBuilding || !(this.pendingChange || this.pendingPackageChanges.size)) return;
        if (this.debounceTimer) clearTimeout(this.debounceTimer);
        this.debounceTimer = setTimeout(() => {
            this.debounceTimer = null;
            void this.triggerRebuild();
        }, this.debounceMs);
    }

    private async triggerRebuild(initial = false): Promise<void> {
        if (this.isBuilding) return;
        this.pendingChange = false;
        this.pendingPackageChanges.clear();
        this.isBuilding = true;

        const startTime = Date.now();
        const inputs = new RegistryBuildInputs();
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
