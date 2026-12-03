import { describe, it, expect, vi } from 'vitest';
import fs from 'fs-extra';
import os from 'node:os';
import path from 'node:path';
import { create } from '../src/commands/create.js';
import { logger } from '../src/lib/logger.js';
import { OperationCancelled } from '../src/lib/operation-cancellation.js';
import { runProcess } from '../src/lib/run-process.js';

vi.mock('../src/lib/run-process.js', () => ({ runProcess: vi.fn() }));

describe('create command', () => {
    it('uses the selected manager for initialization despite the scaffold lockfile', async () => {
        const cwd = await fs.mkdtemp(path.join(os.tmpdir(), 'brutx-create-test-'));
        const project = path.join(cwd, 'app');
        vi.mocked(runProcess).mockImplementationOnce(async () => {
            await fs.outputJson(path.join(project, 'package.json'), { dependencies: { vue: '^3.5.0' } });
            await fs.outputFile(path.join(project, 'src/index.css'), '@import "tailwindcss";\n');
            await fs.outputFile(path.join(project, 'yarn.lock'), '');
        });

        try {
            await create('app', { cwd, packageManager: 'bun' });

            expect(runProcess).toHaveBeenCalledTimes(3);
            expect(runProcess).toHaveBeenNthCalledWith(1, 'npm', expect.arrayContaining(['create', 'app']), { cwd });
            expect(runProcess).toHaveBeenNthCalledWith(2, 'bun', ['install'], { cwd: project });
            expect(runProcess).toHaveBeenNthCalledWith(3, 'bun', expect.arrayContaining(['add', 'reka-ui']), expect.objectContaining({ cwd: project }));
        } finally {
            vi.mocked(runProcess).mockReset();
            await fs.remove(cwd);
        }
    });

    it('removes the interrupted scaffold and permits a retry under the same project name', async () => {
        const cwd = await fs.mkdtemp(path.join(os.tmpdir(), 'brutx-create-test-'));
        const project = path.join(cwd, 'app');
        const interrupted = new OperationCancelled('SIGINT');
        vi.mocked(runProcess).mockImplementationOnce(async () => {
            await fs.outputFile(path.join(project, 'incomplete.txt'), 'partial');
            throw interrupted;
        });
        try {
            await expect(create('app', { cwd })).rejects.toBe(interrupted);
            expect(await fs.readdir(cwd)).toEqual([]);

            vi.mocked(runProcess).mockImplementationOnce(async () => {
                await fs.outputJson(path.join(project, 'package.json'), { dependencies: { vue: '^3.5.0' } });
                await fs.outputFile(path.join(project, 'src/index.css'), '@import "tailwindcss";\n');
            });
            await create('app', { cwd });
            expect(await fs.readdir(cwd)).toEqual(['app']);
            expect(await fs.pathExists(path.join(project, 'components.json'))).toBe(true);
        } finally {
            vi.mocked(runProcess).mockReset();
            await fs.remove(cwd);
        }
    });

    it.each(['install', 'init'])('preserves the scaffold and reports how to resume interrupted %s', async stage => {
        const cwd = await fs.mkdtemp(path.join(os.tmpdir(), 'brutx-create-test-'));
        const project = path.join(cwd, 'app');
        const interrupted = new OperationCancelled('SIGTERM');
        const warn = vi.spyOn(logger, 'warn');
        const processMock = vi.mocked(runProcess).mockImplementationOnce(async () => {
            await fs.outputJson(path.join(project, 'package.json'), { dependencies: { vue: '^3.5.0' } });
            await fs.outputFile(path.join(project, 'src/index.css'), '@import "tailwindcss";\n');
        });
        if (stage === 'init') processMock.mockResolvedValueOnce(undefined);
        processMock.mockRejectedValueOnce(interrupted);
        try {
            await expect(create('app', { cwd, packageManager: 'pnpm' })).rejects.toBe(interrupted);
            expect(await fs.pathExists(path.join(project, 'package.json'))).toBe(true);
            expect(await fs.readdir(cwd)).toEqual(['app']);
            expect(warn).toHaveBeenCalledWith(expect.stringContaining('npx brutx-vue@latest init --yes'));
            if (stage === 'install') expect(warn).toHaveBeenCalledWith(expect.stringContaining('pnpm install'));
        } finally {
            warn.mockRestore();
            processMock.mockReset();
            await fs.remove(cwd);
        }
    });

    it('should reject unsupported project templates before scaffolding', async () => {
        await expect(
            create('demo-app', {
                template: 'react' as never,
                packageManager: 'pnpm',
            }),
        ).rejects.toThrow('Unsupported template: "react"');
    });

    describe('project name validation', () => {
        it('should reject "." and ".." as project names (path traversal)', async () => {
            await expect(create('.', { packageManager: 'pnpm' }))
                .rejects.toThrow('Invalid project name');
            await expect(create('..', { packageManager: 'pnpm' }))
                .rejects.toThrow('Invalid project name');
        });

        it('should reject option-like names starting with "-"', async () => {
            await expect(create('-demo', { packageManager: 'pnpm' }))
                .rejects.toThrow('Invalid project name');
        });

        it('should reject names with illegal characters', async () => {
            await expect(create('my app', { packageManager: 'pnpm' }))
                .rejects.toThrow('Invalid project name');
        });
    });
});
