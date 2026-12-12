import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FileTransaction } from '../src/lib/file-transaction.js';
import { DiskFileSystemAdapter } from '../src/lib/fs/disk-fs.js';
import { MemoryFileSystemAdapter } from '../src/lib/fs/memory-fs.js';

describe.each([DiskFileSystemAdapter, MemoryFileSystemAdapter].map(Adapter => ({ name: Adapter.name, Adapter })))('FileTransaction on $name', ({ Adapter }) => {
    let fs: DiskFileSystemAdapter | MemoryFileSystemAdapter;
    let project: string;
    let target: string;
    let child: string;
    let tx: FileTransaction;

    beforeEach(async () => {
        fs = new Adapter();
        project = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'brutx-journal-')));
        target = path.join(project, 'group');
        child = path.join(target, 'A.vue');
        tx = new FileTransaction(fs, project);
    });

    afterEach(async () => {
        vi.restoreAllMocks();
        await tx.rollback();
        await fs.remove(project);
    });

    async function expectRestored() {
        await expect(tx.rollback()).resolves.toEqual([]);
        await expect(tx.hasProjectWriteLock()).resolves.toBe(false);
        await expect(tx.rollback()).resolves.toEqual([]);
    }

    it.each(['text', 'json'] as const)('removes a %s file written over a transient directory', async kind => {
        await tx.ensureDir(target);
        await tx.remove(target);
        if (kind === 'json') await tx.writeJsonAtomically(target, { updated: true });
        else await tx.writeFile(target, 'updated');

        await expectRestored();
        expect(await fs.pathExists(target)).toBe(false);
    });

    it.each(['existing', 'missing'] as const)('recovers the %s child across repeated directory replacements', async state => {
        await fs.ensureDir(target);
        if (state === 'existing') await fs.writeFile(child, 'original');
        await tx.writeFile(child, 'first');
        await tx.remove(target);
        await tx.writeFile(child, 'second');
        await tx.remove(target);
        await tx.writeFile(child, 'third');
        const local = path.join(target, 'local.vue');
        await fs.writeFile(local, 'user edit');

        await expectRestored();
        expect(await fs.readFile(local)).toBe('user edit');
        if (state === 'existing') expect(await fs.readFile(child)).toBe('original');
        else expect(await fs.pathExists(child)).toBe(false);
    });

    it('restores a file after removing a temporary directory tree at the same path', async () => {
        await fs.writeFile(target, 'original');
        await tx.remove(target);
        await tx.writeFile(child, 'intermediate');
        await tx.remove(target);
        await tx.writeFile(target, 'last');

        await expectRestored();
        expect(await fs.readFile(target)).toBe('original');
    });

    it('keeps a user edit in place until a directory replacement conflict is resolved', async () => {
        await fs.ensureDir(target);
        await fs.writeFile(child, 'original');
        await tx.writeFile(child, 'first');
        await tx.remove(target);
        await tx.writeFile(target, 'replacement');
        await fs.writeFile(target, 'user edit');

        await expect(tx.rollback()).resolves.toEqual([target]);
        expect(await fs.readFile(target)).toBe('user edit');
        expect(await tx.hasProjectWriteLock()).toBe(true);
        await fs.remove(target);

        await expectRestored();
        expect(await fs.readFile(child)).toBe('original');
    });

    it('resumes with the pending generation after a child cleanup fails', async () => {
        await fs.ensureDir(target);
        await fs.writeFile(child, 'original');
        await tx.writeFile(child, 'first');
        await tx.remove(target);
        await tx.writeFile(child, 'second');
        const remove = fs.remove.bind(fs);
        const busy = vi.spyOn(fs, 'remove').mockImplementation(async (file, options) => {
            if (file === child) throw new Error('busy');
            await remove(file, options);
        });
        await expect(tx.rollback()).resolves.toEqual([child]);
        expect(await fs.readFile(child)).toBe('second');
        busy.mockRestore();

        await expectRestored();
        expect(await fs.readFile(child)).toBe('original');
    });
});
