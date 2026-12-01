import { parentPort, workerData } from 'node:worker_threads';
import { runBuild } from './build-runner.js';
import type { RegistryWorkerData } from './watch-runner.js';

const { options, collectInputs } = workerData as RegistryWorkerData;
const inputs = collectInputs ? new Set<string>() : undefined;
try {
    await runBuild(options, inputs);
} finally {
    if (inputs) parentPort?.postMessage([...inputs]);
}
