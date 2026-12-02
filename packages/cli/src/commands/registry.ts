import { DiskFileSystemAdapter } from '../lib/fs/index.js';
const defaultDiskFs = new DiskFileSystemAdapter();
import path from 'path';
import { resolveRegistrySources, readConfigSafe, isOfflineRequested, CliError, logger } from '../lib/index.js';
import { isGlobalDryRun, printDryRunAction } from '../lib/global-dry-run.js';
import { probeRegistrySource } from '../lib/registry-source.js';
import type { RegistrySourceStatus } from '../lib/types.js';

export type { RegistrySourceStatus } from '../lib/types.js';

/**
 * registry 源管理子命令：
 *   - `brutx registry list`   —— 打印当前解析生效的所有源及其连通性状态
 *   - `brutx registry add`    —— 向 components.json 的 registries 列表添加源
 *   - `brutx registry remove` —— 移除指定源
 */

async function readConfigRaw(configPath: string): Promise<Record<string, unknown>> {
    if (!(await defaultDiskFs.pathExists(configPath))) {
        throw new CliError('components.json not found. Run `brutx-vue init` first.', {
            code: 'CONFIG_NOT_FOUND',
        });
    }
    let raw: unknown;
    try {
        raw = await defaultDiskFs.readJson(configPath);
    } catch (error) {
        throw new CliError(`Failed to parse components.json: ${error instanceof Error ? error.message : String(error)}`);
    }
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
        throw new CliError('Invalid components.json: expected an object.');
    }
    return raw as Record<string, unknown>;
}

export async function registryList(options: { cwd?: string; json?: boolean; offline?: boolean }): Promise<void> {
    const cwd = options.cwd ?? process.cwd();
    const config = await readConfigSafe(cwd);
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

    const configPath = path.resolve(cwd, 'components.json');
    const raw = await readConfigRaw(configPath);
    const registries = Array.isArray(raw.registries)
        ? raw.registries.filter((u): u is string => typeof u === 'string' && u.length > 0)
        : [];

    if (registries.includes(normalized)) {
        logger.info(`Registry source already present: ${normalized}`);
        return;
    }
    if (isGlobalDryRun()) {
        printDryRunAction(`add registry source ${normalized} to`, configPath);
        return;
    }

    raw.registries = [...registries, normalized];
    await defaultDiskFs.writeJson(configPath, raw, { spaces: 2 });
    logger.success(`Added registry source: ${normalized}`);
}

export async function registryRemove(url: string, options: { cwd?: string }): Promise<void> {
    const cwd = options.cwd ?? process.cwd();
    const normalized = url.trim();

    const configPath = path.resolve(cwd, 'components.json');
    const raw = await readConfigRaw(configPath);
    const registries = Array.isArray(raw.registries)
        ? raw.registries.filter((u): u is string => typeof u === 'string' && u.length > 0)
        : [];

    if (!registries.includes(normalized)) {
        logger.warn(`Registry source not found: ${normalized}`);
        return;
    }
    if (isGlobalDryRun()) {
        printDryRunAction(`remove registry source ${normalized} from`, configPath);
        return;
    }

    const remaining = registries.filter(u => u !== normalized);
    if (remaining.length === 0) {
        // 移除最后一个自定义源后删除字段，恢复官方默认多源
        delete raw.registries;
    } else {
        raw.registries = remaining;
    }

    await defaultDiskFs.writeJson(configPath, raw, { spaces: 2 });
    logger.success(`Removed registry source: ${normalized}`);
}
