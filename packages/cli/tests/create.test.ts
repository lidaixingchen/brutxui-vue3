import { describe, it, expect, vi } from 'vitest';
import fs from 'fs-extra';
import os from 'node:os';
import path from 'node:path';
import { create } from '../src/commands/create.js';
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
