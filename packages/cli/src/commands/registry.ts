import path from 'path';
import { DiskFileSystemAdapter } from '../lib/fs/index.js';
import { resolveRegistrySources, isOfflineRequested, CliError, logger } from '../lib/index.js';
import { isGlobalDryRun, printDryRunAction } from '../lib/global-dry-run.js';
import { probeRegistrySource } from '../lib/registry-source.js';
import { assertProjectConfigTarget, CONFIG_FILE_NAME, findConfigSnapshot, missingConfigError, readConfigOptional, writeProjectConfig } from '../lib/config.js';
import { FileTransaction } from '../lib/file-transaction.js';
import type { RegistrySourceStatus } from '../lib/types.js';

export type { RegistrySourceStatus } from '../lib/types.js';

const defaultDiskFs = new DiskFileSystemAdapter();

/**
 * registry 源管理子命令：
 *   - `brutx registry list`   —— 打印当前解析生效的所有源及其连通性状态
 *   - `brutx registry add`    —— 向 components.json 的 registries 列表添加源
 *   - `brutx registry remove` —— 移除指定源
 */

async function updateRegistrySources(
    cwd: string,
    dryRun: boolean,
    update: (registries: string[]) => string[] | undefined,
): Promise<boolean> {
    const transaction = new FileTransaction(defaultDiskFs, cwd);
    const original = await findConfigSnapshot(cwd, defaultDiskFs).catch(error => {
        if (!dryRun && error instanceof CliError && error.cause instanceof SyntaxError) return undefined;
        throw error;
    });
    if (original === null) throw missingConfigError(cwd);
    if (original && update(original.raw.registries ?? []) === undefined) {
        if (dryRun) return false;
        if (!await transaction.hasProjectWriteLock()) {
            const confirmed = await findConfigSnapshot(cwd, defaultDiskFs);
            if (confirmed && update(confirmed.raw.registries ?? []) === undefined && !await transaction.hasProjectWriteLock()) return false;
        }
    }
    if (dryRun) {
        await assertProjectConfigTarget(cwd, defaultDiskFs);
        return true;
    }

    try {
        await transaction.lockProjectWrites();
        const snapshot = await findConfigSnapshot(cwd, defaultDiskFs);
        if (!snapshot) throw missingConfigError(cwd);
        const { raw } = snapshot;
        const next = update(raw.registries ?? []);
        if (next) {
            if (next.length > 0) raw.registries = next;
            else delete raw.registries;
            await writeProjectConfig(cwd, raw, transaction, defaultDiskFs, 2);
        }
        await transaction.commit();
        return next !== undefined;
    } catch (error) {
        const failures = await transaction.rollback();
        if (failures.length > 0) throw new Error(`Rollback failed for: ${failures.join(', ')}`, { cause: error });
        throw error;
    }
}

export async function registryList(options: { cwd?: string; json?: boolean; offline?: boolean }): Promise<void> {
    const cwd = options.cwd ?? process.cwd();
    const config = await readConfigOptional(cwd);
    const sources = resolveRegistrySources(config);
    // 离线模式下跳过网络探测（与 doctor 一致），仅报告已配置源列表。
    const offline = isOfflineRequested(options.offline);
    const results: RegistrySourceStatus[] = offline
        ? sources.map(url => ({ url, reachable: false, skipped: true, error: 'Offline mode, reachability check skipped.' }))
        : await Promise.all(sources.map(source => probeRegistrySource(source, config, defaultDiskFs)));

    if (options.json) {
        console.log(JSON.stringify(results, null, 2));
        return;
    }

    logger.newLine();
    logger.bold('Registry Sources');
    logger.newLine();
    for (const r of results) {
        const icon = r.reachable ? '✅' : (r.skipped ? '⏸' : '❌');
        const latency = r.latencyMs !== undefined ? ` (${r.latencyMs}ms)` : '';
        const err = r.error ? ` — ${r.error}` : '';
        logger.log(`  ${icon} ${r.url}${latency}${err}`);
    }
    logger.newLine();
    logger.info(`${results.length} source(s) resolved (first is primary).`);
    logger.newLine();
}

export async function registryAdd(url: string, options: { cwd?: string }): Promise<void> {
    const cwd = options.cwd ?? process.cwd();
    const normalized = url.trim();
    if (normalized.length === 0) {
        throw new CliError('Registry source URL must not be empty.');
    }

    const dryRun = isGlobalDryRun();
    const changed = await updateRegistrySources(cwd, dryRun, registries =>
        registries.includes(normalized) ? undefined : [...registries, normalized]);
    if (!changed) {
        logger.info(`Registry source already present: ${normalized}`);
    } else if (dryRun) {
        printDryRunAction(`add registry source ${normalized} to`, path.resolve(cwd, CONFIG_FILE_NAME));
    } else {
        logger.success(`Added registry source: ${normalized}`);
    }
}

export async function registryRemove(url: string, options: { cwd?: string }): Promise<void> {
    const cwd = options.cwd ?? process.cwd();
    const normalized = url.trim();

    const dryRun = isGlobalDryRun();
    const changed = await updateRegistrySources(cwd, dryRun, registries =>
        registries.includes(normalized) ? registries.filter(source => source !== normalized) : undefined);
    if (!changed) {
        logger.warn(`Registry source not found: ${normalized}`);
    } else if (dryRun) {
        printDryRunAction(`remove registry source ${normalized} from`, path.resolve(cwd, CONFIG_FILE_NAME));
    } else {
        logger.success(`Removed registry source: ${normalized}`);
    }
}
