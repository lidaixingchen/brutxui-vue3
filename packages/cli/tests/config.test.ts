import { describe, it, expect, beforeEach, vi } from 'vitest';
import path from 'node:path';
import { MemoryFileSystemAdapter } from 'brutx-shared-vue/fs';
import {
    validateBrutalistConfig,
    readConfig,
    readConfigOptional,
} from '../src/lib/config.js';
import { CURRENT_CONFIG_VERSION, SCHEMA_URL } from '../src/lib/constants.js';

const currentConfig = {
    $schema: SCHEMA_URL,
    $version: CURRENT_CONFIG_VERSION,
    style: 'brutalism',
    tailwind: { config: '', css: 'src/app.css' },
    aliases: { components: '@/components', utils: '@/lib/utils', composables: '@/composables' },
};

describe('Config Domain Module', () => {
    let memoryFs: MemoryFileSystemAdapter;

    beforeEach(() => {
        memoryFs = new MemoryFileSystemAdapter();
    });

    describe('validateBrutalistConfig', () => {
        it('throws when config is not an object or is null/array', () => {
            expect(() => validateBrutalistConfig(null)).toThrow(`"components.json" must be an object.`);
            expect(() => validateBrutalistConfig([])).toThrow(`"components.json" must be an object.`);
            expect(() => validateBrutalistConfig('string')).toThrow(`"components.json" must be an object.`);
        });

        it('validates schema, style, tailwind and aliases fields', () => {
            expect(() => validateBrutalistConfig({ ...currentConfig, $schema: 123 })).toThrow('"$schema" must be a non-empty string');
            expect(() => validateBrutalistConfig({ ...currentConfig, style: 123 })).toThrow('"style" must be "brutalism"');
            expect(() => validateBrutalistConfig({ ...currentConfig, tailwind: 'not-obj' })).toThrow('"tailwind" must be an object');
            expect(() => validateBrutalistConfig({ ...currentConfig, aliases: 'not-obj' })).toThrow('"aliases" must be an object');
            expect(() => validateBrutalistConfig({ ...currentConfig, aliases: { ...currentConfig.aliases, locales: 123 } })).toThrow('"aliases.locales" must be a string');
            expect(() => validateBrutalistConfig({ ...currentConfig, aliases: { ...currentConfig.aliases, directives: 123 } })).toThrow('"aliases.directives" must be a string');
        });

        it('validates trustedPublicKeys array and elements', () => {
            expect(() => validateBrutalistConfig({ ...currentConfig, trustedPublicKeys: 'not-array' })).toThrow('"trustedPublicKeys" must be an array');
            expect(() => validateBrutalistConfig({ ...currentConfig, trustedPublicKeys: [{ keyId: '' }] })).toThrow('requires a non-empty "keyId"');
            expect(() => validateBrutalistConfig({ ...currentConfig, trustedPublicKeys: [{ keyId: 'k1', publicKey: '' }] })).toThrow('requires a non-empty "publicKey"');
        });
    });

    describe('readConfig and readConfigOptional', () => {
        it('throws when components.json is missing', async () => {
            await expect(readConfig('/workspace', memoryFs)).rejects.toMatchObject({ code: 'CONFIG_NOT_FOUND' });
            expect(await readConfigOptional('/workspace', memoryFs)).toBeNull();
        });

        it('accepts an absent configuration from an adapter with legacy read errors', async () => {
            vi.spyOn(memoryFs, 'readJson').mockRejectedValue(new Error('No file in this project'));
            await expect(readConfigOptional('/workspace', memoryFs)).resolves.toBeNull();
        });

        it('reports a permission error when the project configuration cannot be read', async () => {
            const denied = Object.assign(new Error('Permission denied'), { code: 'EACCES' });
            vi.spyOn(memoryFs, 'readJson').mockRejectedValue(denied);

            await expect(readConfig('/workspace', memoryFs)).rejects.toMatchObject({
                code: 'CONFIG_INVALID',
                message: expect.stringMatching(/Failed to read components\.json.*Permission denied/),
                cause: denied,
            });
        });

        it('throws on malformed JSON', async () => {
            await memoryFs.writeFile('/workspace/components.json', '{ bad json');
            await expect(readConfigOptional('/workspace', memoryFs)).rejects.toMatchObject({
                code: 'CONFIG_INVALID',
                message: expect.stringContaining(`Failed to parse components.json: invalid JSON in "${path.resolve('/workspace/components.json')}"`),
                cause: expect.any(SyntaxError),
            });
        });

        it.each(['targetPackage', 'caller', 'both'])('keeps the workspace %s dependency policy after config resolution', async installDependenciesTo => {
            const workspace = { mode: 'hybrid', targetPackage: 'apps/web', sharedUtilsPackage: 'packages/shared', installDependenciesTo };
            await memoryFs.writeJson('/workspace/components.json', { ...currentConfig, workspace });

            expect(await readConfig('/workspace', memoryFs)).toMatchObject({ workspace });
        });

        it('reports an invalid workspace install policy with its filename', async () => {
            await memoryFs.writeJson('/workspace/components.json', { ...currentConfig, workspace: { installDependenciesTo: 'other' } });

            await expect(readConfig('/workspace', memoryFs)).rejects.toMatchObject({
                code: 'CONFIG_INVALID',
                message: expect.stringMatching(/components\.json.*workspace\.installDependenciesTo/),
            });
        });

        it.each([
            [{ ...currentConfig, $version: 0 }, '$version'],
            [{ ...currentConfig, $version: undefined }, '$version'],
            [{ ...currentConfig, $version: CURRENT_CONFIG_VERSION + 1 }, '$version'],
            [{ ...currentConfig, tailwind: { config: '' } }, 'tailwind.css'],
            [{ ...currentConfig, tailwind: { css: 'src/app.css' } }, 'tailwind.config'],
            [{ ...currentConfig, aliases: {} }, 'aliases.components'],
            [{ ...currentConfig, sharedBase: 5 }, 'sharedBase'],
            [{ ...currentConfig, workspace: { targetPackage: ' ' } }, 'workspace.targetPackage'],
        ])('rejects incomplete or unsupported settings without editing the file', async (config, field) => {
            const configPath = '/workspace/components.json';
            await memoryFs.writeJson(configPath, config);
            const original = await memoryFs.readFile(configPath, 'utf-8');

            await expect(readConfig('/workspace', memoryFs)).rejects.toMatchObject({
                code: 'CONFIG_INVALID',
                message: expect.stringContaining(`"${field}"`),
            });
            expect(await memoryFs.readFile(configPath, 'utf-8')).toBe(original);
        });

        it('reads valid config and does NOT pollute global signature mode or public keys', async () => {
            const configJson = {
                ...currentConfig,
                style: 'brutalism',
                tailwind: { config: 'tailwind.config.js', css: 'src/app.css' },
                aliases: { components: '@/components', utils: '@/lib/utils', composables: '@/composables' },
                requireSignature: true,
                trustedPublicKeys: [
                    { keyId: 'official-1', publicKey: 'mock-pk-base64' },
                ],
            };

            await memoryFs.writeFile('/workspace/components.json', JSON.stringify(configJson, null, 2));

            const parsed = await readConfig('/workspace', memoryFs);
            expect(parsed.requireSignature).toBe(true);
            expect(parsed.trustedPublicKeys).toHaveLength(1);
            expect(parsed.trustedPublicKeys?.[0].keyId).toBe('official-1');

            // 核心断言：纯函数读取配置不会隐式改变全局状态或环境变量
            expect(process.env.BRUTX_REQUIRE_SIGNATURE).toBeUndefined();
        });

        it('reads locale and directive aliases from components.json', async () => {
            await memoryFs.writeJson('/workspace/components.json', {
                ...currentConfig,
                style: 'brutalism',
                tailwind: { config: 'tailwind.config.js', css: 'src/app.css' },
                aliases: {
                    components: '@/components',
                    utils: '@/lib/utils',
                    composables: '@/composables',
                    locales: '@/i18n/locales',
                    directives: '@/framework/directives',
                },
            });

            const parsed = await readConfig('/workspace', memoryFs);

            expect(parsed.aliases.locales).toBe('@/i18n/locales');
            expect(parsed.aliases.directives).toBe('@/framework/directives');
        });
    });
});
