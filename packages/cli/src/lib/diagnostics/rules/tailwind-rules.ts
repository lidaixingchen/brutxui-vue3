import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import type { CheckResult, DiagnosticContext, DiagnosticRule, PlanFixResult } from '../types.js';
import { FixId } from '../types.js';
import { guardRepairPlan, repairConflict } from '../repair-preconditions.js';
import {
    findCssSelfImports,
    planCssTokenInjection,
    scanCssGraph,
} from '../../css/index.js';
import { isSameWriteTarget, resolveWriteTarget } from '../../fs/write-target.js';

function planTokens(ctx: DiagnosticContext) {
    const tailwind = ctx.config!.tailwind;
    return planCssTokenInjection({
        cwd: ctx.projectContext.cwd,
        tailwind: { ...tailwind, css: tailwind.css.trim() },
        fs: ctx.fs,
        resolveAlias: (alias) => ctx.projectContext.resolveAliasPath(alias),
        tsConfig: ctx.projectContext.tsConfig,
        preserveInlineTokens: true,
    });
}

async function planTailwindTokensFix(ctx: DiagnosticContext, check: CheckResult): Promise<PlanFixResult> {
    try {
        const plan = await planTokens(ctx);
        if (!plan.hasChanges) {
            return { status: 'skipped', reason: 'CSS already contains BrutxUI tokens.' };
        }

        const description = plan.tokensPath
            ? 'Injected BrutxUI CSS tokens into decoupled tokens file.'
            : 'Updated inline BrutxUI CSS tokens and imports.';

        return {
            status: 'planned',
            plan: guardRepairPlan({
                fixId: FixId.InjectCssTokens,
                ruleId: check.ruleId,
                description,
                actions: plan.actions,
            }, async current => {
                const conflict = repairConflict('Tailwind CSS');
                if (!current.config) throw conflict;
                const latest = await planTokens(current).catch(() => { throw conflict; });
                if (latest.mainCssPath !== plan.mainCssPath || latest.tokensPath !== plan.tokensPath) throw conflict;
                if (!latest.hasChanges) return [];
                if (!isDeepStrictEqual(latest.actions, plan.actions)) throw conflict;
                return plan.actions;
            }),
        };
    } catch (error) {
        return {
            status: 'failed',
            reason: error instanceof Error ? error.message : String(error),
        };
    }
}

export const tailwindCssExistsRule: DiagnosticRule = {
    id: 'tailwind.css-exists',
    category: 'tailwind',
    name: 'tailwind.css points to real file',
    requiresConfig: true,
    async check(ctx: DiagnosticContext): Promise<CheckResult> {
        const cssAlias = ctx.config!.tailwind.css.trim();
        const cssPath = await ctx.projectContext.resolveAliasPath(cssAlias);

        if (!(await ctx.fs.pathExists(cssPath))) {
            return {
                ruleId: 'tailwind.css-exists',
                category: 'tailwind',
                name: 'tailwind.css points to real file',
                status: 'error',
                message: `CSS file not found: ${cssAlias} (resolved to: ${cssPath})`,
                fixId: FixId.InjectCssTokens,
                fixDescription: 'Create CSS file and inject BrutxUI tokens',
            };
        }

        return {
            ruleId: 'tailwind.css-exists',
            category: 'tailwind',
            name: 'tailwind.css points to real file',
            status: 'pass',
            message: 'CSS file exists.',
        };
    },
    planFix: planTailwindTokensFix,
};

export const tailwindTokensRule: DiagnosticRule = {
    id: 'tailwind.tokens',
    category: 'tailwind',
    name: 'tailwind.css contains BrutxUI tokens',
    requiresConfig: true,
    async check(ctx: DiagnosticContext): Promise<CheckResult> {
        const cssAlias = ctx.config!.tailwind.css.trim();
        const tokensAlias = ctx.config!.tailwind.tokensFile?.trim();
        const cssPath = await ctx.projectContext.resolveAliasPath(cssAlias);

        if (!(await ctx.fs.pathExists(cssPath))) {
            return {
                ruleId: 'tailwind.tokens',
                category: 'tailwind',
                name: 'tailwind.css contains BrutxUI tokens',
                status: 'warn',
                message: `CSS file not found: ${cssAlias}`,
            };
        }

        const graphOptions = {
            cwd: ctx.projectContext.cwd,
            fs: ctx.fs,
            resolveAlias: (specifier: string) => ctx.projectContext.resolveAliasPath(specifier),
            tsConfig: ctx.projectContext.tsConfig,
        };
        const graph = await scanCssGraph(cssPath, graphOptions);

        let tokensPath = tokensAlias ? await ctx.projectContext.resolveAliasPath(tokensAlias) : null;
        if (tokensPath && isSameWriteTarget(
            await resolveWriteTarget(cssPath, ctx.fs),
            await resolveWriteTarget(tokensPath, ctx.fs),
        )) {
            tokensPath = null;
        }

        if (!tokensPath) {
            const [selfImport] = await findCssSelfImports(graph.rootNode, ctx.fs);
            if (selfImport) {
                return {
                    ruleId: 'tailwind.tokens',
                    category: 'tailwind',
                    name: 'tailwind.css contains BrutxUI tokens',
                    status: 'error',
                    message: `CSS file imports itself: ${selfImport.specifier}`,
                    fixId: FixId.InjectCssTokens,
                    fixDescription: 'Remove the self-import and consolidate inline BrutxUI CSS tokens',
                };
            }
        }

        if (graph.missingImports.length > 0) {
            const missing = graph.missingImports[0];
            const isTokensImport = tokensPath !== null && graph.nodes.get(missing.from)?.imports.some(
                item => item.line === missing.line && item.specifier === missing.specifier && item.resolvedPath === tokensPath
            );
            const relFrom = path.relative(ctx.projectContext.cwd, missing.from).replace(/\\/g, '/');
            return {
                ruleId: 'tailwind.tokens',
                category: 'tailwind',
                name: 'tailwind.css contains BrutxUI tokens',
                status: 'error',
                message: `Missing CSS import target "${missing.specifier}" referenced at ${relFrom}:${missing.line}`,
                ...(isTokensImport ? {
                    fixId: FixId.InjectCssTokens,
                    fixDescription: 'Inject BrutxUI CSS tokens into decoupled tokens file',
                } : {}),
            };
        }

        if (graph.circularPaths.length > 0) {
            const cycleStr = graph.circularPaths[0]
                .map(p => path.relative(ctx.projectContext.cwd, p).replace(/\\/g, '/'))
                .join(' -> ');
            return {
                ruleId: 'tailwind.tokens',
                category: 'tailwind',
                name: 'tailwind.css contains BrutxUI tokens',
                status: 'error',
                message: `Circular CSS import detected: ${cycleStr}`,
            };
        }

        if (tokensPath) {
            if (!(await ctx.fs.pathExists(tokensPath))) {
                return {
                    ruleId: 'tailwind.tokens',
                    category: 'tailwind',
                    name: 'tailwind.css contains BrutxUI tokens',
                    status: 'error',
                    message: `Tokens file does not exist: ${tokensAlias}`,
                    fixId: FixId.InjectCssTokens,
                    fixDescription: 'Inject BrutxUI CSS tokens into decoupled tokens file and import it',
                };
            }

            const tokensGraph = await scanCssGraph(tokensPath, graphOptions);

            if (!tokensGraph.hasBrutxTokens) {
                return {
                    ruleId: 'tailwind.tokens',
                    category: 'tailwind',
                    name: 'tailwind.css contains BrutxUI tokens',
                    status: 'error',
                    message: `Tokens file exists but missing BrutxUI tokens: ${tokensAlias}`,
                    fixId: FixId.InjectCssTokens,
                    fixDescription: 'Inject BrutxUI CSS tokens',
                };
            }

            if (!graph.nodes.has(tokensGraph.rootNode.absolutePath)) {
                return {
                    ruleId: 'tailwind.tokens',
                    category: 'tailwind',
                    name: 'tailwind.css contains BrutxUI tokens',
                    status: 'error',
                    message: `Tokens file contains tokens but main CSS does not import it: ${cssAlias} -> ${tokensAlias}`,
                    fixId: FixId.InjectCssTokens,
                    fixDescription: 'Inject BrutxUI CSS tokens',
                };
            }

            if (graph.rootNode.hasTokensBlock) {
                return {
                    ruleId: 'tailwind.tokens',
                    category: 'tailwind',
                    name: 'tailwind.css contains BrutxUI tokens',
                    status: 'error',
                    message: `Main CSS still contains inline BrutxUI tokens: ${cssAlias}`,
                    fixId: FixId.InjectCssTokens,
                    fixDescription: 'Keep BrutxUI CSS tokens in the decoupled tokens file',
                };
            }

            return {
                ruleId: 'tailwind.tokens',
                category: 'tailwind',
                name: 'tailwind.css contains BrutxUI tokens',
                status: 'pass',
                message: 'CSS file contains BrutxUI tokens.',
            };
        }

        if (!graph.hasBrutxTokens) {
            return {
                ruleId: 'tailwind.tokens',
                category: 'tailwind',
                name: 'tailwind.css contains BrutxUI tokens',
                status: 'error',
                message: `CSS file exists but missing BrutxUI tokens: ${cssAlias}`,
                fixId: FixId.InjectCssTokens,
                fixDescription: 'Inject BrutxUI CSS tokens',
            };
        }

        return {
            ruleId: 'tailwind.tokens',
            category: 'tailwind',
            name: 'tailwind.css contains BrutxUI tokens',
            status: 'pass',
            message: 'CSS file contains BrutxUI tokens.',
        };
    },
    planFix: planTailwindTokensFix,
};

export const tailwindRules: DiagnosticRule[] = [
    tailwindCssExistsRule,
    tailwindTokensRule,
];
