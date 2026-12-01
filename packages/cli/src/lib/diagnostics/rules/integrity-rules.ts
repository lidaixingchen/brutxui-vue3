import path from 'path';
import type { InstalledComponentManifest, RegistrySourceStatus } from '../../types.js';
import type { CheckResult, DiagnosticContext, DiagnosticRule, PlanFixResult, RepairAction } from '../types.js';
import { FixId } from '../types.js';
import type { FileSystemAdapter } from '../../fs/file-system-adapter.js';
import { auditLogExists, countAuditEntries, getRecentFailures } from '../../audit.js';
import { computeInstalledContentHash } from '../../manifest.js';
import { getCacheStats } from '../../storage/cache-storage.js';
import { resolveRegistrySources } from '../../registry-source.js';
import { collectInstalledFilePaths, projectRegistryFiles, resolveInstalledFile } from '../../component-files.js';
import { BaselineProvider } from '../../merge/baseline-provider.js';

const ORPHAN_EXTENSIONS = new Set(['.vue', '.ts', '.tsx', '.js', '.jsx']);
const AUDIT_FAILURE_REPORT_LIMIT = 5;
const REGISTRY_PROBE_TIMEOUT_MS = 10000;
const BYTES_PER_KB = 1024;
const BYTES_PER_MB = 1024 * 1024;

export async function findOrphanFilesInVfs(
    cwd: string,
    entry: InstalledComponentManifest,
    fsAdapter: FileSystemAdapter,
    allManifestFiles?: ReadonlySet<string>
): Promise<string[]> {
    const orphans: string[] = [];
    if (entry.files.length === 0) return orphans;

    const manifestAbsSet = new Set(entry.files.map(file => resolveInstalledFile({ cwd }, file)));
    const directories = new Set<string>();
    for (const absFile of manifestAbsSet) {
        const dir = path.dirname(absFile);
        if (dir !== cwd) {
            directories.add(dir);
        }
    }

    const dirResults = await Promise.all(
        Array.from(directories).map(async (dir) => {
            const dirOrphans: string[] = [];
            if (!(await fsAdapter.pathExists(dir))) return dirOrphans;
            const entries = await fsAdapter.readdir(dir, { withFileTypes: true });
            for (const e of entries) {
                if (!e.isFile()) continue;
                const ext = path.extname(e.name).toLowerCase();
                if (!ORPHAN_EXTENSIONS.has(ext)) continue;
                const absPath = path.join(dir, e.name);
                if (!manifestAbsSet.has(absPath)) {
                    if (allManifestFiles && allManifestFiles.has(absPath)) {
                        continue;
                    }
                    dirOrphans.push(path.relative(cwd, absPath).split(path.sep).join('/'));
                }
            }
            return dirOrphans;
        })
    );

    return dirResults.flat();
}

export async function planRestoreComponentFromRegistry(
    ctx: DiagnosticContext,
    componentName: string,
    ruleId: string,
): Promise<PlanFixResult> {
    const entry = ctx.manifest?.components[componentName];
    if (!entry) {
        return {
            status: 'failed',
            reason: `Manifest entry not found for "${componentName}".`,
        };
    }

    try {
        const { projectContext } = ctx;
        const targets = new Map<string, string | undefined>();
        for (const filePath of entry.files) {
            const absolutePath = resolveInstalledFile(projectContext, filePath);
            const relativePath = projectContext.toRelativePosixPath(absolutePath);
            targets.set(relativePath, undefined);
        }
        if (targets.size === 0) {
            return { status: 'skipped', reason: `No files to restore for ${componentName}.` };
        }

        const client = projectContext.getRegistryClient({ offline: ctx.offline });
        const item = await client.fetchItem(componentName, {
            sourceOverride: entry.registrySource,
            useCache: true,
        });
        if (entry.files.length !== item.files.length) {
            return {
                status: 'failed',
                reason: `File count mismatch for ${componentName} (manifest: ${entry.files.length}, registry: ${item.files.length}). Run update manually.`,
            };
        }
        const projected = await projectRegistryFiles(projectContext, item.files);
        for (const { relativePath, content } of projected) {
            if (targets.has(relativePath) && targets.get(relativePath) === undefined) {
                targets.set(relativePath, content);
            }
        }
        for (const { registryPath, relativePath, content } of projected) {
            if (targets.has(relativePath)) continue;
            const legacyPath = projectContext.toRelativePosixPath(resolveInstalledFile(projectContext, registryPath));
            if (targets.has(legacyPath) && targets.get(legacyPath) === undefined) {
                targets.set(legacyPath, content);
            }
        }

        const actions: RepairAction[] = [];
        for (const [relativePath, content] of targets) {
            if (content === undefined) {
                return {
                    status: 'failed',
                    reason: `Could not locate installed file ${relativePath} for ${componentName}. Run update manually.`,
                };
            }
            actions.push({
                type: 'write-file',
                filePath: resolveInstalledFile(projectContext, relativePath),
                content,
                description: `Restore ${relativePath}`,
            });
        }

        return {
            status: 'planned',
            plan: {
                fixId: FixId.RestoreIntegrity,
                ruleId,
                description: `Restore ${componentName} from registry.`,
                actions,
            },
        };
    } catch (error) {
        return {
            status: 'failed',
            reason: `Could not restore ${componentName} from registry: ${error instanceof Error ? error.message : String(error)}`,
        };
    }
}

async function collectComponentDirs(componentsPath: string, fsAdapter: FileSystemAdapter): Promise<string[]> {
    if (!(await fsAdapter.pathExists(componentsPath))) return [];
    const entries = await fsAdapter.readdir(componentsPath, { withFileTypes: true });
    const dirs: string[] = [];
    for (const e of entries) {
        if (e.isDirectory()) {
            dirs.push(path.join(componentsPath, e.name));
        }
    }
    return dirs;
}

async function checkComponentIntegrityLegacy(ctx: DiagnosticContext): Promise<CheckResult[]> {
    const results: CheckResult[] = [];
    if (!ctx.config) return results;
    const componentsPath = await ctx.projectContext.resolveComponentsDir();

    if (!(await ctx.fs.pathExists(componentsPath))) {
        return results;
    }

    try {
        const componentDirs = await collectComponentDirs(componentsPath, ctx.fs);
        for (const componentPath of componentDirs) {
            const entries = await ctx.fs.readdir(componentPath, { withFileTypes: true });
            const fileCount = entries.filter(e => e.isFile()).length;
            const hasFiles = fileCount > 0;
            const componentName = path.relative(componentsPath, componentPath).split(path.sep).join('/');

            results.push({
                ruleId: 'integrity.manifest-files',
                category: 'integrity',
                name: `component ${componentName}`,
                status: hasFiles ? 'pass' : 'warn',
                message: hasFiles
                    ? `${fileCount} files found. (legacy scan)`
                    : 'Component directory is empty. (legacy scan)',
            });
        }
    } catch {
        // Ignore read errors
    }

    return results;
}

export const integrityManifestFilesRule: DiagnosticRule = {
    id: 'integrity.manifest-files',
    category: 'integrity',
    name: 'component manifest files present',
    requiresConfig: true,
    async check(ctx: DiagnosticContext): Promise<CheckResult[]> {
        if (!ctx.manifest || Object.keys(ctx.manifest.components).length === 0) {
            return await checkComponentIntegrityLegacy(ctx);
        }

        const results: CheckResult[] = [];
        for (const [componentName, entry] of Object.entries(ctx.manifest.components)) {
            const missingFiles: string[] = [];
            for (const relativeFile of entry.files) {
                const absPath = resolveInstalledFile(ctx, relativeFile);
                if (!(await ctx.fs.pathExists(absPath))) {
                    missingFiles.push(relativeFile);
                }
            }

            if (missingFiles.length > 0) {
                results.push({
                    ruleId: 'integrity.manifest-files',
                    category: 'integrity',
                    name: `component ${componentName} files present`,
                    status: 'error',
                    message: `Missing ${missingFiles.length} file(s) recorded in manifest: ${missingFiles.join(', ')}`,
                    fixId: FixId.RestoreIntegrity,
                    fixDescription: `Run \`brutx-vue update ${componentName}\` to restore missing files`,
                    componentName,
                    missingFiles,
                });
            } else if (entry.files.length > 0) {
                results.push({
                    ruleId: 'integrity.manifest-files',
                    category: 'integrity',
                    name: `component ${componentName} files present`,
                    status: 'pass',
                    message: `All ${entry.files.length} manifest file(s) exist on disk.`,
                    componentName,
                });
            }
        }

        return results;
    },
    async planFix(ctx: DiagnosticContext, result: CheckResult): Promise<PlanFixResult> {
        const { componentName, missingFiles } = result;
        if (!componentName || !missingFiles?.length) {
            return { status: 'skipped', reason: 'No missing manifest files were reported.' };
        }
        const { projectContext } = ctx;
        const repairPaths = new Set<string>();
        for (const filePath of missingFiles) {
            const absolutePath = resolveInstalledFile(projectContext, filePath);
            if (await ctx.fs.pathExists(absolutePath)) continue;
            repairPaths.add(projectContext.toRelativePosixPath(absolutePath));
        }
        if (repairPaths.size === 0) {
            return { status: 'skipped', reason: `No files to restore for ${componentName}.` };
        }

        const baseline = await new BaselineProvider().getComponentBaseline(projectContext, componentName, {
            installedManifest: ctx.manifest,
            offline: ctx.offline,
            repairPaths,
        });
        const actions: RepairAction[] = [];
        const failures: string[] = [];
        for (const relativePath of repairPaths) {
            const content = baseline.files.get(relativePath);
            if (content === undefined) {
                const detail = baseline.fileErrors?.get(relativePath) ?? baseline.message;
                failures.push(`Could not recover the installed baseline for ${relativePath}.${detail ? ` ${detail}` : ''}`);
                continue;
            }
            actions.push({
                type: 'write-file',
                filePath: resolveInstalledFile(projectContext, relativePath),
                content,
                createOnly: true,
                description: `Restore ${relativePath}`,
            });
        }
        if (!actions.length) return { status: 'failed', reason: failures.join('\n') };
        return {
            status: 'planned',
            ...(failures.length ? { failures } : {}),
            plan: {
                fixId: FixId.RestoreIntegrity,
                ruleId: result.ruleId,
                description: baseline.recovery ? `Restore ${componentName} from registry.` : `Restore missing files for ${componentName}.`,
                actions,
            },
        };
    },
};

export const integrityOrphansRule: DiagnosticRule = {
    id: 'integrity.orphans',
    category: 'integrity',
    name: 'component no orphans',
    requiresConfig: true,
    async check(ctx: DiagnosticContext): Promise<CheckResult[]> {
        if (!ctx.manifest || Object.keys(ctx.manifest.components).length === 0) {
            return [];
        }

        const results: CheckResult[] = [];
        const allManifestFiles = collectInstalledFilePaths(ctx, ctx.manifest, new Set());
        for (const [componentName, entry] of Object.entries(ctx.manifest.components)) {
            const orphans = await findOrphanFilesInVfs(ctx.cwd, entry, ctx.fs, allManifestFiles);
            if (orphans.length > 0) {
                results.push({
                    ruleId: 'integrity.orphans',
                    category: 'integrity',
                    name: `component ${componentName} no orphans`,
                    status: 'warn',
                    message: `Found ${orphans.length} orphan file(s) not recorded in manifest: ${orphans.join(', ')}`,
                    fixId: FixId.RemoveOrphans,
                    fixDescription: 'Remove orphan files or add them to manifest via reinstall',
                    componentName,
                });
            } else if (entry.files.length > 0) {
                results.push({
                    ruleId: 'integrity.orphans',
                    category: 'integrity',
                    name: `component ${componentName} no orphans`,
                    status: 'pass',
                    message: 'No orphan files detected in component directory.',
                    componentName,
                });
            }
        }

        return results;
    },
    async planFix(ctx: DiagnosticContext, result: CheckResult): Promise<PlanFixResult> {
        if (!result.componentName) {
            return { status: 'skipped', reason: 'No component name specified.' };
        }
        const entry = ctx.manifest?.components[result.componentName];
        if (!entry) {
            return { status: 'failed', reason: `Component "${result.componentName}" not found in manifest.` };
        }

        const allManifestFiles = collectInstalledFilePaths(ctx, ctx.manifest, new Set());
        const orphans = await findOrphanFilesInVfs(ctx.cwd, entry, ctx.fs, allManifestFiles);
        if (orphans.length === 0) {
            return { status: 'skipped', reason: `No orphan files found for ${result.componentName}.` };
        }

        const actions: RepairAction[] = orphans.map((orphan) => {
            const absPath = path.resolve(ctx.cwd, orphan);
            return {
                type: 'remove-path',
                targetPath: absPath,
                recursive: false,
                description: `Remove orphan file ${orphan}`,
            };
        });

        return {
            status: 'planned',
            plan: {
                fixId: FixId.RemoveOrphans,
                ruleId: 'integrity.orphans',
                description: `Removed ${orphans.length} orphan file(s) for ${result.componentName}.`,
                actions,
            },
        };
    },
};

export const integrityHashDriftRule: DiagnosticRule = {
    id: 'integrity.hash-drift',
    category: 'integrity',
    name: 'component hash drift',
    requiresConfig: true,
    async check(ctx: DiagnosticContext): Promise<CheckResult[]> {
        if (!ctx.manifest || Object.keys(ctx.manifest.components).length === 0) {
            return [];
        }

        const results: CheckResult[] = [];
        for (const [componentName, entry] of Object.entries(ctx.manifest.components)) {
            if (!entry.installedContentHash) {
                results.push({
                    ruleId: 'integrity.hash-drift',
                    category: 'integrity',
                    name: `component ${componentName} integrity`,
                    status: 'warn',
                    message: 'No installedContentHash recorded in manifest. Run update to enable drift detection.',
                    componentName,
                });
                continue;
            }

            if (entry.files.length === 0) continue;

            try {
                const absFiles = entry.files.map(f => resolveInstalledFile(ctx, f));
                const currentHash = await computeInstalledContentHash(absFiles, ctx.fs);
                if (currentHash !== entry.installedContentHash) {
                    results.push({
                        ruleId: 'integrity.hash-drift',
                        category: 'integrity',
                        name: `component ${componentName} integrity`,
                        status: 'warn',
                        message: `Integrity drift detected — component files have been modified since install. Run \`brutx-vue update ${componentName}\` to restore.`,
                        fixId: FixId.RestoreIntegrity,
                        fixDescription: `Restore ${componentName} from registry`,
                        componentName,
                    });
                } else {
                    results.push({
                        ruleId: 'integrity.hash-drift',
                        category: 'integrity',
                        name: `component ${componentName} integrity`,
                        status: 'pass',
                        message: 'Component files match installed snapshot.',
                        componentName,
                    });
                }
            } catch {
                // If files are missing, integrity.manifest-files handles it
            }
        }

        return results;
    },
    async planFix(ctx: DiagnosticContext, result: CheckResult): Promise<PlanFixResult> {
        if (!result.componentName) {
            return { status: 'skipped', reason: 'No component name specified.' };
        }
        return await planRestoreComponentFromRegistry(ctx, result.componentName, 'integrity.hash-drift');
    },
};

export const integrityRegistryDepsRule: DiagnosticRule = {
    id: 'integrity.registry-deps',
    category: 'integrity',
    name: 'component registry dependencies closed',
    requiresConfig: true,
    async check(ctx: DiagnosticContext): Promise<CheckResult[]> {
        if (!ctx.manifest || Object.keys(ctx.manifest.components).length === 0) {
            return [];
        }

        const results: CheckResult[] = [];
        const manifestComponentNames = new Set(Object.keys(ctx.manifest.components));

        for (const [componentName, entry] of Object.entries(ctx.manifest.components)) {
            if (entry.registryDependencies.length === 0) continue;

            const missingDeps = entry.registryDependencies.filter(dep => !manifestComponentNames.has(dep));
            if (missingDeps.length > 0) {
                results.push({
                    ruleId: 'integrity.registry-deps',
                    category: 'integrity',
                    name: `component ${componentName} registry deps closed`,
                    status: 'warn',
                    message: `Registry dependency ${missingDeps.map(d => `'${d}'`).join(', ')} not installed. Run \`brutx-vue add ${missingDeps[0]}\` to install.`,
                    componentName,
                });
            } else {
                results.push({
                    ruleId: 'integrity.registry-deps',
                    category: 'integrity',
                    name: `component ${componentName} registry deps closed`,
                    status: 'pass',
                    message: `All ${entry.registryDependencies.length} registry dependency(ies) installed.`,
                    componentName,
                });
            }
        }

        return results;
    },
};

async function probeHttpSource(source: string): Promise<RegistrySourceStatus> {
    const probeUrl = `${source}/registry-manifest.json`;
    const start = Date.now();
    try {
        const res = await fetch(probeUrl, {
            method: 'HEAD',
            signal: AbortSignal.timeout(REGISTRY_PROBE_TIMEOUT_MS),
        });
        const latencyMs = Date.now() - start;
        return {
            url: source,
            reachable: res.ok,
            latencyMs,
            error: res.ok ? undefined : `HTTP ${res.status} ${res.statusText}`,
        };
    } catch (error) {
        const latencyMs = Date.now() - start;
        return {
            url: source,
            reachable: false,
            latencyMs,
            error: error instanceof Error ? error.message : String(error),
        };
    }
}

export const integrityRegistryReachabilityRule: DiagnosticRule = {
    id: 'integrity.registry-reachability',
    category: 'integrity',
    name: 'registry reachability',
    requiresConfig: true,
    network: true,
    async check(ctx: DiagnosticContext): Promise<CheckResult[]> {
        const sources = resolveRegistrySources(ctx.config!);
        const results: CheckResult[] = [];

        if (ctx.offline) {
            for (const source of sources) {
                results.push({
                    ruleId: 'integrity.registry-reachability',
                    category: 'integrity',
                    name: `registry source ${source}`,
                    status: 'pass',
                    message: 'Configured (offline mode, reachability check skipped).',
                });
            }
            return results;
        }

        for (const source of sources) {
            if (!source.startsWith('http://') && !source.startsWith('https://')) {
                const exists = await ctx.fs.pathExists(source);
                results.push({
                    ruleId: 'integrity.registry-reachability',
                    category: 'integrity',
                    name: `registry source ${source}`,
                    status: exists ? 'pass' : 'error',
                    message: exists
                        ? 'Local registry directory exists.'
                        : `Local registry path does not exist: ${source}`,
                });
                continue;
            }

            const status = await probeHttpSource(source);
            results.push({
                ruleId: 'integrity.registry-reachability',
                category: 'integrity',
                name: `registry source ${source}`,
                status: status.reachable ? 'pass' : 'warn',
                message: status.reachable
                    ? `Reachable${status.latencyMs !== undefined ? ` (${status.latencyMs}ms)` : ''}.`
                    : `Unreachable: ${status.error ?? 'unknown error'}`,
            });
        }

        return results;
    },
};

function formatBytes(bytes: number): string {
    if (bytes < BYTES_PER_KB) return `${bytes} B`;
    if (bytes < BYTES_PER_MB) return `${(bytes / BYTES_PER_KB).toFixed(1)} KB`;
    return `${(bytes / BYTES_PER_MB).toFixed(1)} MB`;
}

export const integrityCacheHealthRule: DiagnosticRule = {
    id: 'integrity.cache-health',
    category: 'integrity',
    name: 'registry cache',
    requiresConfig: true,
    async check(): Promise<CheckResult[]> {
        try {
            const stats = await getCacheStats();
            const sizeLabel = formatBytes(stats.totalBytes);
            return [{
                ruleId: 'integrity.cache-health',
                category: 'integrity',
                name: 'registry cache',
                status: stats.entryCount > 0 ? 'pass' : 'warn',
                message: stats.entryCount > 0
                    ? `${stats.entryCount} cached entr${stats.entryCount !== 1 ? 'ies' : 'y'}, ${sizeLabel} (${stats.dir}). Offline-available for cached components.`
                    : 'Empty cache. Running add online will populate it for offline use.',
            }];
        } catch {
            return [];
        }
    },
};

export const integrityAuditLogRule: DiagnosticRule = {
    id: 'integrity.audit-log',
    category: 'integrity',
    name: 'audit log health',
    requiresConfig: true,
    async check(ctx: DiagnosticContext): Promise<CheckResult[]> {
        if (!(await auditLogExists(ctx.cwd))) {
            return [];
        }

        try {
            const total = await countAuditEntries(ctx.cwd);
            const failures = await getRecentFailures(ctx.cwd, AUDIT_FAILURE_REPORT_LIMIT);

            if (failures.length === 0) {
                return [{
                    ruleId: 'integrity.audit-log',
                    category: 'integrity',
                    name: 'audit log health',
                    status: 'pass',
                    message: `No failures in ${total} audit log entr${total !== 1 ? 'ies' : 'y'}.`,
                }];
            }

            const latestFailure = failures[failures.length - 1];
            const failureSummary = failures.map(f => `${f.command}(${f.components.join(',')})`).join(', ');
            return [{
                ruleId: 'integrity.audit-log',
                category: 'integrity',
                name: 'audit log health',
                status: 'warn',
                message: `${failures.length} recent failure(s) in audit log: ${failureSummary}. Latest: ${latestFailure.command} failed at ${latestFailure.timestamp}${latestFailure.error ? ` — ${latestFailure.error}` : ''}`,
            }];
        } catch {
            return [];
        }
    },
};

export const integrityNoConflictMarkersRule: DiagnosticRule = {
    id: 'integrity.no-conflict-markers',
    category: 'integrity',
    name: 'conflict markers inspection',
    requiresConfig: true,
    async check(ctx: DiagnosticContext): Promise<CheckResult[]> {
        const manifest = ctx.manifest;
        if (!manifest || !manifest.components) return [];

        const results: CheckResult[] = [];
        const filesToCheck = new Set<string>();

        for (const entry of Object.values(manifest.components)) {
            for (const relFile of entry.files) {
                filesToCheck.add(relFile);
            }
        }

        const fileChecks = await Promise.all(
            Array.from(filesToCheck).map(async (relPath) => {
                const absPath = resolveInstalledFile(ctx, relPath);
                try {
                    if (!(await ctx.fs.pathExists(absPath))) return null;
                    const content = await ctx.fs.readFile(absPath);
                    return { relPath, content };
                } catch (error) {
                    const message = error instanceof Error ? error.message : String(error);
                    return { relPath, error: message };
                }
            })
        );

        for (const entry of fileChecks) {
            if (!entry) continue;
            if (entry.error !== undefined) {
                results.push({
                    ruleId: 'integrity.no-conflict-markers',
                    category: 'integrity',
                    name: `conflict inspection error in ${entry.relPath}`,
                    status: 'warn',
                    message: `Failed to inspect "${entry.relPath}" for conflict markers: ${entry.error}`,
                });
                continue;
            }

            const { relPath, content } = entry;
            if (content !== undefined && content.includes('<<<<<<<') && content.includes('>>>>>>>')) {
                const lines = content.split(/\r?\n/);
                const conflictLineNumbers: number[] = [];
                for (let i = 0; i < lines.length; i++) {
                    if (
                        lines[i].startsWith('<<<<<<<') ||
                        lines[i].startsWith('=======') ||
                        lines[i].startsWith('>>>>>>>')
                    ) {
                        conflictLineNumbers.push(i + 1);
                    }
                }

                results.push({
                    ruleId: 'integrity.no-conflict-markers',
                    category: 'integrity',
                    name: `conflict markers in ${relPath}`,
                    status: 'error',
                    message: `Unresolved merge conflict markers detected in "${relPath}" (lines: ${conflictLineNumbers.join(', ')}). Open the file in your IDE to choose local or remote changes.`,
                });
            }
        }

        if (results.length === 0) {
            return [{
                ruleId: 'integrity.no-conflict-markers',
                category: 'integrity',
                name: 'conflict markers inspection',
                status: 'pass',
                message: 'No unresolved merge conflict markers detected in installed components.',
            }];
        }

        return results;
    },
};

export const integrityRules: DiagnosticRule[] = [
    integrityManifestFilesRule,
    integrityOrphansRule,
    integrityHashDriftRule,
    integrityRegistryDepsRule,
    integrityRegistryReachabilityRule,
    integrityCacheHealthRule,
    integrityAuditLogRule,
    integrityNoConflictMarkersRule,
];
