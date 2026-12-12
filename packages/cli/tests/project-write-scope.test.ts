import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { acquireFileLock } from 'brutx-shared-vue/fs';
import { FileTransaction } from '../src/lib/file-transaction.js';
import { DiskFileSystemAdapter } from '../src/lib/fs/disk-fs.js';
import { MemoryFileSystemAdapter } from '../src/lib/fs/memory-fs.js';

const MEMORY_ROOT = path.resolve('/project');
const PROJECT_LOCK = '.brutx-write.lock';
const SCOPE_LOCK = 'scopes.lock';
const WAIT_TIMEOUT_MS = 1_000;

afterEach(() => vi.restoreAllMocks());

describe('project write scope', () => {
    it.each(['disk', 'memory'] as const)('checks the parent scope before writing a child lock on %s', async mode => {
        const adapter = mode === 'disk' ? new DiskFileSystemAdapter() : new MemoryFileSystemAdapter();
        const root = mode === 'disk' ? await adapter.mkdtemp(path.join(os.tmpdir(), 'brutx-write-scope-')) : MEMORY_ROOT;
        const childProject = path.join(root, 'child');
        const parent = new FileTransaction(adapter, root);
        const child = new FileTransaction(adapter, childProject);
        try {
            await adapter.ensureDir(childProject);
            await parent.lockProjectWrites();
            const open = vi.spyOn(fs, 'openSync');
            const rename = vi.spyOn(adapter, 'rename');
            const childLock = path.join(await adapter.realpath(childProject), PROJECT_LOCK);
            await expect(child.lockProjectWrites()).rejects.toThrow(/within the scope/);
            expect(open.mock.calls.some(([name]) => name === childLock)).toBe(false);
            expect(rename.mock.calls.some(([, name]) => name === path.join(path.dirname(childLock), '.brutx-lock-claims', PROJECT_LOCK))).toBe(false);

            await parent.remove(childProject);
            await expect(parent.rollback()).resolves.toEqual([]);
            await expect(child.lockProjectWrites(AbortSignal.timeout(WAIT_TIMEOUT_MS))).resolves.toBeUndefined();
        } finally {
            await child.rollback();
            await parent.rollback();
            await adapter.remove(root);
        }
    });

    it('leaves scope registration available while a disk lock holder finishes', async () => {
        const adapter = new DiskFileSystemAdapter();
        const root = await adapter.mkdtemp(path.join(os.tmpdir(), 'brutx-write-scope-'));
        const project = path.join(root, 'first');
        const otherProject = path.join(root, 'second');
        const waiting = new FileTransaction(adapter, project);
        const other = new FileTransaction(adapter, otherProject);
        const controller = new AbortController();
        try {
            await adapter.ensureDir(project);
            await adapter.ensureDir(otherProject);
            const holder = await acquireFileLock(path.join(project, PROJECT_LOCK), 'older-writer');
            const attempted = Promise.withResolvers<void>();
            const open = fs.openSync.bind(fs);
            vi.spyOn(fs, 'openSync').mockImplementation((name, flags, mode) => {
                if (path.basename(String(name)) === PROJECT_LOCK) attempted.resolve();
                return open(name, flags, mode);
            });
            const acquiring = waiting.lockProjectWrites(controller.signal);
            void acquiring.catch(() => {});
            try {
                await attempted.promise;
                await other.lockProjectWrites(AbortSignal.timeout(WAIT_TIMEOUT_MS));
            } finally {
                holder.release();
                await acquiring;
            }
        } finally {
            controller.abort();
            await waiting.rollback();
            await other.rollback();
            await adapter.remove(root);
        }
    });

    it('waits for initialization before writing the same project lock', async () => {
        const adapter = new MemoryFileSystemAdapter();
        const project = path.join(MEMORY_ROOT, 'new');
        const initializing = new FileTransaction(adapter, project);
        const writing = new FileTransaction(adapter, project);
        const created = Promise.withResolvers<void>();
        const resume = Promise.withResolvers<void>();
        const attempted = Promise.withResolvers<string>();
        const controller = new AbortController();
        const ensureDir = adapter.ensureDir.bind(adapter);
        const rename = adapter.rename.bind(adapter);
        vi.spyOn(adapter, 'ensureDir').mockImplementation(async directory => {
            await ensureDir(directory);
            if (directory === project) {
                created.resolve();
                await resume.promise;
            }
        });
        const preparing = initializing.prepareProjectWrites();
        await created.promise;
        vi.spyOn(adapter, 'rename').mockImplementation(async (from, to) => {
            const name = path.basename(to);
            if (name === SCOPE_LOCK || name === PROJECT_LOCK) attempted.resolve(name);
            await rename(from, to);
        });
        const acquiring = writing.lockProjectWrites(controller.signal);
        void acquiring.catch(() => {});
        try {
            expect(await attempted.promise).toBe(SCOPE_LOCK);
            resume.resolve();
            await preparing;
            await initializing.commit();
            await acquiring;
        } finally {
            controller.abort();
            resume.resolve();
            await Promise.allSettled([preparing, acquiring]);
            await initializing.rollback();
            await writing.rollback();
        }
    });

    it.each(['scan', 'publish'] as const)('honors cancellation during scope %s', async phase => {
        const adapter = new MemoryFileSystemAdapter();
        await adapter.ensureDir(MEMORY_ROOT);
        const tx = new FileTransaction(adapter, MEMORY_ROOT);
        const controller = new AbortController();
        const reason = new Error('cancel scope registration');
        const readdir = adapter.readdir.bind(adapter);
        const rename = adapter.rename.bind(adapter);
        if (phase === 'scan') {
            vi.spyOn(adapter, 'readdir').mockImplementation(async (directory, options) => {
                const entries = await readdir(directory, options);
                if (path.basename(directory).startsWith('brutx-vue-write-scopes')) controller.abort(reason);
                return entries;
            });
        } else {
            vi.spyOn(adapter, 'rename').mockImplementation(async (from, to) => {
                await rename(from, to);
                if (to.endsWith('.project')) controller.abort(reason);
            });
        }

        try {
            await expect(tx.lockProjectWrites(controller.signal)).rejects.toBe(reason);
            await expect(tx.hasProjectWriteLock()).resolves.toBe(false);
        } finally {
            await tx.rollback();
        }
    });

    it.each(['first', 'second'] as const)('cancels only the %s caller sharing an acquisition', async caller => {
        const adapter = new MemoryFileSystemAdapter();
        await adapter.ensureDir(MEMORY_ROOT);
        const tx = new FileTransaction(adapter, MEMORY_ROOT);
        const controller = new AbortController();
        const reason = new Error('cancel one waiter');
        const first = tx.lockProjectWrites(caller === 'first' ? controller.signal : undefined);
        const second = tx.lockProjectWrites(caller === 'second' ? controller.signal : undefined);
        const [cancelled, remaining] = caller === 'first' ? [first, second] : [second, first];
        controller.abort(reason);

        try {
            await Promise.all([
                expect(cancelled).rejects.toBe(reason),
                expect(remaining).resolves.toBeUndefined(),
            ]);
        } finally {
            await Promise.allSettled([first, second]);
            await tx.rollback();
        }
    });

    it.each(['once', 'persistent'] as const)('recovers a cancelled scope guard release (%s)', async failure => {
        const adapter = new MemoryFileSystemAdapter();
        const otherProject = `${MEMORY_ROOT}-other`;
        await adapter.ensureDir(MEMORY_ROOT);
        await adapter.ensureDir(otherProject);
        const tx = new FileTransaction(adapter, MEMORY_ROOT);
        const other = new FileTransaction(adapter, otherProject);
        const controller = new AbortController();
        const reason = new Error('cancel during scope guard inspection');
        const busy = Object.assign(new Error('scope guard owner is busy'), { code: 'EBUSY' });
        const read = adapter.readFile.bind(adapter);
        const remove = adapter.remove.bind(adapter);
        const inspection = vi.spyOn(adapter, 'readFile').mockImplementation(async (file, encoding) => {
            if (path.basename(file) === SCOPE_LOCK) controller.abort(reason);
            return read(file, encoding);
        });
        let failed = false;
        const fault = vi.spyOn(adapter, 'remove').mockImplementation(async (file, options) => {
            if (path.basename(path.dirname(file)) === SCOPE_LOCK && (!failed || failure === 'persistent')) {
                failed = true;
                throw busy;
            }
            await remove(file, options);
        });

        try {
            await expect(tx.lockProjectWrites(controller.signal)).rejects.toBe(reason);
            expect(failed).toBe(true);
            if (failure === 'persistent') {
                await expect(tx.rollback()).rejects.toBe(busy);
                fault.mockRestore();
            }
            await expect(tx.rollback()).resolves.toEqual([]);
            inspection.mockRestore();
            await expect(other.lockProjectWrites(AbortSignal.timeout(WAIT_TIMEOUT_MS))).resolves.toBeUndefined();
        } finally {
            fault.mockRestore();
            await tx.rollback();
            await other.rollback();
        }
    });

    it('preserves cancellation and lets a joining caller continue after a busy scope claim', async () => {
        const adapter = new MemoryFileSystemAdapter();
        await adapter.ensureDir(MEMORY_ROOT);
        const tx = new FileTransaction(adapter, MEMORY_ROOT);
        const controller = new AbortController();
        const reason = new Error('cancel after publishing project claim');
        const busy = Object.assign(new Error('scope claim is busy'), { code: 'EBUSY' });
        const rename = adapter.rename.bind(adapter);
        const remove = adapter.remove.bind(adapter);
        let cancelledClaim: string | undefined;
        let failed = false;
        vi.spyOn(adapter, 'rename').mockImplementation(async (from, to) => {
            await rename(from, to);
            if (to.endsWith('.project') && !cancelledClaim) {
                cancelledClaim = to;
                controller.abort(reason);
            }
        });
        vi.spyOn(adapter, 'remove').mockImplementation(async (file, options) => {
            if (file === cancelledClaim && !failed) {
                failed = true;
                throw busy;
            }
            await remove(file, options);
        });

        const cancelled = tx.lockProjectWrites(controller.signal);
        const remaining = tx.lockProjectWrites();
        try {
            await Promise.all([
                expect(cancelled).rejects.toBe(reason),
                expect(remaining).resolves.toBeUndefined(),
            ]);
            expect(failed).toBe(true);
        } finally {
            await Promise.allSettled([cancelled, remaining]);
            await tx.rollback();
        }
    });

    it.each(['once', 'persistent'] as const)('can finish after a disk lock release error (%s)', async failure => {
        const adapter = new DiskFileSystemAdapter();
        const root = await adapter.mkdtemp(path.join(os.tmpdir(), 'brutx-write-scope-'));
        const tx = new FileTransaction(adapter, root);
        try {
            await tx.lockProjectWrites();
            const lock = path.join(await adapter.realpath(root), PROJECT_LOCK);
            const unlink = fs.unlinkSync.bind(fs);
            const busy = Object.assign(new Error('busy'), { code: 'EBUSY' });
            let failed = false;
            const fault = vi.spyOn(fs, 'unlinkSync').mockImplementation(name => {
                if (name === lock && (!failed || failure === 'persistent')) {
                    failed = true;
                    throw busy;
                }
                unlink(name);
            });
            try {
                if (failure === 'persistent') {
                    await expect(tx.commit()).rejects.toBe(busy);
                    await expect(tx.hasProjectWriteLock()).resolves.toBe(true);
                } else {
                    await expect(tx.commit()).resolves.toBeUndefined();
                    await expect(tx.hasProjectWriteLock()).resolves.toBe(false);
                }
                expect(failed).toBe(true);
            } finally {
                fault.mockRestore();
            }
            await tx.commit();
            await expect(tx.hasProjectWriteLock()).resolves.toBe(false);
        } finally {
            await tx.rollback();
            await adapter.remove(root);
        }
    });
});
