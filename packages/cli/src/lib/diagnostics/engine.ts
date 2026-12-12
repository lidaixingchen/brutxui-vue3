import path from 'path';
import { isDeepStrictEqual } from 'node:util';
import { createTwoFilesPatch } from 'diff';
import type {
    CheckResult,
    CheckStatus,
    DiagnoseOptions,
    DiagnosticCategory,
    DiagnosticContext,
    DiagnosticReport,
    DiagnosticRule,
    DiagnosticSummary,
    FileDiffPreview,
    RepairAction,
    RepairItemReport,
    RepairOptions,
    RepairPlan,
    RepairPreviewReport,
    RepairReport,
} from './types.js';
import { BUILTIN_RULES } from './rules/index.js';
import { ProjectContext } from '../project-context.js';
import { readManifest } from '../manifest.js';
import { getInstalledFileOwnerState } from './installed-file-recovery.js';
import { CONFIG_FILE_NAME, findConfigSnapshot, missingConfigError, resolveConfig, writeProjectConfig } from '../config.js';
import { CliError } from '../error.js';
import { assertSafePath } from '../security.js';
import { CustomRuleLoader } from './custom-rule-loader.js';
import { withRegistryOperationCache } from '../storage/cache-storage.js';

const JSON_INDENT_SPACES = 2;

function configPatchConflicts(before: unknown, current: unknown, proposed: unknown, field = ''): string[] {
    if (isDeepStrictEqual(before, current) || isDeepStrictEqual(current, proposed)) return [];
    if (isPlainObject(before) && isPlainObject(current) && isPlainObject(proposed)) {
        return Object.keys(proposed).flatMap(key =>
            configPatchConflicts(before[key], current[key], proposed[key], field ? `${field}.${key}` : key));
    }
    return [field || CONFIG_FILE_NAME];
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function normalizePathKey(filePath: string, cwd: string): string {
    const resolved = path.resolve(cwd, filePath);
    return process.platform === 'win32' || process.platform === 'darwin'
        ? resolved.toLowerCase()
        : resolved;
}

function normalizeNewlines(content: string): string {
    return content.replace(/\r\n/g, '\n');
}

interface PlannedRepairState {
    readonly initialReport: DiagnosticReport;
    readonly fixableChecks: CheckResult[];
    readonly ctx: DiagnosticContext;
    readonly plannedItems: Array<{ check: CheckResult; plan: RepairPlan }>;
    readonly plans: RepairPlan[];
    readonly skipped: Array<{ ruleId: string; checkName: string; fixId: string; reason: string }>;
    readonly failed: Array<{ ruleId: string; checkName: string; fixId: string; reason: string }>;
}

export function createDiagnosticReport(checks: CheckResult[]): DiagnosticReport {
    let passed = 0;
    let warnings = 0;
    let errors = 0;
    let fixable = 0;

    for (const check of checks) {
        if (check.status === 'pass') passed++;
        else if (check.status === 'warn') warnings++;
        else if (check.status === 'error') errors++;

        if (check.status !== 'pass' && check.fixId) {
            fixable++;
        }
    }

    const summary: DiagnosticSummary = {
        total: checks.length,
        passed,
        warnings,
        errors,
        fixable,
    };

    return {
        checks,
        summary,
        hasErrors: errors > 0,
        hasWarnings: warnings > 0,
        fixableCount: fixable,
        getByCategory(category: DiagnosticCategory): CheckResult[] {
            return checks.filter(c => c.category === category);
        },
        getByStatus(status: CheckStatus): CheckResult[] {
            return checks.filter(c => c.status === status);
        },
        getByRuleId(ruleId: string): CheckResult[] {
            return checks.filter(c => c.ruleId === ruleId);
        },
    };
}

function deepMerge(target: unknown, source: unknown): unknown {
    if (!target || typeof target !== 'object' || Array.isArray(target)) {
        return source;
    }
    if (!source || typeof source !== 'object' || Array.isArray(source)) {
        return source;
    }
    const output: Record<string, unknown> = { ...(target as Record<string, unknown>) };
    const sourceObj = source as Record<string, unknown>;
    for (const key of Object.keys(sourceObj)) {
        const sourceVal = sourceObj[key];
        const targetVal = output[key];
        if (
            sourceVal &&
            typeof sourceVal === 'object' &&
            !Array.isArray(sourceVal) &&
            targetVal &&
            typeof targetVal === 'object' &&
            !Array.isArray(targetVal)
        ) {
            output[key] = deepMerge(targetVal, sourceVal);
        } else if (sourceVal !== undefined) {
            output[key] = sourceVal;
        }
    }
    return output;
}

export class DiagnosticEngine {
    private readonly rules: DiagnosticRule[];
    private readonly ruleMap: Map<string, DiagnosticRule>;
    private readonly loadedPluginPaths = new Set<string>();

    constructor(customRules?: DiagnosticRule[]) {
        this.rules = customRules ? [...customRules] : [...BUILTIN_RULES];
        this.ruleMap = new Map(this.rules.map(r => [r.id, r]));
    }

    getRegisteredRules(): readonly DiagnosticRule[] {
        return this.rules;
    }

    async loadPlugins(plugins: string[], cwd: string): Promise<void> {
        const loader = new CustomRuleLoader(cwd);
        for (const pluginPath of plugins) {
            const resolvedPath = loader.resolvePluginPath(pluginPath);
            if (this.loadedPluginPaths.has(resolvedPath)) {
                continue;
            }
            this.loadedPluginPaths.add(resolvedPath);
            const loadedRules = await loader.loadPlugin(pluginPath);
            for (const rule of loadedRules) {
                if (!this.ruleMap.has(rule.id)) {
                    this.rules.push(rule);
                    this.ruleMap.set(rule.id, rule);
                }
            }
        }
    }

    private async createContext(options: DiagnoseOptions): Promise<DiagnosticContext> {
        const cwd = path.resolve(options.cwd ?? options.context?.cwd ?? process.cwd());
        const fs = options.context?.fs ?? options.fs;
        let configError: CliError | undefined;
        const snapshot = await findConfigSnapshot(cwd, fs).catch(error => {
            if (!(error instanceof CliError) || error.code !== 'CONFIG_INVALID') throw error;
            configError = error;
            return null;
        });
        const projectContext = options.context ?? await ProjectContext.loadUninitialized(cwd, {
            fs,
            configOverride: snapshot?.config ?? null,
        });

        return {
            cwd,
            projectContext,
            fs: projectContext.fs,
            config: configError ? null : options.context?.config ?? snapshot?.config ?? null,
            rawConfig: snapshot?.raw ?? null,
            configError,
            manifest: await readManifest(cwd, projectContext.fs),
            offline: options.offline ?? false,
        };
    }

    async diagnose(options: DiagnoseOptions = {}): Promise<DiagnosticReport> {
        return await this.checkRules(await this.createContext(options), options);
    }

    private async checkRules(ctx: DiagnosticContext, options: DiagnoseOptions): Promise<DiagnosticReport> {
        if (ctx.config?.plugins && ctx.config.plugins.length > 0) {
            await this.loadPlugins(ctx.config.plugins, ctx.cwd);
        }

        const checks: CheckResult[] = [];
        const rulesOverrides = ctx.config?.rules ?? {};

        for (const rule of this.rules) {
            if (options.categories && !options.categories.includes(rule.category)) {
                continue;
            }
            if (options.ruleIds && !options.ruleIds.includes(rule.id)) {
                continue;
            }
            if (rule.requiresConfig && !ctx.config) {
                continue;
            }
            if (rulesOverrides[rule.id] === 'off') {
                continue;
            }

            try {
                const ruleResults = await rule.check(ctx);
                const resultsArray = Array.isArray(ruleResults) ? ruleResults : [ruleResults];

                for (const result of resultsArray) {
                    const override = rulesOverrides[result.ruleId];
                    if (override === 'off') {
                        continue;
                    }

                    const normalizedResult: CheckResult = {
                        ...result,
                        category: result.category ?? rule.category,
                        helpUrl: result.helpUrl ?? rule.helpUrl,
                        status: (override && result.status !== 'pass') ? override : result.status,
                    };

                    checks.push(normalizedResult);
                }
            } catch (ruleError) {
                const message = ruleError instanceof Error ? ruleError.message : String(ruleError);
                checks.push({
                    ruleId: rule.id,
                    category: rule.category,
                    name: rule.name,
                    status: 'error',
                    message,
                    helpUrl: rule.helpUrl,
                });
            }
        }

        return createDiagnosticReport(checks);
    }

    private async collectRepairPlans(options: RepairOptions): Promise<PlannedRepairState> {
        const ctx = await this.createContext(options);
        const initialReport = await this.checkRules(ctx, options);

        let fixableChecks = initialReport.checks.filter(c => c.status !== 'pass' && c.fixId);
        if (options.fixOnly) {
            fixableChecks = fixableChecks.filter(c => c.fixId === options.fixOnly);
        }

        const plannedItems: Array<{ check: CheckResult; plan: RepairPlan }> = [];
        const plans: RepairPlan[] = [];
        const skipped: Array<{ ruleId: string; checkName: string; fixId: string; reason: string }> = [];
        const failed: Array<{ ruleId: string; checkName: string; fixId: string; reason: string }> = [];

        for (const check of fixableChecks) {
            const rule = this.ruleMap.get(check.ruleId);
            const fixId = check.fixId ?? 'auto-fix';
            if (!rule || !rule.planFix) {
                skipped.push({
                    ruleId: check.ruleId,
                    checkName: check.name,
                    fixId,
                    reason: 'No planFix handler registered for rule',
                });
                continue;
            }

            try {
                const fixResult = await rule.planFix(ctx, check);
                if (fixResult.status === 'planned') {
                    for (const reason of fixResult.failures ?? []) {
                        failed.push({ ruleId: check.ruleId, checkName: check.name, fixId, reason });
                    }
                    let plan = fixResult.plan;
                    if (!ctx.fs.createFileIfMissing) {
                        const actions = plan.actions.filter(action => action.type !== 'write-file' || !action.createOnly);
                        if (actions.length !== plan.actions.length) {
                            skipped.push({
                                ruleId: check.ruleId,
                                checkName: check.name,
                                fixId,
                                reason: 'This file system adapter does not support exclusive file creation.',
                            });
                            if (!actions.length) continue;
                            plan = { ...plan, actions };
                        }
                    }
                    plannedItems.push({ check, plan });
                    plans.push(plan);
                } else if (fixResult.status === 'skipped') {
                    skipped.push({
                        ruleId: check.ruleId,
                        checkName: check.name,
                        fixId,
                        reason: fixResult.reason,
                    });
                } else {
                    failed.push({
                        ruleId: check.ruleId,
                        checkName: check.name,
                        fixId,
                        reason: fixResult.reason,
                    });
                }
            } catch (error) {
                failed.push({
                    ruleId: check.ruleId,
                    checkName: check.name,
                    fixId,
                    reason: error instanceof Error ? error.message : String(error),
                });
            }
        }

        return {
            initialReport,
            fixableChecks,
            ctx,
            plannedItems,
            plans,
            skipped,
            failed,
        };
    }

    private async buildPreview(state: PlannedRepairState): Promise<RepairPreviewReport> {
        const { ctx: { cwd, projectContext, rawConfig, configError }, plans, skipped, failed } = state;

        // 碰撞校验门禁（Pre-flight collision & path traversal gate）
        const writeActionMap = new Map<string, Extract<RepairAction, { type: 'write-file' }>>();
        const removeActionMap = new Map<string, { targetPath: string }>();

        for (const plan of plans) {
            for (const action of plan.actions) {
                if (action.type === 'write-file') {
                    const normalized = normalizePathKey(action.filePath, cwd);
                    const absPath = path.resolve(cwd, action.filePath);
                    await assertSafePath(absPath, cwd, projectContext.fs);

                    // 互斥检测：同一路径不能既写又删
                    if (removeActionMap.has(normalized)) {
                        throw new CliError(
                            `Conflicting actions detected: path "${absPath}" is targeted by both write-file and remove-path.`,
                            { code: 'ACTION_CONFLICT' }
                        );
                    }

                    const existing = writeActionMap.get(normalized);
                    if (existing) {
                        if (existing.content !== action.content || Boolean(existing.createOnly) !== Boolean(action.createOnly)
                            || !isDeepStrictEqual(existing.installedRepair, action.installedRepair)) {
                            throw new CliError(`Conflicting write actions detected for path "${absPath}".`, {
                                code: 'ACTION_CONFLICT',
                            });
                        }
                    } else {
                        writeActionMap.set(normalized, action);
                    }
                } else if (action.type === 'remove-path') {
                    const normalized = normalizePathKey(action.targetPath, cwd);
                    const absPath = path.resolve(cwd, action.targetPath);
                    await assertSafePath(absPath, cwd, projectContext.fs);

                    // 互斥检测：同一路径不能既写又删
                    if (writeActionMap.has(normalized)) {
                        throw new CliError(
                            `Conflicting actions detected: path "${absPath}" is targeted by both write-file and remove-path.`,
                            { code: 'ACTION_CONFLICT' }
                        );
                    }
                    removeActionMap.set(normalized, { targetPath: absPath });
                }
            }
        }

        // 差异全景生成（Unified Diff Generation）
        const fileDiffs: FileDiffPreview[] = [];
        const originalConfig = rawConfig ?? null;
        let patchedConfig: Record<string, unknown> | undefined;

        const configActions = plans.flatMap(p =>
            p.actions.filter((a): a is Extract<RepairAction, { type: 'patch-config' }> => a.type === 'patch-config')
        );

        if (configActions.length > 0) {
            if (configError) throw configError;
            patchedConfig = originalConfig ?? {};

            for (const action of configActions) {
                patchedConfig = deepMerge(patchedConfig, action.patch) as Record<string, unknown>;
            }

            resolveConfig(patchedConfig);
            const configPath = path.join(cwd, CONFIG_FILE_NAME);
            const relConfigPath = path.relative(cwd, configPath).replace(/\\/g, '/');
            const oldConfigText = originalConfig
                ? normalizeNewlines(JSON.stringify(originalConfig, null, JSON_INDENT_SPACES) + '\n')
                : null;
            const newConfigText = normalizeNewlines(
                JSON.stringify(patchedConfig, null, JSON_INDENT_SPACES) + '\n'
            );
            const diff = createTwoFilesPatch(
                relConfigPath,
                relConfigPath,
                oldConfigText ?? '',
                newConfigText,
                oldConfigText === null ? '(nonexistent)' : '',
                ''
            );

            fileDiffs.push({
                filePath: relConfigPath,
                changeType: oldConfigText === null ? 'create' : 'modify',
                oldContent: oldConfigText,
                newContent: newConfigText,
                unifiedDiff: diff,
            });
        }

        const handledFiles = new Set<string>();
        for (const plan of plans) {
            for (const action of plan.actions) {
                if (action.type === 'write-file') {
                    const absPath = path.resolve(cwd, action.filePath);
                    const normKey = normalizePathKey(action.filePath, cwd);
                    if (handledFiles.has(normKey)) continue;
                    handledFiles.add(normKey);

                    const relPath = path.relative(cwd, absPath).replace(/\\/g, '/');
                    const exists = await projectContext.fs.pathExists(absPath);
                    if (exists && action.createOnly) continue;
                    const rawOldContent = action.installedRepair
                        ? action.installedRepair.previousContent ?? null
                        : exists ? await projectContext.fs.readFile(absPath, 'utf-8') : null;
                    const oldContent = rawOldContent !== null && !action.installedRepair ? normalizeNewlines(rawOldContent) : rawOldContent;
                    const newContent = action.installedRepair ? action.content : normalizeNewlines(action.content);
                    const diff = createTwoFilesPatch(
                        relPath,
                        relPath,
                        oldContent ?? '',
                        newContent,
                        oldContent === null ? '(nonexistent)' : '',
                        ''
                    );

                    fileDiffs.push({
                        filePath: relPath,
                        changeType: oldContent === null ? 'create' : 'modify',
                        oldContent,
                        newContent,
                        unifiedDiff: diff,
                    });
                } else if (action.type === 'remove-path') {
                    const absPath = path.resolve(cwd, action.targetPath);
                    const normKey = normalizePathKey(action.targetPath, cwd);
                    if (handledFiles.has(normKey)) continue;
                    handledFiles.add(normKey);

                    const relPath = path.relative(cwd, absPath).replace(/\\/g, '/');
                    const exists = await projectContext.fs.pathExists(absPath);
                    let oldContent: string | null = null;
                    if (exists) {
                        try {
                            const stat = await projectContext.fs.stat(absPath);
                            if (stat.isFile()) {
                                const raw = await projectContext.fs.readFile(absPath, 'utf-8');
                                oldContent = normalizeNewlines(raw);
                            }
                        } catch {
                            // ignore stat error
                        }
                    }
                    const diff = createTwoFilesPatch(
                        relPath,
                        relPath,
                        oldContent ?? '',
                        '',
                        '',
                        '(deleted)'
                    );

                    fileDiffs.push({
                        filePath: relPath,
                        changeType: 'delete',
                        oldContent,
                        newContent: null,
                        unifiedDiff: diff,
                    });
                }
            }
        }

        return {
            plans,
            skipped: skipped.map(s => ({ ruleId: s.ruleId, reason: s.reason })),
            failed: failed.map(f => ({ ruleId: f.ruleId, reason: f.reason })),
            fileDiffs,
            configChanges: patchedConfig ? {
                before: originalConfig,
                after: patchedConfig,
            } : undefined,
        };
    }

    async previewRepair(options: RepairOptions = {}): Promise<RepairPreviewReport> {
        const state = await withRegistryOperationCache(true, () => this.collectRepairPlans(options));
        return await this.buildPreview(state);
    }

    async repair(options: RepairOptions = {}): Promise<RepairReport> {
        const state = options.dryRun
            ? await withRegistryOperationCache(true, () => this.collectRepairPlans(options))
            : await this.collectRepairPlans(options);
        const { initialReport, fixableChecks, ctx: { cwd, fs, projectContext }, plannedItems, skipped, failed } = state;

        const appliedReports: RepairItemReport[] = [];
        const skippedReports: RepairItemReport[] = skipped.map(s => ({
            ruleId: s.ruleId,
            checkName: s.checkName,
            fixId: s.fixId,
            status: 'skipped',
            message: s.reason,
        }));
        const failedReports: RepairItemReport[] = failed.map(f => ({
            ruleId: f.ruleId,
            checkName: f.checkName,
            fixId: f.fixId,
            status: 'failed',
            message: f.reason,
        }));

        if (fixableChecks.length === 0) {
            return {
                applied: [],
                skipped: skippedReports,
                failed: failedReports,
                totalAttempted: 0,
                configUpdated: false,
                freshReport: initialReport,
            };
        }

        let preview = await this.buildPreview(state);

        if (options.dryRun) {
            for (const { check, plan } of plannedItems) {
                appliedReports.push({
                    ruleId: check.ruleId,
                    checkName: check.name,
                    fixId: check.fixId ?? 'auto-fix',
                    status: 'applied',
                    message: plan.description,
                });
            }
            return {
                applied: appliedReports,
                skipped: skippedReports,
                failed: failedReports,
                totalAttempted: fixableChecks.length,
                configUpdated: false,
                preview,
                freshReport: initialReport,
            };
        }

        const transaction = projectContext.createTransaction();
        let configUpdated = false;
        const skippedWrites = new Set<RepairAction>();

        try {
            await transaction.prepareProjectWrites();
            if (preview.configChanges) {
                const latest = await findConfigSnapshot(cwd, fs);
                if (!latest && preview.configChanges.before) throw missingConfigError(cwd);
                if (!isDeepStrictEqual(preview.configChanges.before, latest?.raw ?? null)) {
                    const rebuilt = await this.buildPreview({ ...state, ctx: { ...state.ctx, rawConfig: latest?.raw ?? null } });
                    const conflicts = configPatchConflicts(preview.configChanges.before, latest?.raw ?? null, rebuilt.configChanges?.after);
                    if (conflicts.length) {
                        throw new CliError(`Configuration changed during repair planning: ${conflicts.join(', ')}. Run doctor again.`, { code: 'ACTION_CONFLICT' });
                    }
                    preview = rebuilt;
                }
            }
            // Phase 1: remove-path (全局先删)
            for (const { plan } of plannedItems) {
                for (const action of plan.actions) {
                    if (action.type === 'remove-path') {
                        const targetPath = path.resolve(cwd, action.targetPath);
                        await transaction.remove(targetPath, { recursive: action.recursive ?? false });
                    }
                }
            }

            // Phase 2: ensure-dir (全局建目录)
            for (const { plan } of plannedItems) {
                for (const action of plan.actions) {
                    if (action.type === 'ensure-dir') {
                        const dirPath = path.resolve(cwd, action.dirPath);
                        await transaction.ensureDir(dirPath);
                    }
                }
            }

            // Phase 3: write-file (全局写文件)
            for (const { plan } of plannedItems) {
                for (const action of plan.actions) {
                    if (action.type === 'write-file' && !action.createOnly && !action.installedRepair) {
                        const filePath = path.resolve(cwd, action.filePath);
                        if (action.expectedContent !== undefined) {
                            await assertSafePath(filePath, cwd, fs);
                            const current = await fs.pathExists(filePath) ? await fs.readFile(filePath, 'utf-8') : null;
                            if (current === action.content || (action.expectedContent === null && current !== null)) {
                                skippedWrites.add(action);
                                continue;
                            }
                            if (current !== action.expectedContent) {
                                throw new CliError(`File changed during repair planning: "${filePath}". Run doctor again.`, { code: 'ACTION_CONFLICT' });
                            }
                        }
                        await transaction.writeFile(filePath, action.content);
                    }
                }
            }

            // Phase 4: patch-config (全局写配置)
            if (preview.configChanges) {
                await writeProjectConfig(cwd, preview.configChanges.after, transaction, fs, JSON_INDENT_SPACES);
                configUpdated = true;
            }

            await transaction.commit();
        } catch (error) {
            const failure = error instanceof CliError && error.code === 'ACTION_CONFLICT'
                ? error
                : new CliError('Failed to execute self-healing transaction', { code: 'WRITE_FAILED', cause: error });
            try {
                const rollbackFailures = await transaction.rollback();
                if (rollbackFailures.length) Object.assign(failure, { rollbackFailures, transaction });
            } catch (rollbackError) {
                Object.assign(failure, { rollbackError, transaction });
            }
            throw failure;
        }

        if (preview.configChanges) {
            projectContext.bindConfig(resolveConfig(preview.configChanges.after));
        }

        // 各安装文件独立提交。重新执行时只需处理尚有缺件或漂移的路径。
        const fileOutcomes = new Map<string, boolean | Error>();
        for (const { check, plan } of plannedItems) {
            const details = { ruleId: check.ruleId, checkName: check.name, fixId: check.fixId ?? 'auto-fix' };
            const published: string[] = [];
            let failedToPublish = false;
            let ordinaryRepair = false;
            for (const action of plan.actions) {
                if (action.type !== 'write-file' || (!action.createOnly && !action.installedRepair)) {
                    if (!skippedWrites.has(action)) ordinaryRepair = true;
                    continue;
                }
                const filePath = path.resolve(cwd, action.filePath);
                const relativePath = projectContext.toRelativePosixPath(filePath);
                const key = normalizePathKey(filePath, cwd);
                let outcome = fileOutcomes.get(key);
                if (outcome === undefined) {
                    try {
                        outcome = action.installedRepair
                            ? await this.restoreInstalledFile(projectContext, filePath, action)
                            : await publishMissingFile(fs, cwd, filePath, action.content);
                    } catch (error) {
                        if (error instanceof CliError && error.code === 'WRITE_FAILED') throw error;
                        outcome = error instanceof Error ? error : new Error(String(error));
                    }
                    fileOutcomes.set(key, outcome);
                }
                if (outcome instanceof Error) {
                    failedToPublish = true;
                    failedReports.push({ ...details, status: 'failed', message: `Could not restore ${relativePath}: ${outcome.message}` });
                } else if (outcome) {
                    published.push(relativePath);
                }
            }
            if (published.length || ordinaryRepair || !plan.actions.length) {
                const message = failedToPublish ? `Completed repairs. Restored files: ${published.join(', ') || 'none'}.` : plan.description;
                appliedReports.push({ ...details, status: 'applied', message });
            } else if (!failedToPublish) {
                skippedReports.push({ ...details, status: 'skipped', message: 'The files already contain the restored contents or were created after planning.' });
            }
        }

        const freshReport = await this.diagnose(options);
        return {
            applied: appliedReports,
            skipped: skippedReports,
            failed: failedReports,
            totalAttempted: fixableChecks.length,
            configUpdated,
            preview,
            freshReport,
        };
    }

    private async restoreInstalledFile(
        context: ProjectContext,
        filePath: string,
        action: Extract<RepairAction, { type: 'write-file' }>,
    ): Promise<boolean> {
        const { fs, cwd } = context;
        const { previousContent, owners } = action.installedRepair!;
        const transaction = context.createTransaction();
        try {
            await transaction.lockProjectWrites();
            const manifest = await readManifest(cwd, fs);
            if (!isDeepStrictEqual(getInstalledFileOwnerState(manifest, cwd, filePath), owners)) {
                throw new Error('The installed file record changed during repair planning. Run doctor again.');
            }
            await assertSafePath(filePath, cwd, fs);
            const current = await fs.pathExists(filePath) ? await fs.readFile(filePath, 'utf-8') : undefined;
            if (current === action.content || (action.createOnly && current !== undefined)) {
                await transaction.commit();
                return false;
            }
            if (current !== previousContent) {
                throw new Error('The file changed during repair planning. Run doctor again.');
            }
            let published = true;
            if (action.createOnly) {
                published = await publishMissingFile(fs, cwd, filePath, action.content);
            } else {
                await transaction.writeFile(filePath, action.content);
            }
            await transaction.commit();
            return published;
        } catch (error) {
            const rollbackFailures = await transaction.rollback();
            if (rollbackFailures.length) {
                throw new CliError(`Rollback failed for: ${rollbackFailures.join(', ')}`, { code: 'WRITE_FAILED', cause: error });
            }
            throw error;
        }
    }
}

async function publishMissingFile(fs: DiagnosticContext['fs'], cwd: string, filePath: string, content: string): Promise<boolean> {
    if (!fs.createFileIfMissing) throw new Error('This file system adapter does not support exclusive file creation.');
    await assertSafePath(filePath, cwd, fs);
    await fs.ensureDir(path.dirname(filePath));
    return await fs.createFileIfMissing(filePath, content);
}
