import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FileTransaction } from '../src/lib/file-transaction.js';
import { MemoryFileSystemAdapter } from '../src/lib/fs/memory-fs.js';
import { isSameWriteTarget, resolveWriteTarget } from '../src/lib/fs/write-target.js';
import { DiskFileSystemAdapter } from '../src/lib/fs/disk-fs.js';

describe('FileTransaction file identity', () => {
    let cwd: string;
    let target: string;
    let peer: string;
    let tx: FileTransaction;

    beforeEach(async () => {
        cwd = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'brutx-identity-')));
        target = path.join(cwd, 'Badge.vue');
        peer = path.join(cwd, 'Peer.vue');
        tx = new FileTransaction(undefined, cwd);
    });

    afterEach(async () => {
        vi.restoreAllMocks();
        vi.unstubAllEnvs();
        await tx.rollback();
        await fs.rm(cwd, { recursive: true });
    });

    it('restores a shared inode through a surviving name while keeping an independent replacement', async () => {
        const moved = path.join(cwd, 'Renamed.vue');
        await fs.writeFile(target, 'original');
        await fs.link(target, peer);
        await tx.writeFile(target, 'first');
        await tx.writeFile(peer, 'second');
        await fs.rename(target, moved);
        await fs.writeFile(target, 'independent');

        await expect(tx.rollback()).resolves.toEqual([]);
        expect(await fs.readFile(target, 'utf8')).toBe('independent');
        expect(await fs.readFile(peer, 'utf8')).toBe('original');
        expect((await fs.stat(peer)).ino).toBe((await fs.stat(moved)).ino);
    });

    it('keeps the backup while the original inode is unavailable at every known name', async () => {
        await fs.writeFile(target, 'original');
        await fs.link(target, peer);
        await tx.writeFile(target, 'first');
        await fs.unlink(target);
        await fs.writeFile(target, 'independent');

        await expect(tx.rollback()).resolves.toEqual([target]);
        expect(await fs.readFile(target, 'utf8')).toBe('independent');
        expect(await tx.hasProjectWriteLock()).toBe(true);
        await fs.unlink(target);
        await fs.link(peer, target);
        await expect(tx.rollback()).resolves.toEqual([]);
        expect(await fs.readFile(peer, 'utf8')).toBe('original');
    });

    it.each(['remove', 'replace', 'remove-peer'] as const)('protects the last name needed for rollback before %s', async operation => {
        await fs.writeFile(target, 'original');
        await fs.link(target, peer);
        await tx.writeFile(target, 'edited');
        const remaining = operation === 'remove-peer' ? peer : target;
        await fs.unlink(remaining === target ? peer : target);

        const change = operation === 'replace' ? tx.writeJsonAtomically(remaining, { updated: true }) : tx.remove(remaining);
        await expect(change).rejects.toMatchObject({ code: 'WRITE_FAILED' });
        await expect(tx.rollback()).resolves.toEqual([]);
        expect(await fs.readFile(remaining, 'utf8')).toBe('original');
        await expect(tx.hasProjectWriteLock()).resolves.toBe(false);
    });

    it.each(['independent', 'linked'] as const)('protects a new %s file at a previously linked path', async kind => {
        const other = path.join(cwd, 'other.vue');
        await fs.writeFile(target, 'original');
        await fs.link(target, peer);
        await tx.writeFile(target, 'first');
        await tx.writeFile(peer, 'second');
        await fs.unlink(target);
        await fs.writeFile(target, 'user content');
        if (kind === 'linked') await fs.link(target, other);

        await expect(tx.writeFile(target, 'third')).rejects.toMatchObject({ code: 'ACTION_CONFLICT' });
        await expect(tx.rollback()).resolves.toEqual([]);
        expect(await fs.readFile(target, 'utf8')).toBe('user content');
        expect(await fs.readFile(peer, 'utf8')).toBe('original');
        if (kind === 'linked') expect(await fs.readFile(other, 'utf8')).toBe('user content');
    });

    it('distinguishes a binary edit from the Unicode replacement character', async () => {
        await fs.mkdir(target);
        await tx.remove(target);
        await tx.writeFile(target, '\uFFFD');
        const userContent = Buffer.from([0xff]);
        await fs.writeFile(target, userContent);
        await expect(tx.rollback()).resolves.toEqual([target]);
        expect(await fs.readFile(target)).toEqual(userContent);
        await fs.unlink(target);
        await expect(tx.rollback()).resolves.toEqual([]);
        expect((await fs.stat(target)).isDirectory()).toBe(true);
    });

    it('restores the original directory name and mode after retrying an aliased child', async ({ skip }) => {
        const group = path.join(cwd, 'Group');
        const alias = path.join(cwd, 'group');
        const originalMode = 0o700;
        await fs.mkdir(group, { mode: originalMode });
        if (!await fs.stat(alias).catch(() => undefined)) return skip();
        const original = await fs.stat(group);
        const child = path.join(alias, 'new.vue');
        await tx.remove(group);
        await tx.writeFile(child, 'temporary');
        const rm = fs.rm.bind(fs);
        const failure = vi.spyOn(fs, 'rm').mockImplementation(async (...args) => {
            if (args[0] === child) throw new Error('busy');
            return rm(...args);
        });
        await expect(tx.rollback()).resolves.toEqual([child]);
        failure.mockRestore();
        await expect(tx.rollback()).resolves.toEqual([]);
        expect(await fs.readdir(cwd)).toEqual(['Group']);
        expect((await fs.stat(group)).mode).toBe(original.mode);
    });

    it.each(['remove', 'replace'] as const)('restores the original timestamp after editing then applying %s', async operation => {
        await fs.writeFile(target, 'original');
        const time = new Date('2020-01-02T03:04:05.000Z');
        await fs.utimes(target, time, time);
        await tx.writeFile(target, 'edited');
        if (operation === 'remove') await tx.remove(target);
        else await tx.writeJsonAtomically(target, { updated: true });
        await expect(tx.rollback()).resolves.toEqual([]);
        expect((await fs.stat(target)).mtime).toEqual(time);
        expect(await fs.readFile(target, 'utf8')).toBe('original');
    });

    it('restores ordinary files with only the runtime on the executable search path', async () => {
        await fs.writeFile(target, 'original');
        vi.stubEnv('PATH', path.join(cwd, 'bin'));
        await tx.writeFile(target, 'updated');
        await expect(tx.rollback()).resolves.toEqual([]);
        expect(await fs.readFile(target, 'utf8')).toBe('original');
    });

    it.each(['EPERM', 'EACCES', 'EIO'])('handles %s when restoring timestamps after the file contents', async code => {
        await fs.writeFile(target, 'original');
        await tx.writeFile(target, 'edited');
        const open = fs.open.bind(fs);
        const fault = vi.spyOn(fs, 'open').mockImplementation(async (...args) => {
            const handle = await open(...args);
            if (args[0] === target) {
                vi.spyOn(handle, 'utimes').mockRejectedValue(Object.assign(new Error(code), { code }));
            }
            return handle;
        });

        await expect(tx.rollback()).resolves.toEqual(code === 'EIO' ? [target] : []);
        expect(await fs.readFile(target, 'utf8')).toBe('original');
        await expect(tx.hasProjectWriteLock()).resolves.toBe(code === 'EIO');
        fault.mockRestore();
        await expect(tx.rollback()).resolves.toEqual([]);
    });

    it.each([
        ['σ.vue', 'ς.vue'], ['groß.vue', 'gross.vue'], ['ﬂ.vue', 'fl.vue'],
        ['I.vue', 'ı.vue'], ['Ä.vue', 'A\u0308.vue'],
    ])('matches future names %s and %s according to the volume', async (name, other) => {
        const left = path.join(cwd, name);
        const right = path.join(cwd, other);
        const disk = new DiskFileSystemAdapter();
        const a = await resolveWriteTarget(left, disk);
        const b = await resolveWriteTarget(right, disk);
        await fs.writeFile(left, 'content');
        expect(isSameWriteTarget(a, b)).toBe(await disk.pathExists(right));
    });

    it('restores binary data in chunks and retries an interrupted transfer from the beginning', async () => {
        const mebibyte = 1024 * 1024;
        const original = Buffer.alloc(mebibyte, 'binary\0data');
        await fs.writeFile(target, original);
        const inode = (await fs.stat(target)).ino;
        await tx.writeFile(target, 'updated');
        const open = fs.open.bind(fs);
        const fault = vi.spyOn(fs, 'open').mockImplementation(async (...args) => {
            const handle = await open(...args);
            if (args[0] === target) {
                vi.spyOn(handle, 'write').mockImplementationOnce(async () => {
                    await handle.writeFile('interrupted');
                    throw new Error('transfer interrupted');
                });
            }
            return handle;
        });
        await expect(tx.rollback()).resolves.toEqual([target]);
        expect(await fs.readFile(target, 'utf8')).toBe('interrupted');
        fault.mockRestore();

        const fullRead = vi.spyOn(fs, 'readFile');
        await expect(tx.rollback()).resolves.toEqual([]);
        expect(fullRead.mock.calls.some(([file]) => String(file).includes('brutx-tx-'))).toBe(false);
        expect((await fs.stat(target)).ino).toBe(inode);
        expect((await fs.readFile(target)).equals(original)).toBe(true);
    });

    it('keeps sparse intervals between and after data blocks', async () => {
        const mebibyte = 1024 * 1024;
        const handle = await fs.open(target, 'w');
        try {
            await handle.write('first');
            await handle.write('last', mebibyte);
            await handle.truncate(2 * mebibyte);
        } finally {
            await handle.close();
        }
        const original = await fs.readFile(target);
        const before = await fs.stat(target);
        await tx.writeFile(target, 'updated');
        await expect(tx.rollback()).resolves.toEqual([]);
        expect((await fs.readFile(target)).equals(original)).toBe(true);
        const dense = path.join(cwd, 'dense');
        await fs.writeFile(dense, original);
        const denseBlocks = (await fs.stat(dense)).blocks;
        if (before.blocks < denseBlocks) expect((await fs.stat(target)).blocks).toBeLessThan(denseBlocks);
    });

    it('preserves the original bytes and mode when an in-place edit is followed by replacement', async () => {
        const mode = 0o640;
        await fs.writeFile(target, 'original');
        await fs.chmod(target, mode);
        const original = await fs.stat(target);
        await tx.writeFile(target, 'intermediate');
        await tx.writeJsonAtomically(target, { value: 'last' });

        await expect(tx.rollback()).resolves.toEqual([]);
        expect(await fs.readFile(target, 'utf8')).toBe('original');
        expect((await fs.stat(target)).mode).toBe(original.mode);
    });
});

describe('FileTransaction name resolution', () => {
    const cwd = path.resolve('/virtual-workspace');
    const original = path.join(cwd, 'Badge.vue');
    const alternate = path.join(cwd, 'badge.vue');

    it.each(['alias', 'loop'])('keeps distinct files when the adjacent directory name is a symlink (%s)', async kind => {
        const storage = new MemoryFileSystemAdapter({ [original]: 'first', [alternate]: 'second' }, { caseSensitive: true });
        const link = path.resolve('/Virtual-workspace');
        await storage.symlink(kind === 'alias' ? cwd : link, link);
        // 通用适配器只提供文件操作，名称规则需要从目录项判断。
        const adapter = new Proxy(storage, { has: (target, property) => property !== 'caseSensitive' && Reflect.has(target, property) });
        const tx = new FileTransaction(adapter, cwd);
        await tx.writeFile(original, 'changed first');
        await tx.writeFile(alternate, 'changed second');
        await expect(tx.rollback()).resolves.toEqual([]);
        expect(await storage.readFile(original)).toBe('first');
        expect(await storage.readFile(alternate)).toBe('second');
    });

    it('preserves the original spelling when removing through an alias', async () => {
        const storage = new MemoryFileSystemAdapter({}, { caseSensitive: false });
        await storage.writeFile(original, 'before');
        const tx = new FileTransaction(storage, cwd);
        await tx.remove(alternate);
        await expect(tx.rollback()).resolves.toEqual([]);
        expect(await storage.readdir(cwd)).toEqual([path.basename(original)]);
    });

    it.each([true, false])('coordinates first writes on a volume with caseSensitive=%s', async caseSensitive => {
        const storage = new MemoryFileSystemAdapter({}, { caseSensitive });
        await storage.ensureDir(cwd);
        const tx = new FileTransaction(storage, cwd);
        const write = storage.writeFile.bind(storage);
        let active = 0;
        let peak = 0;
        vi.spyOn(storage, 'writeFile').mockImplementation(async (file, content, encoding) => {
            if (file !== original && file !== alternate) return write(file, content, encoding);
            peak = Math.max(peak, ++active);
            await nextTurn();
            await write(file, content, encoding);
            active--;
        });

        await Promise.all([tx.writeFile(original, 'one'), tx.writeFile(alternate, 'two')]);
        if (caseSensitive) {
            expect(await storage.readFile(original)).toBe('one');
            expect(await storage.readFile(alternate)).toBe('two');
        } else {
            expect(peak).toBe(1);
            expect(await storage.readFile(original)).toBe(await storage.readFile(alternate));
        }
        await expect(tx.rollback()).resolves.toEqual([]);
        expect(await storage.readdir(cwd)).toEqual([]);
    });
});
