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
import { getInstalledFileOwnerState, InstalledFileRecovery, reuseInstalledRecoveryRegistry } from './installed-file-recovery.js';
import { CONFIG_FILE_NAME, findConfigSnapshot, missingConfigError, resolveConfig, writeProjectConfig } from '../config.js';
import { CliError } from '../error.js';
import { FileTransactionError, formatTransactionCause, recoverTransaction } from '../transaction-failure.js';
import { assertSafePath } from '../security.js';
import {
    assertRepairTargetUnchanged, indexRepairTargets, observeRepairTarget, plannedRepairTarget, repairPath, repairTargetKey,
    type ObservedRepairTarget,
} from './repair-targets.js';
import { lstatIfPresent } from '../fs/file-entry.js';
import type { PlannedComponentSource } from '../component-files.js';
import { CustomRuleLoader } from './custom-rule-loader.js';
import { withRegistryOperationCache } from '../storage/cache-storage.js';
import { getRepairPrecondition } from './repair-preconditions.js';

const JSON_INDENT_SPACES = 2;

function configPatchConflicts(before: unknown, current: unknown, proposed: unknown, field = ''): string[] {
    if (isDeepStrictEqual(before, current) || isDeepStrictEqual(current, proposed)) return [];
    if ((before === undefined || isPlainObject(before)) && isPlainObject(current) && isPlainObject(proposed)) {
        return Object.keys(proposed).flatMap(key => configPatchConflicts(
            before?.[key], current[key], proposed[key], field ? `${field}.${key}` : key,
        ));
    }
    return [field || CONFIG_FILE_NAME];
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function conflictingPatchFields(previous: unknown, proposed: unknown, field = ''): string[] {
    if (previous === undefined || proposed === undefined || isDeepStrictEqual(previous, proposed)) return [];
    if (isPlainObject(previous) && isPlainObject(proposed)) {
        return Object.keys(proposed).flatMap(key => conflictingPatchFields(
            Object.hasOwn(previous, key) ? previous[key] : undefined, proposed[key], field ? `${field}.${key}` : key,
        ));
    }
    return [field];
}

function normalizeNewlines(content: string): string {
    return content.replace(/\r\n/g, '\n');
}

function configurationChanges(
    { rawConfig, configError }: DiagnosticContext,
    plans: readonly RepairPlan[],
): RepairPreviewReport['configChanges'] {
    const before = rawConfig ?? null;
    let combined: unknown;
    for (const plan of plans) {
        for (const action of plan.actions) {
            if (action.type !== 'patch-config') continue;
            if (configError) throw configError;
            const conflicts = conflictingPatchFields(combined, action.patch);
            if (conflicts.length) {
                throw new CliError(`Conflicting configuration patches for: ${conflicts.join(', ')}.`, { code: 'ACTION_CONFLICT' });
            }
            combined = deepMerge(combined, action.patch);
        }
    }
    if (combined === undefined) return undefined;
    return { before, after: deepMerge(before ?? {}, combined) as Record<string, unknown> };
}

function enabledRepairPlans(items: PlannedRepairState['plannedItems'], locked: DiagnosticContext) {
    let enabled = items.filter(({ check }) => locked.config?.rules?.[check.ruleId] !== 'off');
    while (true) {
        const configChanges = configurationChanges(locked, enabled.map(({ plan }) => plan));
        const config = configChanges ? resolveConfig(configChanges.after) : locked.config;
        const disabledByOther = new Set<string>();
        for (const { check, plan } of enabled) {
            for (const action of plan.actions) {
                if (action.type !== 'patch-config') continue;
                for (const [ruleId, status] of Object.entries(action.patch.rules ?? {})) {
                    if (ruleId !== check.ruleId && status === 'off') disabledByOther.add(ruleId);
                }
            }
        }
        const retained = enabled.filter(({ check }) => !disabledByOther.has(check.ruleId));
        if (retained.length === enabled.length) {
            const selected = enabled.map(({ check, plan }) => ({
                check,
                plan,
                actions: config?.rules?.[check.ruleId] === 'off'
                    ? plan.actions.filter(action => action.type === 'patch-config')
                    : plan.actions,
            }));
            return { selected, config, configChanges };
        }
        enabled = retained;
    }
}

async function confirmRepairActions(
    plannedItems: ReturnType<typeof enabledRepairPlans>['selected'],
    current: DiagnosticContext,
    patched?: DiagnosticContext,
): Promise<Map<RepairPlan, readonly RepairAction[]>> {
    const confirmed = new Map<RepairPlan, readonly RepairAction[]>(plannedItems.map(({ plan }) => [plan, []]));
    const plannedSources = new Map<string, PlannedComponentSource>();
    for (const usesPlannedSources of [false, true]) {
        for (const { check, plan, actions: eligible } of plannedItems) {
            const guard = eligible === plan.actions ? getRepairPrecondition(plan) : undefined;
            if ((guard?.usesPlannedSources ?? false) !== usesPlannedSources) continue;
            let actions = guard ? await guard.recheck(current, plannedSources) : eligible;
            if (guard && patched && actions.length) {
                const afterPatch = new Set(await guard.recheck(patched, plannedSources));
                actions = actions.filter(action => afterPatch.has(action));
            }
            confirmed.set(plan, actions);
            for (const action of actions) {
                if (action.type === 'write-file') {
                    plannedSources.set(path.resolve(current.cwd, action.filePath), {
                        componentName: check.componentName ?? check.ruleId,
                        content: action.content,
                    });
                }
            }
        }
    }
    return confirmed;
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

    private async createContext(options: DiagnoseOptions, refresh?: {
        fallbackConfig: DiagnosticContext['config'];
        reuseProjectContext?: boolean;
    }): Promise<DiagnosticContext> {
        const cwd = path.resolve(options.cwd ?? options.context?.cwd ?? process.cwd());
        const fs = options.context?.fs ?? options.fs;
        let configError: CliError | undefined;
        const snapshot = await findConfigSnapshot(cwd, fs).catch(error => {
            if (!(error instanceof CliError) || error.code !== 'CONFIG_INVALID') throw error;
            configError = error;
            return null;
        });
        const config = configError ? null : refresh
            ? snapshot?.config ?? refresh.fallbackConfig
            : options.context?.config ?? snapshot?.config ?? null;
        const loaded = (!refresh && options.context) || await ProjectContext.loadUninitialized(cwd, {
            fs,
            configOverride: config,
        });
        const original = options.context;
        const projectContext = refresh?.reuseProjectContext && original
            && isDeepStrictEqual(original.config, loaded.config)
            && isDeepStrictEqual(original.tsConfig, loaded.tsConfig)
            && isDeepStrictEqual(original.env, loaded.env)
            ? original : loaded;

        return {
            cwd,
            projectContext,
            fs: projectContext.fs,
            config,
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
                    reason: formatTransactionCause(error),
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

    private async buildPreview(state: PlannedRepairState, observedTargets?: ReadonlyMap<RepairAction, ObservedRepairTarget>): Promise<RepairPreviewReport> {
        const { ctx: { cwd, projectContext }, plans, skipped, failed } = state;
        const targets = observedTargets ?? await indexRepairTargets(state.ctx, plans);
        const fileDiffs: FileDiffPreview[] = [];
        const configChanges = configurationChanges(state.ctx, plans);
        if (configChanges) {
            const { before: originalConfig, after: patchedConfig } = configChanges;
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
                    const normKey = repairTargetKey(targets.get(action)!);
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
                    const normKey = repairTargetKey(targets.get(action)!);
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
            configChanges,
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

        const observedTargets = await indexRepairTargets(state.ctx, state.plans);
        let preview = await this.buildPreview(state, observedTargets);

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
        const appliedActions = new Set<RepairAction>();
        let confirmedActions: Map<RepairPlan, readonly RepairAction[]>;
        let targets: ReadonlyMap<RepairAction, ObservedRepairTarget>;
        let patchedContext: DiagnosticContext | undefined;
        const fallbackConfig = !state.ctx.rawConfig && options.context ? state.ctx.config : null;

        try {
            await transaction.prepareProjectWrites();
            const lockedContext = await this.createContext({ ...options, cwd, fs }, { fallbackConfig });
            const { selected, config, configChanges: changes } = enabledRepairPlans(plannedItems, lockedContext);
            const plans = selected.map(({ plan, actions }) => actions === plan.actions ? plan : { ...plan, actions });
            if (changes) {
                const original = state.ctx.rawConfig ?? null;
                if (!changes.before && original) throw missingConfigError(cwd);
                const conflicts = configPatchConflicts(original, changes.before, changes.after);
                if (conflicts.length) {
                    throw new CliError(`Configuration changed during repair planning: ${conflicts.join(', ')}. Run doctor again.`, { code: 'ACTION_CONFLICT' });
                }
            }
            targets = await indexRepairTargets(lockedContext, plans);
            for (const [action, current] of targets) {
                assertRepairTargetUnchanged(action, plannedRepairTarget(action) ?? observedTargets.get(action)!, current);
            }
            if (plans.length !== plannedItems.length || plans.some((plan, index) => plan !== state.plans[index])
                || !isDeepStrictEqual(preview.configChanges, changes)) {
                preview = await this.buildPreview({ ...state, plans, ctx: lockedContext }, targets);
            }
            if (config && changes && !isDeepStrictEqual(changes.before, changes.after)) {
                const projectContext = await ProjectContext.loadUninitialized(cwd, { fs, configOverride: config });
                patchedContext = { ...lockedContext, config, projectContext };
            }
            confirmedActions = await confirmRepairActions(selected, lockedContext, patchedContext);

            const actions = [...confirmedActions.values()].flat();
            // Phase 1: remove-path (全局先删)
            for (const action of actions) {
                if (action.type === 'remove-path') {
                    const targetPath = path.resolve(cwd, action.targetPath);
                    const existed = await lstatIfPresent(fs, targetPath);
                    await transaction.remove(targetPath, { recursive: action.recursive ?? false });
                    if (existed) appliedActions.add(action);
                }
            }

            // Phase 2: ensure-dir (全局建目录)
            for (const action of actions) {
                if (action.type === 'ensure-dir') {
                    const dirPath = path.resolve(cwd, action.dirPath);
                    if (await fs.pathExists(dirPath) && (await fs.stat(dirPath)).isDirectory()) continue;
                    await transaction.ensureDir(dirPath);
                    appliedActions.add(action);
                }
            }

            // Phase 3: write-file (全局写文件)
            for (const action of actions) {
                if (action.type === 'write-file' && !action.createOnly && !action.installedRepair) {
                    const filePath = path.resolve(cwd, action.filePath);
                    await assertSafePath(filePath, cwd, fs);
                    const current = await fs.pathExists(filePath) ? await fs.readFile(filePath, 'utf-8') : null;
                    if (current === action.content || (action.expectedContent === null && current !== null)) continue;
                    if (action.expectedContent !== undefined && current !== action.expectedContent) {
                        throw new CliError(`File changed during repair planning: "${filePath}". Run doctor again.`, { code: 'ACTION_CONFLICT' });
                    }
                    await transaction.writeFile(filePath, action.content);
                    appliedActions.add(action);
                }
            }

            // Phase 4: patch-config (全局写配置)
            if (preview.configChanges && !isDeepStrictEqual(preview.configChanges.before, preview.configChanges.after)) {
                await writeProjectConfig(cwd, preview.configChanges.after, transaction, fs, JSON_INDENT_SPACES);
                configUpdated = true;
                const before = preview.configChanges.before ?? {};
                for (const action of actions) {
                    if (action.type === 'patch-config' && !isDeepStrictEqual(before, deepMerge(before, action.patch))) {
                        appliedActions.add(action);
                    }
                }
            }

            await transaction.commit();
        } catch (error) {
            await recoverTransaction(transaction, error);
            if (error instanceof CliError && error.code === 'ACTION_CONFLICT') throw error;
            throw new CliError('Failed to execute self-healing transaction', { code: 'WRITE_FAILED', cause: error });
        } finally {
            if (transaction.filesCommitted && configUpdated && patchedContext?.config) {
                projectContext.bindConfig(patchedContext.config, { source: 'project', resolution: patchedContext.projectContext });
            }
        }

        // 各安装文件独立提交。重新执行时只需处理尚有缺件或漂移的路径。
        const completed = new Set([...appliedActions].map(action =>
            projectContext.toRelativePosixPath(path.resolve(cwd, repairPath(action))),
        ));
        const fileOutcomes = new Map<string, boolean | Error>();
        for (const { check, plan } of plannedItems) {
            const details = { ruleId: check.ruleId, checkName: check.name, fixId: check.fixId ?? 'auto-fix' };
            const published: string[] = [];
            let failedToPublish = false;
            const confirmed = confirmedActions.get(plan) ?? [];
            const ordinaryActions = confirmed.filter(action => appliedActions.has(action));
            for (const action of confirmed) {
                if (action.type !== 'write-file' || (!action.createOnly && !action.installedRepair)) {
                    continue;
                }
                const filePath = path.resolve(cwd, action.filePath);
                const relativePath = projectContext.toRelativePosixPath(filePath);
                const key = repairTargetKey(targets.get(action)!);
                let outcome = fileOutcomes.get(key);
                if (outcome === undefined) {
                    try {
                        const published = await this.publishDeferredFile(
                            projectContext, filePath, action, check.ruleId, fallbackConfig,
                            plannedRepairTarget(action) ?? observedTargets.get(action)!, completed,
                        );
                        if (published === 'disabled') continue;
                        outcome = published;
                    } catch (error) {
                        if (error instanceof FileTransactionError || (error instanceof CliError && error.code === 'WRITE_FAILED')) throw error;
                        outcome = new Error(formatTransactionCause(error));
                    }
                    fileOutcomes.set(key, outcome);
                }
                if (outcome instanceof Error) {
                    failedToPublish = true;
                    failedReports.push({ ...details, status: 'failed', message: `Could not restore ${relativePath}: ${outcome.message}` });
                } else if (outcome) {
                    published.push(relativePath);
                    completed.add(relativePath);
                }
            }
            if (published.length || ordinaryActions.length) {
                const message = failedToPublish ? `Completed repairs. Restored files: ${published.join(', ') || 'none'}.`
                    : confirmed.length < plan.actions.length
                        ? ordinaryActions.map(action => action.description).filter(Boolean).join('; ') || plan.description
                        : plan.description;
                appliedReports.push({ ...details, status: 'applied', message });
            } else if (!failedToPublish) {
                skippedReports.push({ ...details, status: 'skipped', message: 'The actions were already satisfied or the targets changed after planning.' });
            }
        }

        const freshContext = await this.createContext({ ...options, cwd, fs }, { fallbackConfig, reuseProjectContext: true });
        if (isDeepStrictEqual(state.ctx.config, freshContext.config)) {
            reuseInstalledRecoveryRegistry(state.ctx, freshContext);
        }
        const freshReport = await this.checkRules(freshContext, options);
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

    private async publishDeferredFile(
        context: ProjectContext,
        filePath: string,
        action: Extract<RepairAction, { type: 'write-file' }>,
        ruleId: string,
        fallbackConfig: DiagnosticContext['config'],
        observed: ObservedRepairTarget,
        completed: ReadonlySet<string>,
    ): Promise<boolean | 'disabled'> {
        const { fs, cwd } = context;
        const transaction = context.createTransaction();
        try {
            await transaction.lockProjectWrites();
            const latest = (await findConfigSnapshot(cwd, fs))?.config ?? fallbackConfig;
            if ((!latest && action.installedRepair) || latest?.rules?.[ruleId] === 'off') {
                await transaction.commit();
                return 'disabled';
            }
            await assertSafePath(filePath, cwd, fs);
            const currentTarget = await observeRepairTarget(filePath, fs);
            assertRepairTargetUnchanged(action, observed, currentTarget);
            if (!action.installedRepair) {
                const published = await publishMissingFile(fs, cwd, filePath, action.content);
                await transaction.commit();
                return published;
            }
            const { previousContent, owners, localSources } = action.installedRepair;
            const manifest = await readManifest(cwd, fs);
            if (!isDeepStrictEqual(getInstalledFileOwnerState(manifest, cwd, filePath), owners)) {
                throw new Error('The installed file record changed during repair planning. Run doctor again.');
            }
            const current = await fs.pathExists(filePath) ? await fs.readFile(filePath, 'utf-8') : undefined;
            if (current === action.content || (action.createOnly && current !== undefined)) {
                await transaction.commit();
                return false;
            }
            if (current !== previousContent) {
                throw new Error('The file changed during repair planning. Run doctor again.');
            }
            if (localSources) {
                const recovery = new InstalledFileRecovery({ cwd, fs, projectContext: context, manifest, offline: true });
                const relative = recovery.relative(filePath);
                for (const source of localSources) {
                    if (!await recovery.localSourceMatches(relative, source)) {
                        throw new Error('The installed file source changed during repair planning. Run doctor again.');
                    }
                }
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
            await recoverTransaction(transaction, error, completed);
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
