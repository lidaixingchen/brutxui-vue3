import { execFile } from 'node:child_process';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';
import fs from 'fs-extra';
import { expect, it } from 'vitest';
import { removeTestProject, runTestProcess, shouldKeepTestProject, useTestProject } from './helpers.js';

const exec = promisify(execFile);
const readyPollMs = 10;
const packageManagerLifetimeSeconds = 60;
const windowsProbe = `
    const { spawn } = require('node:child_process');
    const { writeFileSync } = require('node:fs');
    const child = spawn('ping.exe', ['-t', '127.0.0.1'], { stdio: 'ignore', windowsHide: true });
    child.once('spawn', () => writeFileSync(process.argv[1], String(child.pid)));
`;
const posixProbe = `
    sleep "$1" </dev/null >/dev/null 2>&1 &
    printf '%s' "$!" > "$2"
    wait
`;

async function readProcessId(marker: string, signal: AbortSignal): Promise<number> {
    while (true) {
        const content = await fs.readFile(marker, 'utf-8').catch(error => {
            if (error.code === 'ENOENT') return '';
            throw error;
        });
        if (content) return Number(content);
        await sleep(readyPollMs, undefined, { signal });
    }
}

async function expectPackageManagerStopped(pid: number) {
    try {
        process.kill(pid, 0);
    } catch (error) {
        expect(error).toMatchObject({ code: 'ESRCH' });
        return;
    }

    if (process.platform === 'win32') throw new Error(`Package manager ${pid} is still running`);
    const status = await exec('ps', ['-p', String(pid), '-o', 'stat=']).then(
        ({ stdout }) => stdout.trim(),
        error => {
            if (error.code === 1 && !error.stdout) return '';
            throw error;
        },
    );
    expect(status).toMatch(/^(Z|$)/);
}

it.for(['signal', 'cleanup'])('reaps the command and its package manager on %s', async (trigger, test) => {
    const project = await useTestProject(test);
    const marker = path.join(project.root, 'package-manager.pid');
    const controller = new AbortController();
    const [executable, args]: [string, string[]] = process.platform === 'win32'
        ? [process.execPath, ['-e', windowsProbe, marker]]
        : ['/bin/sh', ['-c', posixProbe, 'package-manager-fixture', String(packageManagerLifetimeSeconds), marker]];
    const execution = runTestProcess(project, executable, args, { signal: controller.signal });
    const packageManagerPid = await readProcessId(marker, test.signal);
    if (trigger === 'signal') {
        controller.abort();
        expect((await execution).code).toBeNull();
        await expectPackageManagerStopped(packageManagerPid);
    }

    await removeTestProject(project);
    expect((await execution).code).toBeNull();
    await expectPackageManagerStopped(packageManagerPid);
    expect(await fs.pathExists(project.root)).toBe(shouldKeepTestProject());
});

const posixExitProbe = `
    sleep "$1" </dev/null >/dev/null 2>&1 &
    printf '%s' "$!" > "$2"
    printf 'output'
    printf 'diagnostic' >&2
    exit "$3"
`;

it.skipIf(process.platform === 'win32').for([0, 7])('reaps orphaned processes and preserves exit code %s', async (code, test) => {
    const project = await useTestProject(test);
    const marker = path.join(project.root, 'package-manager.pid');
    const result = await runTestProcess(project, '/bin/sh', [
        '-c', posixExitProbe, 'package-manager-fixture', String(packageManagerLifetimeSeconds), marker, String(code),
    ]);

    expect(result).toEqual({ code, stdout: 'output', stderr: 'diagnostic' });
    await expectPackageManagerStopped(Number(await fs.readFile(marker, 'utf-8')));
});

const retryAttemptTimeoutMs = 750;
let timedOutProject: string | undefined;
let firstAttemptTimedOut = false;

it('runs a new command in the retry after a timed-out fixture', { timeout: retryAttemptTimeoutMs, retry: 1 }, async test => {
    const project = await useTestProject(test);
    const windows = process.platform === 'win32';
    const shell = windows ? process.env.ComSpec ?? 'cmd.exe' : '/bin/sh';
    if (!timedOutProject) {
        timedOutProject = project.root;
        test.onTestFinished(() => {
            firstAttemptTimedOut = test.signal.aborted;
        });
        const args = windows ? ['/d', '/c', 'ping.exe -t 127.0.0.1'] : ['-c', `sleep ${packageManagerLifetimeSeconds}`];
        throw new Error(`Expected the first command to time out: ${JSON.stringify(await runTestProcess(project, shell, args))}`);
    }

    expect(firstAttemptTimedOut).toBe(true);
    expect(project.root).not.toBe(timedOutProject);
    expect(await fs.pathExists(timedOutProject)).toBe(shouldKeepTestProject());
    const args = windows ? ['/d', '/c', 'echo ok'] : ['-c', 'printf ok'];
    const result = await runTestProcess(project, shell, args);
    expect(result.code).toBe(0);
    expect(result.stdout.trim()).toBe('ok');
});
