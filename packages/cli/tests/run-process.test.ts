import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const EXPECT = '/usr/bin/expect';
const STARTUP_TIMEOUT_SECONDS = 15;
const PROMPT_TIMEOUT_SECONDS = 15;
const INTERACTION_TIMEOUT_SECONDS = 5;
const INTERACTION_PHASES = 2;
const HARNESS_MARGIN_SECONDS = 5;
const MILLISECONDS_PER_SECOND = 1000;
const HARNESS_TIMEOUT_MS = (STARTUP_TIMEOUT_SECONDS + PROMPT_TIMEOUT_SECONDS + INTERACTION_PHASES * INTERACTION_TIMEOUT_SECONDS
    + HARNESS_MARGIN_SECONDS) * MILLISECONDS_PER_SECOND;

describe('runProcess', () => {
    it.runIf(process.platform !== 'win32' && existsSync(EXPECT))('lets a foreground command reopen and read its controlling terminal', { timeout: HARNESS_TIMEOUT_MS }, async () => {
        const program = new URL('../src/lib/run-process.ts', import.meta.url).href;
        const fixture = fileURLToPath(new URL('./fixtures/terminal-read.sh', import.meta.url));
        const argument = '项目目录 (test folder)';
        const previousNodeExecutable = 'project setting';
        const driver = `
            const { runProcess } = await import(process.argv[1]);
            console.log('TERMINAL_DRIVER_READY');
            await runProcess('/bin/sh', [process.argv[2], process.argv[3]], { stdio: 'pipe', onStdout: console.log, onStderr: console.error });
        `;
        const terminal = String.raw`
            proc fail {stage reason} {
                puts stderr "PTY $stage: $reason"
                exit 1
            }
            set timeout ${STARTUP_TIMEOUT_SECONDS}
            spawn -noecho $env(BRUTX_TEST_NODE) --import tsx --input-type=module -e $env(BRUTX_TEST_DRIVER) $env(BRUTX_TEST_PROGRAM) $env(BRUTX_TEST_FIXTURE) $env(BRUTX_TEST_ARGUMENT)
            expect {
                -exact TERMINAL_DRIVER_READY {}
                timeout { fail startup "timed out waiting for the driver to load" }
                eof { fail startup "driver exited before loading" }
            }
            set timeout ${PROMPT_TIMEOUT_SECONDS}
            expect {
                -exact TERMINAL_PROMPT { send "continue\r" }
                timeout { fail prompt "timed out waiting for the foreground command" }
                eof { fail prompt "driver exited before printing the terminal prompt" }
            }
            set timeout ${INTERACTION_TIMEOUT_SECONDS}
            expect {
                -exact "TERMINAL_ANSWER continue" {}
                timeout { fail answer "timed out waiting for the foreground command to read input" }
                eof { fail answer "driver exited before confirming terminal input" }
            }
            expect {
                eof { exit [lindex [wait] 3] }
                timeout { fail shutdown "timed out waiting for the driver to exit" }
            }
        `;
        const child = spawn(EXPECT, ['-c', terminal], {
            env: { ...process.env, BRUTX_TEST_NODE: process.execPath, BRUTX_TEST_DRIVER: driver,
                BRUTX_TEST_PROGRAM: program, BRUTX_TEST_FIXTURE: fixture, BRUTX_TEST_ARGUMENT: argument,
                BRUTX_TERMINAL_NODE: previousNodeExecutable },
            stdio: ['ignore', 'pipe', 'pipe'],
        });
        let output = '';
        child.stderr.on('data', chunk => { output += String(chunk); });
        child.stdout.on('data', chunk => { output += String(chunk); });
        const [code, signal] = await once(child, 'close');
        expect([code, signal], output).toEqual([0, null]);
        expect(output).toContain(`TERMINAL_ARGUMENT ${argument}`);
        expect(output).toContain(`TERMINAL_ENV ${previousNodeExecutable}`);
        expect(output).toContain('TERMINAL_ANSWER continue');
    });
});
