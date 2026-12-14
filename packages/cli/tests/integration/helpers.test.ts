import { execFile } from 'node:child_process';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';
import fs from 'fs-extra';
import { expect, it } from 'vitest';
import { removeTestProject, runNodeProcess, shouldKeepTestProject, useTestProject } from './helpers.js';

const exec = promisify(execFile);
const readyPollMs = 10;
const packageManagerLifetimeMs = 60_000;
const waitForCleanup = 'setTimeout(() => {}, Number(process.argv[1]))';
const processTreeProbe = `
    const { spawn } = require('node:child_process');
    const { writeFileSync } = require('node:fs');
    const [marker, lifetime, exitCode] = process.argv.slice(1);
    const child = spawn(process.execPath, ['-e', 'setTimeout(() => {}, Number(process.argv[1]))', lifetime], {
        stdio: 'ignore', windowsHide: true,
    });
    child.once('spawn', () => {
        writeFileSync(marker, String(child.pid));
        if (exitCode !== undefined) {
            process.stdout.write('output');
            process.stderr.write('diagnostic');
            process.exitCode = Number(exitCode);
            child.unref();
        }
    });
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

it('passes project paths as literal Node arguments', async test => {
    const project = await useTestProject(test);
    const file = path.join(project.root, 'app folder', 'sample (one).ts');
    const result = await runNodeProcess(project, ['-e', 'process.stdout.write(process.argv[1])', file]);
    expect(result).toEqual({ code: 0, stdout: file, stderr: '' });
});

it.for(['signal', 'cleanup'])('reaps the command and its package manager on %s', async (trigger, test) => {
    const project = await useTestProject(test);
    const marker = path.join(project.root, 'package-manager.pid');
    const controller = new AbortController();
    const args = ['-e', processTreeProbe, marker, String(packageManagerLifetimeMs)];
    const execution = runNodeProcess(project, args, { signal: controller.signal });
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

it.skipIf(process.platform === 'win32').for([0, 7])('reaps orphaned processes and preserves exit code %s', async (code, test) => {
    const project = await useTestProject(test);
    const marker = path.join(project.root, 'package-manager.pid');
    const result = await runNodeProcess(project, [
        '-e', processTreeProbe, marker, String(packageManagerLifetimeMs), String(code),
    ]);

    expect(result).toEqual({ code, stdout: 'output', stderr: 'diagnostic' });
    await expectPackageManagerStopped(Number(await fs.readFile(marker, 'utf-8')));
});

let timedOutProject: string | undefined;
let firstAttemptTimedOut = false;

it('runs a new command in the retry after a timed-out fixture', { retry: 1 }, async test => {
    const project = await useTestProject(test);
    if (!timedOutProject) {
        timedOutProject = project.root;
        test.onTestFinished(() => {
            firstAttemptTimedOut = test.signal.aborted;
        });
        const args = ['-e', waitForCleanup, String(packageManagerLifetimeMs)];
        throw new Error(`Expected the first command to time out: ${JSON.stringify(await runNodeProcess(project, args))}`);
    }

    expect(firstAttemptTimedOut).toBe(true);
    expect(project.root).not.toBe(timedOutProject);
    expect(await fs.pathExists(timedOutProject)).toBe(shouldKeepTestProject());
    const result = await runNodeProcess(project, ['-e', 'console.log("ok")']);
    expect(result.code).toBe(0);
    expect(result.stdout.trim()).toBe('ok');
});
