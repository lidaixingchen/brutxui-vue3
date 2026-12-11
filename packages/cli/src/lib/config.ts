import { execFile } from 'node:child_process';
import { constants as fsConstants, promises as nativeFs } from 'node:fs';
import { promisify } from 'node:util';
import path from 'path';
import { DiskFileSystemAdapter, type FileSystemAdapter } from './fs/index.js';
import type { BrutalistConfig } from './types.js';
import { CliError } from './error.js';
import { CURRENT_CONFIG_VERSION, DEFAULT_CONFIG_STYLE, SCHEMA_URL } from './constants.js';
import type { FileTransaction } from './file-transaction.js';
import { assertSafePath } from './security.js';

const defaultDiskFs = new DiskFileSystemAdapter();
const execFileAsync = promisify(execFile);
export const CONFIG_FILE_NAME = 'components.json';
const workspaceModes = ['standalone', 'shared-package', 'app-local', 'hybrid'] as const;
const dependencyTargets = ['targetPackage', 'caller', 'both'] as const;

function validateWorkspace(value: unknown): void {
    if (value === undefined) return;
    const { mode, targetPackage, sharedUtilsPackage, installDependenciesTo } = requireConfigObject(value, 'workspace');
    if (mode !== undefined && !workspaceModes.some(candidate => candidate === mode)) {
        throw new Error(`"workspace.mode" must be one of ${workspaceModes.join(', ')}.`);
    }
    if (installDependenciesTo !== undefined && !dependencyTargets.some(candidate => candidate === installDependenciesTo)) {
        throw new Error(`"workspace.installDependenciesTo" must be one of ${dependencyTargets.join(', ')}.`);
    }
    for (const [key, selector] of Object.entries({ targetPackage, sharedUtilsPackage })) {
        if (selector !== undefined) requireNonEmptyString(selector, `workspace.${key}`);
    }
}

type CurrentConfigInput = Record<string, unknown> & BrutalistConfig;

function requireConfigObject(value: unknown, field: string): Record<string, unknown> {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        throw new Error(`"${field}" must be an object.`);
    }
    return value as Record<string, unknown>;
}

function requireNonEmptyString(value: unknown, field: string): void {
    if (typeof value !== 'string' || !value.trim()) {
        throw new Error(`"${field}" must be a non-empty string.`);
    }
}

export function validateBrutalistConfig(data: unknown): asserts data is CurrentConfigInput {
    const config = requireConfigObject(data, CONFIG_FILE_NAME);

    if (config.$version !== CURRENT_CONFIG_VERSION) {
        throw new Error(`"$version" must be ${CURRENT_CONFIG_VERSION} (found ${String(config.$version)}).`);
    }
    requireNonEmptyString(config.$schema, '$schema');
    if (config.style !== DEFAULT_CONFIG_STYLE) {
        throw new Error(`"style" must be "${DEFAULT_CONFIG_STYLE}".`);
    }

    const tailwind = requireConfigObject(config.tailwind, 'tailwind');
    if (typeof tailwind.config !== 'string') {
        throw new Error('"tailwind.config" must be a string (use "" for Tailwind v4 without a config file).');
    }
    requireNonEmptyString(tailwind.css, 'tailwind.css');
    if (tailwind.tokensFile !== undefined && typeof tailwind.tokensFile !== 'string') {
        throw new Error('"tailwind.tokensFile" must be a string.');
    }

    const aliases = requireConfigObject(config.aliases, 'aliases');
    for (const name of ['components', 'utils', 'composables']) {
        requireNonEmptyString(aliases[name], `aliases.${name}`);
    }
    for (const name of ['locales', 'directives']) {
        if (aliases[name] !== undefined && typeof aliases[name] !== 'string') {
            throw new Error(`"aliases.${name}" must be a string.`);
        }
    }

    if (config.sharedBase !== undefined) requireNonEmptyString(config.sharedBase, 'sharedBase');
    validateWorkspace(config.workspace);

    if (config.registries !== undefined) {
        if (!Array.isArray(config.registries) || config.registries.some(url => typeof url !== 'string' || url.length === 0)) {
            throw new Error('Invalid components.json: "registries" must be an array of non-empty strings.');
        }
    }

    if (config.requireSignature !== undefined && typeof config.requireSignature !== 'boolean') {
        throw new Error('Invalid components.json: "requireSignature" must be a boolean.');
    }

    if (config.trustedPublicKeys !== undefined) {
        if (!Array.isArray(config.trustedPublicKeys)) {
            throw new Error('Invalid components.json: "trustedPublicKeys" must be an array.');
        }
        for (const key of config.trustedPublicKeys) {
            if (typeof key !== 'object' || key === null || Array.isArray(key)) {
                throw new Error('Invalid components.json: each "trustedPublicKeys" entry must be an object.');
            }
            const k = key as Record<string, unknown>;
            if (typeof k.keyId !== 'string' || k.keyId.length === 0) {
                throw new Error('Invalid components.json: each "trustedPublicKeys" entry requires a non-empty "keyId".');
            }
            if (typeof k.publicKey !== 'string' || k.publicKey.length === 0) {
                throw new Error('Invalid components.json: each "trustedPublicKeys" entry requires a non-empty "publicKey".');
            }
            if (k.status !== undefined && k.status !== 'active' && k.status !== 'rotated' && k.status !== 'revoked') {
                throw new Error('"trustedPublicKeys.status" must be "active", "rotated", or "revoked".');
            }
            if (k.note !== undefined && typeof k.note !== 'string') {
                throw new Error('"trustedPublicKeys.note" must be a string.');
            }
        }
    }

    if (config.plugins !== undefined) {
        if (!Array.isArray(config.plugins) || config.plugins.some(p => typeof p !== 'string' || p.length === 0)) {
            throw new Error('Invalid components.json: "plugins" must be an array of non-empty strings.');
        }
    }

    if (config.rules !== undefined) {
        if (typeof config.rules !== 'object' || config.rules === null || Array.isArray(config.rules)) {
            throw new Error('Invalid components.json: "rules" must be an object.');
        }
        for (const [ruleId, severity] of Object.entries(config.rules as Record<string, unknown>)) {
            if (severity !== 'off' && severity !== 'warn' && severity !== 'error') {
                throw new Error(`Invalid components.json: rule "${ruleId}" severity must be "off", "warn", or "error".`);
            }
        }
    }
}

interface ConfigSnapshot {
    raw: CurrentConfigInput;
    config: BrutalistConfig;
}

export function missingConfigError(cwd: string): CliError {
    const configPath = path.resolve(cwd, CONFIG_FILE_NAME);
    return new CliError(`No components.json found at "${configPath}". Run \`brutx-vue init --cwd "${path.dirname(configPath)}"\` first.`, {
        code: 'CONFIG_NOT_FOUND',
    });
}

export async function findConfigSnapshot(
    cwd: string,
    fsAdapter: FileSystemAdapter = defaultDiskFs,
): Promise<ConfigSnapshot | null> {
    const configPath = path.resolve(cwd, CONFIG_FILE_NAME);
    let raw: unknown;
    try {
        raw = await fsAdapter.readJson(configPath);
    } catch (error) {
        const code = error && typeof error === 'object' && 'code' in error ? error.code
            : error instanceof Error ? /^[A-Z][A-Z0-9_]+(?=:)/u.exec(error.message)?.[0] : undefined;
        if (code === 'ENOENT' || (!code && !(error instanceof SyntaxError) && !await fsAdapter.pathExists(configPath))) {
            return null;
        }
        const operation = error instanceof SyntaxError ? 'Failed to parse components.json: invalid JSON' : 'Failed to read components.json';
        throw new CliError(`${operation} in "${configPath}": ${error instanceof Error ? error.message : String(error)}`, {
            code: 'CONFIG_INVALID',
            cause: error,
        });
    }

    try {
        validateBrutalistConfig(raw);
        return { raw, config: parseConfig(raw) };
    } catch (error) {
        throw new CliError(`Invalid configuration in "${configPath}": ${error instanceof Error ? error.message : String(error)} Edit the file to follow ${SCHEMA_URL} and set the CSS path and aliases for this project.`, {
            code: 'CONFIG_INVALID',
            cause: error,
        });
    }
}

export async function assertProjectConfigTarget(cwd: string, fsAdapter: FileSystemAdapter): Promise<void> {
    const configPath = path.resolve(cwd, CONFIG_FILE_NAME);
    await assertSafePath(configPath, cwd, fsAdapter);
    if (fsAdapter instanceof DiskFileSystemAdapter) {
        const stat = await nativeFs.stat(configPath).catch(error => {
            if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
            throw error;
        });
        if (stat && stat.nlink > 1) {
            throw new CliError(`Cannot replace hard-linked configuration "${configPath}" atomically.`, { code: 'WRITE_FAILED' });
        }
    }
}

const linuxMetadataCopy = `
import os
import shutil
import stat
import sys

source, destination = sys.argv[1:]
original = os.stat(source)
shutil.copyfile(source, destination)
copied = os.stat(destination)
if (original.st_uid, original.st_gid) != (copied.st_uid, copied.st_gid):
    os.chown(destination, original.st_uid, original.st_gid)
os.chmod(destination, stat.S_IMODE(original.st_mode))
attributes = set(os.listxattr(source))
for name in set(os.listxattr(destination)) - attributes:
    os.removexattr(destination, name)
for name in attributes:
    os.setxattr(destination, name, os.getxattr(source, name))
os.utime(destination, ns=(original.st_atime_ns, original.st_mtime_ns))
`;

async function copyConfigWithMetadata(source: string, destination: string): Promise<void> {
    if (process.platform === 'win32') {
        const robocopyFailureCode = 8;
        try {
            await execFileAsync('robocopy.exe', [path.dirname(source), path.dirname(destination), path.basename(source), '/COPY:DATSO', '/R:0', '/W:0'], { windowsHide: true });
        } catch (error) {
            const code = (error as { code?: number | string }).code;
            if (typeof code !== 'number' || code >= robocopyFailureCode) throw error;
        }
        return;
    }
    const flags = process.platform === 'linux' ? ['--preserve=mode,ownership,xattr', '--'] : ['-p'];
    try {
        await execFileAsync('cp', [...flags, source, destination], { env: { ...process.env, LC_ALL: 'C' } });
    } catch (error) {
        const { code, stderr } = error as { code?: number | string; stderr?: string };
        if (process.platform !== 'linux' || (code !== 'ENOENT' && !/unrecognized option|unknown option|invalid option/u.test(stderr ?? ''))) throw error;
        await execFileAsync('python3', ['-I', '-c', linuxMetadataCopy, source, destination]).catch(error => {
            if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
            throw new CliError('Install GNU coreutils or Python 3 to update the project configuration while preserving its file metadata.', { code: 'WRITE_FAILED', cause: error });
        });
    }
}

export async function writeProjectConfig(
    cwd: string,
    data: unknown,
    transaction: FileTransaction,
    fsAdapter: FileSystemAdapter,
    spaces: number,
): Promise<void> {
    const configPath = path.resolve(cwd, CONFIG_FILE_NAME);
    await assertProjectConfigTarget(cwd, fsAdapter);
    if (fsAdapter instanceof DiskFileSystemAdapter) {
        await nativeFs.access(configPath, fsConstants.W_OK).catch(error => {
            if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
        });
        await transaction.writeJsonWithMetadata(configPath, data, spaces, copyConfigWithMetadata);
    } else {
        await transaction.writeJsonAtomically(configPath, data, { spaces });
    }
}

export async function readConfigOptional(cwd: string, fsAdapter?: FileSystemAdapter): Promise<BrutalistConfig | null> {
    return (await findConfigSnapshot(cwd, fsAdapter))?.config ?? null;
}

/**
 * 读取并校验 components.json 配置（纯函数，无隐式全局副作用）。
 */
export async function readConfig(cwd: string, fsAdapter?: FileSystemAdapter): Promise<BrutalistConfig> {
    const config = await readConfigOptional(cwd, fsAdapter);
    if (!config) throw missingConfigError(cwd);
    return config;
}

export function resolveConfig(raw: unknown): BrutalistConfig {
    validateBrutalistConfig(raw);
    return parseConfig(raw);
}

function parseConfig(raw: CurrentConfigInput): BrutalistConfig {
    const { $schema, $version, style, tailwind, aliases } = raw;
    const parsed: BrutalistConfig = {
        $schema,
        $version,
        style,
        tailwind: {
            config: tailwind.config,
            css: tailwind.css,
            ...(tailwind.tokensFile === undefined ? {} : { tokensFile: tailwind.tokensFile }),
        },
        aliases: {
            components: aliases.components,
            utils: aliases.utils,
            composables: aliases.composables,
            ...(aliases.locales === undefined ? {} : { locales: aliases.locales }),
            ...(aliases.directives === undefined ? {} : { directives: aliases.directives }),
        },
        sharedBase: raw.sharedBase,
        ...(raw.workspace === undefined ? {} : { workspace: raw.workspace }),
        registries: raw.registries,
        plugins: raw.plugins,
        rules: raw.rules,
        requireSignature: raw.requireSignature,
        trustedPublicKeys: raw.trustedPublicKeys,
    };

    return parsed;
}
