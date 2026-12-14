import assert from 'node:assert/strict';
import { EventEmitter, once } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { ProcessTreeManager } from './consumer-artifacts.mjs';
import {
    MAX_CONSUMER_CONCURRENCY,
    registerConsumerMatrixSignalHandlers,
    runConsumerMatrix,
} from './consumer-matrix.mjs';

const WORKER_READY_TIMEOUT_MS = 30_000;
const WORKER_DELAY_MS = 400;
const FAILURE_EXIT_CODE = 7;

const workerSource = String.raw`
import { once } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const valueAfter = (option) => args[args.indexOf(option) + 1];
const id = valueAfter('--filter');
const artifactsPath = valueAfter('--artifacts');
const appendEvent = (event) => fs.appendFileSync(process.env.EVENTS_PATH, JSON.stringify({ event, id, pid: process.pid, time: Date.now() }) + '\n');
const wait = (duration) => new Promise(resolve => setTimeout(resolve, duration));

appendEvent('start');
if (process.send) {
    const release = once(process, 'message');
    process.send('ready');
    const [message] = await release;
    if (message !== 'release') throw new Error('Expected the parent to release the worker.');
    process.disconnect();
}
if (process.env.FAIL_ID === id) {
    process.exit(Number(process.env.FAILURE_EXIT_CODE));
}

await wait(Number(process.env.WORKER_DELAY_MS));
const artifactContents = fs.readFileSync(artifactsPath, 'utf-8');
const evidencePath = path.join(process.env.BRUTX_CONSUMER_EVIDENCE_DIR, 'evidence.json');
fs.mkdirSync(path.dirname(evidencePath), { recursive: true });
fs.writeFileSync(evidencePath, JSON.stringify({ id, artifactContents }));
const result = {
    id,
    success: true,
    durationMs: Number(process.env.WORKER_DELAY_MS),
    artifactsPath,
    artifactContents,
    evidencePath,
    resultsPath: process.env.BRUTX_CONSUMER_RESULTS_PATH,
};
fs.mkdirSync(path.dirname(result.resultsPath), { recursive: true });
fs.writeFileSync(result.resultsPath, JSON.stringify({ results: [result] }));
appendEvent('end');
`;

function createTempDirectory(prefix) {
    return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function createWorkerEnvironment(overrides = {}) {
    const env = { ...process.env, ...overrides };
    delete env.NODE_TEST_CONTEXT;
    return env;
}

function makeRunnerFixture(directory) {
    const scriptPath = path.join(directory, 'consumer-worker.mjs');
    fs.writeFileSync(scriptPath, workerSource);
    return scriptPath;
}

function activeWorkerMaximum(events) {
    const active = new Set();
    let maximum = 0;
    for (const { event, id } of events) {
        if (event === 'start') active.add(id);
        if (event === 'end') active.delete(id);
        maximum = Math.max(maximum, active.size);
    }
    return maximum;
}

async function waitForWorkerReady(child) {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    try {
        const [message] = await Promise.race([
            once(child, 'message', options),
            once(child, 'close', options).then(([code, signal]) => {
                throw new Error(`Fixture exited before becoming ready (${signal ?? code}).`);
            }),
            delay(WORKER_READY_TIMEOUT_MS, undefined, options).then(() => {
                throw new Error(`Fixture ${child.pid} did not send ready within ${WORKER_READY_TIMEOUT_MS} ms.`);
            }),
        ]);
        assert.equal(message, 'ready');
    } finally {
        controller.abort();
    }
}

test('consumer matrix uses one shared artifact with isolated per-consumer evidence and results', async () => {
    const directory = createTempDirectory('brutx-consumer-matrix-test-');
    const processManager = new ProcessTreeManager();
    try {
        const scriptPath = makeRunnerFixture(directory);
        const artifactsPath = path.join(directory, 'candidate-manifest.json');
        const artifactContents = JSON.stringify({ candidate: 'shared-read-only-input' });
        fs.writeFileSync(artifactsPath, artifactContents);
        const eventsPath = path.join(directory, 'events.jsonl');
        const evidenceDirectory = path.join(directory, 'evidence');
        const resultsDirectory = path.join(directory, 'results');
        const tests = ['U1', 'C1', 'C3'];

        const firstWave = [];
        const execution = runConsumerMatrix({
            tests,
            scriptPath,
            artifactsPath,
            evidenceDirectory,
            resultsDirectory,
            env: createWorkerEnvironment({
                EVENTS_PATH: eventsPath,
                WORKER_DELAY_MS: String(WORKER_DELAY_MS),
            }),
            processManager,
            spawnProcess(command, args, options) {
                if (firstWave.length === MAX_CONSUMER_CONCURRENCY) return spawn(command, args, options);
                const child = spawn(command, args, { ...options, stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
                firstWave.push(child);
                return child;
            },
        });
        assert.equal(firstWave.length, MAX_CONSUMER_CONCURRENCY);
        await Promise.all(firstWave.map(waitForWorkerReady));
        for (const child of firstWave) child.send('release');
        const outcomes = await execution;

        assert.equal(outcomes.length, tests.length);
        assert.ok(outcomes.every(outcome => outcome.started && outcome.exitCode === 0));
        assert.equal(new Set(outcomes.map(outcome => outcome.resultsPath)).size, tests.length);
        assert.ok(outcomes.every(outcome => outcome.resultsPath.endsWith(path.join(outcome.id, 'consumer-results.json'))));

        const events = fs.readFileSync(eventsPath, 'utf-8').trim().split('\n').map(line => JSON.parse(line));
        assert.equal(activeWorkerMaximum(events), MAX_CONSUMER_CONCURRENCY);
        assert.deepEqual(fs.readFileSync(artifactsPath, 'utf-8'), artifactContents);

        for (const outcome of outcomes) {
            const [result] = JSON.parse(fs.readFileSync(outcome.resultsPath, 'utf-8')).results;
            assert.equal(result.id, outcome.id);
            assert.equal(result.artifactsPath, artifactsPath);
            assert.equal(result.artifactContents, artifactContents);
            assert.equal(result.evidencePath, path.join(evidenceDirectory, outcome.id, 'evidence.json'));
            assert.deepEqual(JSON.parse(fs.readFileSync(result.evidencePath, 'utf-8')), { id: outcome.id, artifactContents });
        }
    } finally {
        await processManager.cleanupAll();
        fs.rmSync(directory, { recursive: true, force: true });
    }
});

test('consumer matrix starts only the configured number of child processes at once', async () => {
    const directory = createTempDirectory('brutx-consumer-matrix-limit-test-');
    try {
        const artifactsPath = path.join(directory, 'candidate-manifest.json');
        const artifactContents = 'shared candidate';
        fs.writeFileSync(artifactsPath, artifactContents);
        const evidenceDirectory = path.join(directory, 'evidence');
        const events = [];
        const children = new Map();
        let nextPid = 1;
        let activeCount = 0;
        let maximumActiveCount = 0;

        const finishChild = (child, exitCode, signal) => {
            if (child.closed) return;
            child.closed = true;
            activeCount -= 1;
            child.emit('close', exitCode, signal);
        };
        const processManager = {
            track(child) {
                children.set(child.pid, child);
            },
            async killProcessTree(pid) {
                const child = children.get(pid);
                if (child) finishChild(child, null, 'SIGTERM');
            },
        };
        const spawnProcess = (_command, args, options) => {
            const id = args[2];
            const artifactsArgument = args[4];
            const child = new EventEmitter();
            child.pid = nextPid++;
            activeCount += 1;
            maximumActiveCount = Math.max(maximumActiveCount, activeCount);
            events.push({ event: 'start', id });

            setTimeout(() => {
                if (child.closed) return;
                const contents = fs.readFileSync(artifactsArgument, 'utf-8');
                const evidencePath = path.join(options.env.BRUTX_CONSUMER_EVIDENCE_DIR, 'evidence.json');
                fs.mkdirSync(path.dirname(evidencePath), { recursive: true });
                fs.writeFileSync(evidencePath, contents);
                const resultsPath = options.env.BRUTX_CONSUMER_RESULTS_PATH;
                fs.mkdirSync(path.dirname(resultsPath), { recursive: true });
                fs.writeFileSync(resultsPath, JSON.stringify({ results: [{ id, success: true, artifactsArgument, evidencePath, resultsPath }] }));
                events.push({ event: 'end', id });
                finishChild(child, 0, null);
            }, WORKER_DELAY_MS);

            return child;
        };

        const outcomes = await runConsumerMatrix({
            tests: ['U1', 'C1', 'C3'],
            scriptPath: path.join(directory, 'unused-worker.mjs'),
            artifactsPath,
            evidenceDirectory,
            resultsDirectory: path.join(directory, 'results'),
            processManager,
            spawnProcess,
        });

        assert.equal(maximumActiveCount, MAX_CONSUMER_CONCURRENCY);
        assert.ok(outcomes.every(outcome => outcome.exitCode === 0));
        assert.equal(new Set(outcomes.map(outcome => outcome.resultsPath)).size, outcomes.length);
        assert.deepEqual(events.filter(event => event.event === 'start').map(event => event.id), ['U1', 'C1', 'C3']);
        assert.ok(outcomes.every(outcome => {
            const result = JSON.parse(fs.readFileSync(outcome.resultsPath, 'utf-8')).results[0];
            return result.artifactsArgument === artifactsPath
                && result.resultsPath === outcome.resultsPath
                && result.evidencePath === path.join(evidenceDirectory, outcome.id, 'evidence.json')
                && fs.existsSync(result.evidencePath)
                && fs.readFileSync(result.evidencePath, 'utf-8') === artifactContents;
        }));
    } finally {
        fs.rmSync(directory, { recursive: true, force: true });
    }
});

test('consumer matrix propagates failures, stops active siblings, and records unstarted matrices', async () => {
    const directory = createTempDirectory('brutx-consumer-matrix-failure-test-');
    const processManager = new ProcessTreeManager();
    try {
        const scriptPath = makeRunnerFixture(directory);
        const artifactsPath = path.join(directory, 'candidate-manifest.json');
        fs.writeFileSync(artifactsPath, 'shared candidate');
        const firstWave = [];
        const execution = runConsumerMatrix({
            tests: ['U1', 'C1', 'C3'],
            scriptPath,
            artifactsPath,
            evidenceDirectory: path.join(directory, 'evidence'),
            resultsDirectory: path.join(directory, 'results'),
            env: createWorkerEnvironment({
                EVENTS_PATH: path.join(directory, 'events.jsonl'),
                FAIL_ID: 'U1',
                FAILURE_EXIT_CODE: String(FAILURE_EXIT_CODE),
                WORKER_DELAY_MS: String(WORKER_DELAY_MS),
            }),
            processManager,
            spawnProcess(command, args, options) {
                if (firstWave.length === MAX_CONSUMER_CONCURRENCY) return spawn(command, args, options);
                const child = spawn(command, args, { ...options, stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
                firstWave.push(child);
                return child;
            },
        });
        assert.equal(firstWave.length, MAX_CONSUMER_CONCURRENCY);
        await Promise.all(firstWave.map(waitForWorkerReady));
        firstWave[0].send('release');
        const outcomes = await execution;

        assert.equal(outcomes.length, 3);
        assert.equal(outcomes[0].exitCode, FAILURE_EXIT_CODE);
        assert.equal(outcomes[1].started, true);
        assert.notEqual(outcomes[1].exitCode, 0);
        assert.ok(outcomes[1].signal || Number.isInteger(outcomes[1].exitCode));
        assert.equal(outcomes[2].started, false);
        assert.match(outcomes[2].error, /Not started/);
    } finally {
        await processManager.cleanupAll();
        fs.rmSync(directory, { recursive: true, force: true });
    }
});

const signalCases = [
    ['SIGINT', 130],
    ['SIGTERM', 143],
];

for (const [signal, expectedExitCode] of signalCases) {
    test(`${signal} cleans up tracked consumer children and exits with its conventional code`, async () => {
        const directory = createTempDirectory('brutx-consumer-matrix-signal-test-');
        const stoppedPath = path.join(directory, 'worker.stopped');
        const workerPath = path.join(directory, 'signal-worker.mjs');
        fs.writeFileSync(workerPath, [
            "import fs from 'node:fs'",
            "process.on('SIGTERM', () => {",
            "  fs.writeFileSync(process.env.STOPPED_PATH, 'stopped')",
            '  process.exit(0)',
            '})',
            "process.on('disconnect', () => process.exit(0))",
            "process.send('ready')",
        ].join('\n'));

        const processManager = new ProcessTreeManager();
        const worker = spawn(process.execPath, [workerPath], {
            detached: process.platform !== 'win32',
            stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
            env: createWorkerEnvironment({
                STOPPED_PATH: stoppedPath,
            }),
        });
        const workerExit = new Promise(resolve => worker.once('close', resolve));
        processManager.track(worker, 'signal cleanup fixture');

        try {
            await waitForWorkerReady(worker);
            const signalTarget = new EventEmitter();
            let complete;
            const exitPromise = new Promise(resolve => {
                complete = resolve;
            });
            signalTarget.exit = complete;
            registerConsumerMatrixSignalHandlers(processManager, signalTarget);
            signalTarget.emit(signal);

            assert.equal(await exitPromise, expectedExitCode);
            await workerExit;
            assert.equal(processManager.isRunning(worker.pid), false);
            if (process.platform !== 'win32') {
                assert.equal(fs.readFileSync(stoppedPath, 'utf-8'), 'stopped');
            }
        } finally {
            await processManager.cleanupAll();
            fs.rmSync(directory, { recursive: true, force: true });
        }
    });
}
