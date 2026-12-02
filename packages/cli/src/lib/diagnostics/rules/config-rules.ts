import type { CheckResult, DiagnosticContext, DiagnosticRule } from '../types.js';
import { CONFIG_FILE_NAME, missingConfigError } from '../../config.js';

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

export const configRules: DiagnosticRule[] = [configExistsRule];
