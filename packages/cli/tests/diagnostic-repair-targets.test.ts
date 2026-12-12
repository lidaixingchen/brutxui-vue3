import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DiagnosticEngine, ProjectContext } from '../src/api.js';
import type { RepairAction } from '../src/lib/diagnostics/types.js';
import { MemoryFileSystemAdapter } from '../src/lib/fs/memory-fs.js';

function engineFor(...actions: RepairAction[]) {
    const id = 'custom.targets';
    return new DiagnosticEngine([{
        id, name: id, category: 'custom',
        check: async () => ({ ruleId: id, name: id, status: 'error', message: id, fixId: id }),
        planFix: async () => ({ status: 'planned', plan: { ruleId: id, fixId: id, description: id, actions } }),
    }]);
}

function write(filePath: string, content: string): RepairAction {
    return { type: 'write-file', filePath, content };
}

async function expectConflict(engine: DiagnosticEngine, context: ProjectContext) {
    await expect(engine.previewRepair({ context })).rejects.toMatchObject({ code: 'ACTION_CONFLICT' });
    await expect(engine.repair({ context })).rejects.toMatchObject({ code: 'ACTION_CONFLICT' });
    expect(await context.createTransaction().hasProjectWriteLock()).toBe(false);
}

describe('Diagnostic repair target identity', () => {
    const cwd = path.resolve('/project');

    it('rejects different writes to two hard links before applying either change', async () => {
        const project = await fs.mkdtemp(path.join(os.tmpdir(), 'brutx-repair-links-'));
        const source = path.join(project, 'Source.vue');
        const alias = path.join(project, 'Alias.vue');
        try {
            await fs.writeFile(source, 'original');
            await fs.link(source, alias);
            const context = await ProjectContext.loadUninitialized(project);
            await expectConflict(engineFor(write(source, 'first'), write(alias, 'second')), context);
            expect(await fs.readFile(source, 'utf8')).toBe('original');
        } finally {
            await fs.rm(project, { recursive: true });
        }
    });

    it.each(['remove', 'write', 'ensure'] as const)('protects overlapping targets during %s', async kind => {
        const storage = new MemoryFileSystemAdapter();
        await storage.ensureDir(cwd);
        const context = await ProjectContext.loadUninitialized(cwd, { fs: storage });
        const target = path.join(cwd, 'output');
        const child = path.join(target, 'index.ts');
        const other: RepairAction = kind === 'remove'
            ? { type: 'remove-path', targetPath: target, recursive: true }
            : kind === 'write' ? write(target, 'file') : { type: 'ensure-dir', dirPath: child };
        await expectConflict(engineFor(write(child, 'created'), other), context);
        expect(await storage.pathExists(target)).toBe(false);
    });

    it.each([false, true])('respects the adapter name comparison when caseSensitive=%s', async caseSensitive => {
        const storage = new MemoryFileSystemAdapter({}, { caseSensitive });
        await storage.ensureDir(cwd);
        const context = await ProjectContext.loadUninitialized(cwd, { fs: storage });
        const first = path.join(cwd, 'Alpha.ts');
        const second = path.join(cwd, 'alpha.ts');
        const engine = engineFor(write(first, 'one'), write(second, 'two'));
        if (!caseSensitive) return expectConflict(engine, context);
        const result = await engine.repair({ context });
        expect(result.preview?.fileDiffs).toHaveLength(2);
        expect(await storage.readFile(first)).toBe('one');
        expect(await storage.readFile(second)).toBe('two');
    });
});
