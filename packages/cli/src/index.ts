import { Command } from 'commander';
import { createRequire } from 'module';
import { CliError } from './lib/error.js';
import { getCliErrorAdvice } from './lib/error-advice.js';
import { printDryRunAction, setGlobalDryRun } from './lib/global-dry-run.js';
import { logger, VERBOSE_LEVEL_NONE, VERBOSE_LEVEL_STEP, VERBOSE_LEVEL_TRACE } from './lib/logger.js';
import { OperationCancelled, withOperationCancellation } from './lib/operation-cancellation.js';

const require = createRequire(import.meta.url);
const pkg = require('../package.json');

const program = new Command();

program
    .name('brutx-vue')
    .description('CLI for adding Brutx-Vue components to your project')
    .version(pkg.version)
    .option('--verbose', 'Show detailed error output', false)
    .option('--dry-run', 'Global dry-run: simulate all write operations without touching disk', false)
    .option('--verbose-level <level>', 'Verbose output level (1=steps, 2=details, 3=trace)', '0')
    .option('--require-signature', 'Strict mode: fail when manifest signature is invalid (default: warn)', false)
    .hook('preAction', (_root, action) => {
        // 各级命令独立解析选项，任一级的 true 都应生效。
        let command: Command | null = action;
        while (command && command.getOptionValue('dryRun') !== true) {
            command = command.parent;
        }
        setGlobalDryRun(command !== null);
    });

program
    .command('init')
    .description('Initialize Brutx-Vue in your project')
    .option('-y, --yes', 'Skip confirmation prompts', false)
    .option('-d, --defaults', 'Use default configuration', false)
    .option('-c, --cwd <cwd>', 'The working directory', process.cwd())
    .option('-f, --force', 'Force overwrite of existing configuration', false)
    .option('-s, --silent', 'Mute output', false)
    .option('--vscode', 'Generate VS Code snippets')
    .option('--workspace-root <path>', 'Specify the workspace root directory')
    .action(async (...args: Parameters<typeof import('./commands/init.js').init>) => {
        const { init } = await import('./commands/init.js');
        return withOperationCancellation(() => init(...args));
    });

program
    .command('add')
    .description('Add components to your project')
    .argument('[components...]', 'Components to add')
    .option('-y, --yes', 'Skip confirmation prompts', false)
    .option('-a, --all', 'Add all components', false)
    .option('-o, --overwrite', 'Overwrite existing files', false)
    .option('-m, --merge', 'Merge with existing components using 3-way merge', false)
    .option('-p, --path <path>', 'The path to add the component to')
    .option('-c, --cwd <cwd>', 'The working directory', process.cwd())
    .option('-s, --silent', 'Mute output', false)
    .option('--dry-run', 'Simulate addition without writing files', false)
    .option('-r, --registry <registry>', 'Specify registry path or URL')
    .option('--no-cache', 'Skip registry cache')
    .option('--offline', 'Use only cached data, never hit the network', false)
    .option('--vscode', 'Update VS Code snippets with new components')
    .option('--filter <package>', 'Target workspace package in a monorepo')
    .option('--shared', 'Target the shared UI package in a monorepo', false)
    .action(async (...args: Parameters<typeof import('./commands/add.js').add>) => {
        const { add } = await import('./commands/add.js');
        return withOperationCancellation(() => add(...args));
    });

program
    .command('doctor')
    .description('Check project health and diagnose configuration issues')
    .option('--cwd <cwd>', 'The working directory', process.cwd())
    .option('--fix', 'Automatically fix fixable issues', false)
    .option('--fix-only <fixId>', 'Apply only the specified fix')
    .option('--json', 'Output JSON report', false)
    .option('--reporter <type>', 'Reporter format (pretty, github, json, sarif, junit)')
    .option('--ci', 'CI mode (defaults to github reporter when running in CI)', false)
    .option('--fail-on <level>', 'Exit with code 1 on specified issue level (error, warn, drift)', 'error')
    .option('--output-file <path>', 'Write diagnostic report to specified file path')
    .option('--category <category>', 'Filter checks by category (env, config, tailwind, structure, integrity, custom)')
    .option('--rule <ruleId>', 'Run specific diagnostic rule by ID')
    .option('-y, --yes', 'Skip confirmation prompts', false)
    .option('-s, --silent', 'Mute output', false)
    .option('--offline', 'Skip registry reachability checks', false)
    .option('--sbom', 'Generate CycloneDX SBOM for installed components and exit', false)
    .option('--sbom-output <path>', 'SBOM output file path (default: ./brutx-sbom.json)')
    .action(async (...args: Parameters<typeof import('./commands/doctor.js').doctor>) => {
        const { doctor } = await import('./commands/doctor.js');
        return doctor(...args);
    });

program
    .command('diff')
    .description('Compare local components with registry latest version')
    .argument('[components...]', 'Components to compare')
    .option('--all', 'Compare all installed components', false)
    .option('--cwd <cwd>', 'The working directory', process.cwd())
    .option('-r, --registry <registry>', 'Specify local registry path')
    .option('--json', 'Output JSON format', false)
    .option('-s, --silent', 'Mute output', false)
    .option('--no-cache', 'Skip registry cache')
    .option('--offline', 'Use only cached data, never hit the network', false)
    .action(async (components: string[], options: Parameters<typeof import('./commands/diff.js').diff>[0]) => {
        const { diff } = await import('./commands/diff.js');
        return diff({ ...options, components });
    });

program
    .command('update')
    .description('Update installed components to the latest registry version')
    .argument('[components...]', 'Components to update')
    .option('-a, --all', 'Update all outdated components', false)
    .option('-y, --yes', 'Skip confirmation prompts', false)
    .option('-c, --cwd <cwd>', 'The working directory', process.cwd())
    .option('-s, --silent', 'Mute output', false)
    .option('--dry-run', 'Show which components would be updated without writing', false)
    .option('-r, --registry <registry>', 'Specify registry URL')
    .option('--no-cache', 'Skip registry cache')
    .option('--across-versions', 'Allow updating version-pinned components across their locked version', false)
    .option('--offline', 'Use only cached data, never hit the network', false)
    .option('--ours', 'Accept all local changes in conflicts', false)
    .option('--theirs', 'Accept all remote changes in conflicts', false)
    .option('-f, --force', 'Force full overwrite, ignoring local changes', false)
    .option('--ci', 'Run in CI mode, exit with code 1 on unresolved conflicts', false)
    .action(async (...args: Parameters<typeof import('./commands/update.js').update>) => {
        const { update } = await import('./commands/update.js');
        return withOperationCancellation(() => update(...args));
    });

program
    .command('list')
    .description('List installed components')
    .option('-c, --cwd <cwd>', 'The working directory', process.cwd())
    .option('--json', 'Output JSON format', false)
    .option('-s, --silent', 'Mute output', false)
    .option('-r, --registry <registry>', 'Specify registry path or URL for update checks')
    .option('--check-updates', 'Check registry integrity to show available updates', false)
    .option('--no-cache', 'Skip registry cache when checking updates')
    .option('--offline', 'Use only cached data, never hit the network', false)
    .action(async (...args: Parameters<typeof import('./commands/list.js').list>) => {
        const { list } = await import('./commands/list.js');
        return list(...args);
    });

program
    .command('info')
    .description('Show details of a component')
    .argument('<component>', 'Component name')
    .option('-c, --cwd <cwd>', 'The working directory', process.cwd())
    .option('--json', 'Output JSON format', false)
    .option('-s, --silent', 'Mute output', false)
    .option('-r, --registry <registry>', 'Specify registry path or URL')
    .option('--offline', 'Use only cached data, never hit the network', false)
    .action(async (...args: Parameters<typeof import('./commands/info.js').info>) => {
        const { info } = await import('./commands/info.js');
        return info(...args);
    });

program
    .command('remove')
    .description('Remove installed components')
    .argument('<components...>', 'Components to remove')
    .option('-c, --cwd <cwd>', 'The working directory', process.cwd())
    .option('-y, --yes', 'Skip confirmation prompts', false)
    .option('-s, --silent', 'Mute output', false)
    .option('--dry-run', 'Show which files would be removed without deleting', false)
    .action(async (...args: Parameters<typeof import('./commands/remove.js').remove>) => {
        const { remove } = await import('./commands/remove.js');
        return remove(...args);
    });

program
    .command('create')
    .description('Create a new Vue 3 project with BrutxUI pre-configured')
    .argument('<project-name>', 'Name of the project to create')
    .option('-t, --template <template>', 'Project template (default, nuxt)', 'default')
    .option('--package-manager <pm>', 'Package manager to use (pnpm, npm, yarn, bun)', 'pnpm')
    .option('-c, --cwd <cwd>', 'The directory to create the project in', process.cwd())
    .option('-y, --yes', 'Skip confirmation prompts', false)
    .action(async (...args: Parameters<typeof import('./commands/create.js').create>) => {
        const { create } = await import('./commands/create.js');
        return withOperationCancellation(() => create(...args));
    });

const registryCmd = program
    .command('registry')
    .description('Manage Brutx-Vue registry sources');

registryCmd
    .command('list')
    .description('List resolved registry sources and their reachability')
    .option('-c, --cwd <cwd>', 'The working directory', process.cwd())
    .option('--json', 'Output JSON format', false)
    .option('--offline', 'Skip network reachability probes', false)
    .action(async (...args: Parameters<typeof import('./commands/registry.js').registryList>) => {
        const { registryList } = await import('./commands/registry.js');
        return registryList(...args);
    });

registryCmd
    .command('add <url>')
    .description('Add a registry source to components.json')
    .option('-c, --cwd <cwd>', 'The working directory', process.cwd())
    .action(async (...args: Parameters<typeof import('./commands/registry.js').registryAdd>) => {
        const { registryAdd } = await import('./commands/registry.js');
        return registryAdd(...args);
    });

registryCmd
    .command('remove <url>')
    .description('Remove a registry source from components.json')
    .option('-c, --cwd <cwd>', 'The working directory', process.cwd())
    .action(async (...args: Parameters<typeof import('./commands/registry.js').registryRemove>) => {
        const { registryRemove } = await import('./commands/registry.js');
        return registryRemove(...args);
    });

program
    .command('cache')
    .description('Manage the brutx-vue component cache')
    .argument('<action>', 'Cache action to perform (clear)')
    .option('--max-age <days>', 'Only clear cache entries older than N days (clear action only)', undefined)
    .action(async (action: string, options: { maxAge?: string }) => {
        if (action !== 'clear') {
            logger.error(`Unknown cache action: ${action}. Supported: clear`);
            process.exit(1);
        }
        // 严格整数解析：/^\d+$/ 预校验拒绝 "10abc"/"3.5"/"0x10"/"1e3" 等非法输入（Number 会接受后两者），
        // 且限定十进制正整数；"0" 由下方 <= 0 拒绝
        const rawMaxAge = options.maxAge;
        if (rawMaxAge !== undefined && !/^\d+$/.test(rawMaxAge)) {
            logger.error(`--max-age must be a positive integer (got: ${rawMaxAge})`);
            process.exit(1);
        }
        const maxAgeDays = rawMaxAge !== undefined ? Number(rawMaxAge) : undefined;
        if (maxAgeDays !== undefined && maxAgeDays <= 0) {
            logger.error(`--max-age must be a positive integer (got: ${rawMaxAge})`);
            process.exit(1);
        }
        const { clearCache } = await import('./lib/storage/cache-storage.js');
        const preview = await clearCache(maxAgeDays);
        if (preview) {
            const { dir, exists, matchingEntries } = preview;
            if (!exists) {
                logger.info(`Cache directory does not exist: ${dir}`);
            } else if (matchingEntries === undefined) {
                printDryRunAction('clear cache directory', dir);
            } else if (matchingEntries === 0) {
                logger.info(`No cache entries older than ${maxAgeDays} day(s) in: ${dir}`);
            } else {
                const entries = matchingEntries === 1 ? 'entry' : 'entries';
                printDryRunAction(`clear ${matchingEntries} cache ${entries} older than ${maxAgeDays} day(s) in`, dir);
            }
            return;
        }
        if (maxAgeDays !== undefined) {
            logger.success(`Cleared cache entries older than ${maxAgeDays} day(s).`);
        } else {
            logger.success('Cache cleared.');
        }
    });

async function main(): Promise<void> {
    // 在 Commander 解析前应用日志和签名选项。
    const preprocessedArgv = preprocessArgv(process.argv);
    applyGlobalOptionsFromArgv(preprocessedArgv);

    try {
        await program.parseAsync(preprocessedArgv);
    } catch (error) {
        if (error instanceof OperationCancelled) {
            logger.error(error.message);
            process.exitCode = error.exitCode;
            return;
        }
        const verbose = program.opts().verbose as boolean;

        if (error instanceof CliError) {
            logger.error(error.message);
            const adviceToStderr = error.adviceToStderr || error.code === 'DOCTOR_FAILED' || error.code === 'CONFIG_NOT_FOUND' || error.code === 'CONFIG_INVALID';
            for (const line of getCliErrorAdvice(error)) {
                if (adviceToStderr) logger.warn(line);
                else logger.info(line);
            }

            if (verbose && error.stack) {
                if (adviceToStderr) logger.warn(error.stack);
                else {
                    logger.newLine();
                    logger.dim(error.stack);
                }
            }

            // 诊断报告和失败提示可能仍在等待输出管道写入。
            if (error.code === 'DOCTOR_FAILED') {
                process.exitCode = error.exitCode;
                return;
            }

            process.exit(error.exitCode);
        }

        const message = error instanceof Error ? error.message : String(error);
        const stack = error instanceof Error ? error.stack : undefined;

        logger.error(`An unexpected error occurred: ${message}`);
        logger.newLine();
        logger.info('Try running brutx-vue doctor to diagnose project issues.');
        logger.info(`Docs: ${pkg.homepage as string}`);
        logger.info(`Report issues: ${pkg.repository.url as string}/issues`);

        if (verbose && stack) {
            logger.newLine();
            logger.dim(stack);
        }

        process.exit(1);
    }
}

/**
 * 预处理 argv：把 -v / -vv / -vvv 转换为 --verbose-level 1/2/3。
 * commander 不原生支持 -vvv 风格的重复短选项，这里展开。
 * 遇到 `--` 分隔符后停止转换：commander 会把 `--` 之后的内容当作位置参数原样传递，
 * 展开其中的 -v/-vv/-vvv 会破坏后续位置参数的内容。
 */
function preprocessArgv(argv: string[]): string[] {
    const result: string[] = [];
    let afterSeparator = false;
    for (const arg of argv) {
        if (arg === '--') {
            afterSeparator = true;
            result.push(arg);
            continue;
        }
        if (afterSeparator) {
            result.push(arg);
        } else if (arg === '-vvv') {
            result.push('--verbose-level', String(VERBOSE_LEVEL_TRACE));
        } else if (arg === '-vv') {
            result.push('--verbose-level', String(2));
        } else if (arg === '-v') {
            result.push('--verbose-level', String(VERBOSE_LEVEL_STEP));
        } else {
            result.push(arg);
        }
    }
    return result;
}

/**
 * 在 Commander 解析前从预处理后的 argv 应用日志和签名选项。
 * 调用方应先经过 preprocessArgv 处理，使 -v/-vv/-vvv 统一为 --verbose-level。
 * 命令 action 在 parseAsync 期间执行，全局选项必须先于 action 生效。
 * 环境变量 BRUTX_VERBOSE 由日志模块自动检测，这里只处理 CLI flag。
 * 与 preprocessArgv 一致：`--` 分隔符之后的参数视为位置参数，不参与全局选项扫描。
 */
function applyGlobalOptionsFromArgv(argv: string[]): void {
    // 只扫描 `--` 分隔符之前的参数（分隔符之后的内容会原样传给位置参数）
    const separatorIdx = argv.indexOf('--');
    const optionsArgv = separatorIdx === -1 ? argv : argv.slice(0, separatorIdx);

    // --require-signature 全局 flag 激活严格签名模式（优先级最高，
    // 高于 BRUTX_REQUIRE_SIGNATURE 环境变量与 config.requireSignature）。
    if (optionsArgv.includes('--require-signature')) {
        process.env.BRUTX_REQUIRE_SIGNATURE = '1';
    }

    let verboseLevel = VERBOSE_LEVEL_NONE;
    const verboseLevelIdx = optionsArgv.indexOf('--verbose-level');
    if (verboseLevelIdx !== -1 && verboseLevelIdx + 1 < optionsArgv.length) {
        const parsed = Number.parseInt(optionsArgv[verboseLevelIdx + 1], 10);
        if (!Number.isNaN(parsed)) {
            verboseLevel = parsed;
        }
    }
    // -v / -vv / -vvv 已由 preprocessArgv 转换为 --verbose-level，此处无需重复检测
    // --verbose（旧 flag）也提升到至少 STEP 级
    if (optionsArgv.includes('--verbose') && verboseLevel < VERBOSE_LEVEL_STEP) {
        verboseLevel = VERBOSE_LEVEL_STEP;
    }
    if (verboseLevel > VERBOSE_LEVEL_NONE) {
        logger.setVerboseLevel(verboseLevel);
    }
}

main();
