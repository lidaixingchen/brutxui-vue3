import path from 'path';
import { isDeepStrictEqual } from 'node:util';
import type { ProjectContext, ProjectUtilityFile } from '../project-context.js';
import type { BaselineRegistrySelection, BrutxManifest, InstalledComponentManifest, PendingMergeConflict, RegistryItem, RegistryItemSnapshot } from '../types.js';
import { ensureUtilsFile } from './add-service.js';
import { mergeSnippetsFile, hasVscodeDir } from '../vscode-snippets.js';
import {
    assertInstalledComponentIdentity,
    updateInstalledComponents,
    readManifest,
    ensureGitattributes,
    getBaselineRelativePath,
    getInstalledComponentIdentity,
    type BaselineRecovery,
    type InstalledComponentIdentity,
    type InstalledManifestEntryInput,
    type RegistrySelectionUpdate,
} from '../manifest.js';
import { collectInstalledFilePaths, createRegistryDeliveryProjection, projectRegistryFiles, recordDeliveryContent, resolveInstalledFile, type PlannedComponentSource, type ProjectedRegistryFiles } from '../component-files.js';
import { normalizeEol } from '../merge/whitespace-normalizer.js';
import { MergeExecutor } from '../merge/merge-executor.js';
import { BaselineProvider } from '../merge/baseline-provider.js';
import { assertMergeFilesUnchanged, recordMergeFileObservations } from '../merge/file-observations.js';
import { InstalledFileRecovery } from '../diagnostics/installed-file-recovery.js';
import { withRegistryPlanningCache } from '../storage/cache-storage.js';
import {
    changedDependencyStates,
    dependencyPlanningError,
    installPlannedDependencies,
    pendingDependencyStates,
    planDependencyInstallation,
    plannedDependencyCommands,
    type WorkspaceDependencyInstallation,
} from '../workspace/dependency-installation.js';
import { CliError } from '../error.js';
import { FileTransactionError, formatTransactionCause, settleFailedTransaction } from '../transaction-failure.js';
import { getOperationCancellationReason, observeOperationCancellation, OperationCancelled } from '../operation-cancellation.js';
import { collectRegistryComponentRequests, getInstalledRegistryRequest, parseComponentSpecifier } from '../registry-client.js';
import { hasDependencyDeclarationChanges, isRegistrySelectionOnlyUpdate } from '../registry-source.js';
import { findFilesReferencedByInstalledComponents } from './remove-service.js';

export type PlanFileAction = 'create' | 'overwrite' | 'merge' | 'delete' | 'skip';

export interface MutationPlanFile {
    componentName: string;
    filePath: string;
    action: PlanFileAction;
    sourceContent: string;
    mergedContent?: string;
    hasConflicts?: boolean;
    conflictMarkers?: boolean;
    retainBaseline?: boolean;
    pendingConflict?: PendingMergeConflict;
    acceptedDeletion?: string;
    recordedInstalledContent?: string;
}

export interface ComponentMutationPlan {
    /** 待处理的组件列表（含递归解析出的依赖项） */
    items: RegistryItem[];
    /** 计划写入、更新或跳过的文件详情清单 */
    files: MutationPlanFile[];
    /** 注册表解析出的候选 npm 依赖包 */
    npmDependencies: string[];
    /** 是否需要生成/更新 cn.ts 工具辅助文件 */
    ensureUtils: boolean;
    /** 组件导入及工具文件写入共同使用的路径。 */
    utilityFile?: ProjectUtilityFile;
    /** 规划时各组件的文件落位及导入说明符。 */
    projectedByComponent?: ReadonlyMap<string, ProjectedRegistryFiles>;
    /** 是否需要更新 VS Code 代码片段 */
    updateSnippets: boolean;
    /** 命中并解析该组件的注册表源映射 */
    itemSnapshots: ReadonlyMap<string, RegistryItemSnapshot>;
    installMode?: 'copy' | 'overwrite' | 'merge';
    /** 用户明确选择接受上游内容时，可重新登记无法确证的旧文件。 */
    acceptUpstreamWithoutBaseline?: boolean;
    installedBaselines?: ReadonlyMap<string, ReadonlyMap<string, string>>;
    /** 仅同步注册表信息的组件及规划时对应的安装时间 */
    registrySelectionOnly?: ReadonlyMap<string, string>;
    /** 需要同步文件归属的组件，包括仅变更清单的更新 */
    fileOwnershipUpdates?: ReadonlySet<string>;
    updateNames?: ReadonlySet<string>;
    npmRetryNames?: ReadonlySet<string>;
    npmDependenciesByComponent?: ReadonlyMap<string, ReadonlySet<string>>;
    /** 执行事务时待写入的已安装版本基线 */
    baselineRecoveries?: readonly BaselineRecovery[];
    /** 安装时使用的合并基线对应的清单身份 */
    installedIdentities?: ReadonlyMap<string, InstalledComponentIdentity | null>;
    /** 合并规划时读取的文件内容，缺失文件记为 undefined */
    observedFiles?: ReadonlyMap<string, string | undefined>;
    /** 计划阶段产生的诊断与版本告警信息 */
    warnings: string[];
}

export interface ComponentPlanOptions {
    /** 目标安装或更新的组件名称（支持带版本，如 button、card@1.0.0） */
    components: string[];
    /** 是否强制覆盖已有文件 */
    overwrite?: boolean;
    /** 是否启用 3-way 智能合并 */
    merge?: boolean;
    /** 3-way 合并冲突策略 */
    conflictStrategy?: 'ours' | 'theirs' | 'markers';
    /** 自定义注册表地址覆盖 */
    registryOverride?: string;
    /** 是否使用缓存 */
    useCache?: boolean;
    /** 是否更新 VS Code 代码片段（默认自动检测） */
    vscode?: boolean;
}

export interface ComponentUpdatePlanOptions extends ComponentPlanOptions {
    acrossVersions?: boolean;
    /** 按组件说明符记录更新检查阶段已获取的条目快照 */
    registrySnapshots?: ReadonlyMap<string, RegistryItemSnapshot>;
    installedManifest?: BrutxManifest | null;
}

export interface MutationCallbacks {
    onProgress?: (info: { component: string; current: number; total: number }) => void;
    onFileWritten?: (info: { component: string; filePath: string; action: PlanFileAction }) => void;
    onDependencyStart?: (packages: string[]) => void;
}

export interface ComponentExecuteOptions {
    /** 演练模式（仅触发事件与校验，不提交事务与执行外部命令） */
    dryRun?: boolean;
    /** 是否跳过安装 npm 依赖包 */
    skipDependencies?: boolean;
    /** 目标子包名称（Monorepo 场景下指定安装依赖的具体子包） */
    targetPackageName?: string;
    dependencyInstallation?: WorkspaceDependencyInstallation;
    /** 执行回调 */
    callbacks?: MutationCallbacks;
}

export interface DependencyInstallResult {
    status: 'installed' | 'skipped' | 'failed';
    packages: string[];
    manualCommand?: string;
    plannedCommands?: string[];
    error?: string;
}

export interface ComponentMutationResult {
    /** 成功处理的组件列表 */
    succeeded: string[];
    /** 跳过的组件列表 */
    skipped: string[];
    partial?: Array<{ component: string; pendingFiles: string[] }>;
    /** 实际写入或合并的目标物理文件路径列表 */
    filesWritten: string[];
    /** 实际删除的目标物理文件路径列表 */
    filesDeleted: string[];
    /** 存在未决冲突标记的文件明细 */
    conflicts: Array<{ component: string; conflictFiles: string[] }>;
    /** npm 依赖安装执行明细 */
    dependencies: DependencyInstallResult;
    /** 是否成功更新并提交了 installed-components.json 清单 */
    manifestUpdated: boolean;
    /** 变更统计 */
    stats: {
        createdFiles: number;
        mergedFiles: number;
        deletedFiles: number;
        skippedFiles: number;
    };
}

function resolveFileOwnership(
    context: ProjectContext,
    plan: ComponentMutationPlan,
    item: RegistryItem,
    projectedFiles: ProjectedRegistryFiles,
    itemFiles: readonly MutationPlanFile[],
    previousEntry: InstalledComponentManifest | undefined,
    writesByPath: ReadonlyMap<string, MutationPlanFile>,
) {
    const ownedPaths = new Set(previousEntry?.files.map(filePath =>
        context.toRelativePosixPath(resolveInstalledFile(context, filePath))));
    const acceptedPaths = new Set<string>();
    const retainedPaths = new Set<string>();
    const pendingFiles = new Set<string>();
    const acceptedDeletions = new Map<string, string>();
    const itemFilesByPath = new Map(itemFiles.map(file => [file.filePath, file]));

    for (const { absolutePath, relativePath, content } of projectedFiles) {
        const file = itemFilesByPath.get(absolutePath);
        const write = writesByPath.get(absolutePath);
        if (!write && file?.acceptedDeletion !== undefined && ownedPaths.has(relativePath)) {
            acceptedDeletions.set(relativePath, file.acceptedDeletion);
        }
        let applied: boolean;
        if (plan.installMode === 'copy' || plan.installMode === 'overwrite') {
            const finalContent = write?.sourceContent ?? plan.observedFiles?.get(absolutePath);
            applied = finalContent !== undefined && normalizeEol(finalContent) === normalizeEol(content);
            const installedBaseline = plan.installedBaselines?.get(item.name)?.get(relativePath);
            if (!applied && !write && installedBaseline !== undefined && normalizeEol(installedBaseline) === normalizeEol(content)) {
                applied = true;
            }
        } else {
            applied = !file?.retainBaseline;
            if (plan.installMode === 'merge' && write && write.componentName !== item.name) {
                applied = applied && normalizeEol(write.mergedContent ?? write.sourceContent)
                    === normalizeEol(file?.mergedContent ?? content);
            }
        }
        if (applied) {
            acceptedPaths.add(relativePath);
        } else {
            pendingFiles.add(relativePath);
            if (ownedPaths.has(relativePath)) retainedPaths.add(relativePath);
        }
    }
    if (plan.installMode === 'copy') {
        for (const relativePath of ownedPaths) {
            if (acceptedPaths.has(relativePath)) continue;
            pendingFiles.add(relativePath);
            retainedPaths.add(relativePath);
            const acceptedDeletion = previousEntry?.acceptedDeletions?.[relativePath];
            if (acceptedDeletion !== undefined) acceptedDeletions.set(relativePath, acceptedDeletion);
        }
    }
    for (const file of itemFiles) {
        if (!file.pendingConflict) continue;
        const relativePath = context.toRelativePosixPath(file.filePath);
        pendingFiles.add(relativePath);
        if (ownedPaths.has(relativePath)) retainedPaths.add(relativePath);
    }
    return { ownedPaths, acceptedPaths, retainedPaths, pendingFiles, acceptedDeletions };
}

function requiredComponentNames(items: readonly RegistryItem[], installed?: BrutxManifest | null): Set<string> {
    const required = new Set<string>();
    for (const item of items) {
        const previousDependencies = installed?.components[item.name]?.registryDependencies;
        for (const specifier of item.registryDependencies) {
            const { name } = parseComponentSpecifier(specifier);
            if (!installed?.components[name]?.files.length || !previousDependencies?.includes(specifier)) required.add(name);
        }
    }
    return required;
}

function requireRegistrySnapshot(snapshots: ReadonlyMap<string, RegistryItemSnapshot>, name: string): RegistryItemSnapshot {
    const snapshot = snapshots.get(name);
    if (!snapshot) throw new CliError(`Component "${name}" has no resolved registry snapshot.`, { code: 'INVALID_REGISTRY' });
    return snapshot;
}

function registrySelectionFor(plan: ComponentMutationPlan, item: RegistryItem) {
    const { source, baseSource, version } = requireRegistrySnapshot(plan.itemSnapshots, item.name);
    return {
        item,
        registrySource: source,
        registryBaseSource: baseSource,
        version: version ?? 'latest',
    };
}

function coalesceFileWrites(context: ProjectContext, files: MutationPlanFile[], operation: 'add' | 'update') {
    const writes = new Map<string, MutationPlanFile>();
    for (const file of files) {
        if (file.action === 'skip' || file.action === 'delete') continue;
        const previous = writes.get(file.filePath);
        if (previous) {
            if (normalizeEol(previous.mergedContent ?? previous.sourceContent) !== normalizeEol(file.mergedContent ?? file.sourceContent)) {
                const conflict = operation === 'add' ? 'deliver different contents to' : 'have incompatible changes to';
                throw new CliError(`Components in this ${operation} ${conflict} "${context.toRelativePosixPath(file.filePath)}".`, {
                    code: 'ACTION_CONFLICT',
                });
            }
            file.action = 'skip';
        } else {
            writes.set(file.filePath, file);
        }
    }
    return writes;
}

export class ComponentMutationEngine {
    constructor(private readonly context: ProjectContext) {}

    /**
     * 阶段一：安装规划（纯内存计算，零副作用）
     */
    async planInstall(options: ComponentPlanOptions): Promise<ComponentMutationPlan> {
        return withRegistryPlanningCache(() => this.planInstallComponents(options));
    }

    private async planInstallComponents(options: ComponentPlanOptions): Promise<ComponentMutationPlan> {
        const existingManifest = await readManifest(this.context.cwd, this.context.fs);
        const resolution = await this.context.registry.resolve(options.components, {
            sourceOverride: options.registryOverride,
            useCache: options.useCache !== false,
            installedSelections: new Map(Object.entries(existingManifest?.components ?? {})),
        });

        const utilityFile = await this.context.resolveProjectUtilityFile();

        let updateSnippets = false;
        if (options.vscode === true) {
            updateSnippets = true;
        } else if (options.vscode !== false) {
            updateSnippets = await hasVscodeDir(this.context.cwd, this.context.fs);
        }

        const files: MutationPlanFile[] = [];
        const baselineRecoveries: BaselineRecovery[] = [];
        const observedFiles = new Map<string, string | undefined>();
        const plannedContent = new Map<string, string>();
        const mergeExecutor = options.merge ? new MergeExecutor({ fs: this.context.fs }) : null;
        const installedIdentities = new Map(resolution.items.map(item => [item.name, getInstalledComponentIdentity(existingManifest?.components[item.name])]));
        const installedBaselines = new Map<string, ReadonlyMap<string, string>>();

        const requiredNames = requiredComponentNames(resolution.items);
        const deliveryProjection = createRegistryDeliveryProjection(this.context, resolution.items, utilityFile.path);
        const projectedByComponent = new Map<string, ProjectedRegistryFiles>();
        const targetContents = new Map<string, string>();
        for (const item of resolution.items) {
            const projected = await projectRegistryFiles(this.context, item.files, deliveryProjection(item));
            projectedByComponent.set(item.name, projected);
        }

        for (const item of resolution.items) {
            const { source } = requireRegistrySnapshot(resolution.itemSnapshots, item.name);
            const projected = projectedByComponent.get(item.name)!;
            if (options.merge && mergeExecutor) {
                const sources = new Map(projected.map(file => [file.absolutePath, file.content]));
                const mergePlan = await mergeExecutor.plan(this.context, item.name, item, {
                    conflictStrategy: requiredNames.has(item.name) && options.conflictStrategy === 'ours'
                        ? 'markers' : options.conflictStrategy,
                    registrySource: source,
                    useCache: options.useCache,
                    installedManifest: existingManifest,
                    deliveryContents: targetContents,
                }, undefined, projected);
                for (const [name, identity] of mergePlan.installedIdentities ?? []) installedIdentities.set(name, identity);
                if (mergePlan.baselineRecovery) baselineRecoveries.push(mergePlan.baselineRecovery);
                recordMergeFileObservations(this.context, observedFiles, mergePlan.observedFiles);

                for (const fileResult of mergePlan.files) {
                    const absPath = path.resolve(this.context.cwd, fileResult.filePath);
                    let action: PlanFileAction;
                    if (fileResult.action === 'write') {
                        action = fileResult.status === 'added' ? 'create' : 'merge';
                    } else {
                        action = 'skip';
                    }

                    files.push({
                        componentName: item.name,
                        filePath: absPath,
                        action,
                        sourceContent: sources.get(absPath) ?? '',
                        mergedContent: fileResult.content,
                        hasConflicts: fileResult.hasConflicts,
                        conflictMarkers: fileResult.status === 'conflict',
                        retainBaseline: fileResult.hasConflicts || (action === 'skip' && fileResult.status === 'fallback-diff'),
                        pendingConflict: fileResult.pendingConflict,
                        acceptedDeletion: fileResult.acceptedDeletion,
                        recordedInstalledContent: fileResult.recordedInstalledContent,
                    });
                }
            } else {
                for (const projectedFile of projected) {
                    const { absolutePath, content } = projectedFile;
                    const previousContent = plannedContent.get(absolutePath);
                    if (!observedFiles.has(absolutePath)) {
                        observedFiles.set(absolutePath, await this.context.fs.pathExists(absolutePath)
                            ? await this.context.fs.readFile(absolutePath, 'utf-8')
                            : undefined);
                    }
                    const exists = previousContent !== undefined || observedFiles.get(absolutePath) !== undefined;
                    let action: PlanFileAction;
                    if (previousContent !== undefined && normalizeEol(previousContent) === normalizeEol(content)) {
                        action = 'skip';
                    } else if (exists) {
                        action = options.overwrite ? 'overwrite' : 'skip';
                    } else {
                        action = 'create';
                    }

                    if (action !== 'skip') {
                        recordDeliveryContent(targetContents, projectedFile, 'add');
                        plannedContent.set(absolutePath, content);
                    }
                    files.push({
                        componentName: item.name,
                        filePath: absolutePath,
                        action,
                        sourceContent: content,
                        hasConflicts: false,
                    });
                }
            }
        }
        if (mergeExecutor) coalesceFileWrites(this.context, files, 'add');

        if (!mergeExecutor && !options.overwrite) {
            const baselineProvider = new BaselineProvider({ fs: this.context.fs });
            for (const item of resolution.items) {
                const previous = existingManifest?.components[item.name];
                if (!previous) continue;
                const ownedPaths = new Set(previous.files.map(file => resolveInstalledFile(this.context, file)));
                if (!files.some(file => file.componentName === item.name && file.action === 'skip'
                    && ownedPaths.has(file.filePath) && !plannedContent.has(file.filePath)
                    && normalizeEol(observedFiles.get(file.filePath) ?? '') !== normalizeEol(file.sourceContent))) continue;
                const baseline = await baselineProvider.getComponentBaseline(this.context, item.name, {
                    installedManifest: existingManifest,
                    useCache: options.useCache,
                });
                installedBaselines.set(item.name, baseline.files);
                if (baseline.recovery) baselineRecoveries.push(baseline.recovery);
            }
        }

        const warnings: string[] = [];
        if (existingManifest) {
            for (const [name, { version: newVersion }] of resolution.itemSnapshots) {
                const existing = existingManifest.components[name];
                if (newVersion && existing?.version && existing.version !== newVersion) {
                    warnings.push(`Version mismatch: "${name}" is already installed at version ${existing.version}, but the registry resolved version ${newVersion}. Mixing versions may cause compatibility issues.`);
                }
            }
        }

        return {
            items: [...resolution.items],
            files,
            npmDependencies: [...resolution.npmDependencies],
            npmRetryNames: new Set(resolution.items.filter(item => {
                const previous = existingManifest?.components[item.name];
                return previous?.pendingNpmDependencies?.some(dependency => previous.dependencies.includes(dependency));
            }).map(item => item.name)),
            ensureUtils: !utilityFile.exists,
            utilityFile,
            projectedByComponent,
            updateSnippets,
            itemSnapshots: resolution.itemSnapshots,
            installMode: mergeExecutor ? 'merge' : options.overwrite ? 'overwrite' : 'copy',
            acceptUpstreamWithoutBaseline: options.overwrite || options.conflictStrategy === 'theirs',
            installedBaselines,
            baselineRecoveries,
            installedIdentities,
            observedFiles,
            warnings,
        };
    }

    /**
     * 阶段一：更新规划（针对已安装组件计算差异与 3-way 合并计划）
     */
    async planUpdate(options: ComponentUpdatePlanOptions): Promise<ComponentMutationPlan> {
        return withRegistryPlanningCache(() => this.planUpdateComponents(options));
    }

    private async planUpdateComponents(options: ComponentUpdatePlanOptions): Promise<ComponentMutationPlan> {
        const manifest = options.installedManifest === undefined
            ? await readManifest(this.context.cwd, this.context.fs)
            : options.installedManifest;
        const registrySelectionOnly = new Map<string, string>();
        const rootSnapshots = new Map<string, RegistryItemSnapshot>();
        const requests = collectRegistryComponentRequests(options.components);
        await Promise.all([...requests.values()].map(async ({ name, specifier }) => {
            const entry = manifest?.components[name];
            const request = getInstalledRegistryRequest(specifier, entry, options.registryOverride, options.acrossVersions);
            const snapshot = options.registrySnapshots?.get(specifier) ?? await this.context.registry.fetchItemWithMeta(request.specifier, {
                sourceOverride: request.sourceOverride,
                useCache: options.useCache !== false,
            });
            const retained = request.retainedSelection;
            rootSnapshots.set(name, retained?.registrySource === snapshot.source && retained.version && retained.version !== 'latest' ? {
                ...snapshot,
                version: retained.version,
                baseSource: retained.registryBaseSource,
            } : snapshot);
        }));
        const resolution = await this.context.registry.resolve(options.components, {
            rootSnapshots,
            sourceOverride: options.registryOverride,
            useCache: options.useCache !== false,
            installedSelections: new Map(Object.entries(manifest?.components ?? {})),
            acrossVersions: options.acrossVersions,
        });
        const remoteItems = [...resolution.items];
        const requiredNames = requiredComponentNames(remoteItems);
        const unfulfilledNames = requiredComponentNames(remoteItems, manifest);
        const mergeExecutor = new MergeExecutor({ fs: this.context.fs });
        for (const item of remoteItems) {
            const snapshot = requireRegistrySnapshot(resolution.itemSnapshots, item.name);
            const entry = manifest?.components[item.name];
            if (entry && (options.acrossVersions || requests.get(item.name)?.version !== undefined)
                && isRegistrySelectionOnlyUpdate(entry, snapshot)
                && !requiredNames.has(item.name)
                && !Object.keys(entry.mergeConflicts ?? {}).length
                && (await Promise.all(entry.files.map(file => this.context.fs.pathExists(resolveInstalledFile(this.context, file))))).every(Boolean)) {
                registrySelectionOnly.set(item.name, entry.installedAt);
            }
        }

        const conflictStrategy = options.conflictStrategy ?? 'markers';
        const files: MutationPlanFile[] = [];
        const baselineRecoveries: BaselineRecovery[] = [];
        const observedFiles = new Map<string, string | undefined>();
        const fileOwnershipUpdates = new Set<string>();
        const updatingItems = remoteItems.filter(item => !registrySelectionOnly.has(item.name));
        const updatingNames = new Set(updatingItems.map(item => item.name));
        const installedIdentities = new Map(remoteItems.map(item => [item.name, getInstalledComponentIdentity(manifest?.components[item.name])]));
        const retainedPaths = collectInstalledFilePaths(this.context, manifest, updatingNames);
        const utilityFile = await this.context.resolveProjectUtilityFile();
        const deliveryProjection = createRegistryDeliveryProjection(this.context, remoteItems, utilityFile.path);
        const projectedByComponent = new Map(await Promise.all(updatingItems.map(async item =>
            [item.name, await projectRegistryFiles(this.context, item.files, deliveryProjection(item))] as const
        )));
        const protectedRetirements = new Set<string>();
        const targetContents = new Map<string, string>();
        for (const [name, projected] of projectedByComponent) {
            for (const file of projected) recordDeliveryContent(targetContents, file, 'update', file.content, 'logical');
            const projectedPaths = new Set(projected.map(file => file.absolutePath));
            for (const absolutePath of projectedPaths) retainedPaths.add(absolutePath);
            const previous = manifest?.components[name];
            if (previous?.files.some(filePath => !projectedPaths.has(resolveInstalledFile(this.context, filePath)))) {
                fileOwnershipUpdates.add(name);
            }
        }

        const observe = async (file: string) => {
            if (!observedFiles.has(file)) {
                observedFiles.set(file, await this.context.fs.pathExists(file) ? await this.context.fs.readFile(file, 'utf-8') : undefined);
            }
            return observedFiles.get(file);
        };
        for (const item of updatingItems) {
            const projected = projectedByComponent.get(item.name)!;
            if (options.overwrite) {
                for (const { absolutePath, content } of projected) {
                    const localContent = await observe(absolutePath);
                    files.push({
                        componentName: item.name,
                        filePath: absolutePath,
                        action: localContent === undefined ? 'create'
                            : normalizeEol(localContent) === normalizeEol(content) ? 'skip' : 'overwrite',
                        sourceContent: content,
                        hasConflicts: false,
                    });
                }
                const previous = manifest?.components[item.name];
                const hasRetirement = previous?.files.some(file => !retainedPaths.has(resolveInstalledFile(this.context, file)))
                    || Object.keys(previous?.mergeConflicts ?? {}).some(file => !targetContents.has(resolveInstalledFile(this.context, file)));
                if (!hasRetirement) continue;
            }

            const mergePlan = await mergeExecutor.plan(this.context, item.name, item, {
                conflictStrategy: unfulfilledNames.has(item.name) && conflictStrategy === 'ours' ? 'markers' : conflictStrategy,
                registrySource: requireRegistrySnapshot(resolution.itemSnapshots, item.name).source,
                useCache: options.useCache,
                installedManifest: manifest,
            }, retainedPaths, projected);
            for (const [name, identity] of mergePlan.installedIdentities ?? []) installedIdentities.set(name, identity);
            if (mergePlan.baselineRecovery) baselineRecoveries.push(mergePlan.baselineRecovery);
            recordMergeFileObservations(this.context, observedFiles, mergePlan.observedFiles);

            const sources = new Map(projected.map(file => [file.absolutePath, file.content]));
            for (const fileResult of mergePlan.files) {
                const absPath = path.resolve(this.context.cwd, fileResult.filePath);
                if (fileResult.status === 'delete-skipped') protectedRetirements.add(absPath);
                if (options.overwrite && (sources.has(absPath) || (fileResult.action !== 'delete' && !fileResult.hasConflicts))) continue;
                const restoreDependency = !fileResult.hasConflicts && fileResult.status !== 'fallback-diff'
                    && requiredNames.has(item.name) && sources.has(absPath)
                    && observedFiles.has(absPath) && observedFiles.get(absPath) === undefined;
                let action: PlanFileAction;
                if (restoreDependency) {
                    action = 'create';
                } else if (fileResult.action === 'write' && (fileResult.hasConflicts
                    || fileResult.content !== observedFiles.get(absPath))) {
                    action = observedFiles.get(absPath) === undefined ? 'create' : 'merge';
                } else if (fileResult.action === 'delete') {
                    action = 'delete';
                } else {
                    action = 'skip';
                }

                files.push({
                    componentName: item.name,
                    filePath: absPath,
                    action,
                    sourceContent: sources.get(absPath) ?? '',
                    mergedContent: restoreDependency ? undefined : fileResult.content,
                    hasConflicts: fileResult.hasConflicts,
                    conflictMarkers: fileResult.status === 'conflict',
                    retainBaseline: fileResult.hasConflicts || (action === 'skip' && fileResult.status === 'fallback-diff'),
                    pendingConflict: fileResult.pendingConflict,
                    acceptedDeletion: restoreDependency ? undefined : fileResult.acceptedDeletion,
                    recordedInstalledContent: fileResult.recordedInstalledContent,
                });
            }
        }
        const writes = coalesceFileWrites(this.context, files, 'update');
        const physicalWrites = new Map<string, string>();
        for (const projected of projectedByComponent.values()) {
            for (const file of projected) {
                const write = writes.get(file.absolutePath);
                if (write) recordDeliveryContent(physicalWrites, file, 'update', write.mergedContent ?? write.sourceContent);
            }
        }
        const deletions = new Map(files.filter(file => file.action === 'delete').map(file => [file.filePath, file.componentName]));
        if (deletions.size > 0) {
            const finalSources = new Map<string, PlannedComponentSource>();
            const sourcePaths = new Map<string, string>();
            for (const [name, projected] of projectedByComponent) {
                for (const file of projected) sourcePaths.set(file.absolutePath, name);
                for (const recorded of manifest?.components[name]?.files ?? []) {
                    sourcePaths.set(resolveInstalledFile(this.context, recorded), name);
                }
            }
            for (const file of files) {
                sourcePaths.set(file.filePath, file.componentName);
                if (file.action !== 'skip' && file.action !== 'delete') {
                    finalSources.set(file.filePath, {
                        componentName: file.componentName,
                        content: file.mergedContent ?? file.sourceContent,
                    });
                }
            }
            for (const [filePath, componentName] of sourcePaths) {
                if (deletions.has(filePath) && !protectedRetirements.has(filePath)) continue;
                if (!finalSources.has(filePath) && await this.context.isSafePath(filePath) && await this.context.fs.pathExists(filePath)) {
                    const content = await this.context.fs.readFile(filePath, 'utf-8');
                    finalSources.set(filePath, { componentName, content });
                }
            }
            const candidates = [...deletions.keys()].filter(file => !protectedRetirements.has(file));
            const referenced = await findFilesReferencedByInstalledComponents(
                this.context, manifest, candidates, updatingNames, finalSources,
            );
            for (const filePath of referenced) protectedRetirements.add(filePath);
        }
        for (const file of files) {
            if (file.action !== 'delete') continue;
            if (protectedRetirements.has(file.filePath)) file.action = 'skip';
            else protectedRetirements.add(file.filePath);
        }

        let updateSnippets = false;
        if (options.vscode === true) {
            updateSnippets = true;
        } else if (options.vscode !== false) {
            updateSnippets = await hasVscodeDir(this.context.cwd, this.context.fs);
        }

        const plan: ComponentMutationPlan = {
            items: remoteItems,
            files,
            npmDependencies: [],
            ensureUtils: false,
            utilityFile,
            projectedByComponent,
            updateSnippets,
            acceptUpstreamWithoutBaseline: options.overwrite || options.conflictStrategy === 'theirs',
            itemSnapshots: resolution.itemSnapshots,
            registrySelectionOnly,
            fileOwnershipUpdates,
            baselineRecoveries,
            installedIdentities,
            observedFiles,
            warnings: [],
        };
        const updateNames = new Set(registrySelectionOnly.keys());
        const npmDependencies = new Set<string>();
        const npmRetryNames = new Set<string>();
        const npmDependenciesByComponent = new Map<string, Set<string>>();
        for (const item of remoteItems) {
            const entry = manifest?.components[item.name];
            const mutation = await this.resolveItemMutation(plan, item, manifest, writes, projectedByComponent.get(item.name));
            if (unfulfilledNames.has(item.name)) this.assertRequiredFiles(item, mutation);
            const componentDependencies = new Set<string>();
            for (const pending of entry?.pendingNpmDependencies ?? []) {
                if (!item.dependencies.includes(pending)) continue;
                componentDependencies.add(pending);
                npmRetryNames.add(item.name);
                updateNames.add(item.name);
            }
            if (mutation.itemFiles.some(file => file.hasConflicts)) updateNames.add(item.name);
            if (registrySelectionOnly.has(item.name) || mutation.shouldApply) {
                updateNames.add(item.name);
                for (const dependency of item.dependencies) {
                    if (!entry?.dependencies.includes(dependency)) componentDependencies.add(dependency);
                }
            }
            if (componentDependencies.size) {
                npmDependenciesByComponent.set(item.name, componentDependencies);
                for (const dependency of componentDependencies) npmDependencies.add(dependency);
            }
        }
        return { ...plan, updateNames, npmRetryNames, npmDependencies: [...npmDependencies], npmDependenciesByComponent };
    }

    private async resolveItemMutation(
        plan: ComponentMutationPlan,
        item: RegistryItem,
        manifest: BrutxManifest | null,
        writesByPath: ReadonlyMap<string, MutationPlanFile>,
        projectedFiles?: ProjectedRegistryFiles,
    ) {
        const previousEntry = manifest?.components[item.name];
        const itemFiles = plan.files.filter(file => file.componentName === item.name);
        if (!projectedFiles) {
            const deliveryProjection = createRegistryDeliveryProjection(this.context, plan.items, plan.utilityFile?.path);
            projectedFiles = await projectRegistryFiles(this.context, item.files, deliveryProjection(item));
        }
        const selection = registrySelectionFor(plan, item);
        const ownership = resolveFileOwnership(this.context, plan, item, projectedFiles, itemFiles, previousEntry, writesByPath);
        if (previousEntry && !plan.acceptUpstreamWithoutBaseline) {
            const baselines = new BaselineProvider().localBaselines(this.context, previousEntry, ownership.ownedPaths);
            const recovered = plan.baselineRecoveries?.find(recovery => recovery.componentName === item.name);
            const projectedContents = new Map(projectedFiles.map(file => [file.relativePath, file.content]));
            let recovery: InstalledFileRecovery | undefined;
            for (const file of itemFiles) {
                const relativePath = this.context.toRelativePosixPath(file.filePath);
                const source = previousEntry.installedFiles?.[relativePath];
                if (!ownership.ownedPaths.has(relativePath) || ownership.acceptedDeletions.has(relativePath)
                    || source === 'baseline' || source === 'snapshot') continue;
                if (file.action === 'skip') {
                    const observed = plan.observedFiles?.get(file.filePath);
                    const upstream = projectedContents.get(relativePath);
                    if (plan.installMode === 'copy' || previousEntry.pendingFiles?.includes(relativePath)
                        || (observed !== undefined && upstream !== undefined && normalizeEol(observed) === normalizeEol(upstream))) continue;
                }
                if (recovered?.files.some(file => file.relativePath === relativePath) || await baselines.read(relativePath) !== undefined) continue;
                recovery ??= new InstalledFileRecovery({
                    projectContext: this.context, cwd: this.context.cwd, fs: this.context.fs, manifest, offline: true,
                });
                if ((await recovery.readRecordedContents(relativePath, plan.baselineRecoveries)).content !== undefined) continue;
                throw new CliError(
                    `Installed contents for "${relativePath}" are unavailable. Back up any local changes before explicitly reinstalling "${item.name}".`,
                    { code: 'ACTION_CONFLICT' },
                );
            }
        }
        const unresolved = new Map(itemFiles.flatMap(file => file.pendingConflict
            ? [[this.context.toRelativePosixPath(file.filePath), file.pendingConflict] as const] : []));
        if (plan.installMode === 'copy') {
            for (const [file, conflict] of Object.entries(previousEntry?.mergeConflicts ?? {})) {
                if (!ownership.acceptedPaths.has(file)) {
                    unresolved.set(file, conflict);
                    ownership.pendingFiles.add(file);
                }
            }
        }
        const mergeConflicts = unresolved.size ? Object.fromEntries(unresolved) : undefined;
        const conflictsChanged = !isDeepStrictEqual(previousEntry?.mergeConflicts, mergeConflicts)
            || Boolean(mergeConflicts && previousEntry?.integrity !== item.integrity);
        const { acceptedPaths, ownedPaths, pendingFiles, retainedPaths, acceptedDeletions } = ownership;
        const deletionsChanged = !isDeepStrictEqual(new Map(Object.entries(previousEntry?.acceptedDeletions ?? {})), acceptedDeletions);
        const newPendingPaths = previousEntry && !plan.installMode && [...pendingFiles].some(file =>
            !ownedPaths.has(file) && !previousEntry.pendingFiles?.includes(file),
        );
        const hasFileMutations = itemFiles.some(file => file.action !== 'skip');
        const installStateChanged = plan.installMode && acceptedPaths.size > 0 && (
            [...acceptedPaths].some(filePath => !ownedPaths.has(filePath))
            || (pendingFiles.size === 0 && (
                previousEntry?.pendingFiles?.length || previousEntry?.version !== selection.version
                || previousEntry.registrySource !== selection.registrySource || previousEntry.registryBaseSource !== selection.registryBaseSource
                || previousEntry.integrity !== item.integrity
                || hasDependencyDeclarationChanges(previousEntry, item)
            ))
        );
        const adoptExistingFiles = !plan.installMode && !previousEntry && projectedFiles.length > 0 && projectedFiles.every(file => {
            const write = writesByPath.get(file.absolutePath);
            const content = write?.mergedContent ?? write?.sourceContent ?? plan.observedFiles?.get(file.absolutePath);
            return content !== undefined && normalizeEol(content) === normalizeEol(file.content);
        });
        const declarationsChanged = !plan.installMode && previousEntry && hasDependencyDeclarationChanges(previousEntry, item);
        const appliedUpdate = !plan.installMode && previousEntry && pendingFiles.size === 0 && (
            (itemFiles.every(file => !file.hasConflicts) && previousEntry.integrity !== item.integrity)
            || (previousEntry.version ?? 'latest') !== selection.version
            || previousEntry.registrySource !== selection.registrySource
            || previousEntry.registryBaseSource !== selection.registryBaseSource
            || Boolean(previousEntry.pendingFiles?.length)
            || [...acceptedPaths].some(filePath => !ownedPaths.has(filePath))
        );
        const ownerRetired = plan.fileOwnershipUpdates?.has(item.name)
            && [...ownedPaths].some(file => !acceptedPaths.has(file) && !retainedPaths.has(file));
        const shouldApply = Boolean(hasFileMutations || adoptExistingFiles || installStateChanged || appliedUpdate
            || declarationsChanged || conflictsChanged || deletionsChanged || newPendingPaths || ownerRetired);
        return { itemFiles, projectedFiles, selection, ownership, mergeConflicts, shouldApply };
    }

    private assertRequiredFiles(item: RegistryItem, mutation: Awaited<ReturnType<ComponentMutationEngine['resolveItemMutation']>>): void {
        const conflicts = mutation.itemFiles.filter(file => file.hasConflicts)
            .map(file => this.context.toRelativePosixPath(file.filePath));
        const paths = new Set([...mutation.ownership.pendingFiles, ...conflicts]);
        if (paths.size === 0) return;
        throw new CliError(
            `Required component "${item.name}" has unresolved files: ${[...paths].join(', ')}. Resolve these files or explicitly select the upstream contents.`,
            { code: 'ACTION_CONFLICT' },
        );
    }

    private async readMutationProjection(plan: ComponentMutationPlan) {
        try {
            const context = plan.projectedByComponent ? await this.context.reload() : this.context;
            if (plan.utilityFile) {
                const current = await context.resolveProjectUtilityFile();
                if (current.path !== plan.utilityFile.path || (plan.utilityFile.exists && !current.exists)) {
                    throw new CliError('The project utility module changed after planning. Retry the operation.', { code: 'ACTION_CONFLICT' });
                }
            }
            const delivery = createRegistryDeliveryProjection(context, plan.items, plan.utilityFile?.path);
            const items = plan.items.filter(item => !plan.registrySelectionOnly?.has(item.name));
            const projected = new Map(await Promise.all(items.map(async item =>
                [item.name, await projectRegistryFiles(context, item.files, delivery(item))] as const,
            )));
            for (const [name, expected] of plan.projectedByComponent ?? []) {
                if (!isDeepStrictEqual(projected.get(name), expected)) {
                    throw new CliError(`Project paths for "${name}" changed after planning. Retry the operation.`, { code: 'ACTION_CONFLICT' });
                }
            }
            return { context, projected };
        } catch (error) {
            if (plan.projectedByComponent && error instanceof CliError
                && (error.code === 'CONFIG_NOT_FOUND' || error.code === 'CONFIG_INVALID' || error.code === 'PATH_UNSAFE')) {
                throw new CliError('The project configuration changed after planning. Retry the operation.', { code: 'ACTION_CONFLICT', cause: error });
            }
            throw error;
        }
    }

    private async readMutationManifest(plan: ComponentMutationPlan) {
        const manifest = await readManifest(this.context.cwd, this.context.fs);
        for (const [name, identity] of plan.installedIdentities ?? []) {
            assertInstalledComponentIdentity(manifest, name, identity);
        }
        await assertMergeFilesUnchanged(this.context, plan.observedFiles);
        return manifest;
    }

    private resolveDependencyInputs(
        plan: ComponentMutationPlan,
        manifest: BrutxManifest | null,
        mutations: ReadonlyMap<string, Awaited<ReturnType<ComponentMutationEngine['resolveItemMutation']>>>,
    ) {
        if (!plan.installMode) {
            return {
                items: plan.items,
                packages: plan.npmDependencies,
                packagesByComponent: plan.npmDependenciesByComponent,
                retainedComponents: undefined,
            };
        }

        const items: RegistryItem[] = [];
        const packages = new Set<string>();
        const retainedComponents = new Set<string>();
        for (const item of plan.items) {
            const previous = manifest?.components[item.name];
            const mutation = mutations.get(item.name);
            const willRegister = mutation?.shouldApply && (
                previous || mutation.ownership.acceptedPaths.size || mutation.ownership.retainedPaths.size || mutation.mergeConflicts
            );
            if (!willRegister && !previous) continue;
            let eligible = item;
            if (!willRegister && previous) {
                retainedComponents.add(item.name);
                eligible = { ...item, dependencies: previous.dependencies };
            }
            items.push(eligible);
            for (const dependency of eligible.dependencies) packages.add(dependency);
        }
        return { items, packages: [...packages].sort(), packagesByComponent: undefined, retainedComponents };
    }

    /**
     * 阶段二：原子事务执行与外部副作用调度
     */
    async execute(
        plan: ComponentMutationPlan,
        options: ComponentExecuteOptions = {}
    ): Promise<ComponentMutationResult> {
        let createdFiles = 0;
        let mergedFiles = 0;
        let deletedFiles = 0;
        let skippedFiles = 0;

        for (const f of plan.files) {
            if (f.action === 'create') createdFiles++;
            else if (f.action === 'merge' || f.action === 'overwrite') mergedFiles++;
            else if (f.action === 'delete') deletedFiles++;
            else if (f.action === 'skip') skippedFiles++;
        }

        const writtenFiles = plan.files.filter(file => file.action !== 'skip' && file.action !== 'delete');
        const writesByPath = new Map(writtenFiles.map(file => [file.filePath, file]));
        const conflicts = plan.items.flatMap(item => {
            const conflictFiles = plan.files.filter(file => file.componentName === item.name && file.hasConflicts)
                .map(file => file.filePath);
            return conflictFiles.length > 0 ? [{ component: item.name, conflictFiles }] : [];
        });
        const resolveMutations = async (manifest: BrutxManifest | null, projected: ReadonlyMap<string, ProjectedRegistryFiles>) => {
            const requiredNames = requiredComponentNames(plan.items, plan.installMode ? undefined : manifest);
            const mutations = new Map<string, Awaited<ReturnType<ComponentMutationEngine['resolveItemMutation']>>>();
            for (const item of plan.items) {
                if (plan.registrySelectionOnly?.has(item.name)) continue;
                const mutation = await this.resolveItemMutation(plan, item, manifest, writesByPath, projected.get(item.name));
                mutations.set(item.name, mutation);
            }
            const installedFileContents = new Map<string, string>();
            const pathsToPreserve = new Set<string>();
            const acceptsLocalContent = plan.installMode !== 'copy' && plan.installMode !== 'overwrite';
            for (const [name, { shouldApply, projectedFiles, ownership, itemFiles }] of mutations) {
                if (!shouldApply) continue;
                const previous = manifest?.components[name];
                const recordedContents = new Map(itemFiles.map(file => [file.filePath, file.recordedInstalledContent]));
                for (const { absolutePath, relativePath, content } of projectedFiles) {
                    if (!ownership.acceptedPaths.has(relativePath)) continue;
                    const write = writesByPath.get(absolutePath);
                    const observed = plan.observedFiles?.get(absolutePath);
                    const recorded = recordedContents.get(absolutePath);
                    if (write && !write.pendingConflict) {
                        installedFileContents.set(relativePath, write.mergedContent ?? write.sourceContent);
                    } else if (!write && observed !== undefined
                        && (acceptsLocalContent || normalizeEol(observed) === normalizeEol(content))) {
                        installedFileContents.set(relativePath, observed);
                    } else if (!write && recorded !== undefined) {
                        installedFileContents.set(relativePath, recorded);
                    }
                }
                if (!previous) continue;
                for (const file of ownership.acceptedPaths) {
                    if (ownership.ownedPaths.has(file) && previous.installedFiles?.[file] !== 'snapshot') pathsToPreserve.add(file);
                }
            }
            // 规划阶段已取回的旧基线可用于保留实际安装内容。
            const unavailableInstalledPaths = new Set<string>();
            if (pathsToPreserve.size) {
                const recovery = new InstalledFileRecovery({
                    projectContext: this.context, cwd: this.context.cwd, fs: this.context.fs,
                    manifest: manifest, offline: true,
                });
                for (const file of pathsToPreserve) {
                    if (installedFileContents.has(file)) continue;
                    const { content } = await recovery.readRecordedContents(file, plan.baselineRecoveries);
                    if (content === undefined) unavailableInstalledPaths.add(file);
                    else installedFileContents.set(file, content);
                }
            }

            for (const [name, mutation] of mutations) {
                const { acceptedPaths, ownedPaths, retainedPaths, pendingFiles, acceptedDeletions } = mutation.ownership;
                for (const file of acceptedPaths) {
                    if (!ownedPaths.has(file) || manifest?.components[name]?.installedFiles?.[file] === 'snapshot'
                        || !unavailableInstalledPaths.has(file)) continue;
                    acceptedPaths.delete(file);
                    retainedPaths.add(file);
                    if (!acceptedDeletions.has(file)) pendingFiles.add(file);
                }
                if (requiredNames.has(name)) this.assertRequiredFiles(mutation.selection.item, mutation);
            }
            return { mutations, installedFileContents };
        };
        const succeeded: string[] = [];
        const skipped: string[] = [];
        const partial: NonNullable<ComponentMutationResult['partial']> = [];
        const recordOutcome = (component: string, shouldApply: boolean, pendingFiles: string[]) => {
            if (!shouldApply) skipped.push(component);
            else if (pendingFiles.length > 0) partial.push({ component, pendingFiles });
            else succeeded.push(component);
        };
        if (options.dryRun) {
            const filesWritten = writtenFiles.map(file => file.filePath);
            const filesDeleted = plan.files
                .filter(f => f.action === 'delete')
                .map(f => f.filePath);
            const { projected } = await this.readMutationProjection(plan);
            const manifest = await this.readMutationManifest(plan);
            const { mutations } = await resolveMutations(manifest, projected);
            for (const item of plan.items) {
                if (plan.registrySelectionOnly?.has(item.name)) {
                    recordOutcome(item.name, true, []);
                    continue;
                }
                const { shouldApply, ownership, mergeConflicts } = mutations.get(item.name)!;
                recordOutcome(item.name, shouldApply || Boolean(mergeConflicts) || plan.npmRetryNames?.has(item.name) === true, [...ownership.pendingFiles]);
            }

            const { items, packages, packagesByComponent, retainedComponents } = this.resolveDependencyInputs(plan, manifest, mutations);
            const dependencyPlan = packages.length && !options.skipDependencies
                ? await planDependencyInstallation(
                    this.context, items, manifest, new Set(packages), packagesByComponent,
                    options.dependencyInstallation, options.targetPackageName, retainedComponents,
                )
                : undefined;
            const dependencyCommands = dependencyPlan && plannedDependencyCommands(dependencyPlan);
            const dependencyError = dependencyPlan && dependencyPlanningError(dependencyPlan);
            return {
                succeeded,
                skipped,
                ...(partial.length ? { partial } : {}),
                filesWritten,
                filesDeleted,
                conflicts,
                dependencies: {
                    status: 'skipped',
                    packages: dependencyPlan?.packages ?? packages,
                    ...(dependencyCommands?.length ? { plannedCommands: dependencyCommands } : {}),
                    ...(dependencyError ? { error: dependencyError } : {}),
                },
                manifestUpdated: false,
                stats: {
                    createdFiles,
                    mergedFiles,
                    deletedFiles,
                    skippedFiles,
                },
            };
        }

        let transaction = this.context.createTransaction();
        const filesWritten: string[] = [];
        const filesDeleted: string[] = [];
        const manifestEntries: InstalledManifestEntryInput[] = [];
        const registrySelections: RegistrySelectionUpdate[] = [];
        let manifestUpdated = false;
        let dependenciesResult: DependencyInstallResult;
        let cancellation: OperationCancelled | undefined;
        let componentFilesCommitted = false;
        let pendingDependencyCommit = false;
        let installationError: string | undefined;
        const operationSignal = observeOperationCancellation();
        try {
            operationSignal?.throwIfAborted();
            await transaction.lockProjectWrites(operationSignal);
            operationSignal?.throwIfAborted();
            const { context, projected } = await this.readMutationProjection(plan);
            const previousManifest = await this.readMutationManifest(plan);
            const { mutations, installedFileContents } = await resolveMutations(previousManifest, projected);
            const { items, packages, packagesByComponent, retainedComponents } = this.resolveDependencyInputs(plan, previousManifest, mutations);
            const planDependencies = () => planDependencyInstallation(
                this.context, items, previousManifest, new Set(options.skipDependencies ? [] : packages), packagesByComponent,
                options.dependencyInstallation, options.targetPackageName, retainedComponents,
            );
            const dependencyPlan = await planDependencies();
            dependenciesResult = { status: 'skipped', packages: options.skipDependencies ? packages : dependencyPlan.packages };
            operationSignal?.throwIfAborted();
            const npmInstallStates = pendingDependencyStates(dependencyPlan);
            const updatedNames = new Set(plan.items.filter(item => !plan.registrySelectionOnly?.has(item.name)).map(item => item.name));
            const retainedPaths = collectInstalledFilePaths(this.context, previousManifest, updatedNames);
            if (deletedFiles > 0) {
                const candidates: string[] = [];
                const plannedSources = new Map<string, PlannedComponentSource>();
                for (const file of plan.files) {
                    if (file.action === 'delete') {
                        if (!retainedPaths.has(file.filePath)) candidates.push(file.filePath);
                    } else if (file.action !== 'skip') {
                        plannedSources.set(file.filePath, {
                            componentName: file.componentName,
                            content: file.mergedContent ?? file.sourceContent,
                        });
                    }
                }
                const referenced = await findFilesReferencedByInstalledComponents(
                    context, previousManifest, candidates, new Set(), plannedSources,
                );
                for (const file of referenced) retainedPaths.add(file);
            }
            if (plan.ensureUtils) {
                await ensureUtilsFile(context, undefined, undefined, transaction);
            }

            for (let i = 0; i < plan.items.length; i++) {
                const item = plan.items[i];
                options.callbacks?.onProgress?.({
                    component: item.name,
                    current: i + 1,
                    total: plan.items.length,
                });

                const previousEntry = previousManifest?.components[item.name];
                const installedAt = plan.registrySelectionOnly?.get(item.name);
                if (installedAt !== undefined) {
                    registrySelections.push({ ...registrySelectionFor(plan, item), installedAt });
                    recordOutcome(item.name, true, []);
                    continue;
                }

                const { itemFiles, projectedFiles, selection, ownership, mergeConflicts, shouldApply } = mutations.get(item.name)!;
                const { acceptedPaths, retainedPaths: retainedPathsForItem, pendingFiles, acceptedDeletions } = ownership;
                const pending = [...pendingFiles];
                recordOutcome(item.name, shouldApply || Boolean(mergeConflicts) || plan.npmRetryNames?.has(item.name) === true, pending);
                if (!shouldApply) continue;

                for (const file of itemFiles) {
                    if (file.action === 'skip') {
                        continue;
                    }

                    if (file.action === 'delete') {
                        if (retainedPaths.has(file.filePath)) {
                            deletedFiles--;
                            skippedFiles++;
                            continue;
                        }
                        await this.context.assertSafePath(file.filePath);
                        await transaction.remove(file.filePath);
                        filesDeleted.push(file.filePath);

                        options.callbacks?.onFileWritten?.({
                            component: item.name,
                            filePath: file.filePath,
                            action: file.action,
                        });
                        continue;
                    }

                    const contentToWrite = file.mergedContent ?? file.sourceContent;
                    await transaction.writeFile(file.filePath, contentToWrite);

                    filesWritten.push(file.filePath);

                    options.callbacks?.onFileWritten?.({
                        component: item.name,
                        filePath: file.filePath,
                        action: file.action,
                    });
                }

                const installedPaths = projectedFiles.filter(({ relativePath }) =>
                    acceptedPaths.has(relativePath) || retainedPathsForItem.has(relativePath)).map(file => file.absolutePath);
                const projectedPaths = new Set(projectedFiles.map(file => file.relativePath));
                const componentBaselines: Record<string, string> = Object.create(null);
                const baselineSources: Record<string, BaselineRegistrySelection> = Object.create(null);
                const baselineProjections: NonNullable<InstalledComponentManifest['baselineProjections']> = Object.create(null);
                const currentBaselinePaths = new Set<string>();
                for (const { relativePath, registryPath, content, imports } of projectedFiles) {
                    if (!acceptedPaths.has(relativePath)) continue;
                    const baselineRelPath = getBaselineRelativePath(item.name, relativePath);
                    await transaction.writeFile(path.resolve(this.context.cwd, baselineRelPath), content);
                    componentBaselines[relativePath] = baselineRelPath;
                    baselineProjections[relativePath] = { registryPath, ...(Object.keys(imports).length ? { imports } : {}) };
                    currentBaselinePaths.add(baselineRelPath);
                }
                const recoveries = plan.baselineRecoveries?.find(recovery => recovery.componentName === item.name);
                for (const relativePath of retainedPathsForItem) {
                    if (!previousEntry) continue;
                    const recovered = recoveries?.files.find(file => file.relativePath === relativePath);
                    const canonicalPath = getBaselineRelativePath(item.name, relativePath);
                    if (acceptedPaths.has(relativePath)) continue;
                    const recordedPath = recovered ? canonicalPath : previousEntry.baselines?.[relativePath];
                    if (recovered) await transaction.writeFile(resolveInstalledFile(this.context, canonicalPath), recovered.content);
                    if (recordedPath) {
                        componentBaselines[relativePath] = recordedPath;
                        currentBaselinePaths.add(recordedPath);
                    }
                    currentBaselinePaths.add(canonicalPath);
                    const previousProjection = previousEntry.baselineProjections?.[relativePath];
                    if (previousProjection) baselineProjections[relativePath] = previousProjection;
                    const { registrySource, registryBaseSource, version, integrity } = previousEntry.baselineSources?.[relativePath] ?? previousEntry;
                    if (registrySource !== selection.registrySource || registryBaseSource !== selection.registryBaseSource
                        || version !== selection.version || integrity !== item.integrity) {
                        baselineSources[relativePath] = { registrySource, registryBaseSource, version, integrity };
                    }
                    if (!projectedPaths.has(relativePath)) installedPaths.push(resolveInstalledFile(this.context, relativePath));
                }

                const previousBaselinePaths = new Set<string>();
                for (const file of previousEntry?.files ?? []) {
                    const relativePath = this.context.toRelativePosixPath(resolveInstalledFile(this.context, file));
                    const recordedPath = previousEntry?.baselines?.[relativePath];
                    if (recordedPath) previousBaselinePaths.add(recordedPath);
                }
                for (const baselinePath of previousBaselinePaths) {
                    if (!currentBaselinePaths.has(baselinePath)) {
                        await transaction.remove(resolveInstalledFile(this.context, baselinePath));
                    }
                }

                if (installedPaths.length > 0 || mergeConflicts || previousEntry) {
                    const manifestEntry: InstalledManifestEntryInput = {
                        ...selection,
                        files: installedPaths,
                        baselines: componentBaselines,
                        refreshedBaselinePaths: acceptedPaths,
                        ...(pending.length ? { pendingFiles: pending } : {}),
                        ...(mergeConflicts ? { mergeConflicts } : {}),
                        ...(acceptedDeletions.size ? { acceptedDeletions: Object.fromEntries(acceptedDeletions) } : {}),
                        ...(Object.keys(baselineSources).length ? { baselineSources } : {}),
                        ...(Object.keys(baselineProjections).length ? { baselineProjections } : {}),
                    };
                    manifestEntries.push(manifestEntry);
                }
            }

            const registeredNames = new Set(manifestEntries.map(entry => entry.item.name));
            const isRegistered = (name: string) => registeredNames.has(name) || previousManifest?.components[name] !== undefined;
            for (const name of npmInstallStates.keys()) {
                if (!isRegistered(name)) npmInstallStates.delete(name);
            }
            const npmDependencyRegistrations = new Map([...dependencyPlan.registrations].filter(([name]) => isRegistered(name)));
            const previousNpmStates = new Map(Object.entries(previousManifest?.components ?? {}));
            for (const name of registeredNames) previousNpmStates.delete(name);
            const changedNpmStates = changedDependencyStates(npmInstallStates, previousNpmStates);
            if (plan.updateSnippets && registeredNames.size > 0) {
                await mergeSnippetsFile(this.context.cwd, [...registeredNames], this.context.fs, transaction);
            }

            const baselineRecoveries = plan.installMode === 'copy' ? undefined
                : plan.baselineRecoveries?.filter(recovery => !registeredNames.has(recovery.componentName));
            if (manifestEntries.length > 0 || registrySelections.length > 0 || baselineRecoveries?.length
                || changedNpmStates.size || npmDependencyRegistrations.size) {
                if (manifestEntries.length > 0) {
                    await ensureGitattributes(this.context.cwd, this.context.fs, transaction);
                }

                await updateInstalledComponents(this.context.cwd, manifestEntries, {
                    transaction,
                    installedFileContents,
                    registrySelections,
                    baselineRecoveries,
                    npmInstallStates: changedNpmStates,
                    npmDependencyRegistrations,
                }, this.context.fs);
                manifestUpdated = true;
            }

            if (dependencyPlan.batches.size > 0) {
                // 先持久化组件与待安装记录，再运行可能修改项目依赖的外部命令。
                const pendingManifest = await readManifest(this.context.cwd, this.context.fs);
                pendingDependencyCommit = true;
                await transaction.commit();
                componentFilesCommitted = true;
                pendingDependencyCommit = false;

                transaction = this.context.createTransaction();
                operationSignal?.throwIfAborted();
                await transaction.lockProjectWrites(operationSignal);
                operationSignal?.throwIfAborted();
                // 两次事务之间可能有其他命令更新组件的依赖状态。
                const currentManifest = await readManifest(this.context.cwd, this.context.fs);
                for (const item of plan.items) {
                    const expected = getInstalledComponentIdentity(pendingManifest?.components[item.name]);
                    assertInstalledComponentIdentity(currentManifest, item.name, expected);
                }
                const currentDependencyPlan = await planDependencies();
                operationSignal?.throwIfAborted();
                if (!isDeepStrictEqual(currentDependencyPlan.batches, dependencyPlan.batches)
                    || !isDeepStrictEqual(currentDependencyPlan.unavailable, dependencyPlan.unavailable)
                    || !isDeepStrictEqual(currentDependencyPlan.registrations, dependencyPlan.registrations)
                    || !isDeepStrictEqual(pendingDependencyStates(currentDependencyPlan), pendingDependencyStates(dependencyPlan))) {
                    throw new Error('Workspace dependency targets changed before installation.');
                }
            }

            if (dependencyPlan.packages.length > 0) {
                let outcome: Awaited<ReturnType<typeof installPlannedDependencies>>;
                try {
                    options.callbacks?.onDependencyStart?.(dependencyPlan.packages);
                    operationSignal?.throwIfAborted();
                    outcome = await installPlannedDependencies(dependencyPlan);
                } catch (error) {
                    outcome = error instanceof OperationCancelled
                        ? { completed: false, cancellation: error }
                        : { completed: false, error: formatTransactionCause(error) };
                }
                cancellation = outcome.cancellation;
                installationError = outcome.error;
                dependenciesResult = {
                    status: outcome.error === undefined ? 'installed' : 'failed',
                    packages: outcome.pendingPackages ?? dependencyPlan.packages,
                    ...(outcome.error !== undefined ? { error: outcome.error } : {}),
                    ...(outcome.manualCommand ? { manualCommand: outcome.manualCommand } : {}),
                };
                if (outcome.completed && npmInstallStates.size) {
                    const completedStates = changedDependencyStates(pendingDependencyStates(dependencyPlan), npmInstallStates);
                    for (const name of completedStates.keys()) {
                        if (!npmInstallStates.has(name)) completedStates.delete(name);
                    }
                    if (completedStates.size) {
                        await updateInstalledComponents(this.context.cwd, [], { transaction, npmInstallStates: completedStates }, this.context.fs);
                        manifestUpdated = true;
                    }
                }
            }
            await transaction.commit();
        } catch (error: unknown) {
            const failure = await settleFailedTransaction(transaction);
            const interruption = error instanceof OperationCancelled
                ? error
                : cancellation ?? getOperationCancellationReason(operationSignal);
            const filesCommitted = componentFilesCommitted || failure.committed;
            if (error instanceof OperationCancelled && !filesCommitted && !failure.transaction) throw error;

            const reportFailure = (message: string) => {
                const details = Object.assign(new FileTransactionError(message, error, failure), {
                    componentFilesCommitted: filesCommitted,
                });
                return interruption ? new OperationCancelled(interruption.signal, details) : details;
            };
            const errorMessage = formatTransactionCause(error);
            const originalError = error instanceof OperationCancelled ? '' : ` Original error: ${errorMessage}`;
            const installFailure = installationError ? ` Package manager error: ${installationError}` : '';
            if (failure.committed) {
                const retry = pendingDependencyCommit || installationError !== undefined || interruption
                    ? ' After cleanup, run add or update again to retry any recorded pending dependencies.'
                    : '';
                throw reportFailure(
                    `Component files were committed, but transaction cleanup failed: ${errorMessage}.${retry}${installFailure}`,
                );
            }

            const { rollbackFailures, rollbackError } = failure;
            const rollbackDetails = rollbackFailures.length > 0
                ? `rollback was incomplete; inspect paths with rollback failures: ${rollbackFailures.join(', ')}`
                : failure.transaction
                    ? `rollback did not complete: ${formatTransactionCause(rollbackError)}`
                    : 'rollback completed';
            if (componentFilesCommitted) {
                const recovery = failure.transaction
                    ? `Dependency status ${rollbackDetails}. After recovery, run add or update again to retry any recorded pending dependencies.`
                    : 'Run add or update again to retry any recorded pending dependencies.';
                const status = interruption
                    ? 'Component files were committed.'
                    : 'Component files were applied, but npm dependency installation could not be finalized.';
                throw reportFailure(`${status} ${recovery}${originalError}${installFailure}`);
            }
            throw reportFailure(`Component mutation failed; ${rollbackDetails}.${originalError}`);
        }

        const interruption = cancellation ?? getOperationCancellationReason(operationSignal);
        if (interruption) {
            const retry = cancellation || installationError !== undefined
                ? ' Run add or update again to retry any recorded pending dependencies.'
                : '';
            const details = Object.assign(new FileTransactionError(
                `Component files were committed.${retry}`,
                interruption,
                { committed: true },
            ), { componentFilesCommitted: true });
            throw new OperationCancelled(interruption.signal, details);
        }
        return {
            succeeded,
            skipped,
            ...(partial.length ? { partial } : {}),
            filesWritten,
            filesDeleted,
            conflicts,
            dependencies: dependenciesResult,
            manifestUpdated,
            stats: {
                createdFiles,
                mergedFiles,
                deletedFiles,
                skippedFiles,
            },
        };
    }
}
