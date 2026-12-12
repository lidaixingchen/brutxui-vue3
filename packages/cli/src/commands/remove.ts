import chalk from 'chalk';
import { confirm } from '@inquirer/prompts';
import type { RemoveOptions } from '../lib/types.js';
import { CliError, mergeDryRun, withAuditLog, ProjectContext } from '../lib/index.js';
import {
    countComponentFiles,
    prepareRemoveComponents,
    removeComponents,
} from '../lib/services/remove-service.js';
import { logger } from '../lib/logger.js';
import { FileTransactionError, formatTransactionCause } from '../lib/transaction-failure.js';

export async function remove(components: string[], options: RemoveOptions): Promise<void> {
    const cwd = options.cwd ?? process.cwd();

    logger.setSilent(options.silent ?? false);

    // 合并全局 dry-run
    const effectiveDryRun = mergeDryRun(options.dryRun);

    await withAuditLog(
        cwd,
        {
            command: 'remove',
            components,
            cwd,
            dryRun: effectiveDryRun,
        },
        () => removeInner(components, { ...options, dryRun: effectiveDryRun }, cwd),
    );
}

async function removeInner(components: string[], options: RemoveOptions, cwd: string): Promise<void> {
    if (components.length === 0) {
        throw new CliError('Please specify at least one component to remove.');
    }

    const context = await ProjectContext.load(cwd);

    const useCache = options.cache !== false;
    const removal = await prepareRemoveComponents(context, components, null, useCache);

    if (removal.notFound.length > 0) {
        logger.warn(`Component(s) not installed: ${removal.notFound.join(', ')}`);
    }

    if (removal.unmanaged.length > 0) {
        logger.warn(`No installation records for: ${removal.unmanaged.join(', ')}. Files were kept. Review them with \`brutx-vue info <component>\` before removing them manually.`);
    }

    if (removal.toRemove.length === 0) {
        logger.info('No components to remove.');
        return;
    }

    // 依赖告警
    for (const [comp, depList] of removal.dependents.entries()) {
        logger.warn(`Warning: ${depList.join(', ')} depends on ${comp}`);
        logger.warn(`Removing it may break these components.`);
        logger.newLine();
    }

    // 依赖检查失败告警（registry 不可达降级提示）
    if (removal.dependencyCheckFailures.length > 0) {
        logger.warn(`Warning: dependency check failed for ${removal.dependencyCheckFailures.length} component(s) — registry may be unreachable. Hidden dependencies could exist for the components being removed: ${removal.dependencyCheckFailures.join(', ')}`);
        logger.newLine();
    }

    if (options.dryRun) {
        logger.newLine();
        logger.bold('[Dry Run] Would remove:');
        logger.newLine();

        // 各组件文件计数相互独立，并行执行避免组件较多时逐个串行等待；
        // 单个组件计数失败（权限不足等真实错误）降级为 null 提示，不中断其余组件的 dry-run 展示
        const retainedPaths = removal.confirmation.retainedPaths;
        const fileCounts = await Promise.all(
            removal.toRemove.map(async (comp) => ({
                comp,
                fileCount: await countComponentFiles(context, comp, retainedPaths).then(count => count ?? 0).catch(() => null),
            })),
        );

        for (const { comp, fileCount } of fileCounts) {
            if (fileCount !== null) {
                logger.log(`  ${chalk.red('●')} ${comp} (${fileCount} file${fileCount !== 1 ? 's' : ''})`);
            } else {
                // 计数失败也显示该组件，避免 dry-run 结果与真实删除行为不一致
                logger.warn(`  ${chalk.red('●')} ${comp} (file count unavailable — will be removed)`);
            }
        }

        if (removal.orphanedFiles.length > 0) {
            logger.newLine();
            logger.log(`  ${chalk.yellow('Orphaned files:')}`);
            for (const f of removal.orphanedFiles) {
                logger.log(`    ${chalk.dim(f)}`);
            }
        }

        logger.newLine();
        return;
    }

    if (!options.yes) {
        const confirmed = await confirm({
            message: `Remove ${removal.toRemove.length} component(s): ${removal.toRemove.join(', ')}?`,
            default: false,
        });

        if (!confirmed) {
            logger.info('Removal cancelled.');
            return;
        }
    }

    let removeOrphaned = true;
    if (removal.orphanedFiles.length > 0 && !options.yes) {
        removeOrphaned = await confirm({
            message: `Remove ${removal.orphanedFiles.length} orphaned file(s) no longer referenced by any component?`,
            default: true,
        });
    }

    let totalRemoved: number;
    let orphanedRemoved: number;

    try {
        const result = await removeComponents(
            context,
            removal.toRemove,
            removal.orphanedFiles,
            {
                removeOrphaned,
                confirmation: removal.confirmation,
                onRemoveComponent: (componentName, fileCount) => {
                    logger.info(`Removing ${componentName} (${fileCount} files)...`);
                },
            }
        );
        totalRemoved = result.totalRemoved;
        orphanedRemoved = result.orphanedRemoved;
    } catch (error) {
        if (!(error instanceof FileTransactionError) || (error.code === 'ACTION_CONFLICT' && !error.transaction)) throw error;

        let message: string;
        if (error.committed) {
            message = `Components were removed, but transaction cleanup failed: ${error.message}`;
        } else if (error.rollbackFailures?.length) {
            message = `Failed to remove components. Rollback failed for: ${error.rollbackFailures.join(', ')}.`;
        } else if (error.transaction) {
            const rollbackMessage = formatTransactionCause(error.rollbackError);
            message = `Failed to remove components. Rollback did not complete: ${rollbackMessage}`;
        } else {
            message = 'Failed to remove components. Rolled back file changes.';
        }
        throw new CliError(message, {
            code: 'WRITE_FAILED',
            cause: error,
        });
    }

    if (!removeOrphaned) {
        logger.info('Keeping orphaned files.');
    }

    logger.newLine();
    logger.success(`Removed ${totalRemoved} file(s) and ${orphanedRemoved} orphaned file(s).`);
}
