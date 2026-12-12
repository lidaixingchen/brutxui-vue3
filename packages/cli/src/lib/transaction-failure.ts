import { CliError } from './error.js';
import type { FileTransaction } from './file-transaction.js';
import { OperationCancelled } from './operation-cancellation.js';

type RollbackState = {
    committed: false;
    rollbackFailures: readonly string[];
    rollbackError?: unknown;
    transaction?: FileTransaction;
};

type TransactionFailureState = { committed: true; transaction?: FileTransaction } | RollbackState;

export async function settleFailedTransaction(transaction: FileTransaction): Promise<TransactionFailureState> {
    if (transaction.filesCommitted) return { committed: true, transaction };

    try {
        const rollbackFailures = await transaction.rollback();
        return {
            committed: false,
            rollbackFailures,
            ...(rollbackFailures.length ? { transaction } : {}),
        };
    } catch (rollbackError: unknown) {
        return { committed: false, rollbackFailures: [], rollbackError, transaction };
    }
}

export class FileTransactionError extends CliError {
    readonly committed: boolean;
    readonly transaction?: FileTransaction;
    readonly componentFilesCommitted?: boolean;
    readonly previouslyCommittedPaths?: readonly string[];
    readonly rollbackFailures?: readonly string[];
    readonly rollbackError?: unknown;

    constructor(message: string, cause: unknown, failure: TransactionFailureState, completed?: ReadonlySet<string>) {
        const cliCause = cause instanceof CliError ? cause : undefined;
        const paths = completed?.size ? [...completed] : undefined;
        super(paths ? `Earlier changes were committed for: ${paths.join(', ')}. ${message}` : message, {
            code: cliCause?.code ?? 'WRITE_FAILED',
            exitCode: cause instanceof OperationCancelled ? cause.exitCode : cliCause?.exitCode,
            adviceToStderr: cliCause?.adviceToStderr,
            cause,
        });
        this.name = 'FileTransactionError';
        this.committed = failure.committed;
        this.previouslyCommittedPaths = paths;
        this.transaction = failure.transaction;
        if (!failure.committed) {
            this.rollbackFailures = failure.rollbackFailures;
            this.rollbackError = failure.rollbackError;
        }
    }
}

export function formatTransactionCause(error: unknown): string {
    try {
        return String(error instanceof Error ? error.message : error);
    } catch {
        return 'Unknown transaction error';
    }
}

export function transactionError(cause: unknown, failure: TransactionFailureState, completed?: ReadonlySet<string>): FileTransactionError {
    let message = formatTransactionCause(cause);
    if (failure.committed) {
        message = `File changes were committed, but transaction cleanup failed: ${message}`;
    } else if (failure.rollbackFailures.length) {
        message += ` Rollback failed for: ${failure.rollbackFailures.join(', ')}.`;
    } else if (failure.transaction) {
        message += ` Rollback did not complete: ${formatTransactionCause(failure.rollbackError)}`;
    }
    return new FileTransactionError(message, cause, failure, completed);
}

/** 完成回滚时保留调用方原有的异常语义，待恢复时将事务交回调用方。 */
export async function recoverTransaction(transaction: FileTransaction, cause: unknown, completed?: ReadonlySet<string>): Promise<void> {
    const failure = await settleFailedTransaction(transaction);
    if (failure.transaction || (completed?.size && cause instanceof CliError && cause.code === 'WRITE_FAILED')) {
        throw transactionError(cause, failure, completed);
    }
}
