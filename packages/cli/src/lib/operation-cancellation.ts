import { AsyncLocalStorage } from 'node:async_hooks';
import { constants } from 'node:os';

type CancellationSignal = 'SIGINT' | 'SIGTERM';
type StartCancellation = () => AbortSignal;
type CancelOperation = (signal: CancellationSignal) => void;
const SIGNAL_EXIT_CODE_OFFSET = 128;
const operationCancellation = new AsyncLocalStorage<{ start: StartCancellation; cancel: CancelOperation }>();

export class OperationCancelled extends Error {
    readonly exitCode: number;

    constructor(readonly signal: CancellationSignal) {
        super(`Operation interrupted by ${signal}.`);
        this.exitCode = SIGNAL_EXIT_CODE_OFFSET + constants.signals[signal];
    }
}

export function observeOperationCancellation(): AbortSignal | undefined {
    return operationCancellation.getStore()?.start();
}

export async function withOperationCancellation<T>(action: (start: StartCancellation, cancel: CancelOperation) => Promise<T>): Promise<T> {
    const current = operationCancellation.getStore();
    if (current) {
        return action(current.start, current.cancel);
    }

    const controller = new AbortController();
    const cancel: CancelOperation = signal => controller.abort(new OperationCancelled(signal));
    const interrupt = () => cancel('SIGINT');
    const terminate = () => cancel('SIGTERM');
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
        const result = await operationCancellation.run({ start, cancel }, action, start, cancel);
        controller.signal.throwIfAborted();
        return result;
    } finally {
        process.off('SIGINT', interrupt);
        process.off('SIGTERM', terminate);
    }
}
