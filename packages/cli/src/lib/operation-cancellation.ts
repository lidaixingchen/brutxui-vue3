import { AsyncLocalStorage } from 'node:async_hooks';
import { constants } from 'node:os';

type CancellationSignal = 'SIGINT' | 'SIGTERM';
type StartCancellation = () => AbortSignal;
const SIGNAL_EXIT_CODE_OFFSET = 128;
const operationCancellation = new AsyncLocalStorage<StartCancellation>();

export class OperationCancelled extends Error {
    readonly exitCode: number;

    constructor(readonly signal: CancellationSignal) {
        super(`Operation interrupted by ${signal}.`);
        this.exitCode = SIGNAL_EXIT_CODE_OFFSET + constants.signals[signal];
    }
}

export function observeOperationCancellation(): AbortSignal | undefined {
    return operationCancellation.getStore()?.();
}

export async function withOperationCancellation<T>(action: (start: StartCancellation) => Promise<T>): Promise<T> {
    const current = operationCancellation.getStore();
    if (current) {
        return action(current);
    }

    const controller = new AbortController();
    const interrupt = () => controller.abort(new OperationCancelled('SIGINT'));
    const terminate = () => controller.abort(new OperationCancelled('SIGTERM'));
    let listening = false;
    const start = () => {
        // 命令在开始写入或启动子进程时接管信号，作用域保留到收尾完成。
        if (!listening) {
            listening = true;
            process.on('SIGINT', interrupt);
            process.on('SIGTERM', terminate);
        }
        return controller.signal;
    };
    try {
        const result = await operationCancellation.run(start, action, start);
        controller.signal.throwIfAborted();
        return result;
    } finally {
        process.off('SIGINT', interrupt);
        process.off('SIGTERM', terminate);
    }
}
