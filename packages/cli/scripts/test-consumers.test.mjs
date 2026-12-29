import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { assertConsumerLocks, consumerLockEnv, installLockedConsumer } from '../../../scripts/testing/consumer-lock.mjs';
import {
    loadCandidateArtifacts,
    summarizeCandidateArtifacts,
} from '../../../scripts/testing/consumer-artifacts.mjs';
import { CONSUMER_RESULTS_PATH_ENV } from '../../../scripts/testing/consumer-matrix.mjs';
import {
    C1_COMPONENT_NAMES,
    COLLECTION_COMPONENT_NAMES,
    C1_UPDATE_COMPONENT_NAMES,
    C1_UPDATE_TARGET_FILES,
    C1_BASELINE_SHARED_MODULE_PATH,
    C1_BASELINE_SHARED_MODULE_MARKER,
    C1_BASELINE_MISSING_MODULE_COMPONENT,
    C1_BASELINE_MISSING_MODULE_PATH,
    assertC1BaselineDependencies,
    assertC1UpdateDifferences,
    parseConsumerArguments,
    readPrivateComposableNames,
    selectConsumerTests,
    writeC1Source,
    writeU1Consumer,
} from './test-consumers.mjs';

const collectionFixtureTags = [
    ['select', 'Select'],
    ['command', 'Command'],
    ['combobox', 'Combobox'],
    ['cascader', 'Cascader'],
    ['tree-select', 'TreeSelect'],
    ['tree-view', 'TreeView'],
    ['transfer', 'Transfer'],
    ['dropdown-menu', 'DropdownMenuItem'],
];

test('consumer selector defaults to the two core matrices', () => {
    assert.deepEqual(selectConsumerTests([]), ['U1', 'C1']);
    assert.deepEqual(selectConsumerTests(['--filter', 'u1']), ['U1']);
    assert.deepEqual(selectConsumerTests(['--filter=C3']), ['C3']);
    assert.deepEqual(selectConsumerTests(['--all']), ['U1', 'C1', 'C3']);
});

test('consumer selector returns independent selections', () => {
    const firstSelection = selectConsumerTests([]);
    firstSelection.push('C3');
    assert.deepEqual(selectConsumerTests([]), ['U1', 'C1']);
});

test('consumer selector keeps artifact input separate from matrix selection', () => {
    const parsed = parseConsumerArguments(['--filter', 'C1', '--artifacts', '/tmp/candidate']);
    assert.equal(parsed.filter, 'C1');
    assert.equal(parsed.artifactsPath, '/tmp/candidate');
    assert.deepEqual(parsed.tests, ['C1']);
});

test('parallel consumer selection preserves default and all matrix semantics', () => {
    assert.equal(parseConsumerArguments([]).parallel, false);

    const defaultParallel = parseConsumerArguments(['--parallel']);
    assert.equal(defaultParallel.parallel, true);
    assert.deepEqual(defaultParallel.tests, ['U1', 'C1']);

    const allParallel = parseConsumerArguments(['--parallel', '--all', '--artifacts', '/tmp/candidate']);
    assert.equal(allParallel.parallel, true);
    assert.deepEqual(allParallel.tests, ['U1', 'C1', 'C3']);
    assert.equal(allParallel.artifactsPath, '/tmp/candidate');
});

test('private consumer type checks derive composables from the API contract', () => {
    const privateComposableNames = readPrivateComposableNames();

    assert.ok(privateComposableNames.length > 0);
});

test('U1 and C1 fixtures render collection components and CodeBlock', () => {
    assert.deepEqual(COLLECTION_COMPONENT_NAMES, collectionFixtureTags.map(([name]) => name));
    assert.ok(COLLECTION_COMPONENT_NAMES.every(name => C1_COMPONENT_NAMES.includes(name)));
    assert.ok(C1_COMPONENT_NAMES.includes('code-block'));

    const u1Dir = fs.mkdtempSync(path.join(os.tmpdir(), 'brutx-u1-fixture-test-'));
    const c1Dir = fs.mkdtempSync(path.join(os.tmpdir(), 'brutx-c1-fixture-test-'));
    try {
        writeU1Consumer(u1Dir);
        writeC1Source(c1Dir);

        for (const dir of [u1Dir, c1Dir]) {
            const config = JSON.parse(fs.readFileSync(path.join(dir, 'tsconfig.json'), 'utf-8'));
            assert.equal(config.vueCompilerOptions?.strictTemplates, true);
            assert.equal(config.compilerOptions.strict, true);
            assert.equal(config.compilerOptions.skipLibCheck, false);
            assert.ok(config.include.includes('src/**/*.vue'));
        }
        const u1Source = fs.readFileSync(path.join(u1Dir, 'src/App.vue'), 'utf-8');
        const c1Source = fs.readFileSync(path.join(c1Dir, 'src/App.vue'), 'utf-8');
        for (const [name, tag] of collectionFixtureTags) {
            assert.match(u1Source, new RegExp(`<${tag}(?:\\s|>)`), `U1 fixture does not render ${name}`);
            assert.match(c1Source, new RegExp(`<${tag}(?:\\s|>)`), `C1 fixture does not render ${name}`);
        }
        assert.match(u1Source, /<DropdownMenuItem data-tone="danger">/);
        assert.match(c1Source, /<DropdownMenuItem data-tone="danger">/);
        assert.match(u1Source, /<CodeBlock\s/);
        assert.match(u1Source, /<CodeBlockFromSubpath\s/);
        assert.match(c1Source, /<CodeBlock\s/);
    } finally {
        fs.rmSync(u1Dir, { recursive: true, force: true });
        fs.rmSync(c1Dir, { recursive: true, force: true });
    }
});

test('C1 requires a real outdated diff for Button and every collection update target', () => {
    const expectedTargets = ['button', ...collectionFixtureTags.map(([name]) => name)];
    assert.deepEqual(C1_UPDATE_COMPONENT_NAMES, expectedTargets);
    assert.deepEqual(Object.keys(C1_UPDATE_TARGET_FILES), expectedTargets);

    const differences = expectedTargets.map(component => ({ component, integrityStatus: 'outdated' }));
    assert.doesNotThrow(() => assertC1UpdateDifferences(differences));
    assert.throws(
        () => assertC1UpdateDifferences(differences.map(result => ({ ...result, integrityStatus: 'up-to-date' }))),
        /diff 未识别 button/,
    );

    for (const component of expectedTargets) {
        assert.throws(
            () => assertC1UpdateDifferences(differences.filter(result => result.component !== component)),
            new RegExp(`diff 未识别 ${component}`),
        );
    }
});

const invalidSelectorCases = [
    {
        args: ['--filter', 'unknown'],
        message: /Unknown consumer filter "unknown"/,
    },
    {
        args: ['--filter', ''],
        message: /--filter requires a non-empty consumer id/,
    },
    {
        args: ['--filter'],
        message: /--filter requires a non-empty consumer id/,
    },
    {
        args: ['--filter', '--all'],
        message: /--filter requires a non-empty consumer id/,
    },
    {
        args: ['--filter', 'U1', '--filter', 'C1'],
        message: /Duplicate --filter option/,
    },
    {
        args: ['--all', '--filter', 'U1'],
        message: /--all and --filter cannot be used together/,
    },
    {
        args: ['--all', '--all'],
        message: /Duplicate --all option/,
    },
    {
        args: ['--parallel', '--parallel'],
        message: /Duplicate --parallel option/,
    },
    {
        args: ['--artifacts'],
        message: /--artifacts requires a candidate directory/,
    },
    {
        args: ['--artifacts', ''],
        message: /--artifacts requires a candidate directory/,
    },
    {
        args: ['--artifacts', '/tmp/one', '--artifacts', '/tmp/two'],
        message: /Duplicate --artifacts option/,
    },
    {
        args: ['--unsupported'],
        message: /Unknown consumer option or positional argument/,
    },
    {
        args: ['U1'],
        message: /Unknown consumer option or positional argument/,
    },
];

for (const { args, message } of invalidSelectorCases) {
    test(`rejects invalid consumer selector: ${args.join(' ') || '<empty>'}`, () => {
        assert.throws(() => selectConsumerTests(args), message);
    });
}

test('C1 baseline checks require an older shared module and an absent candidate module', () => {
    const consumerDir = fs.mkdtempSync(path.join(os.tmpdir(), 'brutx-c1-baseline-test-'));
    try {
        const sharedModulePath = path.join(consumerDir, 'src/lib/collection-item-variants.ts');
        const missingModulePath = path.join(consumerDir, 'src/components/ui/transfer/transfer-variants.ts');
        fs.mkdirSync(path.dirname(sharedModulePath), { recursive: true });
        fs.mkdirSync(path.dirname(missingModulePath), { recursive: true });
        const candidateSharedContent = 'export const collectionItemVariants = () => "candidate";\n';
        fs.writeFileSync(sharedModulePath, `${C1_BASELINE_SHARED_MODULE_MARKER}${candidateSharedContent}`);

        const projectedTransferComponent = {
            name: C1_BASELINE_MISSING_MODULE_COMPONENT,
            files: [{
                path: C1_BASELINE_MISSING_MODULE_PATH,
                targetPath: missingModulePath,
                content: 'export const transferItemVariants = () => "candidate";\n',
            }],
        };
        const projectedComponents = [
            {
                name: 'select',
                files: [{
                    path: C1_BASELINE_SHARED_MODULE_PATH,
                    targetPath: sharedModulePath,
                    content: candidateSharedContent,
                }],
            },
            {
                name: 'command',
                files: [{
                    path: C1_BASELINE_SHARED_MODULE_PATH,
                    targetPath: sharedModulePath,
                    content: candidateSharedContent,
                }],
            },
            projectedTransferComponent,
        ];

        assert.doesNotThrow(() => assertC1BaselineDependencies(projectedComponents));

        fs.writeFileSync(sharedModulePath, candidateSharedContent);
        assert.throws(
            () => assertC1BaselineDependencies(projectedComponents),
            /旧基线内容/,
        );

        fs.writeFileSync(sharedModulePath, `${C1_BASELINE_SHARED_MODULE_MARKER}${candidateSharedContent}`);
        fs.writeFileSync(missingModulePath, projectedTransferComponent.files[0].content);
        assert.throws(
            () => assertC1BaselineDependencies(projectedComponents),
            /尚不存在的模块/,
        );
    } finally {
        fs.rmSync(consumerDir, { recursive: true, force: true });
    }
});

test('candidate artifact loader validates and normalizes a reusable manifest', () => {
    const candidateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'brutx-consumer-artifacts-test-'));
    try {
        const uiContent = Buffer.from('ui-candidate');
        const cliContent = Buffer.from('cli-candidate');
        fs.writeFileSync(path.join(candidateDir, 'brutx-ui-vue-0.1.0.tgz'), uiContent);
        fs.writeFileSync(path.join(candidateDir, 'brutx-vue-0.1.0.tgz'), cliContent);
        fs.writeFileSync(
            path.join(candidateDir, 'candidate-manifest.json'),
            JSON.stringify({
                isTestArtifact: true,
                gitCommit: 'candidate-commit',
                packages: {
                    'brutx-ui-vue': {
                        name: 'brutx-ui-vue',
                        version: '0.1.0',
                        tarballFile: 'brutx-ui-vue-0.1.0.tgz',
                    },
                    'brutx-vue': {
                        name: 'brutx-vue',
                        version: '0.1.0',
                        tarballFile: 'brutx-vue-0.1.0.tgz',
                    },
                },
            })
        );

        const manifest = loadCandidateArtifacts(candidateDir);
        assert.equal(manifest.packages['brutx-ui-vue'].tarballPath, path.join(candidateDir, 'brutx-ui-vue-0.1.0.tgz'));
        assert.equal(manifest.packages['brutx-vue'].tarballPath, path.join(candidateDir, 'brutx-vue-0.1.0.tgz'));
        assert.deepEqual(summarizeCandidateArtifacts(manifest), {
            gitCommit: 'candidate-commit',
            packages: {
                'brutx-ui-vue': {
                    version: '0.1.0',
                    sizeBytes: uiContent.length,
                },
                'brutx-vue': {
                    version: '0.1.0',
                    sizeBytes: cliContent.length,
                },
            },
        });
    } finally {
        fs.rmSync(candidateDir, { recursive: true, force: true });
    }
});

test('candidate artifact loader reports a missing tarball', () => {
    const candidateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'brutx-consumer-artifacts-test-'));
    try {
        const tarballs = {
            'brutx-ui-vue-0.1.0.tgz': 'ui-candidate',
            'brutx-vue-0.1.0.tgz': 'cli-candidate',
        };
        const packages = {};
        for (const [fileName, content] of Object.entries(tarballs)) {
            fs.writeFileSync(path.join(candidateDir, fileName), content);
            const packageName = fileName.startsWith('brutx-ui-vue') ? 'brutx-ui-vue' : 'brutx-vue';
            packages[packageName] = {
                name: packageName,
                version: '0.1.0',
                tarballFile: fileName,
            };
        }
        fs.unlinkSync(path.join(candidateDir, 'brutx-ui-vue-0.1.0.tgz'));
        fs.writeFileSync(
            path.join(candidateDir, 'candidate-manifest.json'),
            JSON.stringify({ isTestArtifact: true, packages })
        );

        assert.throws(
            () => loadCandidateArtifacts(path.join(candidateDir, 'candidate-manifest.json')),
            /Candidate artifact tarball missing for brutx-ui-vue/
        );
    } finally {
        fs.rmSync(candidateDir, { recursive: true, force: true });
    }
});

test('parallel consumer run writes the aggregate failure to the requested output path', t => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'brutx-consumer-results-test-'));
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    const candidate = path.join(directory, 'candidate');
    const evidence = path.join(directory, 'evidence');
    fs.mkdirSync(candidate);
    const version = '0.1.0';
    const packages = Object.fromEntries(['brutx-ui-vue', 'brutx-vue'].map(name => {
        const tarballFile = `${name}-${version}.tgz`;
        fs.writeFileSync(path.join(candidate, tarballFile), 'Invalid tarball fixture');
        return [name, { name, version, tarballFile }];
    }));
    const gitCommit = 'candidate-commit';
    fs.writeFileSync(path.join(candidate, 'candidate-manifest.json'), JSON.stringify({ isTestArtifact: true, gitCommit, packages }));
    const script = fileURLToPath(new URL('./test-consumers.mjs', import.meta.url));
    const defaultResultsPath = path.join(candidate, 'consumer-results.json');
    const requestedResultsPath = path.join(evidence, 'aggregate.json');
    const env = { ...process.env, BRUTX_CONSUMER_EVIDENCE_DIR: evidence, BRUTX_UPDATE_CONSUMER_LOCKS: '0' };
    delete env[CONSUMER_RESULTS_PATH_ENV];
    for (const resultsPath of [requestedResultsPath, defaultResultsPath]) {
        const outputOverride = resultsPath === requestedResultsPath ? { [CONSUMER_RESULTS_PATH_ENV]: resultsPath } : {};
        const result = spawnSync(process.execPath, [script, '--parallel', '--filter', 'U1', '--artifacts', candidate], {
            env: { ...env, ...outputOverride },
            encoding: 'utf8',
        });
        assert.equal(result.status, 1, result.stderr);
        assert.match(result.stdout, /Verification Summary/);
        if (resultsPath === requestedResultsPath) assert.equal(fs.existsSync(defaultResultsPath), false);
        const report = JSON.parse(fs.readFileSync(resultsPath, 'utf8'));
        assert.equal(report.artifactSummary.gitCommit, gitCommit);
        assert.deepEqual(report.results.map(({ id, success, started }) => ({ id, success, started })), [
            { id: 'U1', success: false, started: true },
        ]);
    }
});

test('consumer locks support version and declaration changes while keeping per-matrix resolutions offline', (t) => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'brutx-consumer-lock-test-'));
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));

    const artifactName = 'brutx-test-candidate';
    const dependencyName = 'brutx-test-dependency';
    const consumerPin = 'brutx-test-consumer-pin';
    const optionalPeer = 'brutx-test-optional-peer';
    const addedDependency = 'brutx-test-added-dependency';
    const lockDirectory = path.join(directory, 'locks');
    const store = path.join(directory, 'store');
    const env = {
        ...process.env,
        CI: 'true',
        NODE_PATH: '',
        npm_config_offline: 'true',
        pnpm_config_offline: 'true',
        npm_config_store_dir: store,
        pnpm_config_store_dir: store,
        pnpm_config_auto_install_peers: 'false',
        PNPM_CONFIG_AUTO_INSTALL_PEERS: 'false',
        npm_config_auto_install_peers: 'false',
        pnpm_config_exclude_links_from_lockfile: 'true',
        NPM_CONFIG_EXCLUDE_LINKS_FROM_LOCKFILE: 'true',
        pnpm_config_enable_global_virtual_store: 'false',
        pnpm_config_verify_deps_before_run: 'warn',
    };
    const writeManifest = (root, manifest) => fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify(manifest));
    const pack = (label, manifest) => {
        const root = path.join(directory, label);
        fs.mkdirSync(root);
        writeManifest(root, { main: 'index.cjs', ...manifest });
        fs.writeFileSync(path.join(root, 'index.cjs'), `module.exports = ${JSON.stringify(manifest.version)}`);
        execFileSync('pnpm', ['pack', '--pack-destination', root], { cwd: root, env, stdio: 'pipe' });
        return path.join(root, `${manifest.name}-${manifest.version}.tgz`);
    };
    const firstVersion = '1.0.0';
    const secondVersion = '2.0.0';
    const candidatePrerelease = '2.0.0-beta.1';
    const firstRange = '^1.0.0';
    const secondRange = '^2.0.0';
    const firstTarball = pack('dep-old', { name: dependencyName, version: firstVersion });
    const secondTarball = pack('dep-new', { name: dependencyName, version: secondVersion });
    const c1Pin = pack('pin-c1', { name: consumerPin, version: firstVersion });
    const c3Pin = pack('pin-c3', { name: consumerPin, version: secondVersion });
    const addedDependencyTarball = pack('add-after-install', { name: addedDependency, version: firstVersion });
    const packCandidate = (label, range, version = firstVersion) => pack(label, {
        name: artifactName,
        version,
        dependencies: range === undefined ? {} : { [dependencyName]: range },
        peerDependencies: { [optionalPeer]: firstRange },
        peerDependenciesMeta: { [optionalPeer]: { optional: true } },
    });

    const baseline = packCandidate('candidate-baseline');
    const added = packCandidate('candidate-added', firstRange);
    const versionBump = packCandidate('candidate-version-bump', firstRange, candidatePrerelease);
    const changed = packCandidate('candidate-changed', secondRange);
    const matrices = [
        { id: 'C1', pin: c1Pin, expectedPinVersion: firstVersion },
        { id: 'C3', pin: c3Pin, expectedPinVersion: secondVersion },
    ];
    const exercise = (matrix, tarballPath, update = false, templateOptions = { lockDirectory }, afterInstall) => {
        const { id, pin } = matrix;
        const root = fs.mkdtempSync(path.join(directory, `${id}-`));
        const importer = id === 'C3' ? path.join(root, 'apps/web') : root;
        fs.mkdirSync(importer, { recursive: true });
        if (importer !== root) writeManifest(root, { name: 'consumer', private: true });
        writeManifest(importer, { name: 'consumer-app', private: true, dependencies: { [consumerPin]: `file:${pin}` } });
        const workspace = {
            packages: ['apps/*'],
            overrides: {
                [`${artifactName}>${dependencyName}@${firstRange}`]: `file:${firstTarball}`,
                [`${artifactName}>${dependencyName}@${secondRange}`]: `file:${secondTarball}`,
            },
        };
        fs.writeFileSync(path.join(root, 'pnpm-workspace.yaml'), JSON.stringify(workspace));
        const lockPath = installLockedConsumer({
            directory: root,
            id,
            artifact: { name: artifactName, tarballPath },
            ...templateOptions,
            env: { ...env, BRUTX_UPDATE_CONSUMER_LOCKS: update ? '1' : '0' },
        });
        afterInstall?.(root, lockPath);
        const fromCandidate = `
            const load = require('node:module').createRequire(require.resolve(process.argv[1]));
            try { console.log(load(process.argv[2])); }
            catch (error) {
                if (error.code !== 'MODULE_NOT_FOUND') throw error;
                console.log(error.code);
            }
        `;
        const loadFromCandidate = name => execFileSync(process.execPath, ['-e', fromCandidate, artifactName, name], {
            cwd: root, env, encoding: 'utf8',
        }).trim();
        const pinVersion = execFileSync(process.execPath, ['-p', 'require(process.argv[1])', consumerPin], {
            cwd: importer, env, encoding: 'utf8',
        }).trim();
        assert.equal(pinVersion, matrix.expectedPinVersion);
        assert.equal(loadFromCandidate(optionalPeer), 'MODULE_NOT_FOUND');
        return loadFromCandidate(dependencyName);
    };

    for (const matrix of matrices) {
        assert.equal(exercise(matrix, baseline, true), 'MODULE_NOT_FOUND');
    }
    const scenarios = matrices.map(({ id }) => ({ id, artifact: { name: artifactName, tarballPath: added } }));
    assert.throws(
        () => assertConsumerLocks(scenarios, lockDirectory, { ...env, BRUTX_UPDATE_CONSUMER_LOCKS: '0' }),
        new RegExp(`C1 锁文件中的 ${artifactName}[^\\n]+\\nC3 锁文件中的 ${artifactName}`),
    );
    for (const matrix of matrices) {
        const templatePath = path.join(lockDirectory, `${matrix.id.toLowerCase()}-lock.yaml`);
        const baselineTemplate = fs.readFileSync(templatePath, 'utf8');
        assert.match(baselineTemplate, /^ {2}autoInstallPeers: true$/m);
        assert.match(baselineTemplate, /^ {2}excludeLinksFromLockfile: false$/m);
        const stale = (candidate, expected) => {
            assert.throws(() => exercise(matrix, candidate), (error) => {
                assert.match(error.message, new RegExp(`^${matrix.id} 锁文件中的 ${artifactName}`));
                assert.ok(error.message.includes(expected));
                assert.match(error.message, /BRUTX_UPDATE_CONSUMER_LOCKS=1/);
                return true;
            });
        };
        stale(added, `dependencies.${dependencyName}（未声明 → "${firstRange}"）`);
        assert.equal(fs.readFileSync(templatePath, 'utf8'), baselineTemplate);
        assert.equal(exercise(matrix, added, true), firstVersion);
        const refreshedTemplate = fs.readFileSync(templatePath, 'utf8');
        assert.match(refreshedTemplate, /^ {2}autoInstallPeers: true$/m);
        assert.match(refreshedTemplate, /^ {2}excludeLinksFromLockfile: false$/m);
        assert.equal(exercise(matrix, added), firstVersion);
        assert.equal(exercise(matrix, versionBump, false, { lockDirectory }, (root, lockPath) => {
            const assertCandidateVersion = () => assert.ok(
                fs.readFileSync(lockPath, 'utf8').includes(`    version: ${candidatePrerelease}\n`)
            );
            assertCandidateVersion();
            execFileSync('pnpm', ['add', '--workspace-root', '--ignore-scripts', `file:${addedDependencyTarball}`], {
                cwd: root, env: consumerLockEnv(env), stdio: 'pipe',
            });
            assertCandidateVersion();
        }), firstVersion);
        assert.equal(fs.readFileSync(templatePath, 'utf8'), refreshedTemplate);
        assert.equal(exercise(matrix, versionBump, true), firstVersion);
        assert.equal(fs.readFileSync(templatePath, 'utf8'), refreshedTemplate);
        if (matrix.id === 'C1') {
            const explicitTemplatePath = path.join(directory, 'consumer-lock.yaml');
            fs.copyFileSync(templatePath, explicitTemplatePath);
            assert.equal(exercise(matrix, added, false, { templatePath: explicitTemplatePath }), firstVersion);
            stale(changed, `dependencies.${dependencyName}（"${firstRange}" → "${secondRange}"）`);
            assert.equal(exercise(matrix, changed, true), secondVersion);
            assert.equal(exercise(matrix, changed), secondVersion);
            stale(baseline, `dependencies.${dependencyName}（"${secondRange}" → 未声明）`);
            assert.equal(exercise(matrix, baseline, true), 'MODULE_NOT_FOUND');
            assert.equal(exercise(matrix, baseline), 'MODULE_NOT_FOUND');
        }
    }
});
