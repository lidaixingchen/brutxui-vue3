import { spawn, spawnSync, type ChildProcess, type SpawnOptions } from 'node:child_process';
import { closeSync, openSync } from 'node:fs';
import { createInterface } from 'node:readline';
import type { Readable, Writable } from 'node:stream';

const CONTROL_OUTPUT = 3;
const CONTROL_INPUT = 4;
const COMMAND_STDERR = 5;
const NODE_EXECUTABLE_ENV = 'BRUTX_TERMINAL_NODE';
const FOREGROUND_POLL_MS = 10;
const FOREGROUND_TIMEOUT_MS = 3000;

// fg 将新的作业组置于前台。子进程仍处于调用者的会话，可以重新打开 /dev/tty。
const FOREGROUND_JOB = `
exec ${COMMAND_STDERR}>&2 2>/dev/tty || exit
set -m || exit
"$${NODE_EXECUTABLE_ENV}" --input-type=commonjs -e "$1" 2>&${COMMAND_STDERR} ${COMMAND_STDERR}>&- &
fg %1 >/dev/null
`;

// 前台代理先确认作业组归属，再等待 CLI 放行。其标准流直接交给实际命令。
const TERMINAL_SUPERVISOR = String.raw`
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const { text } = require('node:stream/consumers');
const report = message => fs.writeSync(${CONTROL_OUTPUT}, JSON.stringify(message) + '\n');
let forwardedInterrupt = false;
let cancelled = false;
process.on('SIGINT', () => {
    cancelled = true;
    if (!forwardedInterrupt) {
        forwardedInterrupt = true;
        report({ interrupt: true });
    }
});
process.on('SIGTERM', () => { cancelled = true; });

async function run() {
    report({ group: process.pid });
    const control = fs.createReadStream(null, { fd: ${CONTROL_INPUT}, autoClose: true });
    const request = await text(control);
    if (cancelled || !request) return;
    const { command, args, previousNodeExecutable } = JSON.parse(request);
    if (previousNodeExecutable === undefined) delete process.env.${NODE_EXECUTABLE_ENV};
    else process.env.${NODE_EXECUTABLE_ENV} = previousNodeExecutable;
    const child = spawn(command, args, { stdio: 'inherit', shell: false });
    child.once('error', error => report({ error: { message: error.message, code: error.code } }));
    child.once('close', (code, signal) => {
        report({ result: { code, signal } });
        process.exitCode = code ?? 1;
    });
}

const startedAt = Date.now();
function waitForForeground() {
    const { stdout } = spawnSync('/bin/ps', ['-o', 'pgid=,tpgid=', '-p', String(process.pid)], { encoding: 'utf8' });
    const [group, foreground] = (stdout ?? '').trim().split(/\s+/).map(Number);
    if (group === process.pid && foreground === group) {
        run();
    } else if (Date.now() - startedAt < ${FOREGROUND_TIMEOUT_MS}) {
        setTimeout(waitForForeground, ${FOREGROUND_POLL_MS});
    } else {
        report({ error: { message: 'Could not put the subprocess in the foreground terminal group.' } });
        process.exitCode = 1;
    }
}
waitForForeground();
`;

interface TerminalReport {
    group?: number;
    interrupt?: boolean;
    result?: { code: number | null; signal: NodeJS.Signals | null };
    error?: { message: string; code?: string };
}

export function hasForegroundTerminal(): boolean {
    try {
        closeSync(openSync('/dev/tty', 'r'));
    } catch {
        return false;
    }
    const { stdout } = spawnSync('/bin/ps', ['-o', 'pgid=,tpgid=', '-p', String(process.pid)], { encoding: 'utf8' });
    const [group, foreground] = (stdout ?? '').trim().split(/\s+/).map(Number);
    return group > 0 && group === foreground;
}

export function spawnTerminalProcess(
    command: string,
    args: string[],
    options: SpawnOptions,
    onReport: (report: TerminalReport) => void,
): { child: ChildProcess; start: (run: boolean) => void } {
    const output = options.stdio === 'inherit' ? 'inherit' : 'pipe';
    const env = options.env ?? process.env;
    const child = spawn('/bin/sh', ['-c', FOREGROUND_JOB, 'brutx-terminal', TERMINAL_SUPERVISOR], {
        ...options,
        shell: false,
        env: { ...env, [NODE_EXECUTABLE_ENV]: process.execPath },
        stdio: ['inherit', output, output, 'pipe', 'pipe'],
    });
    const controlInput = child.stdio[CONTROL_INPUT] as Writable;
    controlInput.on('error', () => { /* 前台代理退出时控制管道随之关闭。 */ });
    const controlOutput = createInterface({ input: child.stdio[CONTROL_OUTPUT] as Readable });
    controlOutput.on('line', (line: string) => onReport(JSON.parse(line) as TerminalReport));
    // 前台组就绪后，通过控制管道传递命令及参数，Shell 只负责作业控制。
    const request = JSON.stringify({ command, args, previousNodeExecutable: env[NODE_EXECUTABLE_ENV] });
    return { child, start: run => controlInput.end(run ? request : undefined) };
}
