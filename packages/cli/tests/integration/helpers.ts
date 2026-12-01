import { execFile, spawn } from 'child_process';
import { fileURLToPath } from 'url';
import fs from 'fs-extra';
import os from 'os';
import path from 'path';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';
import type { TestContext } from 'vitest';
import type { IntegrationTemplate } from './matrix.js';

export interface CliProject {
    root: string;
    cleanupRoot: string;
    fakeBin: string;
    installLog: string;
}

export interface TestProject extends CliProject {
    workspaceRoot: string;
    template: IntegrationTemplate;
}

export interface CliResult {
    code: number | null;
    stdout: string;
    stderr: string;
}

const cliRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const repoRoot = path.resolve(cliRoot, '../..');
const exec = promisify(execFile);
const processExitPollMs = 20;

const cliEntry = path.join(cliRoot, 'dist', 'index.js');
export const localRegistry = path.join(repoRoot, 'packages', 'registry', 'registry');

export interface CreateTestProjectOptions {
    template?: IntegrationTemplate;
    isolatedParent?: boolean;
}

interface ProjectProcesses {
    cancellation: AbortController;
    pending: Set<Promise<CliResult>>;
}

const projectProcesses = new WeakMap<CliProject, ProjectProcesses>();

function getProjectProcesses(project: CliProject): ProjectProcesses {
    let processes = projectProcesses.get(project);
    if (!processes) {
        processes = { cancellation: new AbortController(), pending: new Set() };
        projectProcesses.set(project, processes);
    }
    return processes;
}

export function useTestProject(test: TestContext, options?: CreateTestProjectOptions): Promise<TestProject> {
    const project = createTestProject(options);
    test.onTestFinished(async () => removeTestProject(await project));
    return project;
}

export function shouldKeepTestProject(): boolean {
    return process.env.BRUTX_KEEP_INTEGRATION_TMP === '1';
}

export async function createTestProject(options: CreateTestProjectOptions = {}): Promise<TestProject> {
    const template = options.template ?? 'vite-vue';
    const tempDir = path.join(os.homedir(), '.brutx-integration-tmp');
    await fs.ensureDir(tempDir);
    const workspaceRoot = await fs.mkdtemp(path.join(tempDir, 'brutx-cli-'));
    const root = template === 'monorepo-subpackage'
        ? path.join(workspaceRoot, 'apps', 'web')
        : options.isolatedParent ? path.join(workspaceRoot, 'project') : workspaceRoot;
    const fakeBin = path.join(workspaceRoot, '.fake-bin');
    const installLog = path.join(workspaceRoot, 'install-log.jsonl');

    const project = {
        root,
        workspaceRoot,
        cleanupRoot: workspaceRoot,
        fakeBin,
        installLog,
        template,
    };

    try {
        await fs.ensureDir(fakeBin);
        await writeProjectTemplate(workspaceRoot, root, template);
        await writeFakePackageManager(fakeBin);
        return project;
    } catch (error) {
        await removeTestProject(project);
        throw error;
    }
}

async function writeProjectTemplate(
    workspaceRoot: string,
    root: string,
    template: IntegrationTemplate
): Promise<void> {
    if (template === 'monorepo-subpackage') {
        await fs.ensureDir(root);
        await fs.writeJson(path.join(workspaceRoot, 'package.json'), {
            private: true,
            workspaces: ['apps/*'],
        }, { spaces: 2 });
        await fs.writeFile(path.join(workspaceRoot, 'pnpm-workspace.yaml'), 'packages:\n  - apps/*\n');
    }

    if (template === 'nuxt') {
        await writeNuxtProject(root);
    } else {
        await writeViteProject(root);
    }

    // Pin pnpm virtual-store-dir to an absolute realpath to prevent
    // ERR_PNPM_UNEXPECTED_VIRTUAL_STORE caused by Windows short/long path aliases
    // (e.g. LIDAIX~1 vs lidaixingchen) resolving differently across subprocess invocations.
    const virtualStoreDir = path.join(workspaceRoot, 'node_modules', '.pnpm').replace(/\\/g, '/');
    await fs.writeFile(path.join(root, '.npmrc'), `virtual-store-dir=${virtualStoreDir}\n`);
}

async function writeViteProject(root: string): Promise<void> {
    await fs.ensureDir(path.join(root, 'src'));
    await fs.writeJson(path.join(root, 'package.json'), {
        type: 'module',
        dependencies: {
            '@vitejs/plugin-vue': '^6.0.0',
            tailwindcss: '^4.0.0',
            vite: '^8.0.0',
            vue: '^3.5.0',
        },
        devDependencies: {},
    }, { spaces: 2 });
    await fs.writeJson(path.join(root, 'tsconfig.json'), {
        compilerOptions: {
            baseUrl: '.',
            paths: {
                '@/*': ['src/*'],
            },
        },
    }, { spaces: 2 });
    await fs.writeFile(path.join(root, 'src', 'main.ts'), 'import { createApp } from "vue"\n');
    await fs.writeFile(path.join(root, 'src', 'index.css'), '@import "tailwindcss";\n');
}

async function writeNuxtProject(root: string): Promise<void> {
    await fs.ensureDir(path.join(root, 'assets', 'css'));
    await fs.writeJson(path.join(root, 'package.json'), {
        type: 'module',
        dependencies: {
            nuxt: '^3.0.0',
            tailwindcss: '^4.0.0',
            vue: '^3.5.0',
        },
        devDependencies: {},
    }, { spaces: 2 });
    await fs.writeJson(path.join(root, 'tsconfig.json'), {
        compilerOptions: {
            baseUrl: '.',
            paths: {
                '@/*': ['./*'],
            },
        },
    }, { spaces: 2 });
    await fs.writeFile(path.join(root, 'nuxt.config.ts'), 'export default defineNuxtConfig({ css: ["~/assets/css/main.css"] })\n');
    await fs.writeFile(path.join(root, 'app.vue'), '<template><NuxtPage /></template>\n');
    await fs.writeFile(path.join(root, 'assets', 'css', 'main.css'), '@import "tailwindcss";\n');
}

export async function removeTestProject(project: CliProject): Promise<void> {
    const processes = getProjectProcesses(project);
    processes.cancellation.abort();
    await Promise.all(processes.pending);

    if (shouldKeepTestProject()) {
        console.warn(`Keeping integration test project at ${project.root}`);
        return;
    }

    await fs.remove(project.cleanupRoot);
}

interface RunOptions {
    cwd?: string;
    env?: NodeJS.ProcessEnv;
    signal?: AbortSignal;
}

async function stopProcessTree(pid: number): Promise<void> {
    if (process.platform === 'win32') {
        try {
            await exec('taskkill.exe', ['/PID', String(pid), '/T', '/F'], { windowsHide: true });
        } catch (error) {
            try {
                process.kill(pid, 0);
            } catch (probeError) {
                if ((probeError as NodeJS.ErrnoException).code === 'ESRCH') return;
            }
            throw error;
        }
        return;
    }

    while (true) {
        try {
            process.kill(-pid, 'SIGKILL');
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code === 'ESRCH') return;
            throw error;
        }

        // 包管理器使用自己的管道。等进程组里只剩已退出、待回收的进程，再删除目录。
        const { stdout } = await exec('ps', ['-A', '-o', 'pgid=,stat=']);
        const running = stdout.trim().split('\n').some(line => {
            const [group, status] = line.trim().split(/\s+/);
            return group === String(pid) && !status.startsWith('Z');
        });
        if (!running) return;
        await sleep(processExitPollMs, undefined, { ref: false });
    }
}

export function runTestProcess(
    project: CliProject,
    executable: string,
    args: string[],
    options: RunOptions = {},
): Promise<CliResult> {
    const pathKey = Object.keys(process.env).find(k => k.toLowerCase() === 'path') || 'PATH';
    const originalPath = process.env[pathKey] || '';
    const env: NodeJS.ProcessEnv = {
        ...process.env,
        TEMP: project.cleanupRoot,
        TMP: project.cleanupRoot,
        TMPDIR: project.cleanupRoot,
        BRUTX_CACHE_DIR: path.join(project.cleanupRoot, '.cache'),
        BRUTX_FAKE_PM_LOG: project.installLog,
        CI: '1',
        NO_COLOR: '1',
        PATH: `${project.fakeBin}${path.delimiter}${originalPath}`,
        ...options.env,
    };
    if (pathKey !== 'PATH') env[pathKey] = env.PATH;

    const processes = getProjectProcesses(project);
    const fixtureSignal = processes.cancellation.signal;
    const signal = options.signal ? AbortSignal.any([fixtureSignal, options.signal]) : fixtureSignal;
    if (signal.aborted) return Promise.resolve({ code: null, stdout: '', stderr: '' });

    const completion = new Promise<CliResult>((resolve, reject) => {
        let stdout = '';
        let stderr = '';
        let termination: Promise<void> | undefined;
        let interrupted = false;
        const child = spawn(executable, args, {
            cwd: options.cwd ?? project.root,
            env,
            detached: process.platform !== 'win32',
            windowsHide: true,
            stdio: ['ignore', 'pipe', 'pipe'],
        });
        child.stdout.setEncoding('utf8').on('data', chunk => { stdout += chunk; });
        child.stderr.setEncoding('utf8').on('data', chunk => { stderr += chunk; });
        child.on('error', error => { stderr += error.message; });
        const stop = () => {
            if (!child.pid || termination) return;
            termination = stopProcessTree(child.pid);
            void termination.catch(reject);
        };
        const abort = () => {
            if (child.exitCode !== null || child.signalCode !== null) return;
            interrupted = true;
            stop();
        };
        child.once('exit', () => {
            // Unix 的独立进程组在命令退出后仍可能有成员，其中有的会持有输出管道。
            if (process.platform !== 'win32') stop();
        });
        signal.addEventListener('abort', abort, { once: true });
        child.once('close', (code, exitSignal) => {
            signal.removeEventListener('abort', abort);
            void Promise.resolve(termination).then(() => {
                const exitCode = code ?? (exitSignal ? null : 1);
                resolve({ code: interrupted && process.platform === 'win32' ? null : exitCode, stdout, stderr });
            }, reject);
        });
    });
    processes.pending.add(completion);
    // 取消失败时由清理钩子报告错误并保留工作目录。
    void completion.then(() => processes.pending.delete(completion), () => {});
    return completion;
}

export async function runCli(project: CliProject, args: string[], options?: RunOptions): Promise<CliResult> {
    if (!(await fs.pathExists(cliEntry))) {
        throw new Error(`CLI build output does not exist: ${cliEntry}. Run pnpm --filter brutx-vue build first.`);
    }
    return runTestProcess(project, process.execPath, [cliEntry, ...args], options);
}

export async function readInstallLog(project: TestProject): Promise<Array<{ command: string; args: string[]; cwd: string }>> {
    if (!(await fs.pathExists(project.installLog))) {
        return [];
    }

    const content = await fs.readFile(project.installLog, 'utf-8');
    return content
        .split(/\r?\n/)
        .filter(Boolean)
        .map((line) => JSON.parse(line));
}

async function writeFakePackageManager(fakeBin: string): Promise<void> {
    const scriptPath = path.join(fakeBin, 'fake-package-manager.cjs');
    const script = [
        'const fs = require("fs");',
        'const path = require("path");',
        'try {',
        '  const logPath = process.env.BRUTX_FAKE_PM_LOG;',
        '  if (logPath) {',
        '    fs.appendFileSync(logPath, JSON.stringify({',
        '      command: path.basename(process.argv[1]),',
        '      args: process.argv.slice(2),',
        '      cwd: process.cwd(),',
        '    }) + "\\n");',
        '  }',
        '  const args = process.argv.slice(2);',
        '  const isAdd = args.includes("add") || args.includes("install") || args.includes("i");',
        '  if (isAdd) {',
        '    const pkgPath = path.join(process.cwd(), "package.json");',
        '    if (fs.existsSync(pkgPath)) {',
        '      try {',
        '        const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf-8"));',
        '        pkg.dependencies = pkg.dependencies || {};',
        '        pkg.devDependencies = pkg.devDependencies || {};',
        '        const isDev = args.includes("-D") || args.includes("--save-dev") || args.includes("-d");',
        '        const target = isDev ? pkg.devDependencies : pkg.dependencies;',
        '        const packages = args.filter(arg => !arg.startsWith("-") && arg !== "add" && arg !== "install" && arg !== "i");',
        '        for (const p of packages) {',
        '          const name = p.startsWith("@") ? p.split("@").slice(0, 2).join("@") : p.split("@")[0];',
        '          if (name) {',
        '            target[name] = "workspace:*";',
        '          }',
        '        }',
        '        fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2));',
        '      } catch (e) {',
        '        console.error("FAKE_PM_ERROR (catch):", e.message, e.stack);',
        '        if (logPath) {',
        '          fs.appendFileSync(logPath, JSON.stringify({ error: e.message, stack: e.stack }) + "\\n");',
        '        }',
        '      }',
        '    } else {',
        '      console.error("FAKE_PM_ERROR: package.json does not exist at", pkgPath);',
        '    }',
        '  } else {',
        '    console.error("FAKE_PM_ERROR: not an add command", args);',
        '  }',
        '} catch (e) {',
        '  console.error("FAKE_PM_FATAL:", e.message, e.stack);',
        '} finally {',
        '  process.exit(0);',
        '}',
    ].join('\n');

    await fs.writeFile(scriptPath, script);

    // Write a package.json with "type": "commonjs" in fakeBin so that Node.js
    // treats the extensionless shims (npm, pnpm, etc.) as CommonJS modules.
    // Without this, the nearest package.json (the test project's, which has
    // "type": "module") causes Node.js to treat the shims as ESM, where
    // require() is not defined — breaking the fake PM on Linux.
    await fs.writeJson(path.join(fakeBin, 'package.json'), { type: 'commonjs' });

    // Use process.execPath (absolute path to node) in the shebang instead of
    // /usr/bin/env node. On Linux CI, /usr/bin/env may not find node if PATH
    // differs between the test runner and the spawned subprocess environment.
    for (const pm of ['npm', 'pnpm', 'yarn', 'bun']) {
        await fs.writeFile(path.join(fakeBin, pm), `#!${process.execPath}\nrequire(${JSON.stringify(scriptPath)});\n`);
        await fs.writeFile(path.join(fakeBin, `${pm}.cmd`), `@echo off\r\nnode "${scriptPath}" %*\r\n`);
        await fs.writeFile(path.join(fakeBin, `${pm}.ps1`), `node "${scriptPath}" $args\r\n`);
        await fs.chmod(path.join(fakeBin, pm), 0o755);
    }
}
