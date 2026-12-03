import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tsImport } from 'tsx/esm/api';
import { installFakePnpm } from './fake-pnpm.mjs';
import { loadCandidateArtifacts, packCandidateArtifacts } from '../../testing/consumer-artifacts.mjs';
import { serveConsumerRegistry } from '../../testing/consumer-registry.mjs';
import { verifyReleaseRegistry } from '../../../packages/cli/scripts/fixtures/verify-release-registry.mjs';
import {
    DefaultReleaseAdapter,
    ReleaseCoordinator,
    ReleaseStage,
    computeSha256,
    computeFileSha256,
    computeSha1,
    computeSri,
} from '../release-coordinator.mjs';

/**
 * 内存/临时目录测试适配器
 */
class MockReleaseAdapter {
    constructor(options = {}) {
        this.uiVersion = options.uiVersion ?? '0.2.0';
        this.cliVersion = options.cliVersion ?? '0.2.0';
        this.gitHeadCommit = options.gitHeadCommit ?? 'abc1234567890abcdef1234567890abcdef123456';
        this.registryManifestDigest = 'mock-digest-123';
        this.nodeVersion = 'v22.20.0';
        this.tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'brutx-release-mock-'));

        // 模拟远程状态
        this.githubRelease = options.initialGithubRelease ?? {
            exists: false,
            isDraft: false,
            isPrerelease: false,
            assets: [],
        };
        this.githubLatestTag = options.githubLatestTag;
        this.npmPackages = options.initialNpmPackages ?? {
            'brutx-ui-vue': { published: false, distTags: {}, shasum: null, integrity: null },
            'brutx-vue': { published: false, distTags: {}, shasum: null, integrity: null },
        };

        // 记录调用历史
        this.calls = [];
        this.uploadedAssets = [];
        this.publishedNpmPackages = [];
        this.advancedDistTags = [];
        this.failAdvanceDistTag = options.failAdvanceDistTag ?? false;
    }

    cleanup() {
        fs.rmSync(this.tmpDir, { recursive: true, force: true });
    }

    getUiVersion() {
        return this.uiVersion;
    }

    getCliVersion() {
        return this.cliVersion;
    }

    async packArtifacts(stagingDir) {
        fs.mkdirSync(stagingDir, { recursive: true });

        const uiTarballPath = path.join(stagingDir, `brutx-ui-vue-${this.uiVersion}.tgz`);
        const cliTarballPath = path.join(stagingDir, `brutx-vue-${this.cliVersion}.tgz`);
        const regFile1 = path.join(stagingDir, 'button.json');
        const regFile2 = path.join(stagingDir, 'registry-manifest.json');

        fs.writeFileSync(uiTarballPath, 'mock-ui-tarball-content');
        fs.writeFileSync(cliTarballPath, 'mock-cli-tarball-content');
        fs.writeFileSync(regFile1, JSON.stringify({ name: 'button', type: 'component' }));
        fs.writeFileSync(regFile2, JSON.stringify({ name: 'manifest', digest: this.registryManifestDigest }));

        const registryFiles = [regFile1, regFile2];

        const sumsLines = [
            `${computeFileSha256(uiTarballPath)}  ${path.basename(uiTarballPath)}`,
            `${computeFileSha256(cliTarballPath)}  ${path.basename(cliTarballPath)}`,
            ...registryFiles.map(rf => `${computeFileSha256(rf)}  ${path.basename(rf)}`),
        ].sort();

        const sha256SumsPath = path.join(stagingDir, 'SHA256SUMS');
        fs.writeFileSync(sha256SumsPath, sumsLines.join('\n') + '\n');

        const releaseManifestPath = path.join(stagingDir, 'release-manifest.json');
        fs.writeFileSync(releaseManifestPath, JSON.stringify({
            schema: 'https://brutx.dev/schemas/release-manifest.v1.json',
            tag: `v${this.uiVersion}`,
            gitCommit: this.gitHeadCommit,
            registryManifestDigest: this.registryManifestDigest,
            assets: [uiTarballPath, cliTarballPath, sha256SumsPath, ...registryFiles].map(file => ({
                name: path.basename(file),
                size: fs.statSync(file).size,
                sha256: computeFileSha256(file),
            })),
            environment: { node: this.nodeVersion },
        }, null, 2));

        return {
            uiTarball: uiTarballPath,
            cliTarball: cliTarballPath,
            sha256SumsPath,
            releaseManifestPath,
            registryFiles,
        };
    }

    async getGithubRelease(tag) {
        this.calls.push({ method: 'getGithubRelease', tag });
        return { ...this.githubRelease };
    }

    async verifyConsumerArtifacts(artifacts) {
        this.calls.push({ method: 'verifyConsumerArtifacts', artifacts });
    }

    async createDraftRelease(tag, notes, options = {}) {
        this.calls.push({ method: 'createDraftRelease', tag, notes, options });
        this.githubRelease = {
            exists: true,
            isDraft: true,
            isPrerelease: Boolean(options.prerelease),
            makeLatest: options.makeLatest,
            notes,
            assets: [],
        };
    }

    async uploadReleaseAssets(tag, filePaths) {
        this.calls.push({ method: 'uploadReleaseAssets', tag, filePaths });
        assert.equal(this.githubRelease.isDraft, true);
        for (const fp of filePaths) {
            const name = path.basename(fp);
            const bytes = fs.readFileSync(fp);
            this.uploadedAssets.push(name);
            this.githubRelease.assets = [
                ...this.githubRelease.assets.filter(asset => asset.name !== name),
                { name, size: bytes.length, bytes },
            ];
        }
    }

    async deleteReleaseAsset(tag, name) {
        this.calls.push({ method: 'deleteReleaseAsset', tag, name });
        assert.equal(this.githubRelease.isDraft, true);
        this.githubRelease.assets = this.githubRelease.assets.filter(asset => asset.name !== name);
    }

    async downloadReleaseAssets(tag, directory) {
        this.calls.push({ method: 'downloadReleaseAssets', tag, directory });
        assert.equal(this.githubRelease.isDraft, false);
        for (const { name, bytes } of this.githubRelease.assets) {
            fs.writeFileSync(path.join(directory, name), bytes);
        }
    }

    async restorePublishedRegistry() {}

    async publishGithubRelease(tag, options = {}) {
        this.calls.push({ method: 'publishGithubRelease', tag, options });
        this.githubRelease.isDraft = false;
        this.githubRelease.publishedMakeLatest = options.makeLatest;
        if (options.releaseNotes) this.githubRelease.notes = options.releaseNotes;
    }

    async setReleaseLatest(tag, makeLatest = 'true') {
        this.calls.push({ method: 'setReleaseLatest', tag, makeLatest });
        this.githubRelease.latest = makeLatest === 'true';
        this.githubLatestTag = tag;
    }

    async getGithubLatestTag() {
        this.calls.push({ method: 'getGithubLatestTag' });
        return this.githubLatestTag;
    }

    async getNpmPackageInfo(pkgName, version) {
        this.calls.push({ method: 'getNpmPackageInfo', pkgName, version });
        return this.npmPackages[pkgName] ?? { published: false, distTags: {} };
    }

    async publishNpmPackage(tarballPath, options = {}) {
        this.calls.push({ method: 'publishNpmPackage', tarballPath, options });
        const name = path.basename(tarballPath).startsWith('brutx-ui-vue') ? 'brutx-ui-vue' : 'brutx-vue';
        const buffer = fs.readFileSync(tarballPath);
        const shasum = computeSha1(buffer);
        const integrity = computeSri(buffer);

        const targetVersion = name === 'brutx-ui-vue' ? this.uiVersion : this.cliVersion;

        this.npmPackages[name] = {
            published: true,
            distTags: { ...this.npmPackages[name]?.distTags, [options.tag]: targetVersion },
            shasum,
            integrity,
        };
        this.publishedNpmPackages.push({ name, tarballPath, options });
    }

    async advanceNpmDistTag(pkgName, version, distTag) {
        this.calls.push({ method: 'advanceNpmDistTag', pkgName, version, distTag });
        this.advancedDistTags.push({ pkgName, version, distTag });
        if (!this.failAdvanceDistTag) {
            if (!this.npmPackages[pkgName]) {
                this.npmPackages[pkgName] = { published: true, distTags: {} };
            }
            this.npmPackages[pkgName].distTags[distTag] = version;
        }
    }
}

async function buildSignedRegistryFixture({ directory, outputDir, version, commit }) {
    const { runBuild } = await tsImport('../../../packages/registry/src/runner/build-runner.ts', import.meta.url);
    const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
    const keyId = 'fixture-registry-key';
    const trustedPublicKeys = [{ keyId, publicKey: publicKey.export({ format: 'der', type: 'spki' }).toString('base64') }];
    const componentsDir = path.join(directory, 'components');
    const localesDir = path.join(directory, 'locales');
    const source = path.join(componentsDir, 'button', 'Button.vue');
    fs.mkdirSync(path.dirname(source), { recursive: true });
    fs.mkdirSync(localesDir);
    fs.writeFileSync(source, '<template><button>验收</button></template>');
    fs.writeFileSync(path.join(localesDir, 'zh-CN.ts'), 'export default { confirm: "确定" };');

    const signingEnv = {
        BRUTX_REGISTRY_KEY_ID: keyId,
        BRUTX_REGISTRY_PRIVATE_KEY: privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64'),
    };
    const previousEnv = Object.keys(signingEnv).map(name => [name, process.env[name]]);
    Object.assign(process.env, signingEnv);
    try {
        await runBuild({
            paths: { componentsDir, localesDir, outputDir },
            registryVersion: version,
            releaseTag: `v${version}`,
            gitCommit: commit,
            manifest: { button: { files: ['Button.vue'], composables: [], directives: [], lib: [] } },
            metadata: {
                button: { title: 'Button', titleZh: '按钮', description: '发布验收夹具', category: 'action', kind: 'component' },
            },
            publicProjection: {
                button: {
                    componentId: 'button',
                    exports: [{ source: './Button.vue', sourceName: 'default', publicName: 'Button', kind: 'value' }],
                },
            },
        });
    } finally {
        for (const [name, value] of previousEnv) {
            if (value === undefined) delete process.env[name];
            else process.env[name] = value;
        }
    }
    return { keyId, trustedPublicKeys };
}

it('DefaultReleaseAdapter clears an existing staging directory before packing real adapter outputs', async () => {
    const fixtureRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'brutx-release-adapter-'));
    const binDir = path.join(fixtureRoot, 'bin');
    const stagingDir = path.join(fixtureRoot, 'staging');
    const previousPath = process.env.PATH;
    try {
        fs.mkdirSync(path.join(fixtureRoot, 'packages', 'ui'), { recursive: true });
        fs.mkdirSync(path.join(fixtureRoot, 'packages', 'cli'), { recursive: true });
        fs.mkdirSync(path.join(fixtureRoot, 'packages', 'registry', 'registry'), { recursive: true });
        fs.mkdirSync(binDir, { recursive: true });
        fs.mkdirSync(stagingDir, { recursive: true });
        fs.writeFileSync(path.join(fixtureRoot, 'packages', 'ui', 'package.json'), JSON.stringify({ name: 'brutx-ui-vue', version: '0.2.1-beta-next.0' }));
        fs.writeFileSync(path.join(fixtureRoot, 'packages', 'cli', 'package.json'), JSON.stringify({ name: 'brutx-vue', version: '0.2.1' }));
        fs.writeFileSync(path.join(fixtureRoot, 'packages', 'registry', 'registry', 'registry-manifest.json'), JSON.stringify({ digest: 'fixture-digest' }));
        fs.writeFileSync(path.join(fixtureRoot, 'packages', 'registry', 'registry', 'button.json'), JSON.stringify({ name: 'button' }));
        fs.writeFileSync(path.join(fixtureRoot, 'packages', 'registry', 'registry', 'deps.json'), '{}');
        fs.mkdirSync(path.join(fixtureRoot, 'packages', 'registry', 'registry', 'nested.json'));
        fs.writeFileSync(path.join(fixtureRoot, 'pnpm-lock.yaml'), 'lockfileVersion: 9\n');
        fs.writeFileSync(path.join(stagingDir, 'stale.txt'), 'stale');
        installFakePnpm(binDir, `
const { readFileSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const destination = process.argv[process.argv.indexOf('--pack-destination') + 1];
const pkg = JSON.parse(readFileSync(path.join(process.cwd(), 'package.json'), 'utf-8'));
writeFileSync(path.join(destination, pkg.name + '-' + pkg.version + '.tgz'), pkg.name);
`);
        process.env.PATH = `${binDir}${path.delimiter}${previousPath ?? ''}`;

        const adapter = new DefaultReleaseAdapter({ rootDir: fixtureRoot });
        const artifacts = await adapter.packArtifacts(stagingDir);

        assert.equal(fs.existsSync(path.join(stagingDir, 'stale.txt')), false);
        assert.equal(fs.readFileSync(artifacts.uiTarball, 'utf-8'), 'brutx-ui-vue');
        assert.equal(fs.readFileSync(artifacts.cliTarball, 'utf-8'), 'brutx-vue');
        assert.deepEqual(artifacts.registryFiles.map(file => path.basename(file)).sort(), ['button.json', 'registry-manifest.json']);
        assert.equal(fs.existsSync(artifacts.sha256SumsPath), true);
        const manifest = JSON.parse(fs.readFileSync(artifacts.releaseManifestPath, 'utf8'));
        const preview = await new ReleaseCoordinator(adapter).execute({ dryRun: true });
        assert.equal(preview.channel, 'beta-next');
        assert.deepEqual(Object.values(manifest.packages).map(pkg => pkg.channel), ['beta-next', 'beta-next']);
    } finally {
        process.env.PATH = previousPath;
        fs.rmSync(fixtureRoot, { recursive: true, force: true });
    }
});

it('候选归档搬迁后从同一目录加载两个实际打包产物', context => {
    const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'brutx-candidate-relocation-'));
    context.after(() => fs.rmSync(rootDir, { recursive: true, force: true }));
    const version = '0.2.0';
    for (const [folder, name] of [['ui', 'brutx-ui-vue'], ['cli', 'brutx-vue']]) {
        const packageDir = path.join(rootDir, 'packages', folder);
        fs.mkdirSync(packageDir, { recursive: true });
        fs.writeFileSync(path.join(packageDir, 'package.json'), JSON.stringify({ name, version }));
    }

    const sourceDir = path.join(rootDir, 'source');
    const candidateDir = path.join(rootDir, 'relocated');
    const source = packCandidateArtifacts(sourceDir, rootDir);
    const serialized = JSON.parse(fs.readFileSync(source.manifestPath, 'utf8'));
    fs.cpSync(sourceDir, candidateDir, { recursive: true });
    const relocated = loadCandidateArtifacts(candidateDir);
    for (const [name, record] of Object.entries(serialized.packages)) {
        assert.equal(Object.hasOwn(record, 'tarballPath'), false);
        assert.equal(relocated.packages[name].tarballPath, path.join(candidateDir, record.tarballFile));
        const { name: packedName } = JSON.parse(execFileSync('tar', [
            '-xOf', relocated.packages[name].tarballPath, 'package/package.json',
        ], { encoding: 'utf8' }));
        assert.equal(packedName, name);
    }

    const ui = 'brutx-ui-vue';
    fs.unlinkSync(relocated.packages[ui].tarballPath);
    serialized.packages[ui].tarballPath = source.packages[ui].tarballPath;
    fs.writeFileSync(relocated.manifestPath, JSON.stringify(serialized));
    assert.throws(() => loadCandidateArtifacts(relocated.manifestPath), /Candidate artifact tarball missing for brutx-ui-vue/);

    for (const file of [undefined, source.packages[ui].tarballPath, path.relative(candidateDir, source.packages[ui].tarballPath)]) {
        serialized.packages[ui].tarballFile = file;
        fs.writeFileSync(relocated.manifestPath, JSON.stringify(serialized));
        assert.throws(() => loadCandidateArtifacts(relocated.manifestPath), /Candidate artifact tarballFile must be a file name/);
    }
});

it('打包帮助脚本变更后仍使用预构建导出，并验收两端上传的实际 tarball', async (context) => {
    const fixture = new MockReleaseAdapter();
    context.after(() => fixture.cleanup());
    const rootDir = fixture.tmpDir;
    const git = args => execFileSync('git', args, { cwd: rootDir, encoding: 'utf8' }).trim();
    git(['init', '-q']);
    fs.writeFileSync(path.join(rootDir, 'pnpm-workspace.yaml'), "packages:\n  - 'packages/*'\n");
    const packages = [
        { name: 'brutx-ui-vue', dir: 'packages/ui', version: fixture.uiVersion },
        { name: 'brutx-vue', dir: 'packages/cli', version: fixture.cliVersion },
    ];
    for (const pkg of packages) {
        const directory = path.join(rootDir, pkg.dir);
        fs.mkdirSync(directory, { recursive: true });
        fs.writeFileSync(path.join(directory, 'package.json'), JSON.stringify({
            name: pkg.name,
            version: pkg.version,
            type: 'module',
            exports: './built.js',
            files: ['built.js', 'hook.js'],
            scripts: { prepack: 'node configure-pack.cjs' },
        }));
        fs.writeFileSync(path.join(directory, 'built.js'), 'export default "built";\n');
        fs.writeFileSync(path.join(directory, 'hook.js'), 'export default "hook";\n');
        fs.writeFileSync(path.join(directory, 'configure-pack.cjs'), '\n');
    }
    const commit = message => {
        git(['add', 'packages', 'pnpm-workspace.yaml']);
        git(['-c', 'user.name=Release Fixture', '-c', 'user.email=release@example.test', 'commit', '-qm', message]);
        return git(['rev-parse', 'HEAD']);
    };
    const previousCommit = commit('构建包夹具');
    const candidateDirectory = path.join(rootDir, 'candidate');
    const previous = packCandidateArtifacts(candidateDirectory, rootDir);
    assert.equal(previous.gitCommit, previousCommit);
    const previouslyPacked = Object.values(previous.packages).map(pkg => fs.readFileSync(pkg.tarballPath));
    for (const pkg of packages) {
        fs.writeFileSync(path.join(rootDir, pkg.dir, 'configure-pack.cjs'), `
const fs = require('node:fs');
const manifest = JSON.parse(fs.readFileSync('package.json'));
manifest.exports = './hook.js';
fs.writeFileSync('package.json', JSON.stringify(manifest));
`);
    }
    const candidateCommit = commit('调整打包帮助脚本');
    assert.notEqual(candidateCommit, previousCommit);
    const hookDirectory = path.join(rootDir, 'with-hooks');
    fs.mkdirSync(hookDirectory);
    for (const pkg of packages) {
        const result = spawnSync('pnpm', ['pack', '--pack-destination', hookDirectory], {
            cwd: path.join(rootDir, pkg.dir),
            encoding: 'utf8',
            shell: process.platform === 'win32',
        });
        assert.equal(result.status, 0, result.stderr);
        const archive = path.join(hookDirectory, `${pkg.name}-${pkg.version}.tgz`);
        assert.equal(JSON.parse(execFileSync('tar', ['-xOf', archive, 'package/package.json'])).exports, './hook.js');
    }
    git(['restore', 'packages/ui/package.json', 'packages/cli/package.json']);
    const candidate = packCandidateArtifacts(candidateDirectory, rootDir);
    assert.equal(candidate.gitCommit, candidateCommit);
    assert.deepEqual(Object.values(candidate.packages).map(pkg => fs.readFileSync(pkg.tarballPath)), previouslyPacked);

    const registryDirectory = path.join(rootDir, 'packages/registry/registry');
    await buildSignedRegistryFixture({
        directory: rootDir, outputDir: registryDirectory, version: fixture.uiVersion, commit: candidateCommit,
    });
    const workspaceManifest = path.join(registryDirectory, 'registry-manifest.json');
    const signedRegistryBytes = fs.readFileSync(workspaceManifest, 'utf8');
    const signedRegistry = JSON.parse(signedRegistryBytes);
    const { signature, keyId, ...unsignedRegistry } = signedRegistry;
    assert.ok(keyId);
    const sbomFile = 'registry-sbom.json';
    const workspaceSbom = path.join(registryDirectory, sbomFile);
    const sbomBytes = fs.readFileSync(workspaceSbom, 'utf8');
    const { properties, ...sbom } = JSON.parse(sbomBytes);
    const manifestBindingName = 'brutx:registry:manifestIntegrity';
    const manifestBinding = properties.find(property => property.name === manifestBindingName);
    assert.equal(manifestBinding?.value, signedRegistry.integrity);
    const stagingDir = path.join(rootDir, 'release staging');
    const scriptPath = path.join(rootDir, 'packages/cli/scripts/test-consumers.mjs');
    fs.mkdirSync(path.dirname(scriptPath));
    fs.writeFileSync(scriptPath, `
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadCandidateArtifacts } from ${JSON.stringify(new URL('../../testing/consumer-artifacts.mjs', import.meta.url).href)};

assert.deepEqual(process.argv.slice(2, 5), ['--parallel', '--all', '--artifacts']);
assert.equal(process.env.BRUTX_UPDATE_CONSUMER_LOCKS, undefined);
assert.equal(process.env.NODE_AUTH_TOKEN, undefined);
assert.equal(process.env.BRUTX_REGISTRY_PUBLIC_KEYS, undefined);
const candidate = loadCandidateArtifacts(process.argv[5]);
assert.equal(candidate.gitCommit, ${JSON.stringify(candidateCommit)});
const registry = process.env.BRUTX_CONSUMER_REGISTRY_URL;
const registryDirectory = process.env.BRUTX_CONSUMER_REGISTRY_DIRECTORY;
const stagingDirectory = ${JSON.stringify(stagingDir)};
assert.equal(path.dirname(registryDirectory), path.dirname(process.argv[5]));
assert.notEqual(path.dirname(registryDirectory), stagingDirectory);
const evidenceDirectory = process.env.BRUTX_CONSUMER_EVIDENCE_DIR;
assert.equal(process.env.BRUTX_CONSUMER_RESULTS_PATH, path.join(evidenceDirectory, 'consumer-results.json'));
mkdirSync(evidenceDirectory, { recursive: true });
const success = process.env.RELEASE_TEST_CONSUMER_FAILURE !== '1';
writeFileSync(process.env.BRUTX_CONSUMER_RESULTS_PATH, JSON.stringify({ success, consumerDirectory: path.dirname(process.argv[5]) }));
if (!success) process.exit(1);
function replaceFile(filename) {
    const replacement = filename + '.replacement';
    writeFileSync(replacement, 'replacement');
    renameSync(replacement, filename);
}
replaceFile(path.join(stagingDirectory, 'registry', 'registry-sbom.json'));
const manifestResponse = await fetch(registry + '/registry-manifest.json');
const manifestBytes = await manifestResponse.text();
assert.equal(manifestBytes, readFileSync(path.join(registryDirectory, 'registry-manifest.json'), 'utf8'));
writeFileSync('consumer-registry-manifest.json', manifestBytes);
const consumerSbom = path.join(registryDirectory, 'registry-sbom.json');
const expectedSbom = readFileSync(consumerSbom, 'utf8');
replaceFile(consumerSbom);
const sbomResponse = await fetch(registry + '/registry-sbom.json');
assert.equal(await sbomResponse.text(), expectedSbom);
assert.equal((await fetch(registry + '/button.json')).status, 200);
assert.equal((await fetch(registry + '/release-manifest.json')).status, 404);
for (const { name, tarballPath, tarballFile } of Object.values(candidate.packages)) {
    replaceFile(path.join(stagingDirectory, tarballFile));
    const installed = path.join('consumer', name);
    mkdirSync(installed, { recursive: true });
    execFileSync('tar', ['-xf', tarballPath, '-C', installed]);
    const manifest = JSON.parse(readFileSync(path.join(installed, 'package/package.json')));
    assert.equal(manifest.name, name);
    const entry = pathToFileURL(path.resolve(installed, 'package', manifest.exports));
    assert.equal((await import(entry)).default, 'built');
    cpSync(tarballPath, path.join('consumer', tarballFile));
    replaceFile(tarballPath);
}
`);
    const adapter = new DefaultReleaseAdapter({ rootDir });
    context.mock.method(fixture, 'packArtifacts', adapter.packArtifacts.bind(adapter));
    context.mock.method(fixture, 'restorePublishedRegistry', adapter.restorePublishedRegistry.bind(adapter));
    context.mock.method(fixture, 'verifyConsumerArtifacts', async (artifacts, options) => {
        const loaded = loadCandidateArtifacts(artifacts.candidateManifestPath);
        assert.equal(loaded.packages[packages[0].name].tarballPath, artifacts.uiTarball);
        assert.equal(loaded.packages[packages[1].name].tarballPath, artifacts.cliTarball);
        await adapter.verifyConsumerArtifacts(artifacts, options);
    });
    const environmentOverrides = {
        BRUTX_UPDATE_CONSUMER_LOCKS: '1',
        NODE_AUTH_TOKEN: 'test-auth-token',
        BRUTX_REGISTRY_PUBLIC_KEYS: 'test-trust-override',
    };
    const environmentNames = [...Object.keys(environmentOverrides), 'BRUTX_CONSUMER_EVIDENCE_DIR', 'RELEASE_TEST_CONSUMER_FAILURE'];
    const previousEnvironment = Object.fromEntries(environmentNames.map(name => [name, process.env[name]]));
    Object.assign(process.env, environmentOverrides);
    delete process.env.BRUTX_CONSUMER_EVIDENCE_DIR;
    delete process.env.RELEASE_TEST_CONSUMER_FAILURE;
    try {
        const coordinator = new ReleaseCoordinator(fixture);
        const staged = await adapter.packArtifacts(stagingDir);
        const stagedManifest = staged.registryFiles.find(file => path.basename(file) === 'registry-manifest.json');
        const stagedSbom = staged.registryFiles.find(file => path.basename(file) === sbomFile);
        for (const [manifest, error] of [
            [unsignedRegistry, /must have a signature and key ID/],
            [{ ...unsignedRegistry, signature }, /must have a signature and key ID/],
            [{ ...signedRegistry, registryVersion: '0.1.0' }, /does not match v0.2.0/],
        ]) {
            fs.writeFileSync(stagedManifest, JSON.stringify(manifest));
            await assert.rejects(adapter.verifyConsumerArtifacts(staged), error);
        }
        fs.writeFileSync(stagedManifest, signedRegistryBytes);
        for (const invalidSbom of [
            { ...sbom, properties, manifestIntegrity: manifestBinding.value },
            { ...sbom, properties: properties.filter(property => property.name !== manifestBindingName) },
            { ...sbom, properties: properties.map(property => property.name === manifestBindingName
                ? { ...property, value: 'different-manifest' }
                : property) },
            { ...sbom, properties, specVersion: '1.4' },
        ]) {
            fs.writeFileSync(stagedSbom, JSON.stringify(invalidSbom));
            await assert.rejects(adapter.verifyConsumerArtifacts(staged), /\[registry-sbom\.json\]/);
        }
        const legacySbom = { ...sbom, manifestIntegrity: manifestBinding.value };
        fs.writeFileSync(workspaceSbom, JSON.stringify(legacySbom));
        await assert.rejects(coordinator.execute({ stagingDir }), /\[registry-sbom\.json\]/);
        assert.equal(fixture.githubRelease.exists, false);
        assert.equal(fixture.publishedNpmPackages.length, 0);
        fs.writeFileSync(workspaceSbom, sbomBytes);
        await coordinator.execute({ stagingDir });
        const resultsPath = path.join(stagingDir, 'consumers', 'consumer-results.json');
        const results = JSON.parse(fs.readFileSync(resultsPath, 'utf8'));
        assert.equal(results.success, true);
        assert.equal(fs.existsSync(results.consumerDirectory), false);
        fs.writeFileSync(workspaceManifest, JSON.stringify(unsignedRegistry));
        const published = fixture.githubRelease.assets;
        const publishedReleaseManifest = published.find(asset => asset.name === 'release-manifest.json');
        const releaseManifest = JSON.parse(publishedReleaseManifest.bytes);
        releaseManifest.environment.node = 'original-release-runtime';
        publishedReleaseManifest.bytes = Buffer.from(JSON.stringify(releaseManifest));
        const sums = published.find(asset => asset.name === 'SHA256SUMS');
        const externalEvidenceDirectory = path.join(rootDir, 'consumer evidence');
        const externalResultsPath = path.join(externalEvidenceDirectory, 'consumer-results.json');
        process.env.BRUTX_CONSUMER_EVIDENCE_DIR = externalEvidenceDirectory;
        process.env.RELEASE_TEST_CONSUMER_FAILURE = '1';
        await assert.rejects(coordinator.execute({ stagingDir }), /Release consumer verification failed: 1/);
        const failedResults = JSON.parse(fs.readFileSync(externalResultsPath, 'utf8'));
        assert.equal(failedResults.success, false);
        assert.equal(fs.existsSync(failedResults.consumerDirectory), false);
        assert.deepEqual(JSON.parse(fs.readFileSync(stagedManifest)), unsignedRegistry);
        delete process.env.BRUTX_CONSUMER_EVIDENCE_DIR;
        delete process.env.RELEASE_TEST_CONSUMER_FAILURE;
        const resumed = await coordinator.execute({ stagingDir });
        assert.equal(resumed.recovered, true);
        assert.equal(fixture.githubRelease.assets, published);
        assert.equal(fs.readFileSync(path.join(rootDir, 'consumer-registry-manifest.json'), 'utf8'), signedRegistryBytes);
        assert.equal(fs.readFileSync(stagedManifest, 'utf8'), signedRegistryBytes);
        assert.deepEqual(fs.readFileSync(staged.releaseManifestPath), publishedReleaseManifest.bytes);
        assert.deepEqual(fs.readFileSync(staged.sha256SumsPath), sums.bytes);
        const publishedSbom = published.find(asset => asset.name === sbomFile);
        assert.equal(publishedSbom.bytes.toString('utf8'), sbomBytes);
        const { bytes: originalSbom } = publishedSbom;
        publishedSbom.bytes = Buffer.from(sbomBytes.replace('"specVersion": "1.5"', '"specVersion": "1.4"'));
        assert.notDeepEqual(publishedSbom.bytes, originalSbom);
        try {
            await assert.rejects(coordinator.execute({ stagingDir }), /has different contents for "registry-sbom\.json"/);
            assert.equal(fixture.githubRelease.assets, published);
            assert.deepEqual(JSON.parse(fs.readFileSync(stagedManifest)), unsignedRegistry);
            assert.equal(fs.existsSync(resultsPath), false);
        } finally {
            publishedSbom.bytes = originalSbom;
        }
    } finally {
        for (const [name, value] of Object.entries(previousEnvironment)) {
            if (value === undefined) delete process.env[name];
            else process.env[name] = value;
        }
    }
    for (const { name, tarballPath, tarballFile } of Object.values(candidate.packages)) {
        const verified = fs.readFileSync(path.join(rootDir, 'consumer', tarballFile));
        assert.deepEqual(verified, fs.readFileSync(tarballPath));
        assert.deepEqual(fixture.githubRelease.assets.find(asset => asset.name === tarballFile).bytes, verified);
        assert.equal(fixture.npmPackages[name].integrity, computeSri(verified));
    }
});

it('DefaultReleaseAdapter 将 pnpm JSON 错误识别为未发布版本', async () => {
    const fixtureRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'brutx-release-query-'));
    const binDir = path.join(fixtureRoot, 'bin');
    const previousPath = process.env.PATH;
    try {
        fs.mkdirSync(binDir);
        installFakePnpm(binDir, `
console.log(JSON.stringify({
    error: { code: 'ERR_PNPM_PACKAGE_NOT_FOUND', message: 'No matching version found' },
}));
`);
        process.env.PATH = `${binDir}${path.delimiter}${previousPath ?? ''}`;
        const adapter = new DefaultReleaseAdapter({ rootDir: fixtureRoot });

        assert.deepEqual(await adapter.getNpmPackageInfo('brutx-ui-vue', '0.2.1'), {
            published: false,
        });
    } finally {
        process.env.PATH = previousPath;
        fs.rmSync(fixtureRoot, { recursive: true, force: true });
    }
});

it('严格客户端验收 Registry 构建入口签发的候选版本和实际条目', async context => {
    const { RegistryClient } = await tsImport('../../../packages/cli/src/lib/registry-client.ts', import.meta.url);
    const version = '0.2.0';
    const commit = '8156823d0da83e07290d8d8e76fbc6c980cdfe8f';
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'brutx-release-registry-'));
    context.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    const outputDir = path.join(directory, 'registry');
    const { keyId, trustedPublicKeys } = await buildSignedRegistryFixture({ directory, outputDir, version, commit });

    const manifestPath = path.join(outputDir, 'registry-manifest.json');
    const buttonPath = path.join(outputDir, 'button.json');
    const button = JSON.parse(fs.readFileSync(buttonPath, 'utf8'));
    const valid = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const { signature, keyId: actualKeyId, ...manifest } = valid;
    assert.equal(actualKeyId, keyId);
    assert.deepEqual(Object.keys(valid.items).sort(), ['button', 'locale-zh-cn']);
    const registry = await serveConsumerRegistry([manifestPath, buttonPath, path.join(outputDir, 'locale-zh-cn.json')]);
    context.after(() => registry.close());
    const run = (candidate, expectedVersion = version, expectedCommit = commit) => {
        fs.writeFileSync(manifestPath, JSON.stringify(candidate));
        return verifyReleaseRegistry(new RegistryClient({
            sources: [registry.url], trustedPublicKeys, requireSignature: true, offline: false, useCache: false,
        }), expectedVersion, expectedCommit);
    };
    await run(valid);
    for (const invalid of [
        manifest,
        { ...manifest, signature },
        { ...valid, keyId: 'untrusted-key' },
        { ...valid, signature: Buffer.alloc(Buffer.from(signature, 'base64').length).toString('base64') },
        { ...valid, registryVersion: '0.1.0' },
    ]) {
        await assert.rejects(run(invalid), { code: 'REGISTRY_SIGNATURE_INVALID' });
    }
    await assert.rejects(run(valid, '0.1.0'), /does not match release v0.1.0/);
    await assert.rejects(run(valid, version, 'different-commit'), /does not match release/);
    await assert.rejects(verifyReleaseRegistry(new RegistryClient({
        sources: [registry.url], requireSignature: true, offline: false, useCache: false,
    }), version, commit), { code: 'REGISTRY_SIGNATURE_INVALID' });
    const tamperedFiles = button.files.map(file => file.path.endsWith('/Button.vue')
        ? { ...file, content: '<template>更换内容</template>' }
        : file);
    fs.writeFileSync(buttonPath, JSON.stringify({ ...button, files: tamperedFiles }));
    await assert.rejects(run(valid), /integrity/);
});

describe('发布适配器远端命令', () => {
    it('区分 npm 元数据、缺失版本和异常响应', async (context) => {
        const fixtureRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'brutx-release-npm-query-'));
        const previousPath = process.env.PATH;
        process.env.PATH = `${fixtureRoot}${path.delimiter}${previousPath ?? ''}`;
        context.after(() => {
            process.env.PATH = previousPath;
            fs.rmSync(fixtureRoot, { recursive: true, force: true });
        });
        installFakePnpm(fixtureRoot, `
const [command, spec, format] = process.argv.slice(2);
if (command === 'publish') {
    console.error('[E403] forbidden');
    process.exit(1);
}
if (command !== 'view' || format !== '--json') throw new Error('Unexpected query');
const [name, version] = spec.split('@');
if (version === '0.2.0') {
    console.log(JSON.stringify({ name, version, 'dist-tags': { 'brutx-staging': version } }));
} else if (version === '0.2.1') {
    console.log(JSON.stringify({ error: { code: 'ERR_PNPM_FETCH_404' } }));
    process.exitCode = 1;
} else if (version === '0.2.2') {
    console.log(JSON.stringify({ error: { code: 'ERR_PNPM_FETCH_503' } }));
    process.exitCode = 1;
} else if (version === '0.2.3') {
    console.log(JSON.stringify({ name, version }));
} else {
    console.log('invalid JSON');
}
`);
        const adapter = new DefaultReleaseAdapter({ rootDir: fixtureRoot });
        const getInfo = version => adapter.getNpmPackageInfo('brutx-ui-vue', version);
        assert.deepEqual((await getInfo('0.2.0')).distTags, { 'brutx-staging': '0.2.0' });
        assert.equal((await getInfo('0.2.1')).published, false);
        await assert.rejects(getInfo('0.2.2'), /ERR_PNPM_FETCH_503/);
        await assert.rejects(getInfo('0.2.3'), /Unexpected npm package data/);
        await assert.rejects(getInfo('0.2.4'), /Failed to read JSON/);
        await assert.rejects(adapter.publishNpmPackage('fixture.tgz'), /\[E403\] forbidden/);
    });

    it('处理 GitHub 查询、资产与草稿公开命令', { skip: process.platform === 'win32' }, async (context) => {
        const fixtureRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'brutx-release-gh-query-'));
        const previousPath = process.env.PATH;
        process.env.PATH = `${fixtureRoot}${path.delimiter}${previousPath ?? ''}`;
        context.after(() => {
            process.env.PATH = previousPath;
            fs.rmSync(fixtureRoot, { recursive: true, force: true });
        });
        const githubCommand = path.join(fixtureRoot, 'gh');
        const setGhResponse = source => fs.writeFileSync(githubCommand, `#!${process.execPath}\n${source}`, { mode: 0o755 });
        const adapter = new DefaultReleaseAdapter({ rootDir: fixtureRoot });

        setGhResponse(`console.error('release not found'); process.exitCode = 1;`);
        assert.equal(await adapter.getGithubLatestTag(), undefined);
        assert.equal((await adapter.getGithubRelease('v0.2.0')).exists, false);
        setGhResponse(`console.error('HTTP 403: permission denied'); process.exitCode = 1;`);
        await assert.rejects(adapter.getGithubLatestTag(), /Failed to query GitHub Release latest.*HTTP 403/);
        await assert.rejects(adapter.getGithubRelease('v0.2.0'), /Failed to query GitHub Release v0.2.0/);
        setGhResponse(`console.log('{}');`);
        await assert.rejects(adapter.getGithubLatestTag(), /Unexpected GitHub Release data/);
        setGhResponse(`
const assert = require('node:assert/strict');
assert.deepEqual(process.argv.slice(2, 5), ['release', 'view', '--json']);
console.log(JSON.stringify({ tagName: 'v0.2.0', isDraft: false, isPrerelease: false, assets: [] }));
`);
        assert.equal(await adapter.getGithubLatestTag(), 'v0.2.0');

        setGhResponse(`
const assert = require('node:assert/strict');
const { realpathSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const command = process.argv.slice(2);
if (command[1] === 'delete-asset') {
    assert.deepEqual(command, ['release', 'delete-asset', 'v0.2.0', '--yes', '--', 'old.json']);
} else {
    assert.deepEqual(command.slice(0, -1), ['release', 'download', 'v0.2.0', '--dir']);
    assert.equal(realpathSync(command[4]), realpathSync(path.join(process.cwd(), 'download')));
    writeFileSync(path.join(command[4], 'release-manifest.json'), 'fixture manifest\\n');
    writeFileSync(path.join(command[4], 'button.json'), 'fixture registry\\n');
}
`);
        const downloadDir = path.join(fixtureRoot, 'download');
        fs.mkdirSync(downloadDir);
        await adapter.deleteReleaseAsset('v0.2.0', 'old.json');
        await adapter.downloadReleaseAssets('v0.2.0', downloadDir);
        assert.equal(fs.readFileSync(path.join(downloadDir, 'release-manifest.json'), 'utf-8'), 'fixture manifest\n');
        assert.equal(fs.readFileSync(path.join(downloadDir, 'button.json'), 'utf-8'), 'fixture registry\n');

        const releaseNotes = '## 修复\n\n当前候选的说明\n';
        setGhResponse(`
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
assert.deepEqual(process.argv.slice(2), ['release', 'edit', 'v0.2.0', '--draft=false', '--latest=false', '--notes-file', '-']);
assert.equal(readFileSync(0, 'utf-8'), ${JSON.stringify(releaseNotes)});
`);
        await adapter.publishGithubRelease('v0.2.0', { makeLatest: 'false', releaseNotes });
    });
});

it('命令行 dry-run 仅输出预览并保留 staging', (context) => {
    const fixtureRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'brutx-release-preview-'));
    context.after(() => fs.rmSync(fixtureRoot, { recursive: true, force: true }));
    const binDir = path.join(fixtureRoot, 'bin');
    const stagingDir = path.join(fixtureRoot, 'staging');
    const stagedFile = path.join(stagingDir, 'existing-artifact');
    const callLog = path.join(fixtureRoot, 'unexpected-external-command');
    fs.mkdirSync(binDir);
    fs.mkdirSync(stagingDir);
    fs.writeFileSync(stagedFile, 'already staged');
    const unexpectedCommand = `
require('node:fs').appendFileSync(process.env.BRUTX_TEST_RELEASE_CALLS, process.argv.join(' ') + '\\n');
process.exitCode = 1;
`;
    installFakePnpm(binDir, unexpectedCommand);
    for (const command of ['gh', 'git']) {
        fs.writeFileSync(path.join(binDir, command), `#!${process.execPath}\n${unexpectedCommand}`, { mode: 0o755 });
    }

    const entry = fileURLToPath(new URL('../release-coordinator.mjs', import.meta.url));
    for (const flags of [['--dry-run'], ['--release-notes-file', '--dry-run']]) {
        const result = spawnSync(process.execPath, [entry, '--staging-dir', stagingDir, ...flags], {
            encoding: 'utf-8',
            env: { ...process.env, PATH: binDir, BRUTX_TEST_RELEASE_CALLS: callLog },
        });

        assert.equal(result.status, 0, result.stderr);
        assert.match(result.stdout, /Release preview/);
        const preview = JSON.parse(result.stdout.slice(result.stdout.indexOf('{')));
        assert.equal(preview.dryRun, true);
        assert.deepEqual(preview.stagesCompleted, []);
        assert.deepEqual(preview.publishedPackages, []);
    }
    assert.equal(fs.readFileSync(stagedFile, 'utf-8'), 'already staged');
    assert.equal(fs.existsSync(callLog), false);
});

describe('ReleaseCoordinator 状态机与故障恢复测试', () => {
    const packages = ['brutx-ui-vue', 'brutx-vue'];

    function setupRelease(context, options) {
        const adapter = new MockReleaseAdapter(options);
        context.after(() => adapter.cleanup());
        const coordinator = new ReleaseCoordinator(adapter);
        const stagingDir = path.join(adapter.tmpDir, 'staging');
        return { adapter, release: options => coordinator.execute({ stagingDir, provenance: true, ...options }) };
    }

    for (const state of ['新发布', '草稿恢复', '公开恢复']) {
        it(`${state}的真实消费者验收失败时保留远端状态`, async context => {
            const { adapter, release } = setupRelease(context);
            if (state !== '新发布') {
                await release();
                adapter.githubRelease.isDraft = state === '草稿恢复';
                if (adapter.githubRelease.isDraft) adapter.githubRelease.assets.push({ name: 'obsolete.json' });
                for (const name of packages) adapter.npmPackages[name].distTags.latest = '0.1.9';
                adapter.githubLatestTag = 'v0.1.9';
            }
            const assets = adapter.githubRelease.assets;
            adapter.calls.length = 0;
            const verify = adapter.verifyConsumerArtifacts.bind(adapter);
            context.mock.method(adapter, 'verifyConsumerArtifacts', async artifacts => {
                await verify(artifacts);
                throw new Error('C3 frozen consumer install failed');
            });

            await assert.rejects(release(), /C3 frozen consumer install failed/);
            assert.equal(adapter.githubRelease.assets, assets);
            assert.deepEqual(adapter.calls.map(call => call.method), [
                'getNpmPackageInfo', 'getNpmPackageInfo', 'getGithubRelease',
                ...(state === '公开恢复' ? ['downloadReleaseAssets'] : []),
                'verifyConsumerArtifacts',
            ]);
        });
    }

    function currentChannels(adapter, tag = 'latest') {
        return [...packages.map(name => adapter.npmPackages[name].distTags[tag]), adapter.githubLatestTag];
    }

    it('第二包上传失败时保留旧渠道并在恢复后推进三个渠道', async (context) => {
        const { adapter, release } = setupRelease(context, { githubLatestTag: 'v0.1.9' });
        for (const name of packages) adapter.npmPackages[name].distTags.latest = '0.1.9';
        const publish = adapter.publishNpmPackage.bind(adapter);
        context.mock.method(adapter, 'publishNpmPackage', async (file, options) => {
            assert.equal(options.tag, 'brutx-staging');
            assert.equal(options.provenance, true);
            if (path.basename(file).startsWith('brutx-vue-')) throw new Error('CLI upload interrupted');
            await publish(file, options);
        });

        await assert.rejects(release(), /CLI upload interrupted/);
        assert.deepEqual(currentChannels(adapter), ['0.1.9', '0.1.9', 'v0.1.9']);
        assert.equal(adapter.npmPackages[packages[0]].published, true);
        assert.equal(adapter.npmPackages[packages[1]].published, false);
        assert.equal(adapter.advancedDistTags.length, 0);

        context.mock.restoreAll();
        const summary = await release();
        assert.deepEqual(summary.verifiedPackages, [packages[0]]);
        assert.deepEqual(summary.publishedPackages, [packages[1]]);
        assert.deepEqual(currentChannels(adapter), ['0.2.0', '0.2.0', 'v0.2.0']);
    });

    it('两个版本的远端确认完成后才写公开渠道', async (context) => {
        const { adapter, release } = setupRelease(context);
        const publish = adapter.publishNpmPackage.bind(adapter);
        context.mock.method(adapter, 'publishNpmPackage', async (file, options) => {
            if (path.basename(file).startsWith('brutx-ui-vue-')) await publish(file, options);
        });

        await assert.rejects(release(), /Version brutx-vue@0\.2\.0 is not visible on npm/);
        assert.deepEqual(currentChannels(adapter), [undefined, undefined, undefined]);
        assert.equal(adapter.githubRelease.isDraft, true);
        assert.equal(adapter.advancedDistTags.length, 0);
    });

    it('首发在第二个 npm 包就绪前保留草稿和空渠道', async (context) => {
        const { adapter, release } = setupRelease(context);
        const upload = adapter.publishNpmPackage.bind(adapter);
        const openRelease = adapter.publishGithubRelease.bind(adapter);
        let shouldInterrupt = true;
        context.mock.method(adapter, 'publishNpmPackage', async (file, options) => {
            if (shouldInterrupt && path.basename(file).startsWith('brutx-vue-')) throw new Error('CLI upload interrupted');
            await upload(file, options);
        });
        context.mock.method(adapter, 'publishGithubRelease', async (...args) => {
            await openRelease(...args);
            adapter.githubLatestTag ??= args[0];
        });

        await assert.rejects(release(), /CLI upload interrupted/);
        assert.equal(adapter.githubRelease.isDraft, true);
        assert.deepEqual(currentChannels(adapter), [undefined, undefined, undefined]);

        shouldInterrupt = false;
        assert.equal((await release()).stagesCompleted.at(-1), ReleaseStage.COMPLETED);
        assert.equal(adapter.githubRelease.isDraft, false);
        assert.deepEqual(currentChannels(adapter), ['0.2.0', '0.2.0', 'v0.2.0']);
    });

    it('用语义化版本比较保留各渠道较新的发布', async (context) => {
        const { adapter, release } = setupRelease(context, {
            uiVersion: '0.9.9',
            cliVersion: '0.9.8',
            githubLatestTag: 'v0.10.0',
        });
        adapter.npmPackages[packages[0]].distTags.latest = '0.10.0';
        adapter.npmPackages[packages[1]].distTags.latest = '0.10.1';

        assert.equal((await release()).stagesCompleted.at(-1), ReleaseStage.COMPLETED);
        assert.deepEqual(currentChannels(adapter), ['0.10.0', '0.10.1', 'v0.10.0']);
        assert.equal(adapter.advancedDistTags.length, 0);
        assert.equal(adapter.calls.some(call => call.method === 'setReleaseLatest'), false);
    });

    for (const [step, interrupted] of ['UI', 'CLI', 'GitHub'].entries()) {
        it(`${interrupted} 渠道更新后中断可从远端实际进度续跑`, async (context) => {
            const { adapter, release } = setupRelease(context);
            const writes = [];
            const advance = adapter.advanceNpmDistTag.bind(adapter);
            const updateGitHub = adapter.setReleaseLatest.bind(adapter);
            function stopAfter(channel) {
                writes.push(channel);
                if (writes.length === step + 1) throw new Error('Connection lost after write');
            }
            context.mock.method(adapter, 'advanceNpmDistTag', async (...args) => {
                await advance(...args);
                stopAfter(args[0]);
            });
            context.mock.method(adapter, 'setReleaseLatest', async (...args) => {
                await updateGitHub(...args);
                stopAfter('GitHub');
            });

            await assert.rejects(release(), /Connection lost after write/);
            assert.equal((await release()).stagesCompleted.at(-1), ReleaseStage.COMPLETED);
            assert.deepEqual(writes, [...packages, 'GitHub']);
            assert.deepEqual(currentChannels(adapter), ['0.2.0', '0.2.0', 'v0.2.0']);
        });
    }

    it('历史预发布保留更高的 beta 序号和稳定渠道', async (context) => {
        const { adapter, release } = setupRelease(context, {
            uiVersion: '0.2.0-beta.9', cliVersion: '0.2.0-beta.9', githubLatestTag: 'v0.2.0',
        });
        for (const name of packages) Object.assign(adapter.npmPackages[name].distTags, { latest: '0.2.0', beta: '0.2.0-beta.10' });

        assert.equal((await release()).channel, 'beta');
        assert.deepEqual(currentChannels(adapter, 'beta'), ['0.2.0-beta.10', '0.2.0-beta.10', 'v0.2.0']);
        assert.deepEqual(currentChannels(adapter), ['0.2.0', '0.2.0', 'v0.2.0']);
        assert.equal(adapter.advancedDistTags.length, 0);
        assert.equal(adapter.calls.some(call => call.method === 'getGithubLatestTag'), false);
    });

    it('独立推进 beta 和 beta-next 预发布渠道', async context => {
        const distTags = { latest: '0.1.0' };
        for (const [version, channel] of [
            ['0.2.0-beta.1', 'beta'],
            ['0.2.0-beta-next.1', 'beta-next'],
            ['0.2.0-beta.2', 'beta'],
        ]) {
            const { adapter, release } = setupRelease(context, { uiVersion: version, cliVersion: version });
            for (const name of packages) Object.assign(adapter.npmPackages[name].distTags, distTags);

            const summary = await release();
            assert.equal(summary.channel, channel);
            assert.equal(summary.stagesCompleted.at(-1), ReleaseStage.COMPLETED);
            assert.deepEqual(adapter.advancedDistTags.map(tag => tag.distTag), [channel, channel]);
            distTags[channel] = version;
            for (const [tag, expected] of Object.entries(distTags)) {
                assert.deepEqual(currentChannels(adapter, tag), [expected, expected, undefined]);
            }
        }
    });

    for (const tag of ['latest', 'LATEST', 'brutx-staging', 'v1', '1']) {
        it(`预发布名称 ${tag} 使用 next 渠道`, async context => {
            const version = `0.2.0-${tag}.1`;
            const { adapter, release } = setupRelease(context, { uiVersion: version, cliVersion: version });

            assert.equal((await release()).channel, 'next');
            assert.deepEqual(currentChannels(adapter), [undefined, undefined, undefined]);
            assert.deepEqual(currentChannels(adapter, 'next'), [version, version, undefined]);
        });
    }

    for (const tag of ['latest-next', 'beta2']) {
        it(`保留预发布完整渠道 ${tag}`, async context => {
            const version = `0.2.0-${tag}.1`;
            const { release } = setupRelease(context, { uiVersion: version, cliVersion: version });
            assert.equal((await release({ dryRun: true })).channel, tag);
        });
    }

    it('推进已有点分标识版本对应的完整渠道', async context => {
        const tag = 'preview.next';
        const version = `0.2.0-${tag}.0`;
        const { adapter, release } = setupRelease(context, { uiVersion: version, cliVersion: version });
        const summary = await release();
        assert.equal(summary.channel, tag);
        assert.equal(summary.stagesCompleted.at(-1), ReleaseStage.COMPLETED);
        assert.deepEqual(currentChannels(adapter, tag), [version, version, undefined]);
    });

    it('预发布渠道可使用 constructor 作为标签', async (context) => {
        const version = '0.2.0-constructor.1';
        const { adapter, release } = setupRelease(context, { uiVersion: version, cliVersion: version });

        assert.equal((await release()).channel, 'constructor');
        assert.deepEqual(currentChannels(adapter, 'constructor'), [version, version, undefined]);
        assert.equal((await release()).stagesCompleted.at(-1), ReleaseStage.COMPLETED);
        assert.equal(adapter.advancedDistTags.length, packages.length);
    });

    it('每次写入前重新读取渠道并保留已前移的版本', async (context) => {
        const { adapter, release } = setupRelease(context);
        const advance = adapter.advanceNpmDistTag.bind(adapter);
        context.mock.method(adapter, 'advanceNpmDistTag', async (...args) => {
            await advance(...args);
            if (args[0] === packages[0]) {
                adapter.npmPackages[packages[1]].distTags.latest = '0.3.0';
                adapter.githubLatestTag = 'v0.3.0';
            }
        });

        assert.equal((await release()).stagesCompleted.at(-1), ReleaseStage.COMPLETED);
        assert.deepEqual(currentChannels(adapter), ['0.2.0', '0.3.0', 'v0.3.0']);
        assert.deepEqual(adapter.advancedDistTags.map(({ pkgName }) => pkgName), [packages[0]]);
        assert.equal(adapter.calls.some(call => call.method === 'setReleaseLatest'), false);
    });

    it('停止写入指向异常版本的 npm 渠道', async (context) => {
        const { adapter, release } = setupRelease(context);
        adapter.npmPackages[packages[1]].distTags.latest = 'unparseable';

        await assert.rejects(release(), /Invalid release version for npm dist-tag/);
        assert.equal(adapter.advancedDistTags.length, 0);
        assert.equal(adapter.githubLatestTag, undefined);
    });

    it('GitHub 稳定渠道查询失败时保留两个 npm 渠道', async (context) => {
        const { adapter, release } = setupRelease(context, { githubLatestTag: 'v0.1.9' });
        for (const name of packages) adapter.npmPackages[name].distTags.latest = '0.1.9';
        context.mock.method(adapter, 'getGithubLatestTag', async () => { throw new Error('GitHub 503'); });

        await assert.rejects(release(), /GitHub 503/);
        assert.equal(adapter.advancedDistTags.length, 0);
        assert.equal(adapter.githubRelease.isDraft, true);
        assert.deepEqual(currentChannels(adapter), ['0.1.9', '0.1.9', 'v0.1.9']);
    });

    it('npm 上传返回 E403 后根据远端包身份继续发布', async (context) => {
        const { adapter, release } = setupRelease(context);
        const publish = adapter.publishNpmPackage.bind(adapter);
        context.mock.method(adapter, 'publishNpmPackage', async (file, options) => {
            await publish(file, options);
            if (path.basename(file).startsWith('brutx-ui-vue-')) throw new Error('[E403] forbidden');
        });

        const summary = await release();
        assert.deepEqual(summary.verifiedPackages, [packages[0]]);
        assert.deepEqual(summary.publishedPackages, [packages[1]]);
        assert.deepEqual(currentChannels(adapter), ['0.2.0', '0.2.0', 'v0.2.0']);
    });

    it('npm 无法确认精确版本身份时保留原上传错误', async (context) => {
        const { adapter, release } = setupRelease(context);
        const publishError = new Error('[E403] forbidden');
        let attempted = false;
        context.mock.method(adapter, 'publishNpmPackage', async () => {
            attempted = true;
            throw publishError;
        });
        const query = adapter.getNpmPackageInfo.bind(adapter);
        context.mock.method(adapter, 'getNpmPackageInfo', async (...args) => {
            if (attempted) throw new Error('npm query failed');
            return query(...args);
        });

        await assert.rejects(release(), error => error === publishError);
        assert.equal(adapter.githubRelease.isDraft, true);
        assert.deepEqual(currentChannels(adapter), [undefined, undefined, undefined]);
    });

    it('npm 上传报错后拒绝复用身份不符的远端版本', async (context) => {
        const { adapter, release } = setupRelease(context);
        const publish = adapter.publishNpmPackage.bind(adapter);
        const publishError = new Error('[E403] forbidden');
        context.mock.method(adapter, 'publishNpmPackage', async (file, options) => {
            await publish(file, options);
            adapter.npmPackages[packages[0]].integrity = 'different integrity';
            throw publishError;
        });

        await assert.rejects(release(), error => error.cause === publishError && /different integrity/.test(error.message));
        assert.equal(adapter.githubRelease.isDraft, true);
        assert.deepEqual(currentChannels(adapter), [undefined, undefined, undefined]);
    });

    it('全流程干净稳定版本发布：完整阶段流转并正确推进 latest 指针', async () => {
        const adapter = new MockReleaseAdapter({ uiVersion: '0.2.0', cliVersion: '0.2.0' });
        try {
            const coordinator = new ReleaseCoordinator(adapter);
            const stagingDir = path.join(adapter.tmpDir, 'staging');

            const summary = await coordinator.execute({ stagingDir });

            // 验证流转状态
            assert.deepEqual(summary.stagesCompleted, [
                ReleaseStage.PREPARED,
                ReleaseStage.DRAFT_ASSETS_READY,
                ReleaseStage.NPM_PACKAGES_READY,
                ReleaseStage.RELEASE_PUBLISHED,
                ReleaseStage.CHANNELS_ADVANCED,
                ReleaseStage.COMPLETED,
            ]);

            assert.equal(summary.isStable, true);
            assert.equal(summary.recovered, false);
            assert.deepEqual(summary.publishedPackages, ['brutx-ui-vue', 'brutx-vue']);
            assert.deepEqual(summary.verifiedPackages, []);

            // 验证 Release 与资产
            assert.equal(adapter.githubRelease.exists, true);
            assert.equal(adapter.githubRelease.isDraft, false);
            assert.equal(adapter.githubRelease.latest, true);
            assert.ok(adapter.uploadedAssets.includes('brutx-ui-vue-0.2.0.tgz'));
            assert.ok(adapter.uploadedAssets.includes('brutx-vue-0.2.0.tgz'));
            assert.ok(adapter.uploadedAssets.includes('SHA256SUMS'));
            assert.ok(adapter.uploadedAssets.includes('release-manifest.json'));

            // 验证草稿公开时显式传递了 make_latest: "false"，后续才推进 latest
            const publishCall = adapter.calls.find(c => c.method === 'publishGithubRelease');
            assert.equal(publishCall.options.makeLatest, 'false');

            const latestCall = adapter.calls.find(c => c.method === 'setReleaseLatest');
            assert.equal(latestCall.makeLatest, 'true');

            // 验证 npm dist-tag
            assert.equal(adapter.npmPackages['brutx-ui-vue'].distTags.latest, '0.2.0');
            assert.equal(adapter.npmPackages['brutx-vue'].distTags.latest, '0.2.0');
        } finally {
            adapter.cleanup();
        }
    });

    it('预发布版本流转：使用独立渠道，绝不推进稳定 latest', async () => {
        const adapter = new MockReleaseAdapter({ uiVersion: '0.2.0-beta.1', cliVersion: '0.2.0-beta.1' });
        try {
            const coordinator = new ReleaseCoordinator(adapter);
            const stagingDir = path.join(adapter.tmpDir, 'staging');

            const summary = await coordinator.execute({ stagingDir });

            assert.equal(summary.isStable, false);
            assert.equal(summary.channel, 'beta');
            assert.deepEqual(summary.publishedPackages, ['brutx-ui-vue', 'brutx-vue']);

            // GitHub 保持不是 latest，且有 prerelease 标记
            assert.equal(adapter.githubRelease.latest, undefined);
            assert.equal(adapter.githubRelease.isPrerelease, true);

            // npm dist-tags 推进 beta，不触碰 latest
            assert.equal(adapter.npmPackages['brutx-ui-vue'].distTags.beta, '0.2.0-beta.1');
            assert.equal(adapter.npmPackages['brutx-ui-vue'].distTags.latest, undefined);
        } finally {
            adapter.cleanup();
        }
    });

    it('同名同尺寸的 Registry 清单随整份草稿切换候选，上传中断后可继续', async (context) => {
        const { adapter, release } = setupRelease(context);
        const registryManifest = 'registry-manifest.json';
        const getAsset = name => adapter.githubRelease.assets.find(asset => asset.name === name);
        const oldNotes = '初始候选的说明';
        const releaseNotes = '## 修复\n\n当前候选的说明\n';
        const publishNpm = adapter.publishNpmPackage.bind(adapter);
        context.mock.method(adapter, 'publishNpmPackage', async () => { throw new Error('npm unavailable'); });
        await assert.rejects(release({ releaseNotes: oldNotes }), /npm unavailable/);
        assert.equal(adapter.githubRelease.notes, oldNotes);
        const previousManifest = getAsset(registryManifest);
        adapter.githubRelease.assets.push({ name: 'obsolete.json' });
        adapter.registryManifestDigest = 'mock-digest-456';

        context.mock.method(adapter, 'publishNpmPackage', publishNpm);
        const upload = adapter.uploadReleaseAssets.bind(adapter);
        const interrupted = context.mock.method(adapter, 'uploadReleaseAssets', async (tag, files) => {
            await upload(tag, files.filter(file => path.basename(file) === 'release-manifest.json'));
            throw new Error('asset upload interrupted');
        });
        await assert.rejects(release({ releaseNotes }), /asset upload interrupted/);
        assert.equal(adapter.githubRelease.isDraft, true);
        assert.equal(adapter.githubRelease.notes, oldNotes);
        assert.deepEqual(getAsset(registryManifest).bytes, previousManifest.bytes);
        assert.equal(adapter.publishedNpmPackages.length, 0);

        interrupted.mock.restore();
        adapter.uploadedAssets.length = 0;
        const summary = await release({ releaseNotes });
        assert.equal(summary.recovered, true);
        assert.equal(summary.stagesCompleted.at(-1), ReleaseStage.COMPLETED);
        assert.equal(adapter.githubRelease.isDraft, false);
        assert.equal(adapter.githubRelease.notes, releaseNotes);
        assert.equal(getAsset('obsolete.json'), undefined);
        assert.equal(getAsset(registryManifest).size, previousManifest.size);
        assert.notDeepEqual(getAsset(registryManifest).bytes, previousManifest.bytes);
        assert.deepEqual(new Set(adapter.uploadedAssets), new Set(adapter.githubRelease.assets.map(asset => asset.name)));
        const candidateDigest = JSON.parse(getAsset('release-manifest.json').bytes).registryManifestDigest;
        assert.equal(JSON.parse(getAsset(registryManifest).bytes).digest, candidateDigest);
        assert.ok(getAsset('SHA256SUMS').bytes.toString().includes(`${computeSha256(getAsset(registryManifest).bytes)}  ${registryManifest}`));
    });

    it('已公开版本与当前候选不同时保留原资产和渠道', async (context) => {
        const { adapter, release } = setupRelease(context);
        await release();
        const originalAssets = adapter.githubRelease.assets;
        adapter.gitHeadCommit = '1234567890abcdef1234567890abcdef123456ab';
        adapter.calls.length = 0;

        await assert.rejects(release(), /Published GitHub Release v0.2.0 has a different candidate/);
        assert.equal(adapter.githubRelease.assets, originalAssets);
        assert.deepEqual(adapter.calls.map(call => call.method), [
            'getNpmPackageInfo', 'getNpmPackageInfo', 'getGithubRelease', 'downloadReleaseAssets',
        ]);
    });

    it('已公开同候选可跨 Node 补丁版本恢复余下的渠道', async (context) => {
        const { adapter, release } = setupRelease(context, { githubLatestTag: 'v0.1.9' });
        for (const name of packages) adapter.npmPackages[name].distTags.latest = '0.1.9';
        const advance = adapter.advanceNpmDistTag.bind(adapter);
        const interrupted = context.mock.method(adapter, 'advanceNpmDistTag', async (name, ...args) => {
            if (name === packages[1]) throw new Error('CLI channel interrupted');
            await advance(name, ...args);
        });
        const releaseNotes = '已公开的发行说明';
        await assert.rejects(release({ releaseNotes }), /CLI channel interrupted/);
        assert.equal(adapter.githubRelease.isDraft, false);
        assert.equal(adapter.githubRelease.notes, releaseNotes);
        assert.deepEqual(currentChannels(adapter), ['0.2.0', '0.1.9', 'v0.1.9']);
        const publishedAssets = adapter.githubRelease.assets;
        const publishManifest = publishedAssets.find(asset => asset.name === 'release-manifest.json');

        interrupted.mock.restore();
        adapter.nodeVersion = 'v22.20.1';
        adapter.calls.length = 0;
        await release({ releaseNotes: '重跑提供的发行说明' });

        assert.deepEqual(currentChannels(adapter), ['0.2.0', '0.2.0', 'v0.2.0']);
        assert.equal(adapter.githubRelease.notes, releaseNotes);
        assert.equal(JSON.parse(publishManifest.bytes).environment.node, 'v22.20.0');
        assert.equal(adapter.githubRelease.assets, publishedAssets);
        assert.deepEqual(adapter.calls.filter(call => call.method === 'advanceNpmDistTag').map(call => call.pkgName), [packages[1]]);
        assert.equal(adapter.calls.filter(call => call.method === 'downloadReleaseAssets').length, 1);
        assert.equal(adapter.publishedNpmPackages.length, packages.length);
    });

    it('已公开清单匹配时仍拒绝内容不同的等长 Registry 资产', async (context) => {
        const { adapter, release } = setupRelease(context, { githubLatestTag: 'v0.1.9' });
        for (const name of packages) adapter.npmPackages[name].distTags.latest = '0.1.9';
        const interrupted = context.mock.method(adapter, 'advanceNpmDistTag', async () => { throw new Error('channel interrupted'); });
        await assert.rejects(release(), /channel interrupted/);
        const asset = adapter.githubRelease.assets.find(asset => asset.name === 'button.json');
        asset.bytes = Buffer.from(asset.bytes.toString().replace('button', 'toggle'));
        assert.equal(asset.bytes.length, asset.size);
        interrupted.mock.restore();
        adapter.calls.length = 0;

        await assert.rejects(release(), /different contents for "button\.json"/);
        assert.deepEqual(currentChannels(adapter), ['0.1.9', '0.1.9', 'v0.1.9']);
        assert.deepEqual(adapter.calls.map(call => call.method), [
            'getNpmPackageInfo', 'getNpmPackageInfo', 'getGithubRelease', 'downloadReleaseAssets',
        ]);
    });

    it('npm 幂等跳过：已有版本且 shasum 一致时安全跳过，发布其余未完成包', async () => {
        const tarballBuffer = Buffer.from('mock-ui-tarball-content');
        const expectedSha1 = computeSha1(tarballBuffer);
        const expectedSri = computeSri(tarballBuffer);

        const adapter = new MockReleaseAdapter({
            uiVersion: '0.2.0',
            cliVersion: '0.2.0',
            initialNpmPackages: {
                'brutx-ui-vue': {
                    published: true,
                    distTags: { latest: '0.2.0' },
                    shasum: expectedSha1,
                    integrity: expectedSri,
                },
                'brutx-vue': {
                    published: false,
                    distTags: {},
                },
            },
        });
        try {
            const coordinator = new ReleaseCoordinator(adapter);
            const stagingDir = path.join(adapter.tmpDir, 'staging');

            const summary = await coordinator.execute({ stagingDir });

            // brutx-ui-vue 校验一致跳过，brutx-vue 执行发布
            assert.deepEqual(summary.verifiedPackages, ['brutx-ui-vue']);
            assert.deepEqual(summary.publishedPackages, ['brutx-vue']);

            const publishCalls = adapter.calls.filter(c => c.method === 'publishNpmPackage');
            assert.equal(publishCalls.length, 1);
            assert.ok(publishCalls[0].tarballPath.includes('brutx-vue-0.2.0.tgz'));
        } finally {
            adapter.cleanup();
        }
    });

    it('第二个 npm 包版本已占用时保留原草稿并避免提前发布第一个包', async (context) => {
        const originalAssets = [{ name: 'registry-manifest.json' }];
        const { adapter, release } = setupRelease(context, {
            initialGithubRelease: { exists: true, isDraft: true, isPrerelease: false, assets: originalAssets },
        });
        adapter.npmPackages[packages[1]] = { published: true, distTags: {}, shasum: 'mismatched-remote-sha1-hash' };

        await assert.rejects(release(), /Release blocked: Package "brutx-vue@0.2.0" already published on npm with different shasum/);
        assert.equal(adapter.publishedNpmPackages.length, 0);
        assert.equal(adapter.githubRelease.assets, originalAssets);
        assert.deepEqual(adapter.calls.map(call => call.method), ['getNpmPackageInfo', 'getNpmPackageInfo']);
    });

    it('指针核验熔断：npm dist-tag 推进未生效时抛出明确异常', async () => {
        const adapter = new MockReleaseAdapter({
            uiVersion: '0.2.0',
            cliVersion: '0.2.0',
            failAdvanceDistTag: true,
        });
        try {
            const coordinator = new ReleaseCoordinator(adapter);
            const stagingDir = path.join(adapter.tmpDir, 'staging');

            await assert.rejects(
                async () => {
                    await coordinator.execute({ stagingDir });
                },
                /Failed to verify npm dist-tag "latest" for "brutx-ui-vue"/
            );
        } finally {
            adapter.cleanup();
        }
    });
});
