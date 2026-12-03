import { parentPort, workerData } from 'node:worker_threads';
import { RegistryBuildInputs } from '../compiler/build-inputs.js';
import { runBuild } from './build-runner.js';
import type { RegistryWorkerData, RegistryWorkerInputs } from './watch-runner.js';

const { options, collectInputs } = workerData as RegistryWorkerData;
const inputs = collectInputs ? new RegistryBuildInputs() : undefined;
try {
    await runBuild(options, inputs);
} finally {
    if (inputs) parentPort?.postMessage({
        files: [...inputs],
        packageLinks: inputs.packageLinks,
        observedFiles: inputs.observedFiles,
    } satisfies RegistryWorkerInputs);
}
