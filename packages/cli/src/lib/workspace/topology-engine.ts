import path from 'node:path';
import { Minimatch } from 'minimatch';
import { parse as parseYaml } from 'yaml';
import type { FileSystemAdapter } from '../fs/index.js';
import type { WorkspaceTopology, WorkspacePackageInfo, PackageManager } from '../types.js';

interface TopologyCacheEntry {
    topology: WorkspaceTopology;
    mtimeMs: number;
}

const topologyCache = new Map<string, TopologyCacheEntry>();
const ignoredDirectories = new Set(['node_modules', 'bower_components']);

function workspacePatterns(value: unknown): string[] | undefined {
    return Array.isArray(value) ? value.filter((pattern): pattern is string => typeof pattern === 'string') : undefined;
}

export class WorkspaceTopologyEngine {
    /**
     * 清理拓扑缓存（主要用于测试）
     */
    static clearCache(): void {
        topologyCache.clear();
    }

    /**
     * 从当前工作目录向上扫描并构建完备的工作区拓扑图（带轻量 mtime 缓存）
     */
    static async resolveTopology(
        cwd: string,
        fsAdapter: FileSystemAdapter,
        options: { fresh?: boolean } = {},
    ): Promise<WorkspaceTopology> {
        const resolvedCwd = path.resolve(cwd);
        const workspaceRoot = await WorkspaceTopologyEngine.findWorkspaceRoot(resolvedCwd, fsAdapter);
        if (!workspaceRoot) {
            return {
                isMonorepo: false,
                workspaceRoot: resolvedCwd,
                packageManager: await WorkspaceTopologyEngine.detectPackageManager(resolvedCwd, fsAdapter),
                packages: new Map(),
            };
        }

        const normalizedRoot = path.resolve(workspaceRoot);
        const cacheKey = normalizedRoot;
        const rootStat = await fsAdapter.stat(normalizedRoot).catch(() => null);
        const currentMtime = rootStat?.mtimeMs ?? 0;
        const cached = topologyCache.get(cacheKey);

        if (!options.fresh && cached && cached.mtimeMs === currentMtime) {
            return cached.topology;
        }

        const packageManager = await WorkspaceTopologyEngine.detectPackageManager(normalizedRoot, fsAdapter);
        const packageGlobs = await WorkspaceTopologyEngine.getWorkspaceGlobs(normalizedRoot, packageManager, fsAdapter);
        const packageInfos = await WorkspaceTopologyEngine.scanPackages(normalizedRoot, packageGlobs, fsAdapter);

        const packagesMap = new Map<string, WorkspacePackageInfo>();
        let sharedUiPackage: WorkspacePackageInfo | undefined;
        let sharedUtilsPackage: WorkspacePackageInfo | undefined;

        for (const pkg of packageInfos) {
            packagesMap.set(pkg.name, pkg);
            packagesMap.set(pkg.relativeDir, pkg);
            packagesMap.set(pkg.rootDir, pkg);

            if (pkg.role === 'shared-ui' && !sharedUiPackage) {
                sharedUiPackage = pkg;
            }
            if (pkg.role === 'shared-utils' && !sharedUtilsPackage) {
                sharedUtilsPackage = pkg;
            }
        }

        const topology: WorkspaceTopology = {
            isMonorepo: true,
            workspaceRoot: normalizedRoot,
            packageManager,
            packages: packagesMap,
            sharedUiPackage,
            sharedUtilsPackage,
        };

        topologyCache.set(cacheKey, { topology, mtimeMs: currentMtime });
        return topology;
    }

    /**
     * 判定子包的角色（Role Detection）
     */
    static inferPackageRole(pkgJson: Record<string, unknown>, relativePath: string): WorkspacePackageInfo['role'] {
        const name = String(pkgJson['name'] ?? '').toLowerCase();
        const posixRel = relativePath.replace(/\\/g, '/').toLowerCase();

        if (posixRel.includes('packages/ui') || posixRel.includes('packages/components') || name.endsWith('/ui') || name.endsWith('-ui')) {
            return 'shared-ui';
        }
        if (posixRel.includes('packages/utils') || posixRel.includes('packages/shared') || name.endsWith('/utils') || name.endsWith('/shared')) {
            return 'shared-utils';
        }
        if (posixRel.startsWith('apps/') || name.includes('app') || name.includes('web') || name.includes('admin') || name.includes('docs')) {
            return 'app';
        }
        return 'unknown';
    }

    static async findWorkspaceRoot(cwd: string, fsAdapter: FileSystemAdapter): Promise<string | null> {
        let current = path.resolve(cwd);

        while (true) {
            if (await fsAdapter.pathExists(path.join(current, 'pnpm-workspace.yaml'))) return current;
            if (await fsAdapter.pathExists(path.join(current, 'lerna.json'))) return current;
            if (await fsAdapter.pathExists(path.join(current, 'turbo.json'))) return current;

            const pkgPath = path.join(current, 'package.json');
            if (await fsAdapter.pathExists(pkgPath)) {
                try {
                    const pkg = await fsAdapter.readJson<Record<string, unknown>>(pkgPath);
                    if (pkg['workspaces']) return current;
                } catch { /* 忽略格式错误 */ }
            }

            const parent = path.dirname(current);
            if (parent === current) break;
            current = parent;
        }
        return null;
    }

    static async findCallingDirectory(cwd: string, topology: WorkspaceTopology, fsAdapter: FileSystemAdapter): Promise<string> {
        const resolved = path.resolve(cwd);
        if (!topology.isMonorepo || resolved === topology.workspaceRoot) return resolved;

        let directory = resolved;
        while (directory !== topology.workspaceRoot) {
            if (topology.packages.has(directory) || await fsAdapter.pathExists(path.join(directory, 'package.json'))) {
                return directory;
            }
            const parent = path.dirname(directory);
            if (parent === directory) break;
            directory = parent;
        }
        return resolved;
    }

    static async detectPackageManager(cwd: string, fsAdapter: FileSystemAdapter): Promise<PackageManager> {
        const pkgPath = path.join(cwd, 'package.json');
        if (await fsAdapter.pathExists(pkgPath)) {
            const pkg = await fsAdapter.readJson<{ packageManager?: unknown }>(pkgPath).catch(() => undefined);
            if (typeof pkg?.packageManager === 'string') {
                const name = /^(pnpm|npm|yarn|bun)@/.exec(pkg.packageManager)?.[1] as PackageManager | undefined;
                if (name) return name;
            }
        }
        if (await fsAdapter.pathExists(path.join(cwd, 'pnpm-workspace.yaml')) || await fsAdapter.pathExists(path.join(cwd, 'pnpm-lock.yaml'))) {
            return 'pnpm';
        }
        if (await fsAdapter.pathExists(path.join(cwd, 'yarn.lock'))) return 'yarn';
        if (await fsAdapter.pathExists(path.join(cwd, 'bun.lockb')) || await fsAdapter.pathExists(path.join(cwd, 'bun.lock'))) return 'bun';
        return 'npm';
    }

    static async getWorkspaceGlobs(workspaceRoot: string, pm: PackageManager, fsAdapter: FileSystemAdapter): Promise<string[]> {
        const pnpmYamlPath = path.join(workspaceRoot, 'pnpm-workspace.yaml');
        if (pm === 'pnpm' && await fsAdapter.pathExists(pnpmYamlPath)) {
            const content = await fsAdapter.readFile(pnpmYamlPath, 'utf-8');
            const config = parseYaml(content) as { packages?: unknown } | null;
            return workspacePatterns(config?.packages) ?? [];
        }

        const rootPkgPath = path.join(workspaceRoot, 'package.json');
        if (await fsAdapter.pathExists(rootPkgPath)) {
            const rootPkg = await fsAdapter.readJson<{ workspaces?: string[] | { packages?: string[] } }>(rootPkgPath).catch(() => undefined);
            const workspaces = rootPkg?.workspaces;
            const patterns = workspacePatterns(Array.isArray(workspaces) ? workspaces : workspaces?.packages);
            if (patterns) return patterns;
        }

        return ['packages/*', 'apps/*'];
    }

    static async scanPackages(
        workspaceRoot: string,
        globs: string[],
        fsAdapter: FileSystemAdapter
    ): Promise<WorkspacePackageInfo[]> {
        const results: WorkspacePackageInfo[] = [];
        const includes: Minimatch[] = [];
        const excludes: Minimatch[] = [];
        for (const glob of globs) {
            const negative = glob.startsWith('!') && !glob.startsWith('!(');
            const relative = path.posix.normalize((negative ? glob.slice(1) : glob).replace(/\\/g, '/')).replace(/\/$/, '');
            (negative ? excludes : includes).push(new Minimatch(relative, { nonegate: true }));
        }
        if (!includes.length) return results;

        const visit = async (directory: string, relativeDir: string): Promise<void> => {
            if (relativeDir && !includes.some(pattern => pattern.match(relativeDir, true))) return;

            if (relativeDir && includes.some(pattern => pattern.match(relativeDir)) && !excludes.some(pattern => pattern.match(relativeDir))) {
                const pkgJsonPath = path.join(directory, 'package.json');
                if (await fsAdapter.pathExists(pkgJsonPath)) {
                    const packageJson = await fsAdapter.readJson<Record<string, unknown>>(pkgJsonPath).catch(() => undefined);
                    if (packageJson) {
                        results.push({
                            name: typeof packageJson.name === 'string' ? packageJson.name : path.basename(directory),
                            rootDir: directory,
                            relativeDir,
                            isRoot: false,
                            role: WorkspaceTopologyEngine.inferPackageRole(packageJson, relativeDir),
                            hasComponentsConfig: await fsAdapter.pathExists(path.join(directory, 'components.json')),
                            packageJson,
                        });
                    }
                }
            }

            for (const entry of await fsAdapter.readdir(directory, { withFileTypes: true })) {
                if (entry.isDirectory() && !ignoredDirectories.has(entry.name)) {
                    await visit(path.join(directory, entry.name), relativeDir ? `${relativeDir}/${entry.name}` : entry.name);
                }
            }
        };

        await visit(workspaceRoot, '');
        return results;
    }
}
