import path from 'path';
import type { FileSystemAdapter } from '../fs/index.js';
import type { ProjectContext } from '../project-context.js';
import type { PendingMergeConflict, RegistryItem } from '../types.js';
import { projectRegistryFiles } from '../component-files.js';
import type { ComponentBaselineResult } from './baseline-provider.js';
import { threeWayMerge } from './three-way-merge-engine.js';
import type {
    ComponentMergePlan,
    SingleFileMergeResult,
    ThreeWayMergeOptions,
} from './types.js';
import { detectEol, normalizeEol, restoreEol } from './whitespace-normalizer.js';
import { inspectConflictMarkers, LOCAL_MARKER_START } from './conflict-markers.js';

export interface DirectoryMergePlannerOptions {
    fs?: FileSystemAdapter;
}

export class DirectoryMergePlanner {
    private readonly fsAdapter?: FileSystemAdapter;

    constructor(options: DirectoryMergePlannerOptions = {}) {
        this.fsAdapter = options.fs;
    }

    async planComponentMerge(
        context: ProjectContext,
        componentName: string,
        remoteItem: RegistryItem,
        baseline: ComponentBaselineResult,
        options: ThreeWayMergeOptions = {},
        {
            retainedPaths = new Set(),
            sharedBaselines = new Map(),
            projectedFiles,
            getAppliedSharedBaseline,
            pendingConflicts,
        }: {
            retainedPaths?: ReadonlySet<string>;
            sharedBaselines?: ReadonlyMap<string, string>;
            projectedFiles?: Awaited<ReturnType<typeof projectRegistryFiles>>;
            getAppliedSharedBaseline?: (relativePath: string, normalizedLocalContent: string) => Promise<string | undefined>;
            pendingConflicts?: ReadonlyMap<string, PendingMergeConflict>;
        } = {},
    ): Promise<ComponentMergePlan> {
        const fs = this.fsAdapter ?? context.fs;
        const remoteFiles = projectedFiles ?? await projectRegistryFiles(context, remoteItem.files ?? []);
        const remoteFilesMap = new Map(remoteFiles.map(file => [file.relativePath, file]));
        const baseNameToRelPath = new Map<string, string>();
        for (const { relativePath } of remoteFiles) {
            const baseName = path.posix.basename(relativePath);
            if (!baseNameToRelPath.has(baseName)) baseNameToRelPath.set(baseName, relativePath);
        }

        // 收集所有相关文件的 POSIX 相对路径
        const allRelPaths = new Set([...remoteFilesMap.keys(), ...(pendingConflicts?.keys() ?? [])]);

        for (const key of baseline.projectPaths ?? baseline.files.keys()) {
            const relPath = baseline.projectPaths || key.includes('/') ? key : baseNameToRelPath.get(key);
            if (relPath) allRelPaths.add(relPath);
        }

        // 检查磁盘上现有组件目录
        try {
            const componentDir = await context.resolveComponentDir(componentName);
            if (await fs.pathExists(componentDir)) {
                const entries = await fs.readdir(componentDir);
                for (const entry of entries) {
                    const entryAbs = path.join(componentDir, typeof entry === 'string' ? entry : (entry as { name: string }).name);
                    const isFile = (await fs.stat(entryAbs)).isFile();
                    if (isFile) {
                        const rel = path.relative(context.cwd, entryAbs).split(path.sep).join('/');
                        allRelPaths.add(rel);
                    }
                }
            }
        } catch {
            // 目录不存在则继续
        }

        const fileResults: SingleFileMergeResult[] = [];
        const observedFiles = new Map<string, string | undefined>();
        const isFallback = baseline.status === 'fallback-diff';
        const strategy = options.conflictStrategy ?? 'markers';

        for (const relPath of Array.from(allRelPaths).sort()) {
            const absPath = path.resolve(context.cwd, relPath);
            const pending = pendingConflicts?.get(relPath);
            if (pending && !remoteFilesMap.has(relPath)) await context.assertSafePath(absPath);
            const localExists = await fs.pathExists(absPath);
            const observedLocal = localExists ? await fs.readFile(absPath) : undefined;
            let localContent = observedLocal;
            const remoteInfo = remoteFilesMap.get(relPath);
            const baseName = path.posix.basename(relPath);
            const installedBase = baseline.projectPaths
                ? baseline.projectPaths.has(relPath) ? baseline.files.get(relPath) : undefined
                : baseline.files.get(relPath) ?? baseline.files.get(baseName);
            const recordedBase = installedBase ?? sharedBaselines.get(relPath);
            let appliedSharedBase: string | undefined;
            if (!pending && getAppliedSharedBaseline && remoteInfo && localContent !== undefined) {
                const normalizedLocal = normalizeEol(localContent);
                if ((recordedBase === undefined || normalizeEol(recordedBase) !== normalizedLocal)
                    && normalizeEol(remoteInfo.content) !== normalizedLocal) {
                    appliedSharedBase = await getAppliedSharedBaseline(relPath, normalizedLocal);
                }
            }
            let baseContent = (pending?.kind === 'markers' ? pending.upstream : undefined) ?? appliedSharedBase ?? recordedBase;
            if (remoteInfo || pending || baseContent !== undefined || baseline.projectPaths?.has(relPath)) {
                observedFiles.set(absPath, observedLocal);
            }
            const detectedEol = localContent ? detectEol(localContent) : '\n';

            const hasRecordedMarkers = pending?.kind === 'markers';
            const canHaveLegacyMarkers = !pending && baseline.projectPaths?.has(relPath);
            if (localContent !== undefined && (hasRecordedMarkers || (canHaveLegacyMarkers && localContent.includes(LOCAL_MARKER_START)))) {
                const markerUpstream = pending?.upstream ?? installedBase;
                const markers = inspectConflictMarkers(localContent, relPath, markerUpstream, !hasRecordedMarkers);
                if (markers.incomplete || (markers.count && (strategy === 'markers' || markerUpstream === undefined))) {
                    fileResults.push({
                        filePath: relPath,
                        status: 'conflict',
                        action: 'skip',
                        content: localContent,
                        hasConflicts: true,
                        conflictCount: markers.count || 1,
                        detectedEol,
                        pendingConflict: pending ?? { kind: 'markers', upstream: markerUpstream },
                    });
                    continue;
                }
                if (markers.count && strategy !== 'markers' && markerUpstream !== undefined) {
                    localContent = markers.select(strategy);
                    if (!remoteInfo) {
                        fileResults.push({
                            filePath: relPath, status: 'delete-skipped', action: 'write', content: localContent,
                            hasConflicts: false, conflictCount: 0, detectedEol,
                        });
                        continue;
                    }
                    baseContent = markerUpstream;
                }
            }
            const lacksInstalledBaseline = baseContent === undefined && isFallback
                && (baseline.projectPaths?.has(relPath) ?? true);
            if (lacksInstalledBaseline && localContent !== undefined) {
                const sameContent = remoteInfo && normalizeEol(localContent) === normalizeEol(remoteInfo.content);
                const overwrite = remoteInfo && !sameContent && options.conflictStrategy === 'theirs';
                fileResults.push({
                    filePath: relPath,
                    status: remoteInfo ? sameContent ? 'unchanged' : 'fallback-diff' : 'delete-skipped',
                    action: overwrite ? 'write' : 'skip',
                    content: overwrite ? restoreEol(remoteInfo.content, detectedEol) : localContent,
                    hasConflicts: false,
                    conflictCount: 0,
                    detectedEol,
                });
                continue;
            }

            const mergeBase = baseContent;
            const mergeLocal = localContent;
            const hasBase = mergeBase !== undefined;
            const hasLocal = mergeLocal !== undefined;
            const hasRemote = remoteInfo !== undefined;

            if (hasLocal && hasRemote) {
                // 没有安装基线的同名新文件以空内容为共同起点。
                const mergeRes = threeWayMerge(
                    mergeBase ?? '',
                    mergeLocal,
                    remoteInfo.content,
                    {
                        filePath: relPath,
                        conflictStrategy: strategy,
                    }
                );
                if (mergeRes.hasConflicts) mergeRes.pendingConflict = { kind: 'markers', upstream: remoteInfo.content };
                if (localContent !== observedLocal) mergeRes.action = 'write';
                fileResults.push(mergeRes);
            } else if (!hasBase && !hasLocal && hasRemote && pending?.kind !== 'deleted') {
                // Case 2: 官方新增文件 -> 安全写入
                fileResults.push({
                    filePath: relPath,
                    status: 'added',
                    action: 'write',
                    content: remoteInfo.content,
                    hasConflicts: false,
                    conflictCount: 0,
                    detectedEol,
                });
            } else if (hasBase && hasLocal && !hasRemote) {
                // Case 3: 官方弃用文件
                const isLocalModified = normalizeEol(mergeLocal) !== normalizeEol(mergeBase);
                if (isLocalModified || retainedPaths.has(absPath)) {
                    // 用户有修改 -> 冲突保留
                    fileResults.push({
                        filePath: relPath,
                        status: 'delete-skipped',
                        action: 'skip',
                        content: localContent,
                        hasConflicts: false,
                        conflictCount: 0,
                        detectedEol,
                    });
                } else {
                    // 用户未修改 -> 安全删除
                    fileResults.push({
                        filePath: relPath,
                        status: 'deleted',
                        action: 'delete',
                        content: undefined,
                        hasConflicts: false,
                        conflictCount: 0,
                        detectedEol,
                    });
                }
            } else if (!hasLocal && hasRemote) {
                // Case 4: 用户在本地删除了该文件
                const isRemoteUpdated = hasBase && normalizeEol(remoteInfo.content) !== normalizeEol(mergeBase);
                if (pending?.kind === 'deleted' || isRemoteUpdated) {
                    const restore = strategy === 'theirs';
                    const unresolved = strategy === 'markers';
                    fileResults.push({
                        filePath: relPath,
                        status: restore ? 'added' : unresolved ? 'restore-prompt' : 'deleted',
                        action: restore ? 'write' : 'skip',
                        content: restore ? remoteInfo.content : undefined,
                        hasConflicts: unresolved,
                        conflictCount: Number(unresolved),
                        detectedEol,
                        ...(unresolved ? { pendingConflict: { kind: 'deleted' } } : {}),
                    });
                } else {
                    // 远端无更新，保持删除
                    fileResults.push({
                        filePath: relPath,
                        status: 'deleted',
                        action: 'skip',
                        content: undefined,
                        hasConflicts: false,
                        conflictCount: 0,
                        detectedEol,
                    });
                }
            }
        }

        const totalFiles = fileResults.length;
        const mergedFiles = fileResults.filter(f => f.status === 'merged').length;
        const conflictedFiles = fileResults.filter(f => f.hasConflicts).length;
        const addedFiles = fileResults.filter(f => f.status === 'added').length;
        const deletedFiles = fileResults.filter(f => f.status === 'deleted' && f.action === 'delete').length;
        const hasConflicts = conflictedFiles > 0;

        return {
            componentName,
            files: fileResults,
            hasConflicts,
            totalFiles,
            mergedFiles,
            conflictedFiles,
            addedFiles,
            deletedFiles,
            isFallback,
            observedFiles,
            ...(baseline.recovery ? { baselineRecovery: baseline.recovery } : {}),
        };
    }
}
