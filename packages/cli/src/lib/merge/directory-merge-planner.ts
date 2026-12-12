import path from 'path';
import type { FileSystemAdapter } from '../fs/index.js';
import type { ProjectContext } from '../project-context.js';
import type { PendingMergeConflict, RegistryItem } from '../types.js';
import { projectRegistryFiles, type ProjectedRegistryFiles } from '../component-files.js';
import type { ComponentBaselineResult } from './baseline-provider.js';
import { threeWayMerge } from './three-way-merge-engine.js';
import type {
    ComponentMergePlan,
    SingleFileMergeResult,
    ThreeWayMergeOptions,
} from './types.js';
import { detectEol, normalizeEol, restoreEol } from './whitespace-normalizer.js';
import { inspectConflictMarkers } from './conflict-markers.js';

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
            sharedOwnedPaths = new Set(),
            sharedBaselines = new Map(),
            projectedFiles,
            getAppliedSharedBaseline,
            getRecordedSharedContent,
            pendingConflicts,
            acceptedDeletions,
        }: {
            retainedPaths?: ReadonlySet<string>;
            sharedOwnedPaths?: ReadonlySet<string>;
            sharedBaselines?: ReadonlyMap<string, string>;
            projectedFiles?: ProjectedRegistryFiles;
            getAppliedSharedBaseline?: (relativePath: string, normalizedLocalContent: string) => Promise<string | undefined>;
            getRecordedSharedContent?: (relativePath: string) => Promise<string | undefined>;
            pendingConflicts?: ReadonlyMap<string, PendingMergeConflict>;
            acceptedDeletions?: ReadonlyMap<string, string>;
        } = {},
    ): Promise<ComponentMergePlan> {
        const fs = this.fsAdapter ?? context.fs;
        const remoteFiles = projectedFiles ?? await projectRegistryFiles(context, remoteItem.files ?? []);
        const remoteFilesMap = new Map(remoteFiles.map(file => [file.relativePath, file]));
        const allRelPaths = new Set([
            ...remoteFilesMap.keys(),
            ...(baseline.projectPaths ?? []),
            ...(pendingConflicts?.keys() ?? []),
        ]);

        const fileResults: SingleFileMergeResult[] = [];
        const observedFiles = new Map<string, string | undefined>();
        const isFallback = baseline.status === 'fallback-diff';
        const strategy = options.conflictStrategy ?? 'markers';

        for (const relPath of Array.from(allRelPaths).sort()) {
            const absPath = path.resolve(context.cwd, relPath);
            const pending = pendingConflicts?.get(relPath);
            if (!remoteFilesMap.has(relPath)) await context.assertSafePath(absPath);
            const localExists = await fs.pathExists(absPath);
            const observedLocal = localExists ? await fs.readFile(absPath) : undefined;
            let localContent = observedLocal;
            const remoteInfo = remoteFilesMap.get(relPath);
            const installedPath = baseline.projectPaths?.has(relPath) === true;
            const sharedPath = sharedOwnedPaths.has(relPath);
            const installedBase = installedPath ? baseline.files.get(relPath) : undefined;
            const recordedBase = installedBase ?? sharedBaselines.get(relPath);
            const acceptedDeletion = acceptedDeletions?.get(relPath);
            const normalizedLocal = localContent === undefined ? undefined : normalizeEol(localContent);
            const restoredDeletionBase = !pending && remoteInfo && acceptedDeletion === normalizedLocal ? acceptedDeletion : undefined;
            let appliedSharedBase: string | undefined;
            if (!pending && restoredDeletionBase === undefined && getAppliedSharedBaseline && remoteInfo && normalizedLocal !== undefined) {
                if ((recordedBase === undefined || normalizeEol(recordedBase) !== normalizedLocal)
                    && normalizeEol(remoteInfo.content) !== normalizedLocal) {
                    appliedSharedBase = await getAppliedSharedBaseline(relPath, normalizedLocal);
                }
            }
            let baseContent = (pending?.kind === 'markers' ? pending.upstream : undefined)
                ?? restoredDeletionBase ?? appliedSharedBase ?? recordedBase;
            observedFiles.set(absPath, observedLocal);
            const detectedEol = localContent ? detectEol(localContent) : '\n';

            if (localContent !== undefined && pending?.kind === 'markers') {
                const markerUpstream = pending.upstream ?? installedBase;
                const markers = inspectConflictMarkers(localContent, markerUpstream);
                if (markers.incomplete || (markers.count && (strategy === 'markers' || markerUpstream === undefined))) {
                    fileResults.push({
                        filePath: relPath,
                        status: 'conflict',
                        action: 'skip',
                        content: localContent,
                        hasConflicts: true,
                        conflictCount: markers.count || 1,
                        detectedEol,
                        pendingConflict: pending,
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
            const lacksInstalledBaseline = baseContent === undefined
                && (sharedPath || (isFallback && (baseline.projectPaths === undefined || installedPath)));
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
            } else if (!hasBase && !hasLocal && hasRemote && !installedPath && !sharedPath && !pending) {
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
                const upstream = normalizeEol(remoteInfo.content);
                if (sharedPath && !pending && strategy !== 'theirs' && getRecordedSharedContent) {
                    const content = await getRecordedSharedContent(relPath);
                    if (content === undefined || hasBase || normalizeEol(content) === upstream) {
                        fileResults.push({
                            filePath: relPath,
                            status: content === undefined ? 'fallback-diff' : 'deleted',
                            action: 'skip',
                            hasConflicts: false,
                            conflictCount: 0,
                            detectedEol,
                            ...(content !== undefined ? { recordedInstalledContent: content } : {}),
                        });
                        continue;
                    }
                }
                const reference = acceptedDeletion ?? mergeBase;
                if (pending || reference === undefined || upstream !== normalizeEol(reference)
                    || ((sharedPath || acceptedDeletion !== undefined) && strategy === 'theirs')) {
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
                        ...(installedPath && strategy === 'ours' ? { acceptedDeletion: upstream } : {}),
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
                        ...(acceptedDeletion !== undefined ? { acceptedDeletion } : {}),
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
