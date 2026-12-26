import { spawn } from 'child_process';
import { StringDecoder } from 'string_decoder';
import { OperationCancelled, withOperationCancellation } from './operation-cancellation.js';
import { isCaretPackageSpec } from './package-spec.js';
import { hasForegroundTerminal, spawnTerminalProcess } from './terminal-process.js';

export interface RunProcessOptions {
    cwd?: string;
    env?: NodeJS.ProcessEnv;
    packageInstall?: boolean;
    /** 子进程 stdio 策略：'inherit' 直接透传；'pipe' 时通过 onStdout/onStderr 转发（stdin 仍继承） */
    stdio?: 'inherit' | 'pipe';
    onStdout?: (line: string) => void;
    onStderr?: (line: string) => void;
}

interface LineEmitter {
    (chunk: Buffer): void;
    /** 流结束时补发末尾无换行的残行 */
    flush(): void;
}

/**
 * 将流式 chunk 按换行符拆成完整行逐个回调；最后一个不完整行暂存，
 * 由 flush 在流结束时调用以输出结尾无换行的残行。
 *
 * 已知限制：以 \r 结尾的进度类输出（长时间无换行）会一直暂存到换行/close 才回调；
 * 当前 pipe 调用方（包管理器安装）在非 TTY 下无此类输出，如需支持可对 \r 结尾行即时回调。
 */
function makeLineEmitter(onLine?: (line: string) => void): LineEmitter {
    // StringDecoder 保持跨 chunk 解码状态：多字节字符（如中文路径/日志）拆到
    // 相邻 chunk 边界时，先到的半截字节不会变成 U+FFFD 替换符
    const decoder = new StringDecoder('utf8');
    let pending = '';
    const emit = (line: string): void => {
        if (onLine) onLine(line.trimEnd());
    };
    const emitter = ((chunk: Buffer): void => {
        pending += decoder.write(chunk);
        let idx: number;
        while ((idx = pending.indexOf('\n')) !== -1) {
            emit(pending.slice(0, idx));
            pending = pending.slice(idx + 1);
        }
    }) as LineEmitter;
    emitter.flush = (): void => {
        pending += decoder.end();
        if (pending.length > 0) {
            emit(pending);
            pending = '';
        }
    };
    return emitter;
}

const SHELL_METACHARS_PATTERN = /[&|<>^%\r\n]/;
const CHILD_TERMINATION_GRACE_MS = 5000;

export function runProcess(command: string, args: string[], options: RunProcessOptions = {}): Promise<void> {
    const isWindows = process.platform === 'win32';
    const { cwd, env = process.env, stdio = 'inherit', onStdout, onStderr } = options;

    const isDependency = (arg: string) => options.packageInstall && isCaretPackageSpec(arg);
    const invalidArgument = args.find(arg => SHELL_METACHARS_PATTERN.test(arg) && !isDependency(arg));
    if (SHELL_METACHARS_PATTERN.test(command) || invalidArgument !== undefined) {
        const offending = SHELL_METACHARS_PATTERN.test(command) ? `command "${command}"` : `arg "${invalidArgument}"`;
        return Promise.reject(new Error(`Command or arguments contain invalid shell metacharacters (${offending})`));
    }

    // cmd.exe 中用引号保留版本范围的 ^，直接传递 argv 的平台使用原始包名。
    const processArgs = isWindows ? args.map(arg => isDependency(arg) ? `"${arg}"` : arg) : args;
    const useTerminalJob = !isWindows && hasForegroundTerminal();
    const useDetachedGroup = !isWindows && !useTerminalJob;
    return withOperationCancellation((start, cancel) => new Promise<void>((resolve, reject) => {
        const cancellation = start();
        cancellation.throwIfAborted();
        let processError: Error | undefined;
        let interruption: OperationCancelled | undefined;
        let forceKillTimer: ReturnType<typeof setTimeout> | undefined;
        let terminalGroup: number | undefined;
        let terminalInterrupted = false;
        let terminalResult: { code: number | null; signal: NodeJS.Signals | null } | undefined;
        const spawnOptions = {
            cwd,
            shell: isWindows,
            detached: useDetachedGroup,
            env,
        };
        const terminal = useTerminalJob ? spawnTerminalProcess(command, processArgs, {
            ...spawnOptions, stdio,
        }, ({ group, interrupt, error, result }) => {
            if (error) processError ??= Object.assign(new Error(error.message), { code: error.code });
            if (result) terminalResult = result;
            if (interrupt && !cancellation.aborted) {
                terminalInterrupted = true;
                cancel('SIGINT');
            }
            if (group) {
                terminalGroup = group;
                if (cancellation.aborted) stopChild(cancellation.reason as OperationCancelled, !terminalInterrupted);
                terminal?.start(!cancellation.aborted);
            }
        }) : undefined;
        const child = terminal?.child ?? spawn(command, processArgs, {
            ...spawnOptions, stdio: stdio === 'pipe' ? ['inherit', 'pipe', 'pipe'] : 'inherit',
        });

        // 按行缓冲后回调：chunk 边界不一定在行尾，逐块 trimEnd 会在长行被截断时
        // 误删行内空白，且每次 chunk 都追加换行会打散原本多行的输出
        let stdoutEmitter: LineEmitter | undefined;
        let stderrEmitter: LineEmitter | undefined;
        if (stdio === 'pipe') {
            stdoutEmitter = makeLineEmitter(onStdout);
            stderrEmitter = makeLineEmitter(onStderr);
            child.stdout?.on('data', stdoutEmitter);
            child.stderr?.on('data', stderrEmitter);
        }

        const signalChild = (signal: NodeJS.Signals) => {
            try {
                const group = terminalGroup ?? (useDetachedGroup ? child.pid : undefined);
                if (group) process.kill(-group, signal);
                else if (isWindows) child.kill(signal);
            } catch { /* 子进程可能已随终端信号退出 */ }
        };
        const stopChild = (reason: OperationCancelled, forward: boolean) => {
            if (useTerminalJob && !terminalGroup) return;
            if (forward) signalChild(reason.signal);
            forceKillTimer = setTimeout(() => {
                forceKillTimer = undefined;
                signalChild('SIGKILL');
            }, CHILD_TERMINATION_GRACE_MS);
            forceKillTimer.unref?.();
        };
        const onCancel = () => {
            // 已退出的子进程仍需排空输出，其退出结果由 close 结算。
            const childRunning = child.exitCode === null && child.signalCode === null && !processError && !terminalResult;
            if (!childRunning && isWindows) return;
            const reason = cancellation.reason as OperationCancelled;
            if (childRunning) interruption = reason;
            stopChild(reason, !terminalInterrupted);
        };
        cancellation.addEventListener('abort', onCancel, { once: true });

        child.on('error', (err) => {
            processError ??= err;
        });

        child.on('close', (wrapperCode, wrapperSignal) => {
            cancellation.removeEventListener('abort', onCancel);
            if (forceKillTimer) clearTimeout(forceKillTimer);
            if (forceKillTimer && !isWindows) signalChild('SIGKILL');
            const { code, signal } = terminalResult ?? { code: wrapperCode, signal: wrapperSignal };
            // 输出末尾无换行的残行在流结束时补发
            stdoutEmitter?.flush();
            stderrEmitter?.flush();
            if (interruption || processError) {
                reject(interruption ?? processError);
                return;
            }
            // 作业成为前台后，代理初始化期间也可能收到终端 SIGINT。
            if (useTerminalJob && !terminalGroup) {
                const startupInterrupt = new OperationCancelled('SIGINT');
                if (signal === startupInterrupt.signal || code === startupInterrupt.exitCode) {
                    reject(startupInterrupt);
                    return;
                }
            }
            if (signal === 'SIGINT') {
                reject(new Error('Process interrupted by user'));
                return;
            }
            if (signal !== null) {
                // 被非 SIGINT 信号终止时 code 为 null，输出 "exited with code null" 是误导信息
                reject(new Error(`${command} terminated by signal ${signal}`));
                return;
            }
            if (code !== 0) {
                reject(new Error(`${command} exited with code ${code}`));
                return;
            }
            resolve();
        });
    }));
}
