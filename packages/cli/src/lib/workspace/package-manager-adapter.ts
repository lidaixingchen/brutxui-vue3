import type { PackageManager } from '../types.js';
import { runProcess } from '../run-process.js';
import { logger } from '../logger.js';
import type { WorkspaceTarget } from './target-resolver.js';

const PNPM_WORKSPACE_DIR_ENV = 'NPM_CONFIG_WORKSPACE_DIR';

interface InstallDestination extends WorkspaceTarget {
    workspaceRoot?: string;
    classicYarnRoot?: boolean;
}

export interface CommandExecutionSpec {
    command: PackageManager;
    args: string[];
    cwd: string;
    pnpmWorkspaceRoot?: string;
}

function quoteShellArgument(value: string): string {
    const powerShell = process.platform === 'win32';
    if (/^[-\w@:/.,=+]+$/.test(value) && !(powerShell && value.startsWith('@'))) return value;
    return powerShell
        ? "'" + value.replace(/'/g, "''") + "'"
        : "'" + value.replace(/'/g, "'\\''") + "'";
}

export class PackageManagerAdapter {
    static buildInstallCommand(pm: PackageManager, deps: string[], destination: InstallDestination): CommandExecutionSpec {
        const { packageRoot, workspaceRoot, packageName, classicYarnRoot } = destination;
        if (pm === 'pnpm') {
            const rootFlag = workspaceRoot === packageRoot ? ['--workspace-root'] : [];
            return { command: pm, cwd: packageRoot, pnpmWorkspaceRoot: workspaceRoot, args: ['add', ...rootFlag, '--', ...deps] };
        }

        const cwd = workspaceRoot ?? packageRoot;
        const member = workspaceRoot && workspaceRoot !== packageRoot ? packageName : undefined;
        switch (pm) {
            case 'yarn':
                return {
                    command: pm,
                    cwd,
                    args: member
                        ? ['workspace', member, 'add', ...deps]
                        : ['add', ...(classicYarnRoot && workspaceRoot === packageRoot ? ['--ignore-workspace-root-check'] : []), ...deps],
                };
            case 'bun':
                return { command: pm, cwd, args: ['add', ...(member ? ['--filter', member] : []), ...deps] };
            case 'npm':
                return { command: pm, cwd, args: [...(member ? ['--workspace', member] : []), 'install', ...deps] };
        }
    }

    static getManualInstallCommand(spec: CommandExecutionSpec): string {
        const { command, cwd, pnpmWorkspaceRoot } = spec;
        const directory = quoteShellArgument(cwd);
        const args = spec.args.map(quoteShellArgument).join(' ');
        if (command === 'pnpm') {
            const cmd = `pnpm --dir ${directory} ${args}`;
            if (!pnpmWorkspaceRoot) return cmd;
            const root = quoteShellArgument(pnpmWorkspaceRoot);
            if (process.platform === 'win32') {
                return `& { $workspace = $env:${PNPM_WORKSPACE_DIR_ENV}; try { $env:${PNPM_WORKSPACE_DIR_ENV} = ${root}; ${cmd} } finally { $env:${PNPM_WORKSPACE_DIR_ENV} = $workspace } }`;
            }
            return `${PNPM_WORKSPACE_DIR_ENV}=${root} ${cmd}`;
        }
        const cmd = `${command} ${args}`;
        return process.platform === 'win32'
            ? `& { Push-Location -LiteralPath ${directory}; try { ${cmd} } finally { Pop-Location } }`
            : `(cd ${directory} && ${cmd})`;
    }

    static async executeInstall(spec: CommandExecutionSpec): Promise<void> {
        const { command, args, cwd, pnpmWorkspaceRoot } = spec;
        await runProcess(command, args, {
            cwd,
            packageInstall: true,
            // 成员目录可以有自己的 pnpm-workspace.yaml，安装仍使用已选定的工作区根。
            ...(pnpmWorkspaceRoot ? { env: { ...process.env, [PNPM_WORKSPACE_DIR_ENV]: pnpmWorkspaceRoot } } : {}),
            stdio: 'pipe',
            onStdout: line => logger.log(line),
            onStderr: line => logger.log(line),
        });
    }
}
