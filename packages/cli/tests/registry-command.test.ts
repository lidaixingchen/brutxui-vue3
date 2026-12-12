import { CURRENT_CONFIG_VERSION, SCHEMA_URL } from '../src/lib/constants.js';
import { execFileSync } from 'node:child_process';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'fs-extra';
import os from 'os';
import path from 'path';
import { registryAdd, registryRemove, registryList } from '../src/commands/registry.js';
import { DiskFileSystemAdapter } from '../src/lib/fs/disk-fs.js';
import { FileTransactionError } from '../src/lib/transaction-failure.js';

describe('registry command (源管理)', () => {
    let tmpDir: string;

    beforeEach(async () => {
        tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'brutx-reg-cmd-'));
        vi.spyOn(console, 'log').mockImplementation(() => {});
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(async () => {
        vi.restoreAllMocks();
        vi.unstubAllEnvs();
        await fs.remove(tmpDir);
    });

    async function writeConfig(raw: Record<string, unknown>): Promise<void> {
        await fs.writeJson(path.join(tmpDir, 'components.json'), {
            $schema: SCHEMA_URL,
            $version: CURRENT_CONFIG_VERSION,
            style: 'brutalism',
            tailwind: { config: '', css: 'src/index.css' },
            aliases: { components: '@/components', utils: '@/lib/utils', composables: '@/composables' },
            ...raw,
        });
    }

    async function readConfig(): Promise<Record<string, unknown>> {
        return await fs.readJson(path.join(tmpDir, 'components.json')) as Record<string, unknown>;
    }

    it('adds a registry source to components.json registries', async () => {
        await writeConfig({});
        await registryAdd('https://mirror.example.com', { cwd: tmpDir });
        const raw = await readConfig();
        expect(raw.registries).toEqual(['https://mirror.example.com']);
    });

    it.each(['add', 'remove'])('exposes the committed registry %s after a scope release error', async operation => {
        const mirror = 'https://mirror.example.com';
        await writeConfig(operation === 'add' ? {} : { registries: [mirror] });
        const releaseError = new Error('scope release interrupted');
        const removeEntry = DiskFileSystemAdapter.prototype.remove;
        const spy = vi.spyOn(DiskFileSystemAdapter.prototype, 'remove').mockImplementation(async function (this: DiskFileSystemAdapter, file, options) {
            if (file.endsWith('.project')) throw releaseError;
            await removeEntry.call(this, file, options);
        });
        const run = operation === 'add' ? registryAdd : registryRemove;
        const failure = await run(mirror, { cwd: tmpDir }).catch((error: unknown) => error);
        spy.mockRestore();

        expect(failure).toBeInstanceOf(FileTransactionError);
        const { transaction } = failure as FileTransactionError;
        try {
            expect(failure).toMatchObject({ committed: true, transaction: expect.anything(), cause: releaseError });
            expect((await readConfig()).registries).toEqual(operation === 'add' ? [mirror] : undefined);
            expect(await transaction?.hasProjectWriteLock()).toBe(true);
        } finally {
            await transaction?.commit();
        }
        expect(await transaction?.hasProjectWriteLock()).toBe(false);
    });

    it('does not duplicate an existing registry source', async () => {
        await writeConfig({ registries: ['https://mirror.example.com'] });
        await registryAdd('https://mirror.example.com', { cwd: tmpDir });
        const raw = await readConfig();
        expect(raw.registries).toEqual(['https://mirror.example.com']);
    });

    it('appends additional sources without losing existing ones', async () => {
        await writeConfig({ registries: ['https://primary.example.com'] });
        await registryAdd('https://mirror.example.com', { cwd: tmpDir });
        const raw = await readConfig();
        expect(raw.registries).toEqual(['https://primary.example.com', 'https://mirror.example.com']);
    });

    it('preserves simultaneous additions and removals in the project configuration', async () => {
        const retained = 'https://retained.example.com';
        const removed = 'https://old.example.com';
        const added = 'https://new.example.com';
        await writeConfig({ registries: [retained, removed] });

        await Promise.all([
            registryAdd(added, { cwd: tmpDir }),
            registryRemove(removed, { cwd: tmpDir }),
        ]);

        expect((await readConfig()).registries).toEqual([retained, added]);
    });

    it.skipIf(process.platform === 'win32' || process.getuid?.() === 0)('can complete no-op changes in a read-only project', async () => {
        const original = 'https://primary.example.com';
        await writeConfig({ registries: [original] });
        await fs.chmod(tmpDir, 0o500);
        try {
            await registryAdd(original, { cwd: tmpDir });
            await registryRemove('https://absent.example.com', { cwd: tmpDir });
            expect(await fs.readdir(tmpDir)).toEqual(['components.json']);
        } finally {
            await fs.chmod(tmpDir, 0o700);
        }
    });

    it('preserves hard-linked configuration when refusing an atomic replacement', async () => {
        await writeConfig({});
        const configPath = path.join(tmpDir, 'components.json');
        const linked = path.join(tmpDir, 'linked.json');
        await fs.link(configPath, linked);

        await expect(registryAdd('https://example.test', { cwd: tmpDir })).rejects.toThrow('hard-linked configuration');
        expect((await fs.stat(configPath)).ino).toBe((await fs.stat(linked)).ino);
        expect((await readConfig()).registries).toBeUndefined();
    });

    it.skipIf(process.platform === 'win32')('uses the same path boundary for registry plans and writes', async () => {
        await writeConfig({});
        const nested = path.join(tmpDir, 'child');
        await fs.ensureDir(nested);
        await fs.symlink(path.join(tmpDir, 'components.json'), path.join(nested, 'components.json'));
        for (const dryRun of ['0', '1']) {
            vi.stubEnv('BRUTX_DRY_RUN', dryRun);
            await expect(registryAdd('https://example.test', { cwd: nested })).rejects.toMatchObject({ code: 'PATH_UNSAFE' });
        }
        expect((await readConfig()).registries).toBeUndefined();
        expect(await fs.readdir(nested)).toEqual(['components.json']);
    });

    it.skipIf(process.platform !== 'darwin')('preserves file mode, ACL and extended attributes when replacing a config', async () => {
        await writeConfig({});
        const configPath = path.join(tmpDir, 'components.json');
        const attribute = 'com.brutx.config-test';
        await fs.chmod(configPath, 0o640);
        execFileSync('chmod', ['+a', 'nobody deny read', configPath]);
        execFileSync('xattr', ['-w', attribute, 'preserved', configPath]);
        const acl = () => execFileSync('ls', ['-le', configPath], { encoding: 'utf8' }).split('\n').slice(1).join('\n');
        const originalAcl = acl();

        await registryAdd('https://example.test', { cwd: tmpDir });

        expect((await readConfig()).registries).toEqual(['https://example.test']);
        expect(acl()).toBe(originalAcl);
        expect((await fs.stat(configPath)).mode & 0o777).toBe(0o640);
        expect(execFileSync('xattr', ['-p', attribute, configPath], { encoding: 'utf8' }).trim()).toBe('preserved');
    });

    it('removes a registry source from components.json', async () => {
        await writeConfig({ registries: ['https://a.example.com', 'https://b.example.com'] });
        await registryRemove('https://a.example.com', { cwd: tmpDir });
        const raw = await readConfig();
        expect(raw.registries).toEqual(['https://b.example.com']);
    });

    it('deletes registries field when removing the last custom source (restore default)', async () => {
        await writeConfig({ registries: ['https://a.example.com'] });
        await registryRemove('https://a.example.com', { cwd: tmpDir });
        const raw = await readConfig();
        expect(raw.registries).toBeUndefined();
    });

    it('throws CONFIG_NOT_FOUND when components.json is missing', async () => {
        await expect(registryAdd('https://x.example.com', { cwd: tmpDir })).rejects.toMatchObject({
            code: 'CONFIG_NOT_FOUND',
        });
    });

    it('throws when components.json contains malformed JSON', async () => {
        await fs.writeFile(path.join(tmpDir, 'components.json'), '{ "invalid_json": ');
        await expect(registryAdd('https://x.example.com', { cwd: tmpDir })).rejects.toThrow(
            /Failed to parse components\.json/,
        );
    });

    it('throws when components.json is not an object', async () => {
        await fs.writeFile(path.join(tmpDir, 'components.json'), '["not", "an", "object"]');
        await expect(registryAdd('https://x.example.com', { cwd: tmpDir })).rejects.toThrow(
            '"components.json" must be an object.',
        );
    });

    it('throws on empty URL for add', async () => {
        await writeConfig({});
        await expect(registryAdd('   ', { cwd: tmpDir })).rejects.toThrow();
    });

    describe('registryList', () => {
        it('lists default sources without a config', async () => {
            vi.stubEnv('BRUTX_REGISTRY_TOKEN', 'fixture-token');
            // stub fetch 避免真实网络探测
            const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
                ok: true,
                status: 200,
                statusText: 'OK',
            } as Response);
            await registryList({ cwd: tmpDir, json: true });
            expect(console.log).toHaveBeenCalledWith(
                expect.stringContaining('releases/latest/download'),
            );
            expect(fetchSpy).toHaveBeenCalledWith(expect.any(String), { method: 'HEAD', signal: expect.any(AbortSignal) });
            fetchSpy.mockRestore();
        });

        it('keeps credentials until the redirect chain leaves the configured origin', async () => {
            const url = 'https://private.example.com/registry';
            const manifest = 'https://private.example.com/v1/manifest.json';
            const target = 'https://assets.example.com/manifest.json';
            const returning = 'https://private.example.com/public/manifest.json';
            await writeConfig({ registries: [url] });
            vi.stubEnv('BRUTX_REGISTRY_TOKEN', 'fixture-token');
            const headers = { 'X-Registry-Token': 'fixture-custom-token' };
            vi.stubEnv('BRUTX_REGISTRY_HEADERS', JSON.stringify(headers));
            const fetchSpy = vi.spyOn(globalThis, 'fetch')
                .mockResolvedValueOnce(new Response(null, { status: 302, headers: { Location: '/v1/manifest.json' } }))
                .mockResolvedValueOnce(Response.redirect(target))
                .mockResolvedValueOnce(Response.redirect(returning))
                .mockResolvedValueOnce(new Response(null, { status: 200 }));

            await registryList({ cwd: tmpDir, json: true });

            const signal = fetchSpy.mock.calls[0][1]?.signal;
            const head = { method: 'HEAD', redirect: 'manual', signal, headers };
            expect(signal).toBeInstanceOf(AbortSignal);
            expect(fetchSpy).toHaveBeenNthCalledWith(1, `${url}/registry-manifest.json`, head);
            expect(fetchSpy).toHaveBeenNthCalledWith(2, manifest, head);
            expect(fetchSpy).toHaveBeenNthCalledWith(3, target, { ...head, headers: undefined });
            expect(fetchSpy).toHaveBeenNthCalledWith(4, returning, { ...head, headers: undefined });
            expect(console.log).toHaveBeenCalledWith(expect.stringContaining('"reachable": true'));
        });

        it('stops authenticated redirect loops', async () => {
            const url = 'https://private.example.com/registry';
            await writeConfig({ registries: [url] });
            vi.stubEnv('BRUTX_REGISTRY_TOKEN', 'fixture-token');
            const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(
                async () => Response.redirect(`${url}/registry-manifest.json`),
            );

            await registryList({ cwd: tmpDir, json: true });

            expect(console.log).toHaveBeenCalledWith(expect.stringContaining('Too many registry redirects'));
            expect(fetchSpy).toHaveBeenCalledTimes(21);
        });

        it('stops following redirects when the original probe signal aborts', async () => {
            const url = 'https://private.example.com/registry';
            await writeConfig({ registries: [url] });
            vi.stubEnv('BRUTX_REGISTRY_TOKEN', 'fixture-token');
            const controller = new AbortController();
            vi.spyOn(AbortSignal, 'timeout').mockReturnValue(controller.signal);
            const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
                controller.abort(new Error('Probe deadline exceeded'));
                return Response.redirect(`${url}/manifest.json`);
            });

            await registryList({ cwd: tmpDir, json: true });

            expect(console.log).toHaveBeenCalledWith(expect.stringContaining('Probe deadline exceeded'));
            expect(fetchSpy).toHaveBeenCalledOnce();
        });

        it('does not probe network in offline mode (reports skipped)', async () => {
            const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(() => {
                throw new Error('network should not be touched');
            });
            await registryList({ cwd: tmpDir, json: true, offline: true });
            expect(fetchSpy).not.toHaveBeenCalled();
            fetchSpy.mockRestore();
        });

        it('respects BRUTX_OFFLINE=1 env for offline mode', async () => {
            process.env.BRUTX_OFFLINE = '1';
            const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(() => {
                throw new Error('network should not be touched');
            });
            try {
                await registryList({ cwd: tmpDir, json: true });
                expect(fetchSpy).not.toHaveBeenCalled();
            } finally {
                delete process.env.BRUTX_OFFLINE;
                fetchSpy.mockRestore();
            }
        });
    });
});
