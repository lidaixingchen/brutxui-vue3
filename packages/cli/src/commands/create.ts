import path from 'path';
import { acquireFileLock } from 'brutx-shared-vue/fs';
import { DiskFileSystemAdapter } from '../lib/fs/index.js';
const defaultDiskFs = new DiskFileSystemAdapter();

import {
    type CreateOptions,
    type CreateTemplate,
    type PackageManager,
    CliError,
    logger,
} from '../lib/index.js';
import { isGlobalDryRun, printDryRunAction } from '../lib/global-dry-run.js';
import { runProcess } from '../lib/run-process.js';
import { observeOperationCancellation, OperationCancelled } from '../lib/operation-cancellation.js';
import { init } from './init.js';

const TEMPLATES: Record<CreateTemplate, string> = {
    default: 'Vite + Vue 3 + TypeScript',
    nuxt: 'Nuxt 3',
};

function runCommand(
    command: string,
    args: string[],
    cwd: string,
): Promise<void> {
    return runProcess(command, args, { cwd });
}

function getInstallCommand(pm: PackageManager): { command: string; args: string[] } {
    switch (pm) {
        case 'pnpm': return { command: 'pnpm', args: ['install'] };
        case 'yarn': return { command: 'yarn', args: ['install'] };
        case 'bun': return { command: 'bun', args: ['install'] };
        case 'npm': return { command: 'npm', args: ['install'] };
        default: throw new CliError(`Unsupported package manager: "${String(pm)}". Supported: pnpm, yarn, bun, npm.`);
    }
}

async function scaffoldProject(
    name: string,
    template: CreateTemplate,
    cwd: string,
): Promise<void> {
    if (template === 'nuxt') {
        await runCommand('npx', ['nuxi@latest', 'init', name, '--no-install'], cwd);
    } else {
        await runCommand('npm', ['create', 'vite@latest', name, '--', '--template', 'vue-ts'], cwd);
    }
}

function scaffoldError(error: unknown): CliError {
    const message = error instanceof Error ? error.message : String(error);
    return new CliError(`Failed to scaffold project: ${message}`);
}

const VALID_PACKAGE_MANAGERS: readonly PackageManager[] = ['pnpm', 'yarn', 'bun', 'npm'];
const VALID_TEMPLATES = Object.keys(TEMPLATES) as CreateTemplate[];
// 首字符必须为字母/数字，且整体不允许为 "." 或 ".."（防止路径穿越把项目建到父目录；
// 也避免 "-" 开头的名称被脚手架解析为命令行选项而非项目名）
const PROJECT_NAME_PATTERN = /^(?!\.{1,2}$)[a-zA-Z0-9][a-zA-Z0-9._-]*$/;

export async function create(projectName: string, options: CreateOptions): Promise<void> {
    const template: CreateTemplate = options.template ?? 'default';
    const packageManager: PackageManager = options.packageManager ?? 'pnpm';

    if (!PROJECT_NAME_PATTERN.test(projectName)) {
        throw new CliError(
            `Invalid project name: "${projectName}". Must start with a letter or digit; only letters, digits, ".", "-", and "_" are allowed, and cannot be "." or "..".`
        );
    }

    if (!VALID_TEMPLATES.includes(template)) {
        throw new CliError(
            `Unsupported template: "${String(template)}". Supported: ${VALID_TEMPLATES.join(', ')}.`
        );
    }

    if (!VALID_PACKAGE_MANAGERS.includes(packageManager)) {
        throw new CliError(
            `Unsupported package manager: "${String(packageManager)}". Supported: ${VALID_PACKAGE_MANAGERS.join(', ')}.`
        );
    }

    const baseCwd = options.cwd ?? process.cwd();
    try {
        const baseDirectory = await defaultDiskFs.stat(baseCwd);
        if (!baseDirectory.isDirectory()) {
            throw new Error(`Working directory is not a directory: ${baseCwd}`);
        }
    } catch (error) {
        throw scaffoldError(error);
    }

    const projectDir = path.resolve(baseCwd, projectName);

    if (await defaultDiskFs.pathExists(projectDir)) {
        throw new CliError(`Directory "${projectName}" already exists.`);
    }
    if (isGlobalDryRun()) {
        const { command, args } = getInstallCommand(packageManager);
        printDryRunAction(`scaffold a project using ${TEMPLATES[template]}`, projectDir);
        printDryRunAction('install dependencies', `${projectDir} (${[command, ...args].join(' ')})`);
        printDryRunAction('configure BrutxUI', projectDir);
        return;
    }

    const signal = observeOperationCancellation();
    const lock = await acquireFileLock(path.join(baseCwd, `.${projectName}.brutx-create.lock`), 'brutx-vue', signal);
    try {
        signal?.throwIfAborted();
        if (await defaultDiskFs.pathExists(projectDir)) {
            throw new CliError(`Directory "${projectName}" already exists.`);
        }
        signal?.throwIfAborted();
        await createProject(projectName, projectDir, baseCwd, template, packageManager);
    } finally {
        lock.release();
    }
}

async function createProject(projectName: string, projectDir: string, baseCwd: string, template: CreateTemplate, packageManager: PackageManager): Promise<void> {
    logger.bold(`\nCreating project "${projectName}" with template "${TEMPLATES[template]}"...\n`);

    try {
        await scaffoldProject(projectName, template, baseCwd);
    } catch (error) {
        await defaultDiskFs.remove(projectDir).catch((cleanupError: unknown) => {
            const message = cleanupError instanceof Error ? cleanupError.message : String(cleanupError);
            logger.warn(`Could not remove the incomplete project at "${projectDir}": ${message}`);
        });
        if (error instanceof OperationCancelled) throw error;
        throw scaffoldError(error);
    }

    logger.newLine();
    logger.bold('Installing dependencies...');
    logger.newLine();

    const { command, args } = getInstallCommand(packageManager);
    const resumeInit = 'npx brutx-vue@latest init --yes';
    try {
        await runCommand(command, args, projectDir);
    } catch (error) {
        if (error instanceof OperationCancelled) {
            logger.warn(`To resume setup in "${projectDir}", run '${[command, ...args].join(' ')}', then '${resumeInit}'.`);
            throw error;
        }
        await defaultDiskFs.remove(projectDir).catch(() => {});
        const message = error instanceof Error ? error.message : String(error);
        throw new CliError(`Failed to install dependencies: ${message}`);
    }

    logger.newLine();
    logger.bold('Configuring BrutxUI...');
    logger.newLine();

    try {
        observeOperationCancellation()?.throwIfAborted();
        await init({
            cwd: projectDir,
            yes: true,
            force: true,
            silent: false,
            packageManager,
        });
    } catch (error) {
        if (error instanceof OperationCancelled) {
            logger.warn(`To resume setup in "${projectDir}", run '${resumeInit}'.`);
            throw error;
        }
        // 与 scaffold/install 步骤一致：包装为带操作上下文的 CliError。
        // init 抛出的 CliError 保留其 code/exitCode/cause，避免丢失错误语义。
        // 此时脚手架与依赖安装已完成，目录已存在且可恢复：明确告知用户，避免误以为项目不可用
        const message = error instanceof Error ? error.message : String(error);
        const recoveryHint = ` The project directory "${projectName}" has been created. Run 'cd ${projectName} && npx brutx-vue@latest init' to retry configuration, or delete the directory and re-run create.`;
        if (error instanceof CliError) {
            throw new CliError(`Failed to configure BrutxUI: ${message}${recoveryHint}`, {
                code: error.code,
                exitCode: error.exitCode,
                cause: error,
            });
        }
        throw new CliError(`Failed to configure BrutxUI: ${message}${recoveryHint}`, { cause: error });
    }

    logger.newLine();
    const devCommand = packageManager === 'npm' ? 'npm run dev' : `${packageManager} dev`;
    logger.success(`Project created at ./${projectName}. Run 'cd ${projectName} && ${devCommand}' to start.`);
}
