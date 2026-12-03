import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, linkSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readPassedReleaseCheck } from './check-record.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const argv = process.argv.slice(2);
const dryRun = argv.includes('--dry-run') || argv.includes('-n');
const force = argv.includes('--force') || argv.includes('-f');

const isWin = process.platform === 'win32';
const UI_PKG_PATH = path.join(repoRoot, 'packages', 'ui', 'package.json');
const CHANGELOG_PLAN_FILE = 'brutx-release-changelog.json';
const PRE_STATE_PATH = '.changeset/pre.json';
const PRERELEASE_TAG_PATTERN = /^(?!0\d+$)[0-9A-Za-z-]+$/;

// ---------- helpers ----------

function git(args, env = process.env) {
    const gitArgs = dryRun ? ['--no-optional-locks', '-c', 'core.fsmonitor=false', ...args] : args;
    const result = spawnSync('git', gitArgs, { cwd: repoRoot, encoding: 'utf-8', env });
    if (result.error) {
        fail(`执行 git 失败: git ${args.join(' ')}（${result.error.message}）`);
    }
    return result;
}

function gitOk(args) {
    return git(args).status === 0;
}

/** 执行 pnpm 子命令，输出透传，非零退出码直接中止脚本 */
function pnpm(args, env = process.env) {
    const result = spawnSync('pnpm', args, {
        cwd: repoRoot,
        stdio: 'inherit',
        env,
        // Windows 下 pnpm 是 pnpm.cmd，需经 shell 解析
        shell: isWin,
    });
    if (result.error) {
        fail(`执行失败: pnpm ${args.join(' ')}（${result.error.message}）`);
    }
    if (result.status !== 0) {
        process.exit(result.status ?? 1);
    }
}

function uiPackage() {
    return JSON.parse(readFileSync(UI_PKG_PATH, 'utf-8'));
}

function tagExists(tagName) {
    return gitOk(['rev-parse', '-q', '--verify', `refs/tags/${tagName}`]);
}

/** 是否有已跟踪文件的未提交改动（未跟踪文件仅警告，不硬拦截） */
function trackedDirty() {
    return git(['status', '--porcelain', '--untracked-files=no']).stdout.trim() !== '';
}

function untrackedFiles() {
    return git(['status', '--porcelain'])
        .stdout.split('\n')
        .filter((line) => line.startsWith('??'));
}

// 版本计划与 changeset version 共用工作区解析和 Changesets 库的版本。
function loadChangesetsModule(name) {
    const requireFromChangesets = createRequire(import.meta.resolve('@changesets/cli/package.json'));
    return import(pathToFileURL(requireFromChangesets.resolve(name)));
}

function readPreState(head) {
    const preStateFile = path.join(repoRoot, PRE_STATE_PATH);
    if (!existsSync(preStateFile)) return undefined;

    const content = readFileSync(preStateFile, 'utf-8');
    const state = JSON.parse(content);
    if (!state || !['pre', 'exit'].includes(state.mode) || typeof state.tag !== 'string' || !state.tag ||
        Object.keys(state).some(key => key !== 'mode' && key !== 'tag')) {
        throw new Error('`.changeset/pre.json` 须使用 Changesets 的 mode/tag 格式。若来自旧版 Changesets，请单独运行 `pnpm changeset status` 完成迁移，确认并提交预发布状态后重试。');
    }
    if (gitFile(head, PRE_STATE_PATH) !== content) {
        fail(`请先提交预发布状态：${PRE_STATE_PATH}。`);
    }
    if (state.mode === 'pre' && !PRERELEASE_TAG_PATTERN.test(state.tag)) {
        throw new Error(`预发布渠道 ${JSON.stringify(state.tag)} 须使用单段 SemVer 预发布标识，如 preview-next。请调整 ${PRE_STATE_PATH} 的 tag 并提交后重试。`);
    }
    return state;
}

async function readReleasePlan(head) {
    const preState = readPreState(head);
    const [{ getPackages }, { readConfig }, { readChangesets }, { assembleReleasePlan }, { shouldSkipPackage }] = await Promise.all([
        loadChangesetsModule('@manypkg/get-packages'),
        loadChangesetsModule('@changesets/config'),
        loadChangesetsModule('@changesets/read'),
        loadChangesetsModule('@changesets/assemble-release-plan'),
        loadChangesetsModule('@changesets/should-skip-package'),
    ]);
    const packages = await getPackages(repoRoot);
    const { config, errors } = await readConfig(packages.rootDir, packages);
    if (errors) throw new Error(errors.join('\n'));
    const plan = assembleReleasePlan(await readChangesets(packages.rootDir), packages, config, preState);
    const packagesByName = new Map(packages.packages.map(pkg => [pkg.packageJson.name, pkg]));
    const manifests = plan.releases.map(({ name, newVersion }) => ({
        file: path.relative(repoRoot, path.join(packagesByName.get(name).dir, 'package.json')).split(path.sep).join('/'),
        version: newVersion,
    }));
    const declarations = plan.changesets
        .filter(({ releases }) => releases.every(({ name }) => !shouldSkipPackage(packagesByName.get(name), {
            ignore: config.ignore, allowPrivatePackages: config.privatePackages.version,
        })))
        .map(({ id }) => ({
            file: `.changeset/${id}.md`,
            destination: preState?.mode === 'pre' ? `.changeset/pre/${id}.md` : undefined,
        }));
    return { ...plan, manifests, declarations };
}

function gitFile(ref, file) {
    const result = git(['show', `${ref}:${file}`]);
    return result.status === 0 ? result.stdout : undefined;
}

function resolveHead() {
    const result = git(['rev-parse', '--verify', 'HEAD']);
    if (result.status !== 0) fail('无法读取当前 Git 提交。');
    return result.stdout.trim();
}

function isDirectChild(head, parent) {
    return git(['rev-list', '--parents', '-n', '1', head]).stdout.trim() === `${head} ${parent}`;
}

function checkVersionOutputs(base, { manifests, declarations, preState }, read) {
    for (const { file, version } of manifests) {
        const content = read(file);
        if (!content || JSON.parse(content).version !== version) {
            throw new Error(`Changesets 版本输出未包含计划版本：${file} @ ${version}。`);
        }
    }
    for (const { file, destination } of declarations) {
        if (read(file) !== undefined || (destination && read(destination) !== gitFile(base, file))) {
            throw new Error(`Changesets 版本输出未按计划消费声明：${file}。`);
        }
    }
    if (preState?.mode === 'exit' && read(PRE_STATE_PATH) !== undefined) {
        throw new Error('Changesets 版本输出仍保留预发布状态。');
    }
}

function releaseStatePath() {
    const statePath = git(['rev-parse', '--git-path', CHANGELOG_PLAN_FILE]);
    if (statePath.status !== 0) fail('无法定位 Git 工作区的发布准备记录。');
    return path.resolve(repoRoot, statePath.stdout.trim());
}

function saveReleasePlan(stateFile, pending) {
    const stagingFile = `${stateFile}.${randomUUID()}`;
    writeFileSync(stagingFile, JSON.stringify(pending), { encoding: 'utf-8', flag: 'wx' });
    try {
        linkSync(stagingFile, stateFile);
    } finally {
        unlinkSync(stagingFile);
    }
}

function changedCommitFiles(head) {
    const diff = git(['diff-tree', '--no-commit-id', '--name-only', '--no-renames', '-r', '-z', head]);
    if (diff.status !== 0) fail(`无法核对提交的文件范围：${head}。`);
    return diff.stdout.split('\0').filter(Boolean);
}

function checkVersionCommit(head, pending) {
    const { base, versionFiles, versionMessage } = pending;
    if (!isDirectChild(head, base) ||
        git(['show', '-s', '--format=%B', head]).stdout.trimEnd() !== versionMessage ||
        changedCommitFiles(head).some(file => !versionFiles.includes(file))) {
        fail('Changesets 版本提交未完成。请检查提交钩子与暂存的版本、包日志和变更声明。');
    }
    checkVersionOutputs(base, pending, file => gitFile(head, file));
}

function fail(message) {
    console.error(`\n❌ ${message}`);
    process.exit(1);
}

function step(message) {
    console.log(`\n[release] ${message}`);
}

function logNext(label, commands) {
    step(`下一步（${label}）: ${commands}`);
}

// ---------- prepare 模式 ----------

function hasCommittedChangelog(head, versionCommit, commitMsg, outputs) {
    if (!isDirectChild(head, versionCommit) || git(['show', '-s', '--format=%s', head]).stdout.trimEnd() !== commitMsg) {
        return false;
    }
    const files = new Set(changedCommitFiles(head));
    return files.size === outputs.length &&
        outputs.every(({ file, content }) => files.has(file) && gitFile(head, file) === content);
}

async function finishChangelog(pending, stateFile, head, versionCommit) {
    const { version, outputs, archivedVersions } = pending;
    if (!outputs.length) {
        if (head !== versionCommit) fail(`当前 HEAD 已离开发行版本提交。请核对发布准备记录：${stateFile}`);
        if (!dryRun) unlinkSync(stateFile);
        step('根 CHANGELOG 无变化，跳过提交');
        return head;
    }
    const { CHANGELOG_COMMIT_DESCRIPTION, readOutput, writeChangelogOutputs } = await import('./generate-changelog.mjs');
    const suffix = archivedVersions.length ? `并归档 ${archivedVersions.join(', ')}` : '';
    const commitMsg = `docs: ${CHANGELOG_COMMIT_DESCRIPTION}${version}${suffix}`;

    if (head !== versionCommit) {
        if (!hasCommittedChangelog(head, versionCommit, commitMsg, outputs)) {
            fail(`当前 HEAD 已离开发行版本提交。请核对发布准备记录与更新日志：${stateFile}`);
        }
        if (!dryRun) unlinkSync(stateFile);
        step(`根 CHANGELOG 已提交：${commitMsg}`);
        return head;
    }
    if (tagExists(`v${version}`)) {
        fail(`发行 tag v${version} 已存在。请核对发布准备记录：${stateFile}`);
    }

    const addPaths = outputs.map(({ file }) => file);
    if (git(['ls-files', '--unmerged', '--', ...addPaths]).stdout) {
        fail('更新日志存在合并冲突。请先处理冲突，再重试。');
    }
    const remaining = [];
    for (const output of outputs) {
        const { file, before, content } = output;
        const indexed = gitFile('', file);
        const working = readOutput(file);
        if ((indexed !== before && indexed !== content) || (working !== before && working !== content)) {
            fail(`更新日志包含本地改动：${file}。请先保留并移开手写改动，再重试。`);
        }
        if (working !== content) remaining.push(output);
    }

    if (dryRun) {
        step(`[dry-run] 将继续提交 v${version} 的根 CHANGELOG`);
        return;
    }

    step('更新根 CHANGELOG 并自动归档');
    writeChangelogOutputs(remaining);
    if (resolveHead() !== versionCommit ||
        outputs.some(({ file, content }) => readOutput(file) !== content)) {
        fail('提交更新日志前，当前提交或输出文件发生改变。');
    }
    const add = git(['add', '--', ...addPaths]);
    if (add.status !== 0) fail(`git add 根 CHANGELOG 失败：${add.stderr}`);

    const commit = git(['commit', '--only', '-m', commitMsg, '--', ...addPaths]);
    if (commit.status !== 0) fail(`提交根 CHANGELOG 失败，请修复原因并重跑 release:prepare：${commit.stderr}`);
    const changelogHead = resolveHead();
    if (!hasCommittedChangelog(changelogHead, versionCommit, commitMsg, outputs)) {
        fail(`根 CHANGELOG 提交与发布准备记录不一致：${stateFile}`);
    }
    unlinkSync(stateFile);
    step(`已提交：${commitMsg}`);
    return changelogHead;
}

async function finishVersion(pending, stateFile) {
    const { base, version, versionFiles, versionMessage } = pending;
    const { readOutput } = await import('./generate-changelog.mjs');
    const staged = git(['diff', '--cached', '--name-only', '--no-renames', '-z']);
    const tracked = git(['diff', '--name-only', '--no-renames', '-z', base, '--', ...versionFiles]);
    const untracked = git(['ls-files', '--others', '-z', '--', ...versionFiles]);
    const conflicts = git(['ls-files', '--unmerged', '--', ...versionFiles]);
    if (staged.status !== 0 || tracked.status !== 0 || untracked.status !== 0 ||
        conflicts.status !== 0 || conflicts.stdout) {
        fail('无法核对版本输出。请检查暂存区和合并冲突。');
    }
    const workingChanges = new Set((tracked.stdout + untracked.stdout).split('\0'));
    const stagedChanges = new Set(staged.stdout.split('\0').filter(Boolean));
    const changed = [];
    for (const file of versionFiles) {
        if (!workingChanges.has(file) && !stagedChanges.has(file)) continue;
        const before = gitFile(base, file);
        const indexed = gitFile('', file);
        const working = readOutput(file);
        if (indexed !== before && indexed !== working) {
            fail(`版本输出包含本地暂存改动：${file}。请先保留并移开改动，再重试。`);
        }
        if (working !== before) changed.push(file);
    }
    if (changed.length) {
        checkVersionOutputs(base, pending, readOutput);
        if (dryRun) {
            step(`[dry-run] 将继续提交 v${version} 的版本改动和根 CHANGELOG`);
            return;
        }
        const newFiles = untracked.stdout.split('\0').filter(Boolean);
        if (newFiles.length) {
            const add = git(['add', '--', ...newFiles]);
            if (add.status !== 0) fail(`暂存新建的版本输出失败：${add.stderr}`);
        }
        const commit = git(['commit', '--only', '-m', versionMessage, '--', ...changed]);
        if (commit.status !== 0) fail(`提交版本失败，请修复原因并重跑 release:prepare：${commit.stderr}`);
        return resolveHead();
    }

    if (dryRun) {
        step(`[dry-run] 将继续执行 v${version} 的版本提升和根 CHANGELOG`);
        return;
    }

    const current = await readReleasePlan(base);
    if (JSON.stringify(current.manifests) !== JSON.stringify(pending.manifests) ||
        JSON.stringify(current.declarations) !== JSON.stringify(pending.declarations) ||
        JSON.stringify(current.preState) !== JSON.stringify(pending.preState)) {
        fail(`当前 Changesets 输入与发布准备记录不一致。请核对变更声明和预发布状态：${stateFile}`);
    }

    step('执行 pnpm version-packages（bump 版本 + 生成包 CHANGELOG + 版本提交）');
    if (!stagedChanges.size) {
        pnpm(['version-packages']);
    } else {
        // Changesets 会提交整个暂存区。重试时用独立索引保留用户暂存。
        const indexFile = `${stateFile}.index`;
        const env = { ...process.env, GIT_INDEX_FILE: indexFile };
        const index = git(['read-tree', base], env);
        if (index.status !== 0) fail(`初始化版本暂存区失败：${index.stderr}`);
        pnpm(['version-packages'], env);
    }
    return resolveHead();
}

async function resumePrepare(pending, stateFile, head) {
    const { base, version } = pending;
    const nextTag = `v${version}`;
    let versionCommit;
    if (head === base) {
        if (tagExists(nextTag)) fail(`发行 tag ${nextTag} 已存在。请核对发布准备记录：${stateFile}`);
        head = await finishVersion(pending, stateFile);
        if (!head) {
            nextReleaseSteps(nextTag);
            return;
        }
        versionCommit = head;
    } else {
        versionCommit = isDirectChild(head, base) ? head : git(['rev-parse', `${head}^`]).stdout.trim();
        if (!isDirectChild(versionCommit, base)) {
            fail(`当前 HEAD 已离开发行版本提交。请核对发布准备记录：${stateFile}`);
        }
    }

    checkVersionCommit(versionCommit, pending);
    const indexFile = `${stateFile}.index`;
    if (existsSync(indexFile)) {
        const files = changedCommitFiles(versionCommit);
        const toSync = [];
        for (const file of files) {
            const indexed = gitFile('', file);
            if (indexed === gitFile(versionCommit, file)) continue;
            if (indexed !== gitFile(base, file)) fail(`版本输出包含本地暂存改动：${file}。`);
            toSync.push(file);
        }
        if (!dryRun) {
            if (toSync.length) {
                const reset = git(['reset', '--quiet', versionCommit, '--', ...toSync]);
                if (reset.status !== 0) fail(`同步已提交版本至暂存区失败：${reset.stderr}`);
            }
            unlinkSync(indexFile);
        }
    }

    step(`ui 版本已提升至 ${version}`);
    const releaseHead = await finishChangelog(pending, stateFile, head, versionCommit);
    nextReleaseSteps(nextTag, releaseHead);
}

async function prepare() {
    step('守卫检查');

    const head = resolveHead();
    const stateFile = releaseStatePath();
    if (existsSync(stateFile)) {
        await resumePrepare(JSON.parse(readFileSync(stateFile, 'utf-8')), stateFile, head);
        return;
    }

    if (trackedDirty()) {
        fail(`工作区有已跟踪文件的未提交改动，发布前必须全部提交（含本次发布的相关改动）。\n${git(['status', '--short']).stdout}`);
    }
    const untracked = untrackedFiles();
    if (untracked.length > 0) {
        console.warn(`⚠️  检测到 ${untracked.length} 个未跟踪文件（不影响发布，但请确认不是漏提交的组件源码/文档）：`);
        console.warn(untracked.join('\n'));
    }

    const plan = await readReleasePlan(head);
    const { changesets, releases, declarations } = plan;
    if (changesets.length === 0 && releases.length === 0) {
        fail('没有待发布 changeset。请先运行 `pnpm changeset` 声明本次变更，再执行发布准备。');
    }
    step(`检测到 ${changesets.length} 个待发布 changeset`);

    const { name, version: currentVersion } = uiPackage();
    const uiRelease = releases.find(release => release.name === name);
    if (!uiRelease || uiRelease.newVersion === currentVersion) {
        fail(`本批 Changesets 未提升 UI 版本（${name}@${currentVersion}）。请补充 UI 版本提升声明，再执行发布准备。`);
    }
    const nextTag = `v${uiRelease.newVersion}`;
    if (tagExists(nextTag)) {
        fail(`本批计划使用的发行 tag ${nextTag} 已存在。请调整 Changesets，使 UI 版本对应新的发行 tag。`);
    }
    for (const { file } of declarations) {
        if (gitFile(head, file) === undefined) fail(`请先提交待发布的变更声明：${file}。`);
    }
    step(`计划发行 tag ${nextTag}`);

    const { planChangelog, readOutput } = await import('./generate-changelog.mjs');
    const version = uiRelease.newVersion;
    const { outputs, archivedVersions } = planChangelog(version);
    const { manifests, preState } = plan;
    const versionFiles = [...new Set([
        'package.json',
        ...manifests.flatMap(({ file }) => [file, path.posix.join(path.posix.dirname(file), 'CHANGELOG.md')]),
        ...declarations.flatMap(({ file, destination }) => destination ? [file, destination] : [file]),
        ...(preState?.mode === 'exit' ? [PRE_STATE_PATH] : []),
    ])];

    for (const file of [...versionFiles, ...outputs.map(({ file }) => file)]) {
        if (readOutput(file) !== undefined && !gitOk(['ls-files', '--error-unmatch', '--', file])) {
            fail(`发布输出路径包含未跟踪文件：${file}。请先移开或提交该文件，再重试。`);
        }
    }

    if (dryRun) {
        step('[dry-run] 将执行 pnpm version-packages（bump 版本 + 生成包 CHANGELOG + 版本提交）');
        step('[dry-run] 将更新并提交根 CHANGELOG 及归档文件');
        nextReleaseSteps(nextTag);
        return;
    }

    const { default: commitMessages } = await import('./changeset-commit.mjs');
    const pending = {
        base: head, version, manifests, declarations, preState, versionFiles,
        versionMessage: commitMessages.getVersionMessage(plan), outputs, archivedVersions,
    };
    saveReleasePlan(stateFile, pending);
    await resumePrepare(pending, stateFile, head);
}

function nextReleaseSteps(tagName, head) {
    logNext('发布前门禁检查', 'pnpm release:check');
    logNext('打 tag（自动读版本）', 'pnpm release:tag');
    pushSteps(tagName, head);
}

function pushSteps(tagName, head, force = false) {
    const ref = `refs/tags/${tagName}`;
    const sha = head ?? `"$(git rev-parse '${ref}^{commit}')"`;
    logNext('推送主分支', 'git push --no-follow-tags origin main');
    logNext('等待该提交在 main 上的 push CI 成功',
        `gh run list --workflow ci.yml --branch main --event push --commit ${sha}`);
    logNext('查看该 CI 运行结果', 'gh run watch <run-id> --exit-status');
    logNext('CI 通过后推送发行 tag', `git push --no-follow-tags origin ${force ? '+' : ''}${ref}:${ref}`);
}

// ---------- --tag 模式 ----------

function tag(force, dryRun) {
    const stateFile = releaseStatePath();
    if (existsSync(stateFile)) fail('发布准备尚未完成。请先重跑 pnpm release:prepare。');

    const { version } = uiPackage();
    const tagName = `v${version}`;

    step('守卫检查');
    if (trackedDirty()) {
        fail('工作区有未提交改动，请先提交（含发布后补修）再打 tag。');
    }

    const headCommit = resolveHead();
    const exists = tagExists(tagName);
    if (exists) {
        const tagCommit = git(['rev-list', '-n', '1', `refs/tags/${tagName}`]).stdout.trim();
        if (tagCommit === headCommit) {
            step(`tag ${tagName} 已存在且指向当前提交 (${headCommit.slice(0, 7)})，视为已完成。`);
            pushSteps(tagName, headCommit, force);
            return;
        }
        if (!force) fail(`tag ${tagName} 已存在且指向不同提交 (${tagCommit.slice(0, 7)} vs ${headCommit.slice(0, 7)})。若需重打（如发布后补修、门禁修复后再提交），用 --force 覆盖。`);
    }

    const checkData = readPassedReleaseCheck(repoRoot, headCommit);
    if (checkData) {
        step(`验证本地发布门禁: 已在提交 ${headCommit.slice(0, 7)} 通过 release:check (${checkData.timestamp})`);
    }

    if (dryRun) {
        step(`[dry-run] 将打 annotated tag: git tag -a ${tagName} -m "Release ${tagName}"${force && exists ? ' --force' : ''}`);
        pushSteps(tagName, headCommit, force);
        return;
    }

    const args = ['tag', '-a', tagName, '-m', `Release ${tagName}`];
    if (force) args.push('--force');
    const r = git(args);
    if (r.status !== 0) fail(`打 tag 失败：${r.stderr}`);

    const head = git(['rev-parse', '--short', 'HEAD']).stdout.trim();
    step(`已打 annotated tag ${tagName} -> ${head}`);
    pushSteps(tagName, headCommit, force);
}

// ---------- entry ----------

try {
    if (argv.includes('--tag')) {
        tag(force, dryRun);
    } else {
        await prepare();
    }
} catch (error) {
    fail(error.message);
}
