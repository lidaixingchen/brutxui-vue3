import path from 'path';
import { isDeepStrictEqual } from 'node:util';
import type { FileSystemAdapter } from '../fs/index.js';
import { isSameWriteTarget, resolveWriteTarget } from '../fs/write-target.js';
import { CliError } from '../error.js';
import type { ProjectContext } from '../project-context.js';
import type { FileTransaction } from '../file-transaction.js';
import { recoverTransaction } from '../transaction-failure.js';
import type { BrutxManifest, InstalledComponentManifest, RegistryItem } from '../types.js';
import { collectInstalledFilePaths, projectRegistryFiles, recordDeliveryContent, resolveInstalledFile, type ProjectedRegistryFiles } from '../component-files.js';
import { InstalledFileRecovery } from '../diagnostics/installed-file-recovery.js';
import {
    assertInstalledComponentIdentity,
    getInstalledComponentIdentity,
    getManifestPath,
    readManifest,
    updateInstalledComponents,
} from '../manifest.js';
import { BaselineProvider, type RegistryItemFetcher } from './baseline-provider.js';
import { DirectoryMergePlanner } from './directory-merge-planner.js';
import type { ComponentMergePlan, MergeExecutionOptions } from './types.js';
import { normalizeEol } from './whitespace-normalizer.js';
import { withRegistryOperationCache, withRegistryPlanningCache } from '../storage/cache-storage.js';
import { assertMergeFilesUnchanged } from './file-observations.js';

export interface ExecuteComponentMergeOptions extends MergeExecutionOptions {
    transaction?: FileTransaction;
    registrySource?: string;
    useCache?: boolean;
    installedManifest?: BrutxManifest | null;
    deliveryContents?: Map<string, string>;
}

export interface ComponentMergeExecutionResult {
    plan: ComponentMergePlan;
    filesWritten: string[];
    filesDeleted: string[];
}

interface AppliedBaselineOwner {
    entry: InstalledComponentManifest;
    readBaseline: (relativePath: string) => Promise<string | undefined>;
}

export class MergeExecutor {
    private readonly baselineProvider: BaselineProvider;
    private readonly planner: DirectoryMergePlanner;

    constructor(options: { fs?: FileSystemAdapter; itemFetcher?: RegistryItemFetcher } = {}) {
        this.baselineProvider = new BaselineProvider(options);
        this.planner = new DirectoryMergePlanner(options);
    }

    async plan(
        context: ProjectContext,
        componentName: string,
        remoteItem: RegistryItem,
        options: ExecuteComponentMergeOptions = {},
        retainedPaths?: ReadonlySet<string>,
        projectedFiles?: ProjectedRegistryFiles,
    ): Promise<ComponentMergePlan> {
        return withRegistryPlanningCache(() => this.planComponent(context, componentName, remoteItem, options, retainedPaths, projectedFiles));
    }

    private async planComponent(
        context: ProjectContext,
        componentName: string,
        remoteItem: RegistryItem,
        options: ExecuteComponentMergeOptions,
        retainedPaths?: ReadonlySet<string>,
        projection?: ProjectedRegistryFiles,
    ): Promise<ComponentMergePlan> {
        const installedManifest = options.installedManifest === undefined
            ? await readManifest(context.cwd, context.fs).catch(() => null)
            : options.installedManifest;
        const baselineOptions = {
            useCache: options.useCache,
            registrySource: options.registrySource,
            installedManifest,
        };
        const baseline = await this.baselineProvider.getComponentBaseline(context, componentName, baselineOptions);
        const ownedFiles = retainedPaths ?? collectInstalledFilePaths(context, installedManifest, new Set([componentName]));
        const projectedFiles = projection ?? await projectRegistryFiles(context, remoteItem.files ?? []);
        const remoteContents = new Map(projectedFiles.map(file => [file.relativePath, file.content]));
        const installedEntry = installedManifest?.components[componentName];
        const pendingConflicts = new Map(Object.entries(installedEntry?.mergeConflicts ?? {}).map(([file, conflict]) =>
            [this.installedPath(context, file), conflict],
        ));
        const acceptedDeletions = new Map(Object.entries(installedEntry?.acceptedDeletions ?? {}).map(([file, upstream]) =>
            [this.installedPath(context, file), upstream],
        ));
        const pendingPaths = new Set(installedEntry?.pendingFiles?.map(file => this.installedPath(context, file)));
        const installedAt = Date.parse(installedEntry?.installedAt ?? '');
        const ownersByPath = new Map<string, string[]>();
        const appliedOwnersByPath = new Map<string, AppliedBaselineOwner[]>();
        const sharedOwners = new Set<string>();
        const installedIdentities = new Map([
            [componentName, getInstalledComponentIdentity(installedEntry)],
        ]);
        for (const [owner, entry] of Object.entries(installedManifest?.components ?? {})) {
            if (owner === componentName) continue;
            for (const [file, conflict] of Object.entries(entry.mergeConflicts ?? {})) {
                const relativePath = this.installedPath(context, file);
                if (!remoteContents.has(relativePath) || pendingConflicts.has(relativePath)) continue;
                pendingConflicts.set(relativePath, conflict);
                installedIdentities.set(owner, getInstalledComponentIdentity(entry));
            }
            // 只有晚于本次部分安装且已应用该文件的归属，才能证明磁盘内容来自另一个安装。
            const installedLater = pendingPaths.size > 0 && Date.parse(entry.installedAt) > installedAt;
            const ownerPending = new Set(installedLater ? entry.pendingFiles?.map(file => this.installedPath(context, file)) : undefined);
            const ownerPaths = new Set(entry.files.map(file => this.installedPath(context, file)));
            let appliedOwner: AppliedBaselineOwner | undefined;
            for (const relativePath of ownerPaths) {
                if (!remoteContents.has(relativePath)) continue;
                if (installedLater && pendingPaths.has(relativePath) && !ownerPending.has(relativePath)) {
                    appliedOwner ??= { entry, readBaseline: this.baselineProvider.localBaselines(context, entry, ownerPaths).read };
                    const owners = appliedOwnersByPath.get(relativePath) ?? [];
                    owners.push(appliedOwner);
                    appliedOwnersByPath.set(relativePath, owners);
                }
                if (baseline.projectPaths?.has(relativePath)) continue;
                const owners = ownersByPath.get(relativePath) ?? [];
                owners.push(owner);
                ownersByPath.set(relativePath, owners);
                sharedOwners.add(owner);
                installedIdentities.set(owner, getInstalledComponentIdentity(entry));
            }
        }

        const ownerBaselines = new Map(await Promise.all([...sharedOwners].map(async owner =>
            [owner, await this.baselineProvider.getComponentBaseline(context, owner, baselineOptions)] as const
        )));
        const sharedRecoveries = [...ownerBaselines.values()].flatMap(baseline => baseline.recovery ? [baseline.recovery] : []);
        const installedFiles = ownersByPath.size > 0 ? new InstalledFileRecovery({
            cwd: context.cwd, fs: context.fs, projectContext: context, manifest: installedManifest, offline: true,
        }) : undefined;
        const sharedBaselines = new Map<string, string>();
        for (const [relativePath, owners] of ownersByPath) {
            const remoteContent = normalizeEol(remoteContents.get(relativePath)!);
            const baselines = owners.map(owner => ownerBaselines.get(owner)?.files.get(relativePath));
            const [sharedBase] = baselines;
            if (sharedBase === undefined || !baselines.every(base => base !== undefined && normalizeEol(base) === remoteContent)) {
                continue;
            }
            sharedBaselines.set(relativePath, sharedBase);
        }

        const plan = await this.planner.planComponentMerge(context, componentName, remoteItem, baseline, {
            conflictStrategy: options.conflictStrategy,
        }, {
            retainedPaths: ownedFiles,
            sharedOwnedPaths: new Set(ownersByPath.keys()),
            sharedBaselines,
            projectedFiles,
            pendingConflicts,
            acceptedDeletions,
            getRecordedSharedContent: installedFiles && (async relativePath =>
                (await installedFiles.readRecordedContents(relativePath, sharedRecoveries)).content),
            getAppliedSharedBaseline: appliedOwnersByPath.size === 0 ? undefined : async (relativePath, normalizedLocalContent) => {
                for (const { entry, readBaseline } of appliedOwnersByPath.get(relativePath) ?? []) {
                    const content = await readBaseline(relativePath);
                    if (content === undefined || normalizeEol(content) !== normalizedLocalContent) continue;
                    installedIdentities.set(entry.name, getInstalledComponentIdentity(entry));
                    return content;
                }
            },
        });
        if (options.deliveryContents) {
            // 各组件的上游内容可以不同，只有合并后接受的写入需要一致。
            const projected = new Map(projectedFiles.map(file => [file.relativePath, file]));
            for (const result of plan.files) {
                if (result.action !== 'write' || result.content === undefined) continue;
                const file = projected.get(result.filePath);
                if (file) recordDeliveryContent(options.deliveryContents, file, 'add', result.content);
            }
        }
        return { ...plan, installedIdentities };
    }

    private installedPath(context: ProjectContext, file: string): string {
        return context.toRelativePosixPath(resolveInstalledFile(context, file));
    }

    private updateMergeConflicts(context: ProjectContext, manifest: BrutxManifest | null, plan: ComponentMergePlan): boolean {
        const entries = Object.values(manifest?.components ?? {});
        const remaining = new Set(plan.files.filter(file => file.pendingConflict).map(file => file.filePath));
        const ownEntry = manifest?.components[plan.componentName];
        let changed = false;
        if (ownEntry) {
            const previous = new Map(Object.entries(ownEntry.acceptedDeletions ?? {}).map(([file, content]) =>
                [this.installedPath(context, file), content] as const,
            ));
            const deletions = new Map(previous);
            for (const { filePath, acceptedDeletion } of plan.files) {
                if (acceptedDeletion !== undefined) deletions.set(filePath, acceptedDeletion);
                else deletions.delete(filePath);
            }
            if (!isDeepStrictEqual(previous, deletions)) {
                ownEntry.acceptedDeletions = deletions.size ? Object.fromEntries(deletions) : undefined;
                changed = true;
            }
        }
        for (const entry of entries) {
            const ownerPaths = new Set(ownEntry ? [] : entry.files.map(file => this.installedPath(context, file)));
            const conflicts = new Map(Object.entries(entry.mergeConflicts ?? {}));
            const recordedPaths = new Map([...conflicts.keys()].map(file =>
                [this.installedPath(context, file), file] as const,
            ));
            for (const { filePath, pendingConflict } of plan.files) {
                const recordedPath = recordedPaths.get(filePath);
                if (recordedPath !== undefined) conflicts.delete(recordedPath);
                if (pendingConflict && (recordedPath !== undefined || entry === ownEntry || ownerPaths.has(filePath))) {
                    conflicts.set(filePath, pendingConflict);
                    remaining.delete(filePath);
                }
            }
            const next = conflicts.size ? Object.fromEntries(conflicts) : undefined;
            if (isDeepStrictEqual(entry.mergeConflicts, next)) continue;
            entry.mergeConflicts = next;
            changed = true;
        }
        if (remaining.size) {
            throw new CliError(
                `Cannot record merge conflicts without an installed component for: ${[...remaining].join(', ')}.`,
                { code: 'ACTION_CONFLICT' },
            );
        }
        return changed;
    }

    async planAndExecute(
        context: ProjectContext,
        componentName: string,
        remoteItem: RegistryItem,
        options: ExecuteComponentMergeOptions = {},
        projectedFiles?: ProjectedRegistryFiles,
    ): Promise<ComponentMergeExecutionResult> {
        const projection = projectedFiles ?? await projectRegistryFiles(context, remoteItem.files ?? []);
        const plan = await withRegistryOperationCache(options.dryRun === true, () =>
            this.plan(context, componentName, remoteItem, options, undefined, projection),
        );

        const isCi = options.isCi ?? (process.env.CI === 'true' || !process.stdout.isTTY);
        if (isCi && plan.hasConflicts) {
            const conflictedFiles = plan.files.filter(f => f.hasConflicts);
            throw new CliError(
                `[CI Blocked] Unresolved merge conflicts detected in component "${componentName}":\n` +
                conflictedFiles.map(f => `  - ${f.filePath}`).join('\n') +
                `\nResolve conflicts locally or run with --ours / --theirs.`,
                { code: 'MERGE_CONFLICT_CI_BLOCKED', exitCode: 1 }
            );
        }

        if (options.dryRun) {
            return {
                plan,
                filesWritten: plan.files.filter(f => f.action === 'write' && f.content !== undefined).map(f => path.resolve(context.cwd, f.filePath)),
                filesDeleted: plan.files.filter(f => f.action === 'delete').map(f => path.resolve(context.cwd, f.filePath)),
            };
        }

        const transaction = options.transaction ?? context.createTransaction();
        const filesWritten: string[] = [];
        const filesDeleted: string[] = [];

        try {
            await transaction.lockProjectWrites();
            for (const file of projection) {
                const target = await resolveWriteTarget(file.absolutePath, context.fs);
                if (!isSameWriteTarget(file.destination, target)) {
                    throw new CliError(`The destination of "${file.relativePath}" changed during merge planning. Run the merge again.`, {
                        code: 'ACTION_CONFLICT',
                    });
                }
            }
            const currentManifest = await readManifest(context.cwd, context.fs);
            for (const [name, expected] of plan.installedIdentities ?? []) {
                assertInstalledComponentIdentity(currentManifest, name, expected);
            }
            await assertMergeFilesUnchanged(context, plan.observedFiles);
            if (plan.baselineRecovery) {
                await updateInstalledComponents(context.cwd, [], {
                    transaction,
                    baselineRecoveries: [plan.baselineRecovery],
                }, context.fs);
            }
            const manifest = plan.baselineRecovery ? await readManifest(context.cwd, context.fs) : currentManifest;
            if (this.updateMergeConflicts(context, manifest, plan)) {
                await transaction.writeJsonAtomically(getManifestPath(context.cwd), manifest, { spaces: 4 });
            }
            for (const fileResult of plan.files) {
                const absPath = path.resolve(context.cwd, fileResult.filePath);
                if (fileResult.action === 'write' && fileResult.content !== undefined) {
                    await transaction.writeFile(absPath, fileResult.content);
                    filesWritten.push(absPath);
                } else if (fileResult.action === 'delete') {
                    await context.assertSafePath(absPath);
                    await transaction.remove(absPath);
                    filesDeleted.push(absPath);
                }
            }
            if (!options.transaction) await transaction.commit();
        } catch (error) {
            if (!options.transaction) await recoverTransaction(transaction, error);
            throw error;
        }

        return {
            plan,
            filesWritten,
            filesDeleted,
        };
    }
}
