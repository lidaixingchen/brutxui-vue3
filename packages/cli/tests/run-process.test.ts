import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const EXPECT = '/usr/bin/expect';

describe('runProcess', () => {
    it.runIf(process.platform !== 'win32' && existsSync(EXPECT))('lets a foreground command reopen and read its controlling terminal', async () => {
        const program = new URL('../src/lib/run-process.ts', import.meta.url).href;
        const command = [
            'const fs = require("node:fs")',
            'const tty = fs.openSync("/dev/tty", "r+")',
            'fs.writeSync(tty, "TERMINAL_PROMPT\\n")',
            'const input = Buffer.alloc(32)',
            'const size = fs.readSync(tty, input)',
            'console.log("TERMINAL_ANSWER " + input.subarray(0, size).toString().trim())',
        ].join('; ');
        const driver = `
            const { runProcess } = await import(process.argv[1]);
            await runProcess(process.execPath, ['-e', process.argv[2]], { stdio: 'pipe', onStdout: console.log });
        `;
        const terminal = String.raw`
            set timeout 3
            spawn -noecho $env(BRUTX_TEST_NODE) --import tsx --input-type=module -e $env(BRUTX_TEST_DRIVER) $env(BRUTX_TEST_PROGRAM) $env(BRUTX_TEST_COMMAND)
            expect {
                -exact TERMINAL_PROMPT { send "continue\r" }
                timeout { exit 2 }
                eof { exit 3 }
            }
            expect {
                eof { exit [lindex [wait] 3] }
                timeout { exit 4 }
            }
        `;
        const child = spawn(EXPECT, ['-c', terminal], {
            env: { ...process.env, BRUTX_TEST_NODE: process.execPath, BRUTX_TEST_DRIVER: driver,
                BRUTX_TEST_PROGRAM: program, BRUTX_TEST_COMMAND: command },
            stdio: ['ignore', 'pipe', 'pipe'],
        });
        let output = '';
        child.stderr.on('data', chunk => { output += String(chunk); });
        child.stdout.on('data', chunk => { output += String(chunk); });
        const [code, signal] = await once(child, 'close');
        expect([code, signal], output).toEqual([0, null]);
        expect(output).toContain('TERMINAL_ANSWER continue');
    });
});
