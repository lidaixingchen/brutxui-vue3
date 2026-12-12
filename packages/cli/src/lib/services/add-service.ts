import type { AddOptions, BrutalistConfig, RegistryItem } from '../types.js';
import { createRegistryDeliveryProjection, projectRegistryFiles, recordDeliveryContent } from '../component-files.js';
import { ProjectContext } from '../project-context.js';
import { FileTransaction } from '../file-transaction.js';
import { formatTransactionCause, settleFailedTransaction, transactionError } from '../transaction-failure.js';
import { CliError } from '../error.js';
import type { FileSystemAdapter } from '../fs/file-system-adapter.js';
import { MergeExecutor } from '../merge/merge-executor.js';
import { RegistryClient } from '../registry-client.js';
import { renderUtilityTemplate } from '../utils-source.js';

export interface ComponentResolutionResult {
    items: RegistryItem[];
    dependencies: string[];
    registrySources: Record<string, string>;
}

export interface EnsureUtilsFileResult {
    path: string;
    created: boolean;
}

export interface ComponentFileWriteCallbacks {
    onProgress?: (result: { item: RegistryItem; index: number; total: number }) => void;
    onSkipFile?: (result: { item: RegistryItem; filePath: string }) => void;
    onDryRunFile?: (result: { item: RegistryItem; targetPath: string }) => void;
}

export interface ComponentFileWriteOptions {
    overwrite?: AddOptions['overwrite'];
    merge?: AddOptions['merge'];
    dryRun?: AddOptions['dryRun'];
    callbacks?: ComponentFileWriteCallbacks;
    transaction?: FileTransaction;
}

export interface ComponentFileWriteResult {
    added: string[];
    skipped: string[];
    filesWritten: string[];
    filesByComponent: Record<string, string[]>;
    rollbackCount: number;
    transaction?: FileTransaction;
    rollback: () => Promise<{ rollbackFailures: number }>;
}

export interface ComponentFileWriteFailure {
    committed?: false;
    rollbackFailures: number;
    rollbackFailurePaths?: readonly string[];
    rollbackCount: number;
    transaction?: FileTransaction;
    rollbackError?: unknown;
}

export async function resolveComponents(
    components: string[],
    registry?: string,
    useCache: boolean = true,
    sources?: string[],
    client?: RegistryClient,
): Promise<ComponentResolutionResult> {
    const effectiveClient = client ?? new RegistryClient({
        sources,
        useCache,
    });

    const result = await effectiveClient.resolve(components, {
        sourceOverride: registry,
        useCache,
    });

    return {
        items: [...result.items],
        dependencies: [...result.npmDependencies],
        registrySources: Object.fromEntries(result.hitSources),
    };
}


export async function ensureUtilsFile(
    cwdOrContext: string | ProjectContext,
    config?: BrutalistConfig,
    fsAdapter?: FileSystemAdapter,
    transaction?: FileTransaction
): Promise<EnsureUtilsFileResult> {
    let context: ProjectContext;
    if (cwdOrContext instanceof ProjectContext) {
        context = cwdOrContext;
    } else {
        context = await ProjectContext.loadUninitialized(cwdOrContext, {
            configOverride: config,
            fs: fsAdapter,
        });
    }

    const write = transaction ?? context.createTransaction();
    await write.assertProject(context.cwd, context.fs);
    const finishBatch = write.beginWriteBatch();
    try {
        try {
            await write.prepareProjectWrites();
        } catch (error) {
            const code = (error as NodeJS.ErrnoException)?.code;
            if (!transaction && (code === 'EACCES' || code === 'EPERM' || code === 'EROFS') && !await write.hasProjectWriteLock()) {
                const { path: utilsPath, exists } = await context.resolveProjectUtilityFile();
                if (exists && !await write.hasProjectWriteLock() && await context.fs.pathExists(utilsPath)) {
                    finishBatch();
                    await write.rollback();
                    return { path: utilsPath, created: false };
                }
            }
            throw error;
        }
        const { path: utilsPath, exists } = await context.resolveProjectUtilityFile();
        if (!exists) await write.writeFile(utilsPath, await renderUtilityTemplate(context, utilsPath));
        finishBatch();
        if (!transaction) await write.commit();
        return { path: utilsPath, created: !exists };
    } catch (error) {
        finishBatch();
        if (!transaction) throw await rollbackComponentWrite(write, error, 0);
        throw error;
    }
}

async function rollbackComponentWrite(transaction: FileTransaction, cause: unknown, rollbackCount: number): Promise<Error> {
    const failure = await settleFailedTransaction(transaction);
    if (failure.committed) return transactionError(cause, failure);
    const message = formatTransactionCause(cause);
    const error = cause instanceof CliError
        ? new CliError(message, { code: cause.code, exitCode: cause.exitCode, adviceToStderr: cause.adviceToStderr, cause })
        : new Error(message, { cause });
    return Object.assign(error, {
        committed: failure.committed,
        rollbackFailures: failure.rollbackFailures.length,
        rollbackFailurePaths: failure.rollbackFailures,
        rollbackCount,
        rollbackError: failure.rollbackError,
        transaction: failure.transaction,
    } satisfies ComponentFileWriteFailure);
}

export async function writeComponentFiles(
    context: ProjectContext,
    items: RegistryItem[],
    options: ComponentFileWriteOptions = {},
): Promise<ComponentFileWriteResult> {
    const transaction = options.transaction ?? context.createTransaction();
    const added: string[] = [];
    const skippedSet = new Set<string>();
    const filesWritten: string[] = [];
    const filesByComponent = new Map<string, string[]>();
    let actualWritesCount = 0;
    const mergeExecutor = options.merge ? new MergeExecutor({ fs: context.fs }) : undefined;
    const deliveryProjection = createRegistryDeliveryProjection(context, items);
    const targetContents = new Map<string, string>();

    await transaction.assertProject(context.cwd, context.fs);
    const finishBatch = transaction.beginWriteBatch();
    try {
        if (!mergeExecutor && !options.dryRun && items.length > 0) {
            await transaction.prepareProjectWrites();
        }

        for (let i = 0; i < items.length; i++) {
            const item = items[i];
            options.callbacks?.onProgress?.({ item, index: i, total: items.length });

            let itemAdded = false;
            let itemSkipped = false;
            const projected = await projectRegistryFiles(context, item.files, deliveryProjection(item));

            if (mergeExecutor) {
                const { plan, filesWritten: written } = await mergeExecutor.planAndExecute(
                    context,
                    item.name,
                    item,
                    {
                        dryRun: options.dryRun,
                        deliveryContents: targetContents,
                        transaction,
                    },
                    projected,
                );

                if (!options.dryRun) actualWritesCount += written.length;
                for (const fw of written) {
                    filesWritten.push(fw);
                }
                filesByComponent.set(item.name, written);
                if (plan.mergedFiles > 0 || plan.addedFiles > 0 || plan.files.length > 0) {
                    itemAdded = true;
                }
            } else {
                for (const file of projected) {
                    const { absolutePath: targetPath, registryPath, content } = file;
                    if (await context.fs.pathExists(targetPath) && !options.overwrite) {
                        options.callbacks?.onSkipFile?.({ item, filePath: registryPath });
                        itemSkipped = true;
                        continue;
                    }

                    recordDeliveryContent(targetContents, file, 'add');
                    if (options.dryRun) {
                        options.callbacks?.onDryRunFile?.({ item, targetPath });
                        itemAdded = true;
                        filesWritten.push(targetPath);
                        const dryRunFiles = filesByComponent.get(item.name) ?? [];
                        dryRunFiles.push(targetPath);
                        filesByComponent.set(item.name, dryRunFiles);
                        continue;
                    }

                    await transaction.writeFile(targetPath, content);
                    actualWritesCount++;

                    itemAdded = true;
                    filesWritten.push(targetPath);
                    const componentFiles = filesByComponent.get(item.name) ?? [];
                    componentFiles.push(targetPath);
                    filesByComponent.set(item.name, componentFiles);
                }
            }

            if (itemAdded) {
                added.push(item.name);
            } else if (itemSkipped) {
                skippedSet.add(item.name);
            }
        }
    } catch (writeError) {
        finishBatch();
        throw await rollbackComponentWrite(transaction, writeError, actualWritesCount);
    } finally {
        finishBatch();
    }

    return {
        added,
        skipped: Array.from(skippedSet),
        filesWritten,
        filesByComponent: Object.fromEntries(filesByComponent),
        rollbackCount: 0,
        transaction,
        rollback: async () => {
            const failures = await transaction.rollback();
            return { rollbackFailures: failures.length };
        },
    };
}
