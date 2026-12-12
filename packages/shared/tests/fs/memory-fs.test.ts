import { mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { DiskFileSystemAdapter } from '../../src/fs/disk-fs.js';
import { MemoryFileSystemAdapter } from '../../src/fs/memory-fs.js';

describe('MemoryFileSystemAdapter', () => {
    let vfs: MemoryFileSystemAdapter;

    beforeEach(() => {
        vfs = new MemoryFileSystemAdapter();
    });

    describe('基础读写与目录操作', () => {
        it('按读取编码解码初始文件与写入的字节', async () => {
            const file = '/test/bytes.txt';
            const replacement = '\uFFFD';
            const storage = new MemoryFileSystemAdapter({ [file]: replacement });
            expect(await storage.readFile(file, 'latin1')).toBe(Buffer.from(replacement).toString('latin1'));
            await storage.writeFile(file, 'ff', 'hex');
            expect(await storage.readFile(file, 'utf8')).toBe(replacement);
            expect(await storage.readFile(file, 'hex')).toBe('ff');
        });

        it('能够写入并读取文件内容', async () => {
            await vfs.writeFile('/test/hello.txt', 'Hello World');
            const content = await vfs.readFile('/test/hello.txt');
            expect(content).toBe('Hello World');
        });

        it('能够自动递归创建父级目录', async () => {
            await vfs.writeFile('/nested/deep/path/file.txt', 'nested content');
            expect(await vfs.pathExists('/nested/deep/path/file.txt')).toBe(true);
            expect(await vfs.pathExists('/nested/deep/path')).toBe(true);
            expect(await vfs.pathExists('/nested/deep')).toBe(true);
        });

        it('读取不存在的文件应抛出明确异常', async () => {
            await expect(vfs.readFile('/not-exist.txt')).rejects.toThrow();
        });

        it('能够读写 JSON 数据', async () => {
            const data = { name: 'brutx', version: '1.0.0', features: ['vfs', 'tokens'] };
            await vfs.writeJson('/config.json', data);
            const loaded = await vfs.readJson('/config.json');
            expect(loaded).toEqual(data);
        });
    });

    describe('文件元数据与状态查询 (stat / lstat)', () => {
        it('能够正确判断文件与目录状态', async () => {
            await vfs.writeFile('/a/b/file.ts', 'export const x = 1;');
            const fileStat = await vfs.stat('/a/b/file.ts');
            expect(fileStat.isFile()).toBe(true);
            expect(fileStat.isDirectory()).toBe(false);
            expect(fileStat.size).toBeGreaterThan(0);

            const dirStat = await vfs.stat('/a/b');
            expect(dirStat.isDirectory()).toBe(true);
            expect(dirStat.isFile()).toBe(false);
        });

        it('支持必选的 lstat 契约', async () => {
            await vfs.writeFile('/file.txt', 'content');
            const lstatResult = await vfs.lstat('/file.txt');
            expect(lstatResult.isFile()).toBe(true);
            expect(lstatResult.isSymbolicLink()).toBe(false);
        });
    });

    describe('目录遍历 (readdir)', () => {
        it('支持返回纯文件名列表', async () => {
            await vfs.writeFile('/root/a.txt', 'a');
            await vfs.writeFile('/root/b.txt', 'b');
            await vfs.writeFile('/root/sub/c.txt', 'c');

            const entries = await vfs.readdir('/root');
            expect(entries.sort()).toEqual(['a.txt', 'b.txt', 'sub'].sort());
        });

        it('支持 withFileTypes 返回 FileEntry 结构', async () => {
            await vfs.writeFile('/root/a.txt', 'a');
            await vfs.writeFile('/root/sub/c.txt', 'c');

            const entries = await vfs.readdir('/root', { withFileTypes: true });
            const fileEntry = entries.find(e => e.name === 'a.txt');
            const dirEntry = entries.find(e => e.name === 'sub');

            expect(fileEntry?.isFile()).toBe(true);
            expect(fileEntry?.isDirectory()).toBe(false);
            expect(dirEntry?.isDirectory()).toBe(true);
        });
    });

    describe('文件删除与拷贝 (remove / copy)', () => {
        it('能够删除单个文件', async () => {
            await vfs.writeFile('/temp.txt', 'temp');
            expect(await vfs.pathExists('/temp.txt')).toBe(true);
            await vfs.remove('/temp.txt');
            expect(await vfs.pathExists('/temp.txt')).toBe(false);
        });

        it('能够递归删除目录树', async () => {
            await vfs.writeFile('/dir/a.txt', 'a');
            await vfs.writeFile('/dir/b.txt', 'b');
            await vfs.writeFile('/dir/sub/c.txt', 'c');

            await vfs.remove('/dir', { recursive: true });
            expect(await vfs.pathExists('/dir')).toBe(false);
            expect(await vfs.pathExists('/dir/a.txt')).toBe(false);
            expect(await vfs.pathExists('/dir/sub/c.txt')).toBe(false);
        });

        it('能够拷贝文件到目标位置', async () => {
            await vfs.writeFile('/src/file.txt', 'original');
            await vfs.copy('/src/file.txt', '/dest/file.txt');
            expect(await vfs.readFile('/dest/file.txt')).toBe('original');
        });

        it.each([false, true])('复制目录和独立链接时与磁盘适配器一致（verbatimSymlinks=%s）', async (verbatimSymlinks) => {
            const sandbox = await mkdtemp(path.join(tmpdir(), 'brutx-memory-copy-'));
            try {
                const source = path.join(sandbox, 'source');
                const destination = path.join(sandbox, 'destination');
                const nestedLink = path.join(source, 'nested', 'Alias');
                const missingLink = path.join(source, 'Missing');
                const directoryLink = path.join(sandbox, 'directory-link');
                const standaloneLink = path.join(sandbox, 'standalone-link');
                const options = verbatimSymlinks ? { verbatimSymlinks } : undefined;
                const copy = async (fs: DiskFileSystemAdapter | MemoryFileSystemAdapter, createLink: typeof vfs.symlink) => {
                    await fs.writeFile(path.join(source, 'Target'), 'content');
                    await fs.ensureDir(path.dirname(nestedLink));
                    await createLink('../Target', nestedLink);
                    await createLink('absent', missingLink);
                    await createLink(source, directoryLink);
                    await fs.copy(source, destination, options);
                    await fs.copy(directoryLink, standaloneLink, options);
                    const copiedLink = path.join(destination, 'nested', 'Alias');
                    return {
                        copiesAreLinks: await Promise.all([copiedLink, path.join(destination, 'Missing'), standaloneLink]
                            .map(async filename => (await fs.lstat(filename)).isSymbolicLink())),
                        linkUsesCopiedTarget: await fs.realpath(copiedLink) === await fs.realpath(path.join(destination, 'Target')),
                        directoryLinkContents: await fs.readFile(path.join(standaloneLink, 'Target')),
                    };
                };
                const disk = await copy(new DiskFileSystemAdapter(), symlink);
                expect(await copy(vfs, vfs.symlink.bind(vfs))).toEqual(disk);
                expect(disk).toEqual({
                    copiesAreLinks: [true, true, true],
                    linkUsesCopiedTarget: verbatimSymlinks,
                    directoryLinkContents: 'content',
                });
            } finally {
                await rm(sandbox, { recursive: true, force: true });
            }
        });

        it('按适配器平台解析复制后的相对链接', async () => {
            const fs = new MemoryFileSystemAdapter({}, { platform: 'win32' });
            await fs.writeFile('C:/source/Target', 'original');
            await fs.symlink('Target', 'C:/source/Alias');
            await fs.copy('C:/source', 'C:/destination');
            await fs.writeFile('C:/destination/Target', 'updated');

            expect((await fs.lstat('C:/destination/Alias')).isSymbolicLink()).toBe(true);
            expect(await fs.readFile('C:/destination/Alias')).toBe('original');
        });
    });

    describe('高级特性与测试沙箱支撑 (mkdtemp / symlink / dump)', () => {
        it('支持必选的 mkdtemp 契约创建唯一临时目录', async () => {
            const tempDir1 = await vfs.mkdtemp('/tmp/brutx-');
            const tempDir2 = await vfs.mkdtemp('/tmp/brutx-');

            expect(tempDir1).not.toBe(tempDir2);
            expect(tempDir1).toContain('/tmp/brutx-');
            expect(await vfs.pathExists(tempDir1)).toBe(true);
        });

        it('临时目录分配跳过已有的目录、文件和失效链接', async () => {
            const timestamp = Date.now();
            const clock = vi.spyOn(Date, 'now').mockReturnValue(timestamp);
            try {
                const prefix = '/tmp/brutx-';
                const candidate = (index: number) => `${prefix}${timestamp}-${index}`;
                await vfs.writeFile(`${candidate(0)}/retained.txt`, 'old contents');
                await vfs.writeFile(candidate(1), 'file contents');
                await vfs.symlink('/missing', candidate(2));

                const directories = await Promise.all([vfs.mkdtemp(prefix), vfs.mkdtemp(prefix)]);
                expect(new Set(directories).size).toBe(directories.length);
                for (const directory of directories) {
                    expect(await vfs.readdir(directory)).toEqual([]);
                }
                expect(await vfs.readFile(`${candidate(0)}/retained.txt`)).toBe('old contents');
                expect(await vfs.readFile(candidate(1))).toBe('file contents');
                expect((await vfs.lstat(candidate(2))).isSymbolicLink()).toBe(true);
            } finally {
                clock.mockRestore();
            }
        });

        it('通过符号链接父目录分配临时目录时检查实际位置的占用', async () => {
            const timestamp = Date.now();
            const clock = vi.spyOn(Date, 'now').mockReturnValue(timestamp);
            try {
                const existing = `/real/temp-${timestamp}-0`;
                await vfs.writeFile(`${existing}/retained.txt`, 'old contents');
                await vfs.symlink('/real', '/alias');

                const directory = await vfs.mkdtemp('/alias/temp-');
                expect(await vfs.readdir(directory)).toEqual([]);
                expect(await vfs.readFile(`${existing}/retained.txt`)).toBe('old contents');
            } finally {
                clock.mockRestore();
            }
        });

        it('支持符号链接模拟与 realpath 解析', async () => {
            await vfs.writeFile('/real/target.txt', 'target content');
            await vfs.symlink('/real/target.txt', '/links/link.txt');

            const linkStat = await vfs.lstat('/links/link.txt');
            expect(linkStat.isSymbolicLink()).toBe(true);

            const realPath = await vfs.realpath('/links/link.txt');
            expect(realPath.replace(/\\/g, '/')).toContain('/real/target.txt');
        });

        it('支持构造预置文件与 dump 快照导出', async () => {
            const initial = {
                '/app/package.json': '{"name":"demo"}',
                '/app/src/index.ts': 'console.log(1)',
            };
            const customVfs = new MemoryFileSystemAdapter(initial);
            expect(await customVfs.readFile('/app/package.json')).toBe('{"name":"demo"}');

            const snapshot = customVfs.dump();
            const pkgKey = Object.keys(snapshot).find(k => k.endsWith('/app/package.json'));
            expect(pkgKey).toBeDefined();
            expect(snapshot[pkgKey!]).toBe('{"name":"demo"}');
        });

        it('写入 Uint8Array 后外部修改不会影响内部存储', async () => {
            const buffer = new Uint8Array([1, 2, 3]);
            await vfs.writeFile('/binary.dat', buffer);
            buffer[0] = 99; // 外部修改

            const readBack = await vfs.readFile('/binary.dat');
            expect(readBack).toBe('\x01\x02\x03');
        });

        it('readdir 访问不存在目录抛出 ENOENT，访问文件抛出 ENOTDIR', async () => {
            await expect(vfs.readdir('/non-existent-dir')).rejects.toThrow('ENOENT');

            await vfs.writeFile('/plain-file.txt', 'content');
            await expect(vfs.readdir('/plain-file.txt')).rejects.toThrow('ENOTDIR');
        });

        it('支持 rename 文件与目录并原子移动子树', async () => {
            await vfs.writeFile('/old-dir/sub/file.txt', 'hello');
            await vfs.rename('/old-dir', '/new-dir');

            expect(await vfs.pathExists('/old-dir')).toBe(false);
            expect(await vfs.pathExists('/old-dir/sub/file.txt')).toBe(false);
            expect(await vfs.pathExists('/new-dir/sub/file.txt')).toBe(true);
            expect(await vfs.readFile('/new-dir/sub/file.txt')).toBe('hello');
        });

        it('删除符号链接时仅删除链接节点本身，保留真实目标', async () => {
            await vfs.writeFile('/real/target.txt', 'target content');
            await vfs.symlink('/real/target.txt', '/links/link.txt');

            expect(await vfs.pathExists('/links/link.txt')).toBe(true);
            await vfs.remove('/links/link.txt');

            expect(await vfs.pathExists('/links/link.txt')).toBe(false);
            expect(await vfs.pathExists('/real/target.txt')).toBe(true);
            expect(await vfs.readFile('/real/target.txt')).toBe('target content');
        });

        it('rename 目标为非空目录抛出 ENOTEMPTY，重命名文件至目录抛出 EISDIR', async () => {
            await vfs.writeFile('/source-dir/a.txt', 'a');
            await vfs.writeFile('/dest-dir/b.txt', 'b');
            await expect(vfs.rename('/source-dir', '/dest-dir')).rejects.toThrow('ENOTEMPTY');

            await vfs.writeFile('/file.txt', 'content');
            await expect(vfs.rename('/file.txt', '/dest-dir')).rejects.toThrow('EISDIR');
        });

        it('显式大小写敏感策略控制', async () => {
            const caseSensitiveFs = new MemoryFileSystemAdapter({}, { caseSensitive: true });
            await caseSensitiveFs.writeFile('/test/File.txt', 'uppercase');
            await caseSensitiveFs.writeFile('/test/file.txt', 'lowercase');

            expect(await caseSensitiveFs.readFile('/test/File.txt')).toBe('uppercase');
            expect(await caseSensitiveFs.readFile('/test/file.txt')).toBe('lowercase');

            const caseInsensitiveFs = new MemoryFileSystemAdapter({}, { caseSensitive: false });
            await caseInsensitiveFs.writeFile('/test/File.txt', 'uppercase');
            await caseInsensitiveFs.writeFile('/test/file.txt', 'lowercase');

            expect(await caseInsensitiveFs.readFile('/test/File.txt')).toBe('lowercase');
            expect(await caseInsensitiveFs.readFile('/test/file.txt')).toBe('lowercase');
        });

        it('POSIX 环境下反斜杠作为文件名合法字符并与正斜杠层级保持独立身份', async () => {
            const posixFs = new MemoryFileSystemAdapter({}, { platform: 'linux', caseSensitive: true });
            await posixFs.writeFile('/workspace/a\\b.md', 'backslash-name');
            await posixFs.writeFile('/workspace/a/b.md', 'nested-name');

            expect(await posixFs.readFile('/workspace/a\\b.md')).toBe('backslash-name');
            expect(await posixFs.readFile('/workspace/a/b.md')).toBe('nested-name');

            const entries = await posixFs.readdir('/workspace');
            expect(entries).toContain('a\\b.md');
            expect(entries).toContain('a');
        });

        it('rename 文件后 readdir 与 realpath 准确返回目标路径的新名称', async () => {
            const fs = new MemoryFileSystemAdapter();
            await fs.writeFile('/cache/item.tmp', 'data');
            await fs.rename('/cache/item.tmp', '/cache/item.json');

            const entries = await fs.readdir('/cache');
            expect(entries).toContain('item.json');
            expect(entries).not.toContain('item.tmp');

            const real = await fs.realpath('/cache/item.json');
            expect(real.endsWith('item.json')).toBe(true);
        });
    });
});
