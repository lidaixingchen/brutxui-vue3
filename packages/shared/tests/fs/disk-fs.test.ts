import { describe, it, expect, afterEach, vi } from 'vitest';
import path from 'node:path';
import os from 'node:os';
import { constants, promises as fs } from 'node:fs';
import { DiskFileSystemAdapter } from '../../src/fs/disk-fs.js';

describe('DiskFileSystemAdapter', () => {
    const diskFs = new DiskFileSystemAdapter();
    let tempDir: string | null = null;

    afterEach(async () => {
        if (tempDir) {
            await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
            tempDir = null;
        }
    });

    it('在目标名已被占用时保留竞争写入的文件', async () => {
        tempDir = await diskFs.mkdtemp(path.join(os.tmpdir(), 'brutx-disk-test-'));
        const target = path.join(tempDir, 'component.vue');
        const link = fs.link.bind(fs);
        const publish = vi.spyOn(fs, 'link').mockImplementationOnce(async (source, destination) => {
            expect(await fs.readFile(source, 'utf-8')).toBe('registry');
            await fs.writeFile(target, 'user');
            await link(source, destination);
        });
        try {
            await expect(diskFs.createFileIfMissing(target, 'registry')).resolves.toBe(false);
            expect(await fs.readFile(target, 'utf-8')).toBe('user');
            expect(await fs.readdir(tempDir)).toEqual(['component.vue']);
        } finally {
            publish.mockRestore();
        }
    });

    it('硬链接不可用时独占复制，并清理复制失败的暂存文件', async () => {
        tempDir = await diskFs.mkdtemp(path.join(os.tmpdir(), 'brutx-disk-test-'));
        const target = path.join(tempDir, 'component.vue');
        const blocked = path.join(tempDir, 'blocked.vue');
        const link = vi.spyOn(fs, 'link').mockRejectedValue(Object.assign(new Error('unsupported'), { code: 'ENOTSUP' }));
        const copy = fs.copyFile.bind(fs);
        const publish = vi.spyOn(fs, 'copyFile').mockImplementation(async (source, destination, mode) => {
            expect(mode).toBe(constants.COPYFILE_EXCL);
            expect(await fs.readFile(source, 'utf-8')).toBe('registry');
            if (destination === blocked) throw Object.assign(new Error('injected copy failure'), { code: 'EIO' });
            await copy(source, destination, mode);
        });
        try {
            await expect(diskFs.createFileIfMissing(target, 'registry')).resolves.toBe(true);
            await fs.writeFile(target, 'user');
            await expect(diskFs.createFileIfMissing(target, 'registry')).resolves.toBe(false);
            await expect(diskFs.createFileIfMissing(blocked, 'registry')).rejects.toMatchObject({ code: 'EIO' });
            expect(await fs.readFile(target, 'utf-8')).toBe('user');
            expect(await fs.readdir(tempDir)).toEqual(['component.vue']);
        } finally {
            publish.mockRestore();
            link.mockRestore();
        }
    });

    it('能够创建临时目录、读写文件与递归确保目录', async () => {
        tempDir = await diskFs.mkdtemp(path.join(os.tmpdir(), 'brutx-disk-test-'));
        expect(await diskFs.pathExists(tempDir)).toBe(true);

        const filePath = path.join(tempDir, 'sub', 'test.json');
        const data = { hello: 'world', ts: 123 };
        await diskFs.writeJson(filePath, data);

        expect(await diskFs.pathExists(filePath)).toBe(true);
        const readData = await diskFs.readJson(filePath);
        expect(readData).toEqual(data);
    });

    it('追加 UTF-8 内容时创建文件并保留已有记录', async () => {
        tempDir = await diskFs.mkdtemp(path.join(os.tmpdir(), 'brutx-disk-test-'));
        const filePath = path.join(tempDir, 'audit.log');

        await diskFs.appendFile(filePath, '安装按钮\n');
        await diskFs.appendFile(filePath, '更新按钮\n');

        await expect(diskFs.readFile(filePath)).resolves.toBe('安装按钮\n更新按钮\n');
    });

    it('支持 lstat 与 stat 查询', async () => {
        tempDir = await diskFs.mkdtemp(path.join(os.tmpdir(), 'brutx-disk-test-'));
        const filePath = path.join(tempDir, 'file.txt');
        await diskFs.writeFile(filePath, 'plain text');

        const fileStat = await diskFs.stat(filePath);
        expect(fileStat.isFile()).toBe(true);
        expect(fileStat.size).toBeGreaterThan(0);

        const fileLstat = await diskFs.lstat(filePath);
        expect(fileLstat.isFile()).toBe(true);
        expect(fileLstat.isSymbolicLink()).toBe(false);
    });

    it('支持 readdir 与 withFileTypes', async () => {
        tempDir = await diskFs.mkdtemp(path.join(os.tmpdir(), 'brutx-disk-test-'));
        await diskFs.writeFile(path.join(tempDir, 'a.txt'), 'a');
        await diskFs.ensureDir(path.join(tempDir, 'sub'));

        const names = await diskFs.readdir(tempDir);
        expect(names.sort()).toEqual(['a.txt', 'sub'].sort());

        const entries = await diskFs.readdir(tempDir, { withFileTypes: true });
        const aEntry = entries.find(e => e.name === 'a.txt');
        const subEntry = entries.find(e => e.name === 'sub');

        expect(aEntry?.isFile()).toBe(true);
        expect(subEntry?.isDirectory()).toBe(true);
    });

    it('支持 copy、remove 与 realpath', async () => {
        tempDir = await diskFs.mkdtemp(path.join(os.tmpdir(), 'brutx-disk-test-'));
        const src = path.join(tempDir, 'source.txt');
        const dest = path.join(tempDir, 'dest.txt');
        await diskFs.writeFile(src, 'content');

        await diskFs.copy(src, dest);
        expect(await diskFs.readFile(dest)).toBe('content');

        const real = await diskFs.realpath(dest);
        expect(real).toBeDefined();

        await diskFs.remove(dest);
        expect(await diskFs.pathExists(dest)).toBe(false);
    });
});
