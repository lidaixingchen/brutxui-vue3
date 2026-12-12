import { beforeEach, describe, expect, it, vi } from 'vitest';
import { execFileSync, spawn } from 'node:child_process';
import { EventEmitter, once } from 'node:events';
import os from 'os';
import path from 'path';
import fsExtra from 'fs-extra';
import { FileTransaction } from '../src/lib/file-transaction.js';
import { DiskFileSystemAdapter } from '../src/lib/fs/disk-fs.js';
import { MemoryFileSystemAdapter } from '../src/lib/fs/memory-fs.js';

describe('FileTransaction rollback on disk', () => {
    async function withProject(test: (cwd: string) => Promise<void>): Promise<void> {
        const cwd = await fsExtra.mkdtemp(path.join(os.tmpdir(), 'brutx-rollback-'));
        try {
            await test(cwd);
        } finally {
            await fsExtra.remove(cwd);
        }
    }

    it('keeps files that appeared in a directory created by the transaction', async () => {
        await withProject(async cwd => {
            const tx = new FileTransaction(undefined, cwd);
            const group = path.join(cwd, 'components', 'badge');
            const component = path.join(group, 'Badge.vue');
            const userFile = path.join(group, 'LocalEdit.vue');
            await tx.writeFile(component, 'component');
            await fsExtra.writeFile(userFile, 'user data');

            await expect(tx.rollback()).resolves.toEqual([]);
            expect(await fsExtra.pathExists(component)).toBe(false);
            expect(await fsExtra.readFile(userFile, 'utf8')).toBe('user data');
        });
    });

    it.skipIf(process.platform === 'win32')('restores the physical target of a symbolic link', async () => {
        await withProject(async cwd => {
            const tx = new FileTransaction(undefined, cwd);
            const original = path.join(cwd, 'original.vue');
            const alias = path.join(cwd, 'Badge.vue');
            const link = path.relative(cwd, original);
            await fsExtra.writeFile(original, 'original');
            await fsExtra.symlink(link, alias);

            await tx.writeFile(alias, 'updated');
            expect(await fsExtra.readFile(original, 'utf8')).toBe('updated');
            await expect(tx.rollback()).resolves.toEqual([]);
            expect(await fsExtra.readFile(original, 'utf8')).toBe('original');
            expect(await fsExtra.readlink(alias)).toBe(link);
        });
    });

    it('restores binary content through both names of a hard-linked file', async () => {
        await withProject(async cwd => {
            const tx = new FileTransaction(undefined, cwd);
            const alias = path.join(cwd, 'Badge.vue');
            const peer = path.join(cwd, 'peer.vue');
            const original = Buffer.from('00ff8042', 'hex');
            await fsExtra.writeFile(alias, original);
            await fsExtra.link(alias, peer);
            const inode = (await fsExtra.stat(alias)).ino;

            await tx.writeFile(alias, 'updated');
            expect(await fsExtra.readFile(peer, 'utf8')).toBe('updated');
            await expect(tx.rollback()).resolves.toEqual([]);
            expect(await fsExtra.readFile(peer)).toEqual(original);
            expect((await fsExtra.stat(alias)).ino).toBe(inode);
            expect((await fsExtra.stat(peer)).ino).toBe(inode);
        });
    });

    it('keeps a single rollback point when both names of a hard-linked file are modified', async () => {
        await withProject(async cwd => {
            const fs = new DiskFileSystemAdapter();
            const tx = new FileTransaction(fs, cwd);
            const first = path.join(cwd, 'Badge.vue');
            const second = path.join(cwd, 'peer.vue');
            await fsExtra.writeFile(first, 'original');
            await fsExtra.link(first, second);
            await tx.writeFile(first, 'first update');
            await tx.writeFile(second, 'second update');
            const movedFirst = path.join(cwd, 'first.temp');
            const movedSecond = path.join(cwd, 'second.temp');
            await fs.rename(first, movedFirst);
            await fs.rename(second, movedSecond);
            try {
                expect(await tx.rollback()).toHaveLength(1);
            } finally {
                await fs.rename(movedFirst, first);
                await fs.rename(movedSecond, second);
            }
            await expect(tx.rollback()).resolves.toEqual([]);
            expect(await fsExtra.readFile(first, 'utf8')).toBe('original');
            expect(await fsExtra.readFile(second, 'utf8')).toBe('original');
        });
    });

    it.skipIf(process.platform !== 'darwin')('preserves a file ACL and extended attribute on rollback', async () => {
        await withProject(async cwd => {
            const tx = new FileTransaction(undefined, cwd);
            const target = path.join(cwd, 'Badge.vue');
            const attribute = 'user.brutx-rollback';
            const acl = 'nobody deny read';
            await fsExtra.writeFile(target, 'original');
            execFileSync('chmod', ['+a', acl, target]);
            execFileSync('xattr', ['-w', attribute, 'original attribute', target]);

            await tx.writeFile(target, 'updated');
            await expect(tx.rollback()).resolves.toEqual([]);
            expect(await fsExtra.readFile(target, 'utf8')).toBe('original');
            expect(execFileSync('ls', ['-le', target], { encoding: 'utf8' })).toContain(acl);
            expect(execFileSync('xattr', ['-p', attribute, target], { encoding: 'utf8' }).trim()).toBe('original attribute');
        });
    });

    it.skipIf(process.platform !== 'darwin')('reattaches a removed directory with its file metadata and hard links', async () => {
        await withProject(async cwd => {
            const tx = new FileTransaction(undefined, cwd);
            const directory = path.join(cwd, 'badge');
            const original = path.join(directory, 'Badge.vue');
            const peer = path.join(cwd, 'peer.vue');
            const attribute = 'user.brutx-rollback';
            await fsExtra.outputFile(original, 'original');
            const originalMode = 0o700;
            await fsExtra.chmod(directory, originalMode);
            await fsExtra.link(original, peer);
            execFileSync('xattr', ['-w', attribute, 'original attribute', original]);

            await tx.remove(directory);
            await tx.writeFile(path.join(directory, 'Temporary.vue'), 'transaction');
            await fsExtra.writeFile(path.join(directory, 'LocalEdit.vue'), 'user data');
            await expect(tx.rollback()).resolves.toEqual([]);

            expect(await fsExtra.readFile(path.join(directory, 'LocalEdit.vue'), 'utf8')).toBe('user data');
            expect(await fsExtra.pathExists(path.join(directory, 'Temporary.vue'))).toBe(false);
            expect((await fsExtra.stat(original)).ino).toBe((await fsExtra.stat(peer)).ino);
            expect((await fsExtra.stat(directory)).mode & 0o777).toBe(originalMode);
            expect(execFileSync('xattr', ['-p', attribute, original], { encoding: 'utf8' }).trim()).toBe('original attribute');
        });
    });

    it('restores the original file after replacing it with a directory', async () => {
        await withProject(async cwd => {
            const tx = new FileTransaction(undefined, cwd);
            const original = path.join(cwd, 'utils');
            await fsExtra.writeFile(original, 'original file');
            await tx.remove(original);
            await tx.writeFile(path.join(original, 'index.ts'), 'temporary directory');
            await expect(tx.rollback()).resolves.toEqual([]);
            expect(await fsExtra.readFile(original, 'utf8')).toBe('original file');
        });
    });

    it('can remove a parent without recursing after detaching its last child', async () => {
        await withProject(async cwd => {
            const tx = new FileTransaction(undefined, cwd);
            const parent = path.join(cwd, 'components');
            const directory = path.join(parent, 'badge');
            const original = path.join(directory, 'Badge.vue');
            await fsExtra.outputFile(original, 'original file');
            await tx.remove(directory);
            await tx.remove(parent, { recursive: false });
            expect(await fsExtra.pathExists(parent)).toBe(false);
            await expect(tx.rollback()).resolves.toEqual([]);
            expect(await fsExtra.readFile(original, 'utf8')).toBe('original file');
        });
    });

    it.skipIf(process.platform !== 'darwin')('coordinates first writes through differently cased project paths', async () => {
        await withProject(async cwd => {
            const fs = new DiskFileSystemAdapter();
            await fsExtra.writeFile(path.join(cwd, 'Probe'), '');
            const caseInsensitive = await fsExtra.pathExists(path.join(cwd, 'probe'));
            const parent = path.join(await fs.realpath(cwd), 'CaSe');
            const nested = path.join(cwd, 'case', 'nested');
            const creating = Promise.withResolvers<void>();
            const create = Promise.withResolvers<void>();
            const contention = Promise.withResolvers<void>();
            const ensureDir = fs.ensureDir.bind(fs);
            const rename = fs.rename.bind(fs);
            vi.spyOn(fs, 'ensureDir').mockImplementation(async dir => {
                if (dir === parent) {
                    creating.resolve();
                    await create.promise;
                }
                await ensureDir(dir);
            });
            vi.spyOn(fs, 'rename').mockImplementation(async (source, destination) => {
                try {
                    await rename(source, destination);
                } catch (error) {
                    if (path.basename(destination) === 'scopes.lock') contention.resolve();
                    throw error;
                }
            });
            const first = new FileTransaction(fs, parent);
            const second = new FileTransaction(fs, nested);
            const preparing = first.prepareProjectWrites();
            await creating.promise;
            const overlapping = second.prepareProjectWrites();
            void overlapping.catch(() => {});
            try {
                await contention.promise;
                create.resolve();
                await preparing;
                if (caseInsensitive) {
                    await expect(overlapping).rejects.toThrow(/within the scope/);
                } else {
                    await overlapping;
                }
            } finally {
                create.resolve();
                await first.rollback();
                await second.rollback();
            }
        });
    });

    it('shares nested write scopes with a process using a different temporary directory', async () => {
        await withProject(async cwd => {
            const app = path.join(cwd, 'app');
            const processTemp = path.join(cwd, 'process-temp');
            await fsExtra.ensureDir(app);
            await fsExtra.ensureDir(processTemp);
            const file = path.join(app, 'Badge.vue');
            const tx = new FileTransaction(undefined, cwd);
            await tx.writeFile(file, 'parent write');
            const script = `
                import assert from 'node:assert/strict';
                import { FileTransaction } from ${JSON.stringify(new URL('../src/lib/file-transaction.ts', import.meta.url).href)};
                const [project] = process.argv.slice(1);
                const child = new FileTransaction(undefined, project);
                await assert.rejects(child.lockProjectWrites(), /within the scope/);
                assert.deepEqual(await child.rollback(), []);
            `;
            const timeout = 20_000;
            try {
                execFileSync(process.execPath, ['--import', 'tsx', '--input-type=module', '--eval', script, app], {
                    env: { ...process.env, TMPDIR: processTemp, TEMP: processTemp, TMP: processTemp },
                    timeout,
                });
                expect(await fsExtra.readFile(file, 'utf8')).toBe('parent write');
            } finally {
                await expect(tx.rollback()).resolves.toEqual([]);
            }
        });
    }, 25_000);
});

describe('FileTransaction project lock with DiskFS', () => {
    const lockFilename = '.brutx-write.lock';
    const manifestRelativePath = '.brutx/manifest.json';
    const crossProcessTestTimeoutMs = 25_000;
    const contentionObservationMs = 250;
    const transactionScript = `
        import assert from 'node:assert/strict';
        import { once } from 'node:events';
        import fs from 'node:fs';
        import { join } from 'node:path';
        import { setTimeout as delay } from 'node:timers/promises';
        import { FileTransaction } from ${JSON.stringify(new URL('../src/lib/file-transaction.ts', import.meta.url).href)};
        import { updateInstalledComponents } from ${JSON.stringify(new URL('../src/lib/manifest.ts', import.meta.url).href)};
        import { DiskFileSystemAdapter } from ${JSON.stringify(new URL('../src/lib/fs/disk-fs.ts', import.meta.url).href)};
        const [cwd, name, action] = process.argv.slice(1);
        class InterruptedManifestAdapter extends DiskFileSystemAdapter {
            async writeJson(filePath) {
                const continueWrite = once(process, 'message');
                await this.writeFile(filePath, '{');
                process.send('partial-write');
                await continueWrite;
            }
        }
        const transaction = new FileTransaction(action === 'interrupt' ? new InterruptedManifestAdapter() : undefined, cwd);
        const start = once(process, 'message');
        process.send('ready');
        assert.equal((await start)[0], 'start');
        const continueTransaction = name === 'alpha' ? once(process, 'message') : null;
        const lockPath = join(fs.realpathSync(cwd), ${JSON.stringify(lockFilename)});
        const acquisition = transaction.lockProjectWrites();
        if (name === 'beta') {
            const acquiredWhileHeld = await Promise.race([
                acquisition.then(() => true),
                delay(${contentionObservationMs}, false),
            ]);
            assert.equal(acquiredWhileHeld, false);
            process.send('contended');
        }
        await acquisition;
        assert.equal(JSON.parse(fs.readFileSync(lockPath, 'utf8')).pid, process.pid);
        if (action === 'interrupt') {
            await transaction.writeJsonAtomically(join(cwd, ${JSON.stringify(manifestRelativePath)}), { status: 'installed' });
            throw new Error('expected the parent to terminate this process before publication');
        }
        const source = join(cwd, name + '.vue');
        await transaction.writeFile(source, name);
        await updateInstalledComponents(cwd, [{
            item: {
                name,
                type: 'registry:ui',
                integrity: 'registry-' + name,
                dependencies: [],
                registryDependencies: [],
            },
            files: [source],
            registrySource: 'test',
        }], { transaction });
        process.send('staged');
        if (continueTransaction) assert.equal((await continueTransaction)[0], 'finish');
        if (action === 'rollback') assert.deepEqual(await transaction.rollback(), []);
        else await transaction.commit();
        process.disconnect();
    `;

    function startTransaction(cwd: string, name: string, action: 'commit' | 'rollback' | 'interrupt') {
        const processHandle = spawn(
            process.execPath,
            ['--import', 'tsx', '--input-type=module', '--eval', transactionScript, cwd, name, action],
            { stdio: ['ignore', 'ignore', 'pipe', 'ipc'] },
        );
        const messages = new Set<string>();
        const received = new EventEmitter();
        let stderr = '';
        processHandle.stderr.on('data', chunk => { stderr += chunk.toString(); });
        processHandle.on('message', message => {
            if (typeof message !== 'string') return;
            messages.add(message);
            received.emit(message);
        });
        const exit = once(processHandle, 'exit');
        return {
            processHandle,
            messages,
            exit,
            async waitForMessage(message: string) {
                if (messages.has(message)) return;
                await Promise.race([
                    once(received, message),
                    exit.then(([code, signal]) => {
                        throw new Error(`${name} exited (${code ?? signal}) before ${message}\n${stderr}`);
                    }),
                ]);
            },
            async expectSuccess() {
                expect(await exit, stderr).toEqual([0, null]);
            },
        };
    }

    it.each(['commit', 'rollback'] as const)('coordinates manifest writes across Node processes until %s', async (action) => {
        const cwd = await fsExtra.mkdtemp(path.join(os.tmpdir(), 'brutx-file-transaction-'));
        const first = startTransaction(cwd, 'alpha', action);
        const second = startTransaction(cwd, 'beta', 'commit');
        try {
            await Promise.all([first.waitForMessage('ready'), second.waitForMessage('ready')]);
            first.processHandle.send('start');
            await first.waitForMessage('staged');
            const lockPath = path.join(cwd, lockFilename);
            expect((await fsExtra.readJson(lockPath)).pid).toBe(first.processHandle.pid);
            second.processHandle.send('start');
            await second.waitForMessage('contended');
            expect(second.messages.has('staged')).toBe(false);
            expect((await fsExtra.readJson(lockPath)).pid).toBe(first.processHandle.pid);
            expect(await fsExtra.pathExists(path.join(cwd, 'beta.vue'))).toBe(false);

            first.processHandle.send('finish');
            await first.expectSuccess();
            await second.expectSuccess();

            const projectManifest = await fsExtra.readJson(path.join(cwd, manifestRelativePath));
            expect(Object.keys(projectManifest.components).sort()).toEqual(action === 'commit' ? ['alpha', 'beta'] : ['beta']);
            expect(await fsExtra.readFile(path.join(cwd, 'beta.vue'), 'utf-8')).toBe('beta');
            expect(await fsExtra.pathExists(path.join(cwd, 'alpha.vue'))).toBe(action === 'commit');
            expect(await fsExtra.pathExists(lockPath)).toBe(false);
        } finally {
            for (const child of [first, second]) {
                child.processHandle.kill();
                await child.exit;
            }
            await fsExtra.remove(cwd);
        }
    }, crossProcessTestTimeoutMs);

    it('keeps the published manifest readable when a writer is killed before publication', async () => {
        const cwd = await fsExtra.mkdtemp(path.join(os.tmpdir(), 'brutx-file-transaction-'));
        const manifestPath = path.join(cwd, manifestRelativePath);
        const published = { status: 'pending' };
        const writer = startTransaction(cwd, 'interrupted', 'interrupt');
        try {
            await fsExtra.outputJson(manifestPath, published);
            await writer.waitForMessage('ready');
            writer.processHandle.send('start');
            await writer.waitForMessage('partial-write');
            expect(await fsExtra.readJson(manifestPath)).toEqual(published);
            expect(writer.processHandle.kill('SIGKILL')).toBe(true);
            await writer.exit;
            expect(await fsExtra.readJson(manifestPath)).toEqual(published);

            const retry = new FileTransaction(undefined, cwd);
            try {
                await retry.lockProjectWrites();
                await retry.writeJsonAtomically(manifestPath, { status: 'installed' });
                await retry.commit();
            } finally {
                await retry.rollback();
            }
            expect(await fsExtra.readJson(manifestPath)).toEqual({ status: 'installed' });
        } finally {
            writer.processHandle.kill();
            await writer.exit;
            await fsExtra.remove(cwd);
        }
    }, crossProcessTestTimeoutMs);

    it('can roll back a lock acquisition error without creating a missing project', async () => {
        const root = await fsExtra.mkdtemp(path.join(os.tmpdir(), 'brutx-file-transaction-'));
        const cwd = path.join(root, 'missing');
        const transaction = new FileTransaction(undefined, cwd);
        try {
            await expect(transaction.lockProjectWrites()).rejects.toMatchObject({ code: 'ENOENT' });
            await expect(transaction.rollback()).resolves.toEqual([]);
            expect(await fsExtra.readdir(root)).toEqual([]);
        } finally {
            await fsExtra.remove(root);
        }
    });
});

describe('FileTransaction with MemoryFS', () => {
    let fs: MemoryFileSystemAdapter;
    const projectCwd = process.platform === 'win32' ? 'C:/workspace/my-app' : '/workspace/my-app';

    beforeEach(async () => {
        fs = new MemoryFileSystemAdapter();
        await fs.ensureDir(projectCwd);
    });

    it('isolates write locks by adapter for the same virtual project path', async () => {
        const otherFs = new MemoryFileSystemAdapter();
        await otherFs.ensureDir(projectCwd);
        const first = new FileTransaction(fs, projectCwd);
        const second = new FileTransaction(otherFs, projectCwd);

        await first.lockProjectWrites();
        await second.lockProjectWrites();
        await first.rollback();
        await second.commit();
        expect(await fs.readdir(projectCwd)).toEqual([]);
        expect(await otherFs.readdir(projectCwd)).toEqual([]);
    });

    it('holds the project lock while concurrent callers wait for the same rollback', async () => {
        const target = path.join(projectCwd, 'component.vue');
        const first = new FileTransaction(fs, projectCwd);
        await first.lockProjectWrites();
        await first.writeFile(target, 'first');
        const entered = Promise.withResolvers<void>();
        const resume = Promise.withResolvers<void>();
        const remove = fs.remove.bind(fs);
        const calls = vi.spyOn(fs, 'remove').mockImplementation(async (file, options) => {
            if (file === target) {
                entered.resolve();
                await resume.promise;
            }
            return await remove(file, options);
        });
        const readFile = fs.readFile.bind(fs);
        const contention = Promise.withResolvers<void>();
        vi.spyOn(fs, 'readFile').mockImplementation(async (file, encoding) => {
            const content = await readFile(file, encoding);
            if (file.endsWith('.project')) contention.resolve();
            return content;
        });

        const one = first.rollback();
        await entered.promise;
        const two = first.rollback();
        const next = new FileTransaction(fs, projectCwd);
        const acquireNext = next.lockProjectWrites();
        try {
            await Promise.race([contention.promise, acquireNext.then(() => { throw new Error('project lock released before rollback'); })]);
            expect(calls.mock.calls.filter(([file]) => file === target)).toHaveLength(1);
        } finally {
            resume.resolve();
            await Promise.all([one, two]);
            await acquireNext;
        }
        await next.writeFile(target, 'committed');
        await next.commit();
        expect(await fs.readFile(target)).toBe('committed');
    });

    it.each(['commit', 'rollback'] as const)('can retry %s after a transient ownership release failure', async (action) => {
        const first = new FileTransaction(fs, projectCwd);
        await first.lockProjectWrites();
        const remove = fs.remove.bind(fs);
        const claim = path.join(projectCwd, '.brutx-lock-claims', '.brutx-write.lock');
        const fault = vi.spyOn(fs, 'remove').mockImplementation(async (file, options) => {
            if (path.dirname(file) === claim) throw new Error('could not remove owner');
            return await remove(file, options);
        });
        await expect(first[action]()).rejects.toThrow('could not remove owner');
        await expect(first.writeFile(path.join(projectCwd, 'later.vue'), 'unexpected')).rejects.toThrow(/not active/);
        if (action === 'rollback') await expect(first.commit()).rejects.toThrow(/not active/);
        fault.mockRestore();
        await first[action]();

        const next = new FileTransaction(fs, projectCwd);
        await next.lockProjectWrites();
        await next.commit();
        expect(await fs.readdir(projectCwd)).toEqual([]);
    });

    it('restores overwritten files and removes created files on rollback', async () => {
        const transaction = new FileTransaction(fs, projectCwd);
        const existingPath = path.join(projectCwd, 'src', 'existing.ts');
        const createdPath = path.join(projectCwd, 'src', 'created.ts');

        await fs.ensureDir(path.dirname(existingPath));
        await fs.writeFile(existingPath, 'original', 'utf-8');

        await transaction.writeFile(existingPath, 'changed');
        await transaction.writeFile(createdPath, 'created');

        expect(await fs.readFile(existingPath, 'utf-8')).toBe('changed');
        expect(await fs.pathExists(createdPath)).toBe(true);

        await expect(transaction.rollback()).resolves.toEqual([]);

        expect(await fs.readFile(existingPath, 'utf-8')).toBe('original');
        expect(await fs.pathExists(createdPath)).toBe(false);
    });

    it('restores removed directories on rollback', async () => {
        const transaction = new FileTransaction(fs, projectCwd);
        const targetDir = path.join(projectCwd, 'components', 'button');
        const targetFile = path.join(targetDir, 'Button.vue');

        await fs.ensureDir(targetDir);
        await fs.writeFile(targetFile, '<template>Button</template>', 'utf-8');

        await transaction.remove(targetDir);

        expect(await fs.pathExists(targetDir)).toBe(false);

        await expect(transaction.rollback()).resolves.toEqual([]);

        expect(await fs.readFile(targetFile, 'utf-8')).toBe('<template>Button</template>');
    });

    it('removes directories created through ensureDir on rollback', async () => {
        const transaction = new FileTransaction(fs, projectCwd);
        const createdDir = path.join(projectCwd, 'src', 'components', 'ui');

        await transaction.ensureDir(createdDir);

        expect(await fs.pathExists(createdDir)).toBe(true);

        await expect(transaction.rollback()).resolves.toEqual([]);

        expect(await fs.pathExists(createdDir)).toBe(false);
    });

    it('keeps changes after commit and makes rollback a no-op', async () => {
        const transaction = new FileTransaction(fs, projectCwd);
        const targetPath = path.join(projectCwd, 'components.json');

        await transaction.writeJson(targetPath, { style: 'brutalism' }, { spaces: 2 });
        await transaction.commit();

        await expect(transaction.rollback()).resolves.toEqual([]);

        expect(await fs.readJson(targetPath)).toEqual({ style: 'brutalism' });
    });

    it('forbids commit after a successful rollback', async () => {
        const transaction = new FileTransaction(fs, projectCwd);
        const targetPath = path.join(projectCwd, 'components.json');

        await transaction.writeJson(targetPath, { style: 'brutalism' }, { spaces: 2 });
        await expect(transaction.rollback()).resolves.toEqual([]);

        await expect(transaction.commit()).rejects.toThrow(/not active/);
    });

    it('forbids commit after a partial rollback with failures', async () => {
        const transaction = new FileTransaction(fs, projectCwd);
        const existingPath = path.join(projectCwd, 'src', 'a.ts');
        await fs.ensureDir(path.dirname(existingPath));
        await fs.writeFile(existingPath, 'original', 'utf-8');

        await transaction.writeFile(existingPath, 'changed');

        const copySpy = vi.spyOn(fs, 'copy').mockRejectedValue(new Error('memory copy error'));
        const failures = await transaction.rollback();
        copySpy.mockRestore();
        expect(failures.length).toBeGreaterThan(0);

        await expect(transaction.commit()).rejects.toThrow(/not active/);
    });

    it('forbids further writes after a partial rollback with failures', async () => {
        const transaction = new FileTransaction(fs, projectCwd);
        const existingPath = path.join(projectCwd, 'src', 'a.ts');
        await fs.ensureDir(path.dirname(existingPath));
        await fs.writeFile(existingPath, 'original', 'utf-8');

        await transaction.writeFile(existingPath, 'changed');

        const copySpy = vi.spyOn(fs, 'copy').mockRejectedValue(new Error('memory copy error'));
        const failures = await transaction.rollback();
        copySpy.mockRestore();
        expect(failures.length).toBeGreaterThan(0);

        await expect(
            transaction.writeJson(path.join(projectCwd, 'other.json'), { a: 1 }),
        ).rejects.toThrow(/not active/);
    });

    it('retains prior backups when a later snapshot copy fails', async () => {
        const transaction = new FileTransaction(fs, projectCwd);
        const existingPath = path.join(projectCwd, 'src', 'a.ts');
        const secondPath = path.join(projectCwd, 'src', 'b.ts');
        await fs.ensureDir(path.dirname(existingPath));
        await fs.writeFile(existingPath, 'a', 'utf-8');
        await fs.writeFile(secondPath, 'b', 'utf-8');

        await transaction.writeFile(existingPath, 'a1');

        const copySpy = vi.spyOn(fs, 'copy').mockRejectedValue(new Error('disk error'));
        await expect(transaction.writeFile(secondPath, 'b1')).rejects.toThrow('disk error');
        copySpy.mockRestore();

        await expect(transaction.rollback()).resolves.toEqual([]);
        expect(await fs.readFile(existingPath, 'utf-8')).toBe('a');
    });

    it('rejects ensureDir and remove outside project directory', async () => {
        const transaction = new FileTransaction(fs, projectCwd);
        const outsidePath = path.join(projectCwd, '..', 'evil-dir');

        await expect(transaction.ensureDir(outsidePath)).rejects.toThrow(/outside the project directory/);
        await expect(transaction.remove(outsidePath)).rejects.toThrow(/outside the project directory/);
    });
});
