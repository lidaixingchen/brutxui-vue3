import { checkbox, confirm } from '@inquirer/prompts';
import chalk from 'chalk';
import ora from 'ora';
import type { UpdateOptions, RegistryItemSnapshot } from '../lib/types.js';
import {
    readConfigSafe,
    CliError,
    logger,
    readManifest,
    withOfflineScope,
    mergeDryRun,
    withAuditLog,
    ProjectContext,
    ComponentMutationEngine,
} from '../lib/index.js';
import { getInstalledComponents } from '../lib/services/diff-service.js';
import { collectRegistryComponentRequests, isRegistryVersionAlias, parseComponentSpecifier } from '../lib/registry-client.js';
import { withRegistryOperationCache } from '../lib/storage/cache-storage.js';
import { getUpdateRegistrySource, resolveRegistrySources } from '../lib/registry-source.js';

export async function update(components: string[], options: UpdateOptions): Promise<void> {
    const cwd = options.cwd ?? process.cwd();
    const useCache = options.cache !== false;

    logger.setSilent(options.silent ?? false);

    // 合并全局 dry-run
    const effectiveDryRun = mergeDryRun(options.dryRun);

    const restoreOffline = withOfflineScope(options.offline === true);
    try {
        await withAuditLog(
            cwd,
            {
                command: 'update',
                components: components ?? [],
                cwd,
                dryRun: effectiveDryRun,
            },
            () => withRegistryOperationCache(effectiveDryRun, () =>
                updateInner(components, { ...options, dryRun: effectiveDryRun }, cwd, useCache),
            ),
        );
    } finally {
        restoreOffline();
    }
}

async function updateInner(components: string[], options: UpdateOptions, cwd: string, useCache: boolean): Promise<void> {
    if (options.ours && options.theirs) {
        throw new CliError('Cannot specify both --ours and --theirs.', {
            code: 'ACTION_CONFLICT',
            exitCode: 1,
        });
    }

    const config = await readConfigSafe(cwd);

    if (!config) {
        throw new CliError('No components.json found. Run `brutx-vue init` first.', {
            code: 'CONFIG_NOT_FOUND',
        });
    }

    const registryOverride = options.registry === undefined ? undefined : resolveRegistrySources(config, options.registry)[0];
    const context = await ProjectContext.loadUninitialized(cwd, { configOverride: config });

    const specifiers = components.length > 0
        ? components
        : await getInstalledComponents(context);

    if (specifiers.length === 0) {
        logger.info('No installed components found to update.');
        return;
    }

    logger.info('Checking for updates...');
    const manifest = await readManifest(cwd);

    const requests = collectRegistryComponentRequests(specifiers);
    // 版本约束：version-pinned 组件默认锁定，需 --across-versions 才跨版本更新。
    // 语义：name@version 是 git ref（非 semver），用户显式锁定即不应被 update 擅自改变。
    // version='latest' 或无 version 字段的组件视为未锁定，正常更新。
    const acrossVersions = options.acrossVersions === true;
    const versionPinnedNames: string[] = [];
    if (!acrossVersions && manifest) {
        for (const { name, version } of requests.values()) {
            const entry = manifest.components[name];
            if (!entry?.version || entry.version === 'latest') continue;

            const retryingPartialSelection = (entry.pendingFiles?.length || entry.pendingNpmDependencies?.length) && (
                version === undefined || version === entry.version
                || isRegistryVersionAlias(
                    version, entry.version, registryOverride ?? entry.registryBaseSource ?? entry.registrySource, entry.registrySource,
                )
            );
            if (!retryingPartialSelection) {
                versionPinnedNames.push(name);
            }
        }
    }

    if (versionPinnedNames.length > 0) {
        logger.newLine();
        logger.warn(`The following ${versionPinnedNames.length} component(s) are version-pinned and will be skipped:`);
        for (const name of versionPinnedNames) {
            const pinnedVersion = manifest!.components[name].version;
            logger.log(`  ${chalk.yellow('●')} ${name} ${chalk.dim(`(locked to ${pinnedVersion})`)}`);
        }
        logger.info(`To update across versions, re-run with ${chalk.cyan('--across-versions')}.`);
        logger.newLine();
    }

    const updatableComponents = [...requests.values()].filter(({ name }) => !versionPinnedNames.includes(name));

    if (updatableComponents.length === 0) {
        logger.info('No updatable components found (all are version-pinned).');
        return;
    }

    const registrySnapshots = new Map<string, RegistryItemSnapshot>();
    const settled = await Promise.allSettled(
        updatableComponents.map(({ name, version, specifier }) => context.registry.fetchItemWithMeta(specifier, {
            sourceOverride: getUpdateRegistrySource(manifest?.components[name], registryOverride, acrossVersions || version !== undefined),
            useCache,
        })),
    );
    const checkFailures: Array<{ name: string; message: string }> = [];
    for (const [index, result] of settled.entries()) {
        const { name, specifier } = updatableComponents[index];
        if (result.status === 'fulfilled') {
            registrySnapshots.set(specifier, result.value);
        } else {
            const message = result.reason instanceof Error ? result.reason.message : String(result.reason);
            checkFailures.push({ name, message });
            logger.warn(`⚠ Update check failed for "${name}": ${message}`);
        }
    }

    if (registrySnapshots.size === 0) {
        throw new CliError(
            `Update check failed for all ${checkFailures.length} component(s). First error: ${checkFailures[0].message}`,
            { code: 'REGISTRY_FETCH_FAILED' },
        );
    }

    const engine = new ComponentMutationEngine(context);
    const makePlan = (components: string[]) => engine.planUpdate({
        components,
        acrossVersions,
        overwrite: options.force === true,
        conflictStrategy: options.ours ? 'ours' : options.theirs ? 'theirs' : 'markers',
        registryOverride,
        useCache,
        registrySnapshots,
        installedManifest: manifest,
    });
    let selectedSpecifiers = [...registrySnapshots.keys()];
    let plan = await makePlan(selectedSpecifiers);
    const updates = [...(plan.updateNames ?? [])];
    if (updates.length === 0) {
        if (checkFailures.length > 0) {
            logger.warn(
                `All reachable components are up-to-date, but update check failed for ${checkFailures.length} component(s): ${checkFailures.map(f => f.name).join(', ')}.`
            );
        } else {
            logger.success('All components are up-to-date.');
        }
        return;
    }

    logger.newLine();
    logger.bold(`${updates.length} component(s) have updates available:`);
    logger.newLine();
    for (const name of updates) {
        const actions = new Set(plan.files
            .filter(file => file.componentName === name && file.action !== 'skip')
            .map(file => file.action));
        logger.info(`  ${chalk.yellow('●')} ${name}  ${chalk.dim(`(${[...actions].join(', ') || 'registry'})`)}`);
    }
    logger.newLine();

    if (options.dryRun) {
        const preview = await engine.execute(plan, { dryRun: true });
        const names = [...preview.succeeded, ...(preview.partial ?? []).map(item => item.component)];
        logger.info(`[Dry Run] Would update ${names.length} component(s): ${names.join(', ')}`);
        if (preview.dependencies.packages.length > 0) {
            logger.info(`[Dry Run] Would install npm dependencies: ${preview.dependencies.packages.join(', ')}`);
        }
        return;
    }

    if (!options.all && !options.yes) {
        const affected = new Set(updates);
        for (const item of plan.items) {
            if (item.registryDependencies.some(specifier => affected.has(parseComponentSpecifier(specifier).name))) {
                affected.add(item.name);
            }
        }
        const selected = await checkbox({
            message: 'Select components to update:',
            choices: selectedSpecifiers.map(specifier => parseComponentSpecifier(specifier).name)
                .filter(name => affected.has(name))
                .map(name => ({ name, value: name, checked: true })),
            pageSize: 15,
        });
        if (selected.length === 0) {
            logger.warn('No components selected for update.');
            return;
        }
        if (selected.length !== selectedSpecifiers.length) {
            selectedSpecifiers = selected.map(name => requests.get(name)!.specifier);
            plan = await makePlan(selectedSpecifiers);
        }
    }

    const overwritten = new Set(plan.files.filter(file => file.action === 'overwrite').map(file => file.componentName));
    if (options.force && !options.yes && overwritten.size > 0) {
        const proceed = await confirm({
            message: `Force overwrite local modifications in ${overwritten.size} component(s)?`,
            default: false,
        });
        if (!proceed) {
            logger.info('Update cancelled.');
            return;
        }
    }

    logger.newLine();
    if ([...(plan.updateNames ?? [])].every(name => plan.registrySelectionOnly?.has(name))) {
        logger.info('Updating registry versions for selected components...');
    } else {
        logger.info(options.force ? 'Overwriting selected components...' : 'Applying 3-Way Merge for selected components...');
    }
    logger.newLine();

    const spinner = options.silent ? null : ora({ isSilent: false });
    if (spinner) {
        spinner.start(`Updating ${plan.updateNames?.size ?? 0} component(s)...`);
    }

    let result;
    try {
        result = await engine.execute(plan, {
            dryRun: false,
            callbacks: {
                onProgress: info => {
                    if (spinner) {
                        spinner.text = `[${info.current}/${info.total}] Updating ${info.component}...`;
                    }
                },
                onFileWritten: info => {
                    if (info.action === 'delete') {
                        spinner?.info(`Removed deprecated file: ${info.filePath}`);
                    }
                },
            },
        });
        if (result.dependencies.status === 'failed') spinner?.warn('Component files applied. Dependencies still need installation.');
        else spinner?.succeed(`Updated ${result.succeeded.length} component(s)`);
    } catch (err) {
        spinner?.fail('Failed to update components');
        throw err;
    }

    if (result.dependencies.status === 'failed') {
        const manual = result.dependencies.manualCommand ? ` Run manually: ${result.dependencies.manualCommand}.` : '';
        throw new CliError(`Component files were applied, but npm dependencies are pending: ${result.dependencies.packages.join(', ')}. ${result.dependencies.error ?? ''}${manual}`.trim());
    }

    const deletedStats = result.stats.deletedFiles > 0 ? `, ${result.stats.deletedFiles} deleted` : '';
    logger.newLine();
    logger.success(
        `Update completed for ${result.succeeded.length} component(s) (${result.stats.mergedFiles} files merged, ${result.stats.createdFiles} added${deletedStats}).`
    );
    for (const { component, pendingFiles } of result.partial ?? []) {
        logger.warn(`Partially updated ${component}. Pending files: ${pendingFiles.join(', ')}.`);
    }

    if (result.conflicts.length > 0) {
        logger.newLine();
        logger.warn(
            `Notice: ${result.conflicts.length} component(s) have unresolved conflict markers. Please inspect and resolve them in your editor:`
        );
        for (const c of result.conflicts) {
            logger.warn(`  ${chalk.yellow('⚠')} ${chalk.bold(c.component)}:`);
            for (const cf of c.conflictFiles) {
                logger.log(`    ${chalk.dim('→')} ${cf}`);
            }
        }

        if (options.ci) {
            const conflictList = result.conflicts
                .flatMap(c => c.conflictFiles.map(f => `  - ${c.component}: ${f}`))
                .join('\n');
            throw new CliError(
                `[CI Blocked] Unresolved merge conflicts detected during update in ${result.conflicts.length} component(s):\n${conflictList}\nResolve conflicts locally or run with --ours / --theirs.`,
                { code: 'MERGE_CONFLICT_CI_BLOCKED', exitCode: 1 }
            );
        }
    }

    if (result.dependencies.status === 'installed') {
        logger.newLine();
        logger.success(`✓ Installed newly required npm dependencies: ${result.dependencies.packages.join(', ')}`);
    }
}
