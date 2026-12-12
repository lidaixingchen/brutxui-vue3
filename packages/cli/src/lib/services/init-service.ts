import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { DiskFileSystemAdapter, type FileSystemAdapter } from '../fs/index.js';
import { isSameWriteTarget, resolveWriteTarget } from '../fs/write-target.js';
import type { AliasConfig, BrutalistConfig, ProjectType, TailwindConfig } from '../types.js';
import {
    CONFIG_FILES,
    CURRENT_CONFIG_VERSION,
    DEFAULT_CONFIG_STYLE,
    SCHEMA_URL,
    hasBrutxCssBlock,
} from '../constants.js';
import { CONFIG_FILE_NAME, findConfigSnapshot, validateBrutalistConfig, writeProjectConfig } from '../config.js';
import { CliError } from '../error.js';
import { FileTransaction } from '../file-transaction.js';
import { formatTransactionCause, settleFailedTransaction, transactionError } from '../transaction-failure.js';
import { ProjectContext } from '../project-context.js';
import { renderUtilityTemplate } from '../utils-source.js';
import {
    computeRelativeImportSpecifier,
    injectImportStatement,
    planCssTokenInjection,
    scanCssGraph,
    type CssTokenPlanContext,
} from '../css/index.js';
import { assertSafePath, isSafePath } from '../security.js';
import { generateSnippets, hasVscodeDir } from '../vscode-snippets.js';
import { planNuxtConfigInjection } from '../frameworks/nuxt-config.js';

export { injectNuxtConfig } from '../frameworks/nuxt-config.js';

export interface ProjectInitializationSettings {
    tailwind: TailwindConfig;
    aliases: AliasConfig;
    sharedBase?: string;
}

export type NuxtConfigStatus =
    | 'not-found'
    | 'manual-required'
    | 'already-configured'
    | 'updated'
    | 'write-failed'
    | 'skipped';

export interface NuxtConfigResult {
    configured: boolean;
    status: NuxtConfigStatus;
    cssPath: string;
    componentsRelDir: string;
    cssSpecifier?: string;
    componentsSpecifier?: string;
    configFile?: string;
    errorMessage?: string;
}

export interface ProjectInitializationResult {
    config: BrutalistConfig;
    utilsPath: string;
    utilsCreated: boolean;
    componentsDir: string;
    stylesAdded: boolean;
    nuxt: NuxtConfigResult;
}

export interface ProjectInitializationCallbacks {
    onUtilityHelper?: (info: { alias: string; path: string; created: boolean }) => void;
    onComponentsDirectory?: (info: { path: string }) => void;
    onStyles?: (info: { cssPath: string; added: boolean }) => void;
    onNuxtConfig?: (result: NuxtConfigResult) => void;
}

export interface ProjectInitializationOptions {
    cwd: string;
    projectType: ProjectType;
    settings: ProjectInitializationSettings;
    /** 生成 settings 时读取的配置，用于识别设置项的修改。 */
    existingConfig?: BrutalistConfig;
    callbacks?: ProjectInitializationCallbacks;
    context?: ProjectContext;
    fs?: FileSystemAdapter;
    transaction?: FileTransaction;
}

function mergeSettings<T extends object>(settings: T, current?: T, baseline?: T): T {
    if (!current) return { ...settings };
    const merged = { ...current };
    for (const key of Object.keys(settings) as Array<keyof T>) {
        const value = settings[key];
        if (baseline && Object.is(value, baseline[key])) continue;
        if (value === undefined) delete merged[key];
        else merged[key] = value;
    }
    return merged;
}

function buildConfig(
    settings: ProjectInitializationSettings,
    current?: BrutalistConfig,
    baseline?: BrutalistConfig,
): BrutalistConfig {
    const sharedBase = Object.hasOwn(settings, 'sharedBase') && (!current || !baseline || settings.sharedBase !== baseline.sharedBase)
        ? settings.sharedBase
        : current?.sharedBase;
    const config: BrutalistConfig = {
        $schema: SCHEMA_URL,
        $version: CURRENT_CONFIG_VERSION,
        style: DEFAULT_CONFIG_STYLE,
        ...current,
        tailwind: mergeSettings(settings.tailwind, current?.tailwind, baseline?.tailwind),
        aliases: mergeSettings(settings.aliases, current?.aliases, baseline?.aliases),
        sharedBase,
    };
    if (!config.sharedBase) delete config.sharedBase;
    return config;
}

type InitFileAction =
    | { type: 'ensure-dir'; path: string }
    | { type: 'write-json'; path: string; content: BrutalistConfig }
    | { type: 'write-file'; path: string; content: string };

interface InitFileStep {
    label: string;
    path: string;
    action?: InitFileAction;
    skipReason?: string;
}

interface InitNuxtStep {
    step?: InitFileStep;
    result: NuxtConfigResult;
}

interface InitFilePlanOptions extends Omit<ProjectInitializationOptions, 'callbacks' | 'transaction'> {
    preserveExisting?: boolean;
    vscode?: boolean | 'auto';
}

export interface InitFilePlan {
    steps: readonly InitFileStep[];
    config: BrutalistConfig;
    resolution: Pick<ProjectContext, 'env' | 'tsConfig'>;
    utility: InitFileStep;
    utilityAlias: string;
    components: InitFileStep;
    cssPath: string;
    tokensPath: string | null;
    stylesAdded: boolean;
    nuxt: InitNuxtStep;
}

async function planNuxtConfig(
    cwd: string,
    cssFile: string,
    componentsDir: string,
    plannedPaths: readonly string[],
    projectType: ProjectType,
    fs: FileSystemAdapter,
): Promise<InitNuxtStep> {
    const componentScanDir = path.dirname(componentsDir);
    const relativePath = (filename: string) => path.relative(cwd, filename).replace(/\\/g, '/');
    const details = { cssPath: relativePath(cssFile), componentsRelDir: relativePath(componentScanDir) };
    if (projectType !== 'nuxt') {
        return { result: { ...details, configured: false, status: 'skipped' } };
    }

    for (const configFile of CONFIG_FILES.nuxt) {
        const configPath = path.join(cwd, configFile);
        if (!(await fs.pathExists(configPath))) continue;

        await assertSafePath(configPath, cwd, fs);
        const original = await fs.readFile(configPath, 'utf-8');
        const { cssSpecifier, componentsSpecifier, ...injection } = await planNuxtConfigInjection(original, {
            directory: cwd,
            cssFile,
            componentsDir,
            componentScanDir,
            plannedPaths,
            fs,
        });
        const result = { ...details, cssSpecifier, componentsSpecifier, configFile };

        switch (injection.status) {
            case 'manual-required':
                return {
                    result: { ...result, configured: false, status: 'manual-required' },
                    step: { label: 'Nuxt configuration', path: configPath },
                };
            case 'unchanged':
                return {
                    result: { ...result, configured: true, status: 'already-configured' },
                    step: { label: 'Nuxt configuration', path: configPath },
                };
            case 'injected':
                return {
                    result: { ...result, configured: true, status: 'updated' },
                    step: {
                        label: 'Nuxt configuration',
                        path: configPath,
                        action: { type: 'write-file', path: configPath, content: injection.content },
                    },
                };
        }
    }

    return { result: {
        ...details,
        cssSpecifier: `~~/${details.cssPath}`,
        componentsSpecifier: `~~/${details.componentsRelDir}`,
        configured: false,
        status: 'not-found',
    } };
}

async function planStyles(context: CssTokenPlanContext, preserveExisting: boolean) {
    const plan = await planCssTokenInjection({ ...context, preserveInlineTokens: preserveExisting });
    const steps: InitFileStep[] = [];

    for (const filePath of [plan.mainCssPath, plan.tokensPath]) {
        if (!filePath) continue;
        const label = filePath === plan.tokensPath ? 'Design tokens' : 'Global CSS';
        const write = plan.actions.find(action => action.type === 'write-file' && action.filePath === filePath);
        let action: InitFileAction | undefined;

        if (write?.type === 'write-file') {
            const original = preserveExisting ? write.expectedContent : undefined;
            let content = write.content;

            if (plan.tokensPath && typeof original === 'string' && hasBrutxCssBlock(original)) {
                content = original;
                // 分离模式下保留用户维护的内联样式，仅补上缺失的令牌文件导入。
                if (filePath === plan.mainCssPath) {
                    const graph = await scanCssGraph(filePath, context, original);
                    if (!graph.nodes.has(plan.tokensPath)) {
                        content = injectImportStatement(original, computeRelativeImportSpecifier(filePath, plan.tokensPath));
                    }
                }
            }

            if (content !== original) {
                action = { type: 'write-file', path: filePath, content };
            }
        }

        steps.push({ label, path: filePath, action });
    }

    return { steps, mainCssPath: plan.mainCssPath, tokensPath: plan.tokensPath };
}

async function planSnippets(
    cwd: string,
    fs: FileSystemAdapter,
    vscode: InitFilePlanOptions['vscode'],
    preserveExisting: boolean
): Promise<InitFileStep | undefined> {
    if (!vscode || (vscode === 'auto' && !(await hasVscodeDir(cwd, fs)))) return undefined;

    const snippetPath = path.join(cwd, '.vscode', 'brutx.code-snippets');
    const vscodeDir = path.dirname(snippetPath);
    const step: InitFileStep = { label: 'VS Code snippets', path: snippetPath };
    if (vscode === 'auto') {
        if (!(await isSafePath(vscodeDir, cwd, fs)) || !(await isSafePath(snippetPath, cwd, fs))) {
            return { ...step, skipReason: 'The snippets path resolves outside the project directory.' };
        }
        if (!(await fs.stat(vscodeDir)).isDirectory()) {
            return { ...step, skipReason: 'The .vscode path is not a directory.' };
        }
    } else {
        await assertSafePath(vscodeDir, cwd, fs);
        await assertSafePath(snippetPath, cwd, fs);
    }
    const exists = await fs.pathExists(snippetPath);
    if (!exists || !preserveExisting) {
        const content = generateSnippets();
        if (!exists || content !== await fs.readFile(snippetPath, 'utf-8')) {
            step.action = { type: 'write-file', path: snippetPath, content };
        }
    }
    return step;
}

export async function planProjectInitializationFiles(
    options: InitFilePlanOptions
): Promise<InitFilePlan> {
    const { cwd, projectType, settings, existingConfig, preserveExisting = false } = options;
    const context = await ProjectContext.loadUninitialized(cwd, {
        fs: options.context?.fs ?? options.fs,
        configOverride: null,
    });
    const fs = context.fs;
    const configPath = path.join(cwd, CONFIG_FILE_NAME);
    await assertSafePath(configPath, cwd, fs);
    const configBefore = (await findConfigSnapshot(cwd, fs))?.raw;
    const config = preserveExisting && configBefore
        ? { ...configBefore, tailwind: { ...configBefore.tailwind } }
        : buildConfig(settings, configBefore, existingConfig);
    validateBrutalistConfig(config);
    config.tailwind.css = config.tailwind.css.trim();
    const styles = await planStyles({
        cwd,
        tailwind: config.tailwind,
        fs,
        resolveAlias: specifier => context.resolveAliasPath(specifier),
        tsConfig: context.tsConfig,
    }, preserveExisting);
    if (!styles.tokensPath) delete config.tailwind.tokensFile;
    else if (!preserveExisting) config.tailwind.tokensFile = config.tailwind.tokensFile?.trim();
    const configStep: InitFileStep = {
        label: 'Project configuration',
        path: configPath,
        action: isDeepStrictEqual(configBefore, config)
            ? undefined
            : { type: 'write-json', path: configPath, content: config },
    };

    context.bindConfig(config);
    const { path: utilsPath, exists: utilsExist } = await context.resolveProjectUtilityFile();
    const utility: InitFileStep = {
        label: 'Utility helper',
        path: utilsPath,
        action: utilsExist
            ? undefined
            : { type: 'write-file', path: utilsPath, content: await renderUtilityTemplate(context, utilsPath) },
    };
    const componentsDir = path.join(await context.resolveComponentsDir(), 'ui');
    await assertSafePath(componentsDir, cwd, fs);
    const components: InitFileStep = {
        label: 'Component directory',
        path: componentsDir,
        action: await fs.pathExists(componentsDir) && (await fs.stat(componentsDir)).isDirectory()
            ? undefined
            : { type: 'ensure-dir', path: componentsDir },
    };
    const plannedPaths = [utility, components, ...styles.steps].flatMap(step => step.action ? [step.path] : []);
    const nuxt = await planNuxtConfig(cwd, styles.mainCssPath, componentsDir, plannedPaths, projectType, fs);
    const snippets = await planSnippets(cwd, fs, options.vscode, preserveExisting);
    const steps = [configStep, utility, components, ...styles.steps];
    if (nuxt.step) steps.push(nuxt.step);
    if (snippets) steps.push(snippets);
    await assertDistinctInitTargets(steps, components, fs);

    return {
        steps: await includeParentDirectories(steps, fs),
        config,
        resolution: { env: context.env, tsConfig: context.tsConfig },
        utility,
        utilityAlias: config.sharedBase ? `${config.sharedBase}/utils` : config.aliases.utils,
        components,
        cssPath: config.tailwind.css,
        tokensPath: styles.tokensPath,
        stylesAdded: styles.steps.some(step => step.action !== undefined),
        nuxt,
    };
}

function isParentPath(parent: string, child: string): boolean {
    const relative = path.relative(parent, child);
    return relative !== '' && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

async function assertDistinctInitTargets(
    steps: readonly InitFileStep[],
    components: InitFileStep,
    fs: FileSystemAdapter,
): Promise<void> {
    const targets = await Promise.all(steps.filter(step => !step.skipReason).map(async step => ({
        step,
        target: await resolveWriteTarget(step.path, fs),
    })));

    for (const [index, left] of targets.entries()) {
        for (const right of targets.slice(index + 1)) {
            if (!left.step.action && !right.step.action) continue;
            if (
                isSameWriteTarget(left.target, right.target)
                || (left.step !== components && isParentPath(left.target.key, right.target.key))
                || (right.step !== components && isParentPath(right.target.key, left.target.key))
            ) {
                throw new CliError(
                    `${left.step.label} at "${left.step.path}" conflicts with ${right.step.label} at "${right.step.path}".`,
                    { code: 'ACTION_CONFLICT' },
                );
            }
        }
    }
}

async function includeParentDirectories(steps: InitFileStep[], fs: FileSystemAdapter): Promise<InitFileStep[]> {
    const result: InitFileStep[] = [];
    const plannedDirs = new Set<string>();

    for (const step of steps) {
        const { action } = step;
        if (action?.type === 'ensure-dir') {
            plannedDirs.add(action.path);
        } else if (action) {
            const parent = path.dirname(action.path);
            if (!plannedDirs.has(parent) && !(await fs.pathExists(parent))) {
                plannedDirs.add(parent);
                result.push({ label: 'Parent directory', path: parent, action: { type: 'ensure-dir', path: parent } });
            }
        }
        result.push(step);
    }
    return result;
}

export async function applyProjectInitializationFiles(
    plan: InitFilePlan,
    transaction: FileTransaction,
    fs: FileSystemAdapter,
    callbacks?: ProjectInitializationCallbacks,
): Promise<ProjectInitializationResult> {
    for (const step of plan.steps) {
        const { action } = step;
        if (!action) continue;

        try {
            switch (action.type) {
                case 'ensure-dir':
                    await transaction.ensureDir(action.path);
                    break;
                case 'write-json':
                    if (path.basename(action.path) === CONFIG_FILE_NAME) {
                        await writeProjectConfig(path.dirname(action.path), action.content, transaction, fs, 2);
                    } else {
                        await transaction.writeJsonAtomically(action.path, action.content, { spaces: 2 });
                    }
                    break;
                case 'write-file':
                    await transaction.writeFile(action.path, action.content);
                    break;
            }
        } catch (error) {
            const errorMessage = formatTransactionCause(error);
            if (step === plan.nuxt.step) {
                callbacks?.onNuxtConfig?.({ ...plan.nuxt.result, configured: false, status: 'write-failed', errorMessage });
            }
            const message = `Failed to apply ${step.label} at ${step.path}: ${errorMessage}`;
            const details = error instanceof CliError ? { code: error.code, exitCode: error.exitCode } : {};
            throw new CliError(message, { code: 'WRITE_FAILED', ...details, cause: error });
        }
    }

    const utilsCreated = plan.utility.action !== undefined;
    const componentsDir = path.dirname(plan.components.path);
    callbacks?.onUtilityHelper?.({ alias: plan.utilityAlias, path: plan.utility.path, created: utilsCreated });
    callbacks?.onComponentsDirectory?.({ path: componentsDir });
    callbacks?.onStyles?.({
        cssPath: plan.cssPath,
        added: plan.stylesAdded,
        ...(plan.tokensPath ? { tokensPath: plan.tokensPath } : {}),
    });
    callbacks?.onNuxtConfig?.(plan.nuxt.result);

    return {
        config: plan.config,
        utilsPath: plan.utility.path,
        utilsCreated,
        componentsDir,
        stylesAdded: plan.stylesAdded,
        nuxt: plan.nuxt.result,
    };
}

export async function initializeProjectFiles(options: ProjectInitializationOptions): Promise<ProjectInitializationResult> {
    const fs = options.context?.fs ?? options.fs ?? new DiskFileSystemAdapter();
    const transaction = options.transaction ?? new FileTransaction(fs, options.cwd);
    await transaction.assertProject(options.cwd, fs);
    if (options.context) await transaction.assertProject(options.context.cwd, options.context.fs);
    let plan: InitFilePlan | undefined;
    let result: ProjectInitializationResult | undefined;
    try {
        await transaction.lockProjectWrites();
        plan = await planProjectInitializationFiles({ ...options, fs });
        result = await applyProjectInitializationFiles(plan, transaction, fs, options.callbacks);
        await transaction.commit();
    } catch (error) {
        const failure = await settleFailedTransaction(transaction);
        throw transactionError(error, failure);
    } finally {
        if (transaction.filesCommitted && result && plan) {
            options.context?.bindConfig(result.config, { source: 'project', resolution: plan.resolution });
        }
    }
    return result;
}
