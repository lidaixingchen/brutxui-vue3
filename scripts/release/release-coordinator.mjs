import crypto from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { tsImport } from 'tsx/esm/api';
import { packCandidateArtifacts } from '../testing/consumer-artifacts.mjs';
import { CONSUMER_RESULTS_PATH_ENV } from '../testing/consumer-matrix.mjs';
import { serveConsumerRegistry } from '../testing/consumer-registry.mjs';

const requireFromCli = createRequire(new URL('../../packages/cli/package.json', import.meta.url));
const { compare, parse, validRange } = requireFromCli('semver');
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const isWin = process.platform === 'win32';
const NPM_UPLOAD_TAG = 'brutx-staging';
const LATEST_CHANNEL = 'latest';
const REGISTRY_MANIFEST = 'registry-manifest.json';

function copyReleaseArtifacts(artifacts, directory) {
    function copy(file, target = directory) {
        const destination = path.join(target, path.basename(file));
        copyFileSync(file, destination);
        return destination;
    }

    const registryDirectory = path.join(directory, 'registry');
    mkdirSync(registryDirectory);
    return {
        ...artifacts,
        uiTarball: copy(artifacts.uiTarball),
        cliTarball: copy(artifacts.cliTarball),
        sha256SumsPath: copy(artifacts.sha256SumsPath),
        releaseManifestPath: copy(artifacts.releaseManifestPath),
        registryFiles: artifacts.registryFiles.map(file => copy(file, registryDirectory)),
        ...(artifacts.candidateManifestPath ? { candidateManifestPath: copy(artifacts.candidateManifestPath) } : {}),
    };
}

function parseVersion(value, source) {
    const version = parse(value);
    if (!version) {
        throw new Error(`Invalid release version for ${source}: ${JSON.stringify(value)}`);
    }
    return version;
}

function resolveNpmChannel(version) {
    const { prerelease } = version;
    if (!prerelease.length) return LATEST_CHANNEL;

    // Changesets 在渠道名末尾追加以点号分隔的递增序号。
    const identifiers = prerelease.length > 1 && /^\d+$/.test(prerelease.at(-1))
        ? prerelease.slice(0, -1)
        : prerelease;
    const channel = identifiers.join('.');
    const canonicalChannel = channel.toLowerCase();
    if (canonicalChannel === LATEST_CHANNEL || canonicalChannel === NPM_UPLOAD_TAG || validRange(channel)) return 'next';
    return channel;
}

function channelHasReached(current, target, source) {
    return current !== undefined && compare(parseVersion(current, source), target) >= 0;
}

function readQueryJson(result, source) {
    try {
        return JSON.parse(result.stdout);
    } catch (cause) {
        throw new Error(`Failed to read JSON for ${source}: ${result.error ?? (result.stderr || result.stdout)}`, { cause });
    }
}

function verifyNpmPackage(pkg, info, cause) {
    const spec = `${pkg.name}@${pkg.version}`;
    if (!info.shasum && !info.integrity) {
        throw new Error(`Release blocked: npm package identity is unavailable for ${spec}`);
    }

    const tarball = readFileSync(pkg.tarball);
    for (const [field, expected] of [['shasum', computeSha1(tarball)], ['integrity', computeSri(tarball)]]) {
        if (info[field] && info[field] !== expected) {
            throw new Error(
                `Release blocked: Package "${spec}" already published on npm with different ${field}! ` +
                `Expected: ${expected}, remote: ${info[field]}. Cannot overwrite immutable releases.`,
                { cause }
            );
        }
    }
}

function readCandidateIdentity(manifestPath) {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf-8'));
    delete manifest.environment;
    manifest.assets.sort((left, right) => left.name.localeCompare(right.name));
    return manifest;
}

export const ReleaseStage = {
    PREPARED: 'PREPARED',
    DRAFT_ASSETS_READY: 'DRAFT_ASSETS_READY',
    NPM_PACKAGES_READY: 'NPM_PACKAGES_READY',
    RELEASE_PUBLISHED: 'RELEASE_PUBLISHED',
    CHANNELS_ADVANCED: 'CHANNELS_ADVANCED',
    COMPLETED: 'COMPLETED',
};

export function computeSha256(contentOrBuffer) {
    return crypto.createHash('sha256').update(contentOrBuffer).digest('hex');
}

export function computeFileSha256(filePath) {
    const buffer = readFileSync(filePath);
    return computeSha256(buffer);
}

export function computeSri(contentOrBuffer) {
    const base64 = crypto.createHash('sha512').update(contentOrBuffer).digest('base64');
    return `sha512-${base64}`;
}

export function computeSha1(contentOrBuffer) {
    return crypto.createHash('sha1').update(contentOrBuffer).digest('hex');
}

/**
 * 生产环境发布适配器
 */
export class DefaultReleaseAdapter {
    constructor(options = {}) {
        this.rootDir = options.rootDir ?? repoRoot;
    }

    getUiVersion() {
        const pkgPath = path.join(this.rootDir, 'packages', 'ui', 'package.json');
        return JSON.parse(readFileSync(pkgPath, 'utf-8')).version;
    }

    getCliVersion() {
        const pkgPath = path.join(this.rootDir, 'packages', 'cli', 'package.json');
        return JSON.parse(readFileSync(pkgPath, 'utf-8')).version;
    }

    async packArtifacts(stagingDir) {
        if (existsSync(stagingDir)) {
            rmSync(stagingDir, { recursive: true, force: true });
        }
        const candidate = packCandidateArtifacts(stagingDir, this.rootDir);
        const registryDir = path.join(this.rootDir, 'packages', 'registry', 'registry');
        const registryFiles = [];
        if (existsSync(registryDir)) {
            const { INDEX_FILENAME, MANIFEST_FILENAME, SBOM_FILENAME, isRegistryItemFile } = await tsImport(
                '../../packages/registry/src/emitters/snapshot-contract.ts', import.meta.url,
            );
            const snapshotMetadata = new Set([INDEX_FILENAME, MANIFEST_FILENAME, SBOM_FILENAME]);
            const stagedRegistryDir = path.join(stagingDir, 'registry');
            mkdirSync(stagedRegistryDir);
            for (const entry of readdirSync(registryDir, { withFileTypes: true })) {
                if (!entry.isFile() || (!snapshotMetadata.has(entry.name) && !isRegistryItemFile(entry.name))) continue;
                const src = path.join(registryDir, entry.name);
                const dest = path.join(stagedRegistryDir, entry.name);
                copyFileSync(src, dest);
                registryFiles.push(dest);
            }
        }

        const artifacts = {
            candidateManifestPath: candidate.manifestPath,
            uiTarball: candidate.packages['brutx-ui-vue'].tarballPath,
            cliTarball: candidate.packages['brutx-vue'].tarballPath,
            sha256SumsPath: path.join(stagingDir, 'SHA256SUMS'),
            releaseManifestPath: path.join(stagingDir, 'release-manifest.json'),
            registryFiles,
        };
        this.sealArtifacts(artifacts);
        return artifacts;
    }

    sealArtifacts(artifacts) {
        const { uiTarball: uiTarballPath, cliTarball: cliTarballPath, registryFiles, sha256SumsPath } = artifacts;
        const candidate = JSON.parse(readFileSync(artifacts.candidateManifestPath, 'utf8'));
        const uiVersion = candidate.packages['brutx-ui-vue'].version;
        const cliVersion = candidate.packages['brutx-vue'].version;
        const channel = resolveNpmChannel(parseVersion(uiVersion, 'brutx-ui-vue'));
        const manifestPath = registryFiles.find(file => path.basename(file) === REGISTRY_MANIFEST);
        const registryManifestDigest = manifestPath ? JSON.parse(readFileSync(manifestPath, 'utf8')).digest || '' : '';

        // 生成 SHA256SUMS
        const sumsLines = [
            `${computeFileSha256(uiTarballPath)}  ${path.basename(uiTarballPath)}`,
            `${computeFileSha256(cliTarballPath)}  ${path.basename(cliTarballPath)}`,
        ];
        for (const rf of registryFiles) {
            sumsLines.push(`${computeFileSha256(rf)}  ${path.basename(rf)}`);
        }
        sumsLines.sort();

        writeFileSync(sha256SumsPath, sumsLines.join('\n') + '\n');

        const releaseManifest = {
            schema: 'https://brutx.dev/schemas/release-manifest.v1.json',
            tag: `v${uiVersion}`,
            gitCommit: candidate.gitCommit,
            registryVersion: uiVersion,
            registryManifestDigest,
            packages: {
                'brutx-ui-vue': {
                    version: uiVersion,
                    tarball: path.basename(uiTarballPath),
                    sha256: computeFileSha256(uiTarballPath),
                    sri: computeSri(readFileSync(uiTarballPath)),
                    channel,
                },
                'brutx-vue': {
                    version: cliVersion,
                    tarball: path.basename(cliTarballPath),
                    sha256: computeFileSha256(cliTarballPath),
                    sri: computeSri(readFileSync(cliTarballPath)),
                    channel,
                },
            },
            assets: [
                {
                    name: path.basename(uiTarballPath),
                    size: statSync(uiTarballPath).size,
                    sha256: computeFileSha256(uiTarballPath),
                },
                {
                    name: path.basename(cliTarballPath),
                    size: statSync(cliTarballPath).size,
                    sha256: computeFileSha256(cliTarballPath),
                },
                {
                    name: 'SHA256SUMS',
                    size: statSync(sha256SumsPath).size,
                    sha256: computeFileSha256(sha256SumsPath),
                },
                ...registryFiles.map(rf => ({
                    name: path.basename(rf),
                    size: statSync(rf).size,
                    sha256: computeFileSha256(rf),
                })),
            ],
            environment: {
                node: process.version,
                lockfileSha256: existsSync(path.join(this.rootDir, 'pnpm-lock.yaml'))
                    ? computeFileSha256(path.join(this.rootDir, 'pnpm-lock.yaml'))
                    : '',
            },
        };

        writeFileSync(artifacts.releaseManifestPath, JSON.stringify(releaseManifest, null, 2) + '\n');
    }

    async restorePublishedRegistry(artifacts, directory) {
        const file = artifacts.registryFiles.find(file => path.basename(file) === REGISTRY_MANIFEST);
        if (!file) return;
        const local = JSON.parse(readFileSync(file, 'utf8'));
        if (Object.hasOwn(local, 'signature') || Object.hasOwn(local, 'keyId')) return;

        const publishedBytes = readFileSync(path.join(directory, REGISTRY_MANIFEST));
        const { signature, keyId, ...published } = JSON.parse(publishedBytes);
        if (signature && keyId && isDeepStrictEqual(local, published)) {
            writeFileSync(file, publishedBytes);
            this.sealArtifacts(artifacts);
        }
    }

    async verifyConsumerArtifacts(artifacts, { evidenceDirectory } = {}) {
        const candidate = JSON.parse(readFileSync(artifacts.releaseManifestPath, 'utf8'));
        const manifestPath = artifacts.registryFiles.find(file => path.basename(file) === REGISTRY_MANIFEST);
        if (!manifestPath) throw new Error('Release Registry manifest is missing.');
        const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
        if (!manifest.signature || !manifest.keyId) throw new Error('Release Registry manifest must have a signature and key ID.');
        if (manifest.name !== 'brutx-ui-vue' || !manifest.integrity || manifest.digest !== manifest.integrity) {
            throw new Error('Release Registry manifest is missing signed snapshot fields.');
        }
        if (manifest.registryVersion !== candidate.registryVersion || manifest.releaseTag !== candidate.tag
            || manifest.gitCommit !== candidate.gitCommit) {
            throw new Error(`Release Registry manifest does not match ${candidate.tag} at ${candidate.gitCommit}.`);
        }
        const registryDirectory = path.dirname(manifestPath);
        const [{ readRegistrySnapshot }, { DiskFileSystemAdapter }] = await Promise.all([
            tsImport('../../packages/registry/src/emitters/read-registry-snapshot.ts', import.meta.url),
            tsImport('../../packages/registry/src/fs/disk-fs.ts', import.meta.url),
        ]);
        await readRegistrySnapshot(new DiskFileSystemAdapter(), registryDirectory);

        const env = { ...process.env };
        for (const variable of [
            'BRUTX_UPDATE_CONSUMER_LOCKS',
            'GH_TOKEN',
            'GITHUB_TOKEN',
            'NODE_AUTH_TOKEN',
            'NPM_CONFIG_USERCONFIG',
            'TURBO_TOKEN',
            'BRUTX_REGISTRY_PUBLIC_KEYS',
            'BRUTX_REGISTRY_PRIVATE_KEY',
            'BRUTX_REGISTRY_KEY_ID',
            'BRUTX_REQUIRE_SIGNATURE',
            'BRUTX_OFFLINE',
            'ACTIONS_ID_TOKEN_REQUEST_TOKEN',
            'ACTIONS_ID_TOKEN_REQUEST_URL',
        ]) delete env[variable];

        const consumerEvidenceDirectory = env.BRUTX_CONSUMER_EVIDENCE_DIR
            ?? evidenceDirectory ?? path.join(path.dirname(artifacts.candidateManifestPath), 'consumers');
        // 本地安装和 C1 基线生成使用单独的副本，HTTP 从封存的候选副本提供原始内容。
        const consumerDirectory = mkdtempSync(path.join(os.tmpdir(), 'brutx-release-consumers-'));
        try {
            const consumer = copyReleaseArtifacts(artifacts, consumerDirectory);
            const registry = await serveConsumerRegistry(artifacts.registryFiles);
            try {
                const child = spawn(process.execPath, [
                    'packages/cli/scripts/test-consumers.mjs',
                    '--parallel', '--all', '--artifacts', consumer.candidateManifestPath,
                ], {
                    cwd: this.rootDir,
                    env: {
                        ...env,
                        BRUTX_CONSUMER_REGISTRY_URL: registry.url,
                        BRUTX_CONSUMER_REGISTRY_DIRECTORY: path.join(consumerDirectory, 'registry'),
                        BRUTX_CONSUMER_EVIDENCE_DIR: consumerEvidenceDirectory,
                        [CONSUMER_RESULTS_PATH_ENV]: path.join(consumerEvidenceDirectory, 'consumer-results.json'),
                    },
                    stdio: 'inherit',
                });
                const [status, signal] = await once(child, 'exit');
                if (status !== 0) throw new Error(`Release consumer verification failed: ${signal ?? status}`);
            } finally {
                await registry.close();
            }
        } finally {
            rmSync(consumerDirectory, { recursive: true, force: true });
        }
    }

    async getGithubRelease(tag) {
        const args = ['release', 'view'];
        if (tag !== undefined) args.push(tag);
        args.push('--json', 'id,tagName,isDraft,isPrerelease,assets');
        const source = tag ?? 'latest';
        const res = spawnSync('gh', args, {
            cwd: this.rootDir,
            encoding: 'utf-8',
        });

        if (res.status === 1 && res.stderr.trim() === 'release not found') {
            return { exists: false, isDraft: false, isPrerelease: false, assets: [] };
        }
        if (res.status !== 0) {
            throw new Error(`Failed to query GitHub Release ${source}: ${res.error ?? res.stderr}`);
        }

        const data = readQueryJson(res, `GitHub Release ${source}`);
        if (typeof data?.tagName !== 'string' || typeof data.isDraft !== 'boolean'
            || typeof data.isPrerelease !== 'boolean' || !Array.isArray(data.assets)
            || (tag !== undefined && data.tagName !== tag)) {
            throw new Error(`Unexpected GitHub Release data for ${source}`);
        }
        return {
            exists: true,
            id: data.id,
            tagName: data.tagName,
            isDraft: data.isDraft,
            isPrerelease: data.isPrerelease,
            assets: data.assets.map(asset => ({ name: asset.name, digest: asset.digest, size: asset.size })),
        };
    }

    async getGithubLatestTag() {
        const release = await this.getGithubRelease();
        if (release.isDraft || release.isPrerelease) {
            throw new Error(`GitHub latest points to an unpublished or prerelease version: ${release.tagName}`);
        }
        return release.tagName;
    }

    async createDraftRelease(tag, notes, options = {}) {
        const makeLatest = options.makeLatest === true || options.makeLatest === 'true' ? 'true' : 'false';
        const tmpNotesFile = path.join(this.rootDir, 'tmp', `release-notes-${tag.replace(/[^a-zA-Z0-9._-]/g, '_')}.md`);
        mkdirSync(path.dirname(tmpNotesFile), { recursive: true });
        writeFileSync(tmpNotesFile, notes || `Release ${tag}`, 'utf-8');

        const args = [
            'release', 'create', tag,
            '--draft',
            '--title', `Release ${tag}`,
            '--notes-file', tmpNotesFile,
            `--latest=${makeLatest}`,
        ];
        if (options.prerelease) {
            args.push('--prerelease');
        }

        const res = spawnSync('gh', args, {
            cwd: this.rootDir,
            encoding: 'utf-8',
        });

        try {
            rmSync(tmpNotesFile, { force: true });
        } catch {
            // ignore
        }

        if (res.status !== 0) {
            throw new Error(`Failed to create GitHub Draft Release for ${tag}: ${res.stderr}`);
        }
    }

    async uploadReleaseAssets(tag, filePaths) {
        if (filePaths.length === 0) return;
        const res = spawnSync('gh', ['release', 'upload', tag, ...filePaths, '--clobber'], {
            cwd: this.rootDir,
            encoding: 'utf-8',
        });
        if (res.status !== 0) {
            throw new Error(`Failed to upload assets to GitHub Release ${tag}: ${res.stderr}`);
        }
    }

    async deleteReleaseAsset(tag, name) {
        const res = spawnSync('gh', ['release', 'delete-asset', tag, '--yes', '--', name], {
            cwd: this.rootDir,
            encoding: 'utf-8',
        });
        if (res.status !== 0) {
            throw new Error(`Failed to delete asset "${name}" from GitHub draft ${tag}: ${res.error ?? res.stderr}`);
        }
    }

    async downloadReleaseAssets(tag, directory) {
        const res = spawnSync('gh', ['release', 'download', tag, '--dir', directory], {
            cwd: this.rootDir,
            encoding: 'utf-8',
        });
        if (res.status !== 0) {
            throw new Error(`Failed to download assets from GitHub Release ${tag}: ${res.error ?? res.stderr}`);
        }
    }

    async publishGithubRelease(tag, options = {}) {
        const makeLatest = options.makeLatest === true || options.makeLatest === 'true' ? 'true' : 'false';
        const args = [
            'release', 'edit', tag,
            '--draft=false',
            `--latest=${makeLatest}`,
        ];
        if (options.prerelease) {
            args.push('--prerelease');
        }
        if (options.releaseNotes) {
            args.push('--notes-file', '-');
        }

        const res = spawnSync('gh', args, {
            cwd: this.rootDir,
            encoding: 'utf-8',
            input: options.releaseNotes,
        });
        if (res.status !== 0) {
            throw new Error(`Failed to promote draft release ${tag} to published: ${res.stderr}`);
        }
    }

    async setReleaseLatest(tag, makeLatest = 'true') {
        const makeLatestStr = makeLatest === true || makeLatest === 'true' ? 'true' : 'false';
        const res = spawnSync('gh', ['release', 'edit', tag, `--latest=${makeLatestStr}`], {
            cwd: this.rootDir,
            encoding: 'utf-8',
        });
        if (res.status !== 0) {
            throw new Error(`Failed to set --latest=${makeLatestStr} for release ${tag}: ${res.stderr}`);
        }
    }

    async getNpmPackageInfo(pkgName, version) {
        const spec = `${pkgName}@${version}`;
        const res = spawnSync('pnpm', ['view', spec, '--json'], {
            cwd: this.rootDir,
            encoding: 'utf-8',
            shell: isWin,
        });

        const data = readQueryJson(res, `npm package ${spec}`);
        if (data?.error?.code === 'ERR_PNPM_PACKAGE_NOT_FOUND' || data?.error?.code === 'ERR_PNPM_FETCH_404') {
            return { published: false };
        }
        if (res.status !== 0 || data?.error) {
            throw new Error(`Failed to query npm package ${spec}: ${res.stderr || JSON.stringify(data)}`);
        }

        const distTags = data?.['dist-tags'];
        if (data?.name !== pkgName || data.version !== version || !distTags
            || typeof distTags !== 'object' || Array.isArray(distTags)) {
            throw new Error(`Unexpected npm package data for ${spec}`);
        }

        return {
            published: true,
            distTags,
            integrity: data.dist?.integrity,
            shasum: data.dist?.shasum,
        };
    }

    async publishNpmPackage(tarballPath, options = {}) {
        const args = ['publish', tarballPath, '--access', 'public', '--no-git-checks'];
        if (options.tag) {
            args.push('--tag', options.tag);
        }
        if (options.provenance) {
            args.push('--provenance');
        }

        const res = spawnSync('pnpm', args, {
            cwd: this.rootDir,
            encoding: 'utf-8',
            shell: isWin,
        });

        if (res.status !== 0) {
            const detail = res.error ?? `${res.stdout}\n${res.stderr}`;
            throw new Error(`pnpm publish failed for ${tarballPath}: ${detail}`);
        }
    }

    async advanceNpmDistTag(pkgName, version, distTag) {
        const res = spawnSync('pnpm', ['dist-tag', 'add', '--', `${pkgName}@${version}`, distTag], {
            cwd: this.rootDir,
            encoding: 'utf-8',
            shell: isWin,
        });
        if (res.status !== 0) {
            throw new Error(`Failed to advance dist-tag ${distTag} for ${pkgName}@${version}: ${res.stdout}\n${res.stderr}`);
        }
    }
}

/**
 * 统一发布状态机协调器
 */
export class ReleaseCoordinator {
    constructor(adapter = new DefaultReleaseAdapter(), options = {}) {
        this.adapter = adapter;
        this.options = options;
    }

    async execute(options = {}) {
        const stagingDir = path.resolve(options.stagingDir ?? path.join(repoRoot, 'tmp', 'release-staging'));
        const uiVersion = this.adapter.getUiVersion();
        const cliVersion = this.adapter.getCliVersion();
        const releaseTag = options.tag ?? `v${uiVersion}`;
        const uiSemver = parseVersion(uiVersion, 'brutx-ui-vue');
        const cliSemver = parseVersion(cliVersion, 'brutx-vue');
        const isPrerelease = uiSemver.prerelease.length > 0;
        const channel = resolveNpmChannel(uiSemver);
        const isStable = !isPrerelease;
        if (releaseTag !== `v${uiVersion}` || (isStable && cliSemver.prerelease.length)) {
            throw new Error(`Incompatible release tag and package versions: ${releaseTag}, UI ${uiVersion}, CLI ${cliVersion}`);
        }

        const summary = {
            tag: releaseTag,
            uiVersion,
            cliVersion,
            channel,
            isStable,
            stagesCompleted: [],
            recovered: false,
            publishedPackages: [],
            verifiedPackages: [],
        };
        if (options.dryRun) return { ...summary, dryRun: true };

        // 阶段 1：打包密封资产 (PREPARED)
        const staged = await this.adapter.packArtifacts(stagingDir);
        const candidateDirectory = mkdtempSync(path.join(os.tmpdir(), 'brutx-release-candidate-'));
        try {
            const artifacts = copyReleaseArtifacts(staged, candidateDirectory);
            return await this.#publishCandidate(artifacts, summary, {
                ...options,
                uiSemver,
                cliSemver,
                staged,
                evidenceDirectory: path.join(stagingDir, 'consumers'),
            });
        } finally {
            rmSync(candidateDirectory, { recursive: true, force: true });
        }
    }

    async #publishCandidate(artifacts, summary, options) {
        const { uiVersion, cliVersion, tag: releaseTag, channel, isStable } = summary;
        const { uiSemver, cliSemver, evidenceDirectory, staged } = options;
        const isPrerelease = !isStable;

        const packagesToPublish = [
            { name: 'brutx-ui-vue', version: uiVersion, semver: uiSemver, tarball: artifacts.uiTarball },
            { name: 'brutx-vue', version: cliVersion, semver: cliSemver, tarball: artifacts.cliTarball },
        ];
        const unpublishedPackages = [];
        for (const pkg of packagesToPublish) {
            const info = await this.adapter.getNpmPackageInfo(pkg.name, pkg.version);
            if (info.published) {
                verifyNpmPackage(pkg, info);
                summary.verifiedPackages.push(pkg.name);
            } else {
                unpublishedPackages.push(pkg);
            }
        }

        const allAssetPaths = [
            artifacts.uiTarball,
            artifacts.cliTarball,
            artifacts.sha256SumsPath,
            artifacts.releaseManifestPath,
            ...artifacts.registryFiles,
        ];
        const ghRelease = await this.adapter.getGithubRelease(releaseTag);
        summary.recovered = ghRelease.exists;
        if (ghRelease.exists && ghRelease.isPrerelease !== isPrerelease) {
            throw new Error(`Unexpected GitHub Release state for ${releaseTag} before preparing assets`);
        }

        const names = new Set(allAssetPaths.map(file => path.basename(file)));
        const isPublished = ghRelease.exists && !ghRelease.isDraft;
        if (isPublished) {
            if (ghRelease.assets.length !== names.size || ghRelease.assets.some(asset => !names.has(asset.name))) {
                throw new Error(`Release blocked: Published GitHub Release ${releaseTag} has a different candidate. Prepare a new version.`);
            }
            await this.verifyPublishedAssets(releaseTag, artifacts, allAssetPaths);
        }
        await this.adapter.verifyConsumerArtifacts(artifacts, { evidenceDirectory });
        if (isPublished) {
            const manifestIndex = artifacts.registryFiles.findIndex(file => path.basename(file) === REGISTRY_MANIFEST);
            if (manifestIndex >= 0) {
                copyFileSync(artifacts.registryFiles[manifestIndex], staged.registryFiles[manifestIndex]);
            }
            copyFileSync(artifacts.releaseManifestPath, staged.releaseManifestPath);
            copyFileSync(artifacts.sha256SumsPath, staged.sha256SumsPath);
        }
        summary.stagesCompleted.push(ReleaseStage.PREPARED);

        // 阶段 2：按已通过验收的候选准备整份 GitHub 草稿 (DRAFT_ASSETS_READY)
        if (!isPublished) {
            if (!ghRelease.exists) {
                await this.adapter.createDraftRelease(releaseTag, options.releaseNotes || `Release ${releaseTag}`, {
                    makeLatest: 'false',
                    prerelease: isPrerelease,
                });
            }

            for (const { name } of ghRelease.assets) {
                if (!names.has(name)) await this.adapter.deleteReleaseAsset(releaseTag, name);
            }
            // 草稿只有在整组资产上传成功后才可进入 npm 发布。
            await this.adapter.uploadReleaseAssets(releaseTag, allAssetPaths);
        }
        summary.stagesCompleted.push(ReleaseStage.DRAFT_ASSETS_READY);

        // 阶段 3：npm 版本发布与确认 (NPM_PACKAGES_READY)
        for (const pkg of unpublishedPackages) {
            try {
                await this.adapter.publishNpmPackage(pkg.tarball, {
                    tag: NPM_UPLOAD_TAG,
                    provenance: options.provenance ?? false,
                });
                summary.publishedPackages.push(pkg.name);
            } catch (publishError) {
                let info;
                try {
                    info = await this.adapter.getNpmPackageInfo(pkg.name, pkg.version);
                } catch {
                    throw publishError;
                }
                if (!info.published || (!info.shasum && !info.integrity)) throw publishError;
                verifyNpmPackage(pkg, info, publishError);
                summary.verifiedPackages.push(pkg.name);
            }
        }
        const npmChannelsToAdvance = [];
        for (const pkg of packagesToPublish) {
            const source = `npm dist-tag "${channel}" for "${pkg.name}"`;
            const current = await this.getNpmChannelVersion(pkg, channel);
            if (!channelHasReached(current, pkg.semver, source)) {
                npmChannelsToAdvance.push({ pkg, source });
            }
        }
        summary.stagesCompleted.push(ReleaseStage.NPM_PACKAGES_READY);

        // 阶段 4：两个 npm 版本均已确认，公开版本化资产 (RELEASE_PUBLISHED)
        const currentGh = await this.adapter.getGithubRelease(releaseTag);
        if (!currentGh.exists || currentGh.isPrerelease !== isPrerelease) {
            throw new Error(`Unexpected GitHub Release state for ${releaseTag} after preparing assets`);
        }
        const githubChannel = 'GitHub latest';
        const githubLatestBeforePublish = isStable ? await this.adapter.getGithubLatestTag() : undefined;
        const githubNeedsPromotion = isStable && !channelHasReached(githubLatestBeforePublish, uiSemver, githubChannel);
        if (currentGh.isDraft) {
            await this.adapter.publishGithubRelease(releaseTag, {
                makeLatest: 'false',
                prerelease: isPrerelease,
                releaseNotes: options.releaseNotes,
            });
        }
        summary.stagesCompleted.push(ReleaseStage.RELEASE_PUBLISHED);

        // 阶段 5：渠道与最新指针推进 (CHANNELS_ADVANCED)
        for (const { pkg, source } of npmChannelsToAdvance) {
            const current = await this.getNpmChannelVersion(pkg, channel);
            if (channelHasReached(current, pkg.semver, source)) continue;

            await this.adapter.advanceNpmDistTag(pkg.name, pkg.version, channel);
            const updated = await this.getNpmChannelVersion(pkg, channel);
            if (!channelHasReached(updated, pkg.semver, source)) {
                throw new Error(`Failed to verify ${source}. Expected "${pkg.version}", but got "${updated}".`);
            }
        }
        if (githubNeedsPromotion && !channelHasReached(await this.adapter.getGithubLatestTag(), uiSemver, githubChannel)) {
            await this.adapter.setReleaseLatest(releaseTag, 'true');
            const updated = await this.adapter.getGithubLatestTag();
            if (!channelHasReached(updated, uiSemver, githubChannel)) {
                throw new Error(`Failed to verify ${githubChannel}. Expected "${releaseTag}", but got "${updated}".`);
            }
        }
        summary.stagesCompleted.push(ReleaseStage.CHANNELS_ADVANCED);

        summary.stagesCompleted.push(ReleaseStage.COMPLETED);
        return summary;
    }

    async verifyPublishedAssets(tag, artifacts, assetPaths) {
        const directory = mkdtempSync(path.join(os.tmpdir(), 'brutx-published-assets-'));
        try {
            await this.adapter.downloadReleaseAssets(tag, directory);
            await this.adapter.restorePublishedRegistry(artifacts, directory);
            const manifestPath = artifacts.releaseManifestPath;
            const publishedManifest = path.join(directory, path.basename(manifestPath));
            if (!isDeepStrictEqual(readCandidateIdentity(publishedManifest), readCandidateIdentity(manifestPath))) {
                throw new Error(`Release blocked: Published GitHub Release ${tag} has a different candidate. Prepare a new version.`);
            }
            for (const file of assetPaths) {
                if (file === manifestPath) continue;
                const name = path.basename(file);
                if (!readFileSync(path.join(directory, name)).equals(readFileSync(file))) {
                    throw new Error(`Release blocked: Published GitHub Release ${tag} has different contents for "${name}". Prepare a new version.`);
                }
            }
            copyFileSync(publishedManifest, manifestPath);
        } finally {
            for (const name of readdirSync(directory)) rmSync(path.join(directory, name));
            rmdirSync(directory);
        }
    }

    async getNpmChannelVersion(pkg, channel) {
        const info = await this.adapter.getNpmPackageInfo(pkg.name, pkg.version);
        if (!info.published) {
            throw new Error(`Version ${pkg.name}@${pkg.version} is not visible on npm`);
        }
        return Object.hasOwn(info.distTags, channel) ? info.distTags[channel] : undefined;
    }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const args = process.argv.slice(2);
    let tag;
    let stagingDir;
    let provenance = false;
    const dryRun = args.includes('--dry-run');
    let releaseNotes;

    for (let i = 0; i < args.length; i++) {
        if (args[i] === '--tag' && args[i + 1]) {
            tag = args[++i];
        } else if (args[i] === '--staging-dir' && args[i + 1]) {
            stagingDir = args[++i];
        } else if (args[i] === '--release-notes-file' && args[i + 1]) {
            const rnf = args[++i];
            if (!dryRun && existsSync(rnf)) {
                releaseNotes = readFileSync(rnf, 'utf-8');
            }
        } else if (args[i] === '--provenance') {
            provenance = true;
        }
    }

    const coordinator = new ReleaseCoordinator();
    coordinator.execute({ tag, stagingDir, provenance, dryRun, releaseNotes })
        .then((summary) => {
            console.log(summary.dryRun ? '[release-coordinator] Release preview:' : '[release-coordinator] Release completed successfully:');
            console.log(JSON.stringify(summary, null, 2));
        })
        .catch((err) => {
            console.error('[release-coordinator] Release failed:', err);
            process.exit(1);
        });
}
