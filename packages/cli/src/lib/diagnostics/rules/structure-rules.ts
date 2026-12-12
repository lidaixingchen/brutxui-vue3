import path from 'path';
import type { CheckResult, DiagnosticContext, DiagnosticRule, PlanFixResult } from '../types.js';
import { FixId } from '../types.js';
import { BASE_DEPENDENCIES } from '../../constants.js';
import { analyzeUtilitySource, renderUtilityTemplate } from '../../utils-source.js';
import { guardRepairPlan, repairConflict } from '../repair-preconditions.js';
import { observeRepairTarget, readRepairTarget, rememberRepairTarget } from '../repair-targets.js';
import { resolveRealPath } from '../../security.js';

export const structureAliasesRule: DiagnosticRule = {
    id: 'structure.aliases',
    category: 'structure',
    name: 'components directory exists',
    requiresConfig: true,
    async check(ctx: DiagnosticContext): Promise<CheckResult> {
        const componentsDir = await ctx.projectContext.resolveComponentsDir();
        const exists = await ctx.fs.pathExists(componentsDir);

        if (!exists) {
            return {
                ruleId: 'structure.aliases',
                category: 'structure',
                name: `aliases.components → ${ctx.config!.aliases.components}`,
                status: 'warn',
                message: 'Directory does not exist.',
                fixId: FixId.CreateComponentsDir,
                fixDescription: 'Create directory',
            };
        }

        return {
            ruleId: 'structure.aliases',
            category: 'structure',
            name: `aliases.components → ${ctx.config!.aliases.components}`,
            status: 'pass',
            message: 'Directory exists.',
        };
    },
    async planFix(ctx: DiagnosticContext): Promise<PlanFixResult> {
        const componentsDir = await ctx.projectContext.resolveComponentsDir();
        const target = await resolveRealPath(componentsDir, ctx.fs);
        const plan = {
            fixId: FixId.CreateComponentsDir,
            ruleId: 'structure.aliases',
            description: 'Create components directory',
            actions: [{
                type: 'ensure-dir' as const,
                dirPath: componentsDir,
                description: 'Ensure components directory exists',
            }],
        };
        return {
            status: 'planned',
            plan: guardRepairPlan(plan, async current => {
                if (!current.config) throw repairConflict(componentsDir);
                const latest = await current.projectContext.resolveComponentsDir();
                if (await resolveRealPath(latest, current.fs) !== target) {
                    throw repairConflict(componentsDir);
                }
                return plan.actions;
            }),
        };
    },
};

export const structureUtilsFileRule: DiagnosticRule = {
    id: 'structure.utils-file',
    category: 'structure',
    name: 'utils file exists',
    requiresConfig: true,
    async check(ctx: DiagnosticContext): Promise<CheckResult> {
        const { exists } = await ctx.projectContext.resolveProjectUtilityFile();
        const displayName = ctx.config?.sharedBase
            ? `sharedBase/utils (${ctx.config.sharedBase}/utils)`
            : `aliases.utils → ${ctx.config?.aliases?.utils ?? '@/lib/utils'}`;

        if (!exists) {
            return {
                ruleId: 'structure.utils-file',
                category: 'structure',
                name: displayName,
                status: 'error',
                message: 'File does not exist.',
                fixId: FixId.CreateUtilsFile,
                fixDescription: 'Create utils file',
            };
        }

        return {
            ruleId: 'structure.utils-file',
            category: 'structure',
            name: displayName,
            status: 'pass',
            message: 'File exists.',
        };
    },
    async planFix(ctx: DiagnosticContext): Promise<PlanFixResult> {
        const { path: targetPath, exists } = await ctx.projectContext.resolveProjectUtilityFile();
        if (exists) return { status: 'skipped', reason: 'Utils file already exists.' };
        const observed = await observeRepairTarget(targetPath, ctx.fs);
        const target = observed.destination.path;
        const content = await renderUtilityTemplate(ctx.projectContext, targetPath);
        const plan = {
            fixId: FixId.CreateUtilsFile,
            ruleId: 'structure.utils-file',
            description: 'Create utils file',
            actions: [rememberRepairTarget({
                type: 'write-file' as const,
                filePath: targetPath,
                content,
                expectedContent: null,
                description: 'Create utilities file with template',
            }, observed)],
        };
        return {
            status: 'planned',
            plan: guardRepairPlan(plan, async current => {
                if (!current.config) throw repairConflict(targetPath);
                const latest = await current.projectContext.resolveProjectUtilityFile();
                if (latest.exists) return [];
                if (latest.path !== targetPath || await resolveRealPath(latest.path, current.fs) !== target
                    || await renderUtilityTemplate(current.projectContext, targetPath) !== content) {
                    throw repairConflict(targetPath);
                }
                return plan.actions;
            }),
        };
    },
};

export const structureUtilsCnRule: DiagnosticRule = {
    id: 'structure.utils-cn',
    category: 'structure',
    name: 'cn() utility function and FOCUS_RING_CLASSES exist',
    requiresConfig: true,
    async check(ctx: DiagnosticContext): Promise<CheckResult> {
        const { path: utilsPath, exists } = await ctx.projectContext.resolveProjectUtilityFile();
        if (!exists) {
            return {
                ruleId: 'structure.utils-cn',
                category: 'structure',
                name: 'cn() function and FOCUS_RING_CLASSES exist',
                status: 'error',
                message: 'Utils file not found.',
                fixId: FixId.AddCnFunction,
                fixDescription: 'Create utils file with cn() function and FOCUS_RING_CLASSES',
            };
        }

        const content = await ctx.fs.readFile(utilsPath, 'utf-8');
        const { hasCn, hasFocusRing } = await analyzeUtilitySource(ctx.projectContext, utilsPath, content);
        const hasBrutalMerge = /extendTailwindMerge|BRUTAL_COLOR_NAMES|brutal-primary/.test(content);

        if (!hasCn) {
            return {
                ruleId: 'structure.utils-cn',
                category: 'structure',
                name: 'cn() function and FOCUS_RING_CLASSES exist',
                status: 'error',
                message: 'cn() function not found in utils file.',
                fixId: FixId.AddCnFunction,
                fixDescription: 'Add missing utility exports',
            };
        }

        if (!hasFocusRing) {
            return {
                ruleId: 'structure.utils-cn',
                category: 'structure',
                name: 'cn() function and FOCUS_RING_CLASSES exist',
                status: 'warn',
                message: 'FOCUS_RING_CLASSES not found in utils file. Components relying on standard focus ring may fail to compile.',
                fixId: FixId.AddCnFunction,
                fixDescription: 'Add FOCUS_RING_CLASSES to utils file',
            };
        }

        if (!hasBrutalMerge) {
            return {
                ruleId: 'structure.utils-cn',
                category: 'structure',
                name: 'cn() function and FOCUS_RING_CLASSES exist',
                status: 'warn',
                message: 'Brutalism color extensions were not detected in cn(). Custom color overrides may not resolve conflicts deterministically.',
            };
        }

        return {
            ruleId: 'structure.utils-cn',
            category: 'structure',
            name: 'cn() function and FOCUS_RING_CLASSES exist',
            status: 'pass',
            message: 'cn() function and FOCUS_RING_CLASSES found with Brutalism color extensions.',
        };
    },
    async planFix(ctx: DiagnosticContext): Promise<PlanFixResult> {
        const { path: utilsPath, exists } = await ctx.projectContext.resolveProjectUtilityFile();
        if (!exists) {
            return {
                status: 'skipped',
                reason: 'Utils file not found on disk. Create utils file first.',
            };
        }

        const { content: existing, target: observed } = await readRepairTarget(utilsPath, ctx.fs);
        if (existing === undefined) return { status: 'skipped', reason: 'Utils file not found on disk. Create utils file first.' };
        const target = observed.destination.path;
        const utility = await analyzeUtilitySource(ctx.projectContext, utilsPath, existing);
        const { content: modified, failures } = utility.planCompletion();
        if (existing === modified) {
            if (failures.length) return { status: 'failed', reason: failures.join(' ') };
            return {
                status: 'skipped',
                reason: 'All required utilities are already exported.',
            };
        }

        const plan = {
            fixId: FixId.AddCnFunction,
            ruleId: 'structure.utils-cn',
            description: 'Add missing utility exports',
            actions: [rememberRepairTarget({
                type: 'write-file' as const,
                filePath: utilsPath,
                content: modified,
                expectedContent: existing,
                description: 'Complete utility file exports',
            }, observed)],
        };
        return {
            status: 'planned',
            failures,
            plan: guardRepairPlan(plan, async current => {
                if (!current.config) throw repairConflict(utilsPath);
                const latest = await current.projectContext.resolveProjectUtilityFile();
                if (!latest.exists || latest.path !== utilsPath || await resolveRealPath(latest.path, current.fs) !== target) {
                    throw repairConflict(utilsPath);
                }
                const content = await current.fs.readFile(utilsPath, 'utf-8');
                if (content === modified) return [];
                if (content !== existing) throw repairConflict(utilsPath);
                const latestUtility = await analyzeUtilitySource(current.projectContext, utilsPath, content);
                if (latestUtility.planCompletion().content !== modified) throw repairConflict(utilsPath);
                return plan.actions;
            }),
        };
    },
};

export const structureDependenciesRule: DiagnosticRule = {
    id: 'structure.dependencies',
    category: 'structure',
    name: 'package dependencies',
    requiresConfig: true,
    async check(ctx: DiagnosticContext): Promise<CheckResult[]> {
        const results: CheckResult[] = [];
        const packageJsonPath = path.join(ctx.cwd, 'package.json');

        if (!(await ctx.fs.pathExists(packageJsonPath))) {
            return results;
        }

        let packageJson: { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
        try {
            packageJson = await ctx.fs.readJson(packageJsonPath);
        } catch {
            return results;
        }

        const allDeps = {
            ...packageJson.dependencies,
            ...packageJson.devDependencies,
        };

        const workspaceRoot = ctx.projectContext.env.workspaceRoot;
        if (workspaceRoot && workspaceRoot !== path.resolve(ctx.cwd)) {
            const rootPkgPath = path.join(workspaceRoot, 'package.json');
            if (await ctx.fs.pathExists(rootPkgPath)) {
                try {
                    const rootPkg = await ctx.fs.readJson<{ dependencies?: Record<string, string>; devDependencies?: Record<string, string> }>(rootPkgPath);
                    Object.assign(allDeps, rootPkg.dependencies, rootPkg.devDependencies);
                } catch {
                    // Ignore error
                }
            }
        }

        const requiredDeps = BASE_DEPENDENCIES.filter(dep => dep !== '@lucide/vue');
        const optionalDeps = ['@lucide/vue'];

        for (const dep of requiredDeps) {
            const installed = dep in allDeps;
            results.push({
                ruleId: 'structure.dependencies',
                category: 'structure',
                name: `${dep} installed`,
                status: installed ? 'pass' : 'error',
                message: installed
                    ? `${allDeps[dep]} installed.`
                    : `Missing dependency. Run: pnpm add ${dep}`,
            });
        }

        for (const dep of optionalDeps) {
            const installed = dep in allDeps;
            results.push({
                ruleId: 'structure.dependencies',
                category: 'structure',
                name: `${dep} installed (optional)`,
                status: installed ? 'pass' : 'warn',
                message: installed
                    ? `${allDeps[dep]} installed.`
                    : `Optional dependency not installed (needed for icon components).`,
            });
        }

        return results;
    },
};

export const structureRules: DiagnosticRule[] = [
    structureAliasesRule,
    structureUtilsFileRule,
    structureUtilsCnRule,
    structureDependenciesRule,
];
