import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';
import { RegistryBuildInputs } from '../compiler/build-inputs.js';
import { getDefaultPaths } from './build-paths.js';
import { RegistryWatcher } from './watcher.js';
import type { RunnerOptions } from './build-runner.js';

const runnerDir = path.dirname(fileURLToPath(import.meta.url));

export async function runWatch(options: RunnerOptions = {}): Promise<void> {
    const paths = { ...getDefaultPaths(), ...(options.paths ?? {}) };
    const buildOptions = { ...options, useLiveManifest: true };
    console.log('👀 Starting registry build in watch mode...');

    const watcher = new RegistryWatcher(paths, {
        additionalInputs: {
            directories: [
                path.resolve(runnerDir, '../../../shared/src'),
                path.resolve(runnerDir, '..'),
            ],
            files: [
                path.resolve(runnerDir, '../../../shared/package.json'),
                path.resolve(runnerDir, '../../package.json'),
                path.resolve(runnerDir, '../../tsconfig.json'),
            ],
        },
        // 注入的文件系统和解析器需要保留在调用进程中。
        onRebuild: options.fs || options.componentIndexBuilder || options.moduleResolver
            ? inputs => import('./build-runner.js').then(({ runBuild }) => runBuild(buildOptions, inputs))
            : inputs => runBuildInWorker(buildOptions, inputs),
    });

    await watcher.start({ buildInitially: true });
}

export interface RegistryWorkerData {
    options: RunnerOptions;
    collectInputs: boolean;
}

export interface RegistryWorkerInputs {
    files: string[];
    packageLinks: RegistryBuildInputs['packageLinks'];
    observedFiles: RegistryBuildInputs['observedFiles'];
}

export function runBuildInWorker(options: RunnerOptions, buildInputs?: Set<string>): Promise<void> {
    return new Promise((resolve, reject) => {
        // 每次构建使用独立的模块缓存，读取共享源码及公开契约的当前内容。
        const worker = new Worker(new URL('./build-worker.ts', import.meta.url), {
            workerData: { options, collectInputs: Boolean(buildInputs) } satisfies RegistryWorkerData,
            argv: process.argv.slice(2),
            execArgv: ['--import', import.meta.resolve('tsx')],
        });
        let failure: unknown;
        if (buildInputs) {
            worker.on('message', ({ files, packageLinks, observedFiles }: RegistryWorkerInputs) => {
                for (const input of files) buildInputs.add(input);
                if (buildInputs instanceof RegistryBuildInputs) {
                    for (const [directory, target] of packageLinks) buildInputs.packageLinks.set(directory, target);
                    for (const [filename, version] of observedFiles) buildInputs.observedFiles.set(filename, version);
                }
            });
        }
        worker.once('error', error => {
            failure = error;
        });
        worker.once('exit', code => {
            if (code === 0) resolve();
            else reject(failure ?? new Error(`Registry build worker exited with code ${code}`));
        });
    });
}
