import path from 'path';
import type { CheckResult, DiagnosticContext, DiagnosticRule, PlanFixResult } from '../types.js';
import { FixId } from '../types.js';
import { CONFIG_FILE_NAME, DEFAULT_CONFIG_STYLE, missingConfigError } from '../../config.js';
import { CONFIG_FILES, CURRENT_CONFIG_VERSION, SCHEMA_URL } from '../../constants.js';

export const configExistsRule: DiagnosticRule = {
    id: 'config.exists',
    category: 'config',
    name: 'components.json exists',
    requiresConfig: false,
    async check(ctx: DiagnosticContext): Promise<CheckResult> {
        if (!ctx.config) {
            return {
                ruleId: 'config.exists',
                category: 'config',
                name: 'components.json exists',
                status: 'error',
                message: ctx.configError?.message ?? missingConfigError(ctx.cwd).message,
                ...(ctx.configError ? { location: { file: CONFIG_FILE_NAME } } : {}),
            };
        }
        return {
            ruleId: 'config.exists',
            category: 'config',
            name: 'components.json exists',
            status: 'pass',
            message: 'components.json found.',
        };
    },
};

export const configSchemaRule: DiagnosticRule = {
    id: 'config.schema',
    category: 'config',
    name: '$schema field present',
    requiresConfig: true,
    async check(ctx: DiagnosticContext): Promise<CheckResult> {
        if (!ctx.rawConfig?.$schema) {
            return {
                ruleId: 'config.schema',
                category: 'config',
                name: '$schema field present',
                status: 'warn',
                message: '$schema field is missing.',
                fixId: FixId.AddSchema,
                fixDescription: 'Add $schema URL',
            };
        }
        return {
            ruleId: 'config.schema',
            category: 'config',
            name: '$schema field present',
            status: 'pass',
            message: '$schema field is present.',
        };
    },
    async planFix(): Promise<PlanFixResult> {
        return {
            status: 'planned',
            plan: {
                fixId: FixId.AddSchema,
                ruleId: 'config.schema',
                description: 'Add $schema URL to components.json',
                actions: [
                    {
                        type: 'patch-config',
                        patch: { $schema: SCHEMA_URL },
                        description: 'Add $schema field',
                    },
                ],
            },
        };
    },
};

export const configVersionRule: DiagnosticRule = {
    id: 'config.version',
    category: 'config',
    name: 'config version',
    requiresConfig: true,
    async check(ctx: DiagnosticContext): Promise<CheckResult> {
        const version = ctx.rawConfig?.$version;
        if (typeof version !== 'number') {
            return {
                ruleId: 'config.version',
                category: 'config',
                name: 'config version',
                status: 'warn',
                message: 'Configuration is missing version information.',
                fixId: FixId.AddConfigVersion,
                fixDescription: 'Add $version field',
            };
        }
        if (version < CURRENT_CONFIG_VERSION) {
            return {
                ruleId: 'config.version',
                category: 'config',
                name: 'config version',
                status: 'warn',
                message: `Configuration version ${version} is outdated (current: ${CURRENT_CONFIG_VERSION}). Migration may be needed.`,
                fixId: FixId.AddConfigVersion,
                fixDescription: `Update $version to ${CURRENT_CONFIG_VERSION}`,
            };
        }
        return {
            ruleId: 'config.version',
            category: 'config',
            name: 'config version',
            status: 'pass',
            message: `Configuration version is ${version}.`,
        };
    },
    async planFix(): Promise<PlanFixResult> {
        return {
            status: 'planned',
            plan: {
                fixId: FixId.AddConfigVersion,
                ruleId: 'config.version',
                description: `Update $version to ${CURRENT_CONFIG_VERSION}`,
                actions: [
                    {
                        type: 'patch-config',
                        patch: { $version: CURRENT_CONFIG_VERSION },
                        description: `Set $version to ${CURRENT_CONFIG_VERSION}`,
                    },
                ],
            },
        };
    },
};

export const configStyleRule: DiagnosticRule = {
    id: 'config.style',
    category: 'config',
    name: 'style field present',
    requiresConfig: true,
    async check(ctx: DiagnosticContext): Promise<CheckResult> {
        const style = ctx.rawConfig?.style;
        if (!style) {
            return {
                ruleId: 'config.style',
                category: 'config',
                name: 'style field present',
                status: 'warn',
                message: 'style field is missing.',
                fixId: FixId.SetStyle,
                fixDescription: `Set style to "${DEFAULT_CONFIG_STYLE}"`,
            };
        }
        return {
            ruleId: 'config.style',
            category: 'config',
            name: 'style field present',
            status: 'pass',
            message: `style is "${style}".`,
        };
    },
    async planFix(): Promise<PlanFixResult> {
        return {
            status: 'planned',
            plan: {
                fixId: FixId.SetStyle,
                ruleId: 'config.style',
                description: `Set style to "${DEFAULT_CONFIG_STYLE}"`,
                actions: [
                    {
                        type: 'patch-config',
                        patch: { style: DEFAULT_CONFIG_STYLE },
                        description: `Set style to "${DEFAULT_CONFIG_STYLE}"`,
                    },
                ],
            },
        };
    },
};

export const configDeprecatedPluginRule: DiagnosticRule = {
    id: 'config.deprecated-plugin',
    category: 'config',
    name: 'deprecated brutalism plugin',
    requiresConfig: true,
    async check(ctx: DiagnosticContext): Promise<CheckResult> {
        const candidates = Array.from(new Set([ctx.config?.tailwind.config, ...CONFIG_FILES.tailwind].filter(Boolean))) as string[];

        for (const candidate of candidates) {
            const configPath = path.resolve(ctx.cwd, candidate);
            if (!(await ctx.fs.pathExists(configPath))) continue;

            try {
                const stat = await ctx.fs.stat(configPath);
                if (stat.isDirectory()) continue;

                const content = await ctx.fs.readFile(configPath, 'utf-8');
                if (content.includes('brutx-ui-vue/brutalism-plugin') || content.includes('brutx-ui-vue/dist/brutalism-plugin')) {
                    return {
                        ruleId: 'config.deprecated-plugin',
                        category: 'config',
                        name: 'deprecated brutalism plugin',
                        status: 'warn',
                        message: `${candidate} imports the deprecated empty brutalism plugin. Import BrutxUI styles via styles.css or preflight.css instead.`,
                    };
                }
            } catch {
                continue;
            }
        }

        return {
            ruleId: 'config.deprecated-plugin',
            category: 'config',
            name: 'deprecated brutalism plugin',
            status: 'pass',
            message: 'No deprecated brutalism plugin import found.',
        };
    },
};

export const configRules: DiagnosticRule[] = [
    configExistsRule,
    configSchemaRule,
    configVersionRule,
    configStyleRule,
    configDeprecatedPluginRule,
];
