import { randomUUID } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, linkSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readPassedReleaseCheck } from './check-record.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const argv = process.argv.slice(2);
const dryRun = argv.includes('--dry-run') || argv.includes('-n');
const force = argv.includes('--force') || argv.includes('-f');

const UI_MANIFEST = 'packages/ui/package.json';
const CHANGELOG_PLAN_FILE = 'brutx-release-changelog.json';
const PRE_STATE_PATH = '.changeset/pre.json';
const PRERELEASE_TAG_PATTERN = /^(?!0\d+$)[0-9A-Za-z-]+$/;

// ---------- helpers ----------

function git(args, { cwd = repoRoot, env = process.env, encoding = 'utf-8' } = {}) {
    const gitArgs = dryRun ? ['--no-optional-locks', '-c', 'core.fsmonitor=false', ...args] : args;
    const result = spawnSync('git', gitArgs, { cwd, encoding, env, maxBuffer: 16 * 1024 * 1024 });
    if (result.error) {
        fail(`执行 git 失败: git ${args.join(' ')}（${result.error.message}）`);
    }
    return result;
}

function gitOk(args) {
    return git(args).status === 0;
}

function gitOutput(args, options) {
    const result = git(args, options);
    if (result.status !== 0) throw new Error(`git ${args.join(' ')} 执行失败：${result.stderr}`);
    return result.stdout;
}

function uiPackage() {
    return JSON.parse(readFileSync(path.join(repoRoot, UI_MANIFEST), 'utf-8'));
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

function gitFile(ref, file, options) {
    return gitOutput(['show', `${ref}:${file}`], { ...options, encoding: null });
}

function gitEntry(ref, file, options) {
    const args = ref ? ['ls-tree', '-z', ref, '--', file] : ['ls-files', '--stage', '-z', '--', file];
    const records = gitOutput(args, options).split('\0').filter(Boolean);
    if (!records.length) return null;
    const [mode, , stage] = records[0].split('\t')[0].split(' ');
    if (records.length !== 1 || (!ref && stage !== '0')) {
        throw new Error(`发布路径存在合并冲突：${file}。`);
    }
    return { mode, content: gitFile(ref, file, options).toString('base64') };
}

function worktreeEntry(file) {
    const target = path.join(repoRoot, file);
    const stat = lstatSync(target, { throwIfNoEntry: false });
    if (!stat) return null;
    if (!stat.isFile()) throw new Error(`发布路径须为普通文件：${file}。`);
    return { mode: stat.mode & 0o111 ? '100755' : '100644', content: readFileSync(target).toString('base64') };
}

function sameEntry(entry, expected) {
    return entry?.mode === expected?.mode && entry?.content === expected?.content;
}

function resolveHead(options) {
    return gitOutput(['rev-parse', '--verify', 'HEAD'], options).trim();
}

function parentOf(head, options) {
    const [, parent, ...others] = gitOutput(['rev-list', '--parents', '-n', '1', head], options).trim().split(' ');
    return others.length ? undefined : parent;
}

function commonGitDir() {
    return gitOutput(['rev-parse', '--path-format=absolute', '--git-common-dir']).trim();
}

function releaseStatePath() {
    return path.join(commonGitDir(), CHANGELOG_PLAN_FILE);
}

function worktreeGitDir() {
    return gitOutput(['rev-parse', '--absolute-git-dir']).trim();
}

function selectedHeadRef() {
    const result = git(['symbolic-ref', '--quiet', 'HEAD']);
    if (result.status === 1) return 'HEAD';
    if (result.status !== 0) fail(`无法读取当前 Git 分支：${result.stderr}`);
    return result.stdout.trim();
}

function planStagingPath(stateFile, id) {
    return `${stateFile}.${id}`;
}

function saveReleasePlan(stateFile, pending) {
    const stagingFile = planStagingPath(stateFile, pending.id);
    writeFileSync(stagingFile, JSON.stringify(pending), { flag: 'wx' });
    try {
        linkSync(stagingFile, stateFile);
    } finally {
        unlinkSync(stagingFile);
    }
}

function finishPlanRegistration(stateFile, id) {
    const stagingFile = planStagingPath(stateFile, id);
    const state = lstatSync(stateFile, { bigint: true });
    const staging = lstatSync(stagingFile, { bigint: true, throwIfNoEntry: false });
    if (staging?.isFile() && state.dev === staging.dev && state.ino === staging.ino) unlinkSync(stagingFile);
}

function changedCommitFiles(head, options) {
    return gitOutput(['diff-tree', '--no-commit-id', '--name-only', '--no-renames', '-r', '-z', head], options)
        .split('\0').filter(Boolean);
}

function commitMessage(head, options) {
    return gitOutput(['show', '-s', '--format=%B', head], options).trimEnd();
}

function readPreState() {
    const file = path.join(repoRoot, PRE_STATE_PATH);
    if (!existsSync(file)) return undefined;
    const state = JSON.parse(readFileSync(file, 'utf-8'));
    if (!state || !['pre', 'exit'].includes(state.mode) || typeof state.tag !== 'string' || !state.tag ||
        Object.keys(state).some(key => key !== 'mode' && key !== 'tag')) {
        throw new Error('`.changeset/pre.json` 须使用 Changesets 的 mode/tag 格式。请运行 `pnpm changeset status`，确认并提交预发布状态后重试。');
    }
    return state;
}

async function readDeclarations() {
    const requireFromChangesets = createRequire(import.meta.resolve('@changesets/cli/package.json'));
    const { readChangesets } = await import(pathToFileURL(requireFromChangesets.resolve('@changesets/read')));
    return (await readChangesets(repoRoot)).map(({ id }) => `.changeset/${id}.md`);
}

function changesetsVersionStep(base) {
    const directory = mkdtempSync(path.join(os.tmpdir(), 'brutx-release-version-'));
    const env = { ...process.env };
    for (const name of gitOutput(['rev-parse', '--local-env-vars']).trim().split('\n')) delete env[name];
    try {
        const cwd = path.join(directory, 'repo');
        gitOutput(['clone', '--quiet', '--shared', '--no-checkout', '--', repoRoot, cwd], { cwd: directory, env });
        const options = { cwd, env };
        gitOutput(['config', 'core.hooksPath', path.join(directory, 'hooks')], options);
        gitOutput(['config', 'commit.gpgsign', 'false'], options);
        gitOutput(['config', 'user.name', 'BrutxUI Release'], options);
        gitOutput(['config', 'user.email', 'release@brutxui.invalid'], options);
        gitOutput(['checkout', '--quiet', '--detach', base], options);

        const cli = fileURLToPath(import.meta.resolve('@changesets/cli/bin.js'));
        const result = spawnSync(process.execPath, [cli, 'version'], { ...options, encoding: 'utf-8' });
        if (result.error || result.status !== 0) {
            throw new Error(`Changesets 无法在隔离目录生成版本改动：${result.error ?? result.stderr}${result.stdout ?? ''}`);
        }
        const commit = resolveHead(options);
        if (parentOf(commit, options) !== base || gitOutput(['status', '--porcelain'], options).trim()) {
            throw new Error('Changesets 未在隔离目录完整生成版本提交。请检查其配置和输出。');
        }
        const version = JSON.parse(gitFile(commit, UI_MANIFEST, options)).version;
        const files = changedCommitFiles(commit, options).map(file => {
            const before = gitEntry(base, file, options);
            const after = gitEntry(commit, file, options);
            for (const entry of [before, after]) {
                if (entry && !['100644', '100755'].includes(entry.mode)) {
                    throw new Error(`Changesets 版本输出须为普通文件：${file}。`);
                }
            }
            return { file, before, after };
        });
        return { version, message: commitMessage(commit, options), files };
    } finally {
        rmSync(directory, { recursive: true, force: true });
    }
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

function matchesCommit(head, parent, { message, files }) {
    if (parentOf(head) !== parent || commitMessage(head) !== message) return false;
    const committed = new Set(changedCommitFiles(head));
    return committed.size === files.length &&
        files.every(({ file, after }) => committed.has(file) && sameEntry(gitEntry(head, file), after));
}

function checkInputs(pending) {
    for (const { file, before } of pending.inputs) {
        if (!sameEntry(gitEntry('', file), before) || !sameEntry(worktreeEntry(file), before)) {
            fail(`Changesets 输入包含本地改动：${file}。请先保留并移开改动，再重试。`);
        }
    }
}

function checkOutput({ file, before, after }, label) {
    const indexed = gitEntry('', file);
    const working = worktreeEntry(file);
    if ((!sameEntry(indexed, before) && !sameEntry(indexed, after)) ||
        (!sameEntry(working, before) && !sameEntry(working, after))) {
        fail(`${label}包含本地改动：${file}。请先保留并移开改动，再重试。`);
    }
    return { indexed, working };
}

function writeOutput({ file, before, after }, id, label) {
    const { working } = checkOutput({ file, before, after }, label);
    const target = path.join(repoRoot, file);
    const staging = path.join(path.dirname(target), `.${path.basename(target)}.brutx-release-${id}`);
    if (existsSync(staging)) unlinkSync(staging);
    if (sameEntry(working, after)) return;
    if (!after) {
        unlinkSync(target);
        return;
    }

    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(staging, Buffer.from(after.content, 'base64'), { flag: 'wx' });
    try {
        chmodSync(staging, Number.parseInt(after.mode, 8) & 0o777);
        if (!sameEntry(worktreeEntry(file), working)) {
            throw new Error(`${label}写入前发生本地改动：${file}。`);
        }
        if (working) renameSync(staging, target);
        else {
            linkSync(staging, target);
            unlinkSync(staging);
        }
    } finally {
        if (existsSync(staging)) unlinkSync(staging);
    }
}

function reconcileIndex(parent, commit, { files, label }) {
    if (!files.length) return;
    if (dryRun) {
        for (const { file, before, after } of files) {
            const indexed = gitEntry('', file);
            if (!sameEntry(indexed, before) && !sameEntry(indexed, after)) {
                fail(`${label}包含本地暂存改动：${file}。`);
            }
        }
        return;
    }

    // 两树合并在同一把索引锁下核对旧项并更新索引，工作树不参与合并。
    const merge = git(['read-tree', '-m', '-i', parent, commit]);
    if (merge.status !== 0) {
        fail(`同步${label}至暂存区失败，请处理 Git 报告的问题后重跑 release:prepare：${merge.stderr}`);
    }
}

function isolatedCommitOptions(directory, parent) {
    writeFileSync(path.join(directory, 'HEAD'), `${parent}\n`);
    const commonDir = commonGitDir();
    writeFileSync(path.join(directory, 'commondir'), `${commonDir}\n`);
    const worktreeConfig = path.join(worktreeGitDir(), 'config.worktree');
    if (existsSync(worktreeConfig)) copyFileSync(worktreeConfig, path.join(directory, 'config.worktree'));
    return {
        env: {
            ...process.env,
            GIT_COMMON_DIR: commonDir,
            GIT_DIR: directory,
            GIT_WORK_TREE: repoRoot,
            GIT_INDEX_FILE: path.join(directory, 'index'),
        },
    };
}

async function advanceReleaseRef(ref, parent, candidate, reason) {
    const updater = spawn('git', ['update-ref', '-m', reason, '--stdin'], {
        cwd: repoRoot,
        env: { ...process.env, LC_ALL: 'C' },
    });
    let errorOutput = '';
    let processError;
    updater.stderr.setEncoding('utf-8').on('data', text => { errorOutput += text; });
    updater.on('error', error => { processError = error; });
    updater.stdin.on('error', error => { processError ??= error; });
    const closed = new Promise(resolve => updater.once('close', resolve));
    const replies = createInterface({ input: updater.stdout });
    let accepted = false;
    updater.stdin.write(`start\noption no-deref\nupdate ${ref} ${candidate} ${parent}\nprepare\n`);
    try {
        for await (const line of replies) {
            if (line !== 'prepare: ok') continue;
            // Git 已持有目标引用锁，此时也核对工作树选择的分支。
            accepted = selectedHeadRef() === ref && resolveHead() === parent;
            updater.stdin.end(accepted ? 'commit\n' : 'abort\n');
        }
    } finally {
        if (!updater.stdin.writableEnded) updater.stdin.end();
        await closed;
    }
    if (updater.exitCode !== 0 || !accepted) {
        throw new Error(errorOutput.trim() || processError?.message || '当前分支或 HEAD 已发生改变。');
    }
}

async function applyStep(pending, parent, output) {
    const { label, message, files } = output;
    if (!files.length) return parent;
    checkInputs(pending);
    for (const file of files) checkOutput(file, label);
    if (dryRun) {
        step(`[dry-run] 将继续提交 v${pending.version} 的${label}`);
        return;
    }

    for (const file of files) writeOutput(file, pending.id, label);

    // 钩子在原工作树执行，提交只推进独立 Git 目录里的 HEAD。
    const directory = mkdtempSync(path.join(os.tmpdir(), 'brutx-release-commit-'));
    let candidate;
    try {
        const options = isolatedCommitOptions(directory, parent);
        gitOutput(['read-tree', parent], options);
        const paths = files.map(({ file }) => file);
        gitOutput(['add', '-A', '--', ...paths], options);
        if (selectedHeadRef() !== pending.headRef || resolveHead() !== parent ||
            files.some(({ file, after }) => !sameEntry(gitEntry('', file, options), after))) {
            throw new Error(`提交${label}前，当前提交或输出文件发生改变。`);
        }
        checkInputs(pending);
        const commit = git(['commit', '-m', message], options);
        if (commit.status !== 0) throw new Error(`提交${label}失败，请修复原因并重跑 release:prepare：${commit.stderr}`);
        candidate = resolveHead(options);
    } finally {
        rmSync(directory, { recursive: true, force: true });
    }

    if (!matchesCommit(candidate, parent, output)) fail(`${label}提交与发布准备记录不一致。`);
    try {
        await advanceReleaseRef(pending.headRef, parent, candidate, `release: ${message.split('\n')[0]}`);
    } catch (error) {
        fail(`更新${label}引用失败，请核对当前 Git 提交与发布准备记录：${error.message}`);
    }
    if (selectedHeadRef() !== pending.headRef || resolveHead() !== candidate) {
        fail(`${label}提交后当前分支或 HEAD 发生改变。请核对发布准备记录后重试。`);
    }
    step(`已提交：${message}`);
    return candidate;
}

async function resumePrepare(pending, stateFile, head) {
    const { base, version, versionStep, changelogStep, owner, headRef } = pending;
    if (owner !== worktreeGitDir()) {
        fail(`请回到发起发布准备的工作区重跑 pnpm release:prepare：${owner}`);
    }
    if (headRef !== selectedHeadRef()) fail(`请切回发起发布准备时使用的 Git 引用：${headRef}。`);
    if (!dryRun) finishPlanRegistration(stateFile, pending.id);
    const nextTag = `v${version}`;
    const knownFiles = new Set([...pending.inputs, ...versionStep.files].map(({ file }) => file));
    for (const file of await readDeclarations()) {
        if (!knownFiles.has(file)) fail(`发布准备期间出现新的变更声明：${file}。请先保留并移开，再重试。`);
    }
    let versionCommit;
    if (head !== base) {
        versionCommit = parentOf(head) === base ? head : parentOf(head);
        if (!versionCommit || !matchesCommit(versionCommit, base, versionStep) ||
            (head !== versionCommit && !matchesCommit(head, versionCommit, changelogStep))) {
            fail(`当前 HEAD 与发布准备记录不一致：${stateFile}`);
        }
    } else {
        if (tagExists(nextTag)) fail(`发行 tag ${nextTag} 已存在。请核对发布准备记录：${stateFile}`);
        versionCommit = await applyStep(pending, base, versionStep);
        if (!versionCommit) {
            nextReleaseSteps(nextTag);
            return;
        }
        head = versionCommit;
    }

    if (head === versionCommit) {
        if (tagExists(nextTag)) fail(`发行 tag ${nextTag} 已存在。请核对发布准备记录：${stateFile}`);
        checkInputs(pending);
        for (const { file, after } of versionStep.files) {
            if (!sameEntry(worktreeEntry(file), after)) {
                fail(`版本改动包含本地改动：${file}。请先保留并移开改动，再重试。`);
            }
        }
        reconcileIndex(base, versionCommit, versionStep);
        head = await applyStep(pending, versionCommit, changelogStep);
    } else {
        step(`根 CHANGELOG 已提交：${changelogStep.message}`);
    }
    if (head && !dryRun) {
        // 两个提交可能在原索引同步前已经成功。
        reconcileIndex(versionCommit, head, changelogStep);
        unlinkSync(stateFile);
    }
    nextReleaseSteps(nextTag, head);
}

async function prepare() {
    step('守卫检查');
    const base = resolveHead();
    const headRef = selectedHeadRef();
    const stateFile = releaseStatePath();
    if (existsSync(stateFile)) {
        await resumePrepare(JSON.parse(readFileSync(stateFile, 'utf-8')), stateFile, base);
        return;
    }

    if (trackedDirty()) {
        fail(`工作区有已跟踪文件的未提交改动，发布前必须全部提交（含本次发布的相关改动）。\n${git(['status', '--short']).stdout}`);
    }
    const untracked = untrackedFiles();
    if (untracked.length) {
        console.warn(`⚠️  检测到 ${untracked.length} 个未跟踪文件（请确认本次发布所需文件均已提交）：`);
        console.warn(untracked.join('\n'));
    }

    const preState = readPreState();
    const declarations = await readDeclarations();
    if (!declarations.length && preState?.mode !== 'exit') {
        fail('没有待发布 changeset。请先运行 `pnpm changeset` 声明本次变更，再执行发布准备。');
    }
    const controls = [PRE_STATE_PATH, '.changeset/config.json', 'pnpm-workspace.yaml', 'scripts/release/changeset-commit.mjs'];
    for (const file of [...controls, ...declarations]) {
        if (!sameEntry(worktreeEntry(file), gitEntry(base, file))) {
            const label = file === PRE_STATE_PATH ? '预发布状态' : 'Changesets 输入';
            fail(`请先提交${label}：${file}。`);
        }
    }
    if (preState?.mode === 'pre' && !PRERELEASE_TAG_PATTERN.test(preState.tag)) {
        throw new Error(`预发布渠道 ${JSON.stringify(preState.tag)} 须使用单段 SemVer 预发布标识，如 preview-next。请调整 ${PRE_STATE_PATH} 的 tag 并提交后重试。`);
    }

    const versionStep = { label: '版本改动', ...changesetsVersionStep(base) };
    const consumed = versionStep.files.filter(({ file, after }) => !after && declarations.includes(file));
    step(`检测到 ${consumed.length} 个待发布 changeset`);
    const { version } = versionStep;
    const current = JSON.parse(gitFile(base, UI_MANIFEST));
    if (version === current.version) {
        fail(`本批 Changesets 未提升 UI 版本（${current.name}@${current.version}）。请补充 UI 版本提升声明，再执行发布准备。`);
    }
    const nextTag = `v${version}`;
    if (tagExists(nextTag)) {
        fail(`本批计划使用的发行 tag ${nextTag} 已存在。请调整 Changesets，使 UI 版本对应新的发行 tag。`);
    }
    step(`计划发行 tag ${nextTag}`);

    const { planChangelog, CHANGELOG_COMMIT_DESCRIPTION } = await import('./generate-changelog.mjs');
    const { outputs, archivedVersions } = planChangelog(version);
    const suffix = archivedVersions.length ? `并归档 ${archivedVersions.join(', ')}` : '';
    const changelogStep = {
        label: '根 CHANGELOG',
        message: `docs: ${CHANGELOG_COMMIT_DESCRIPTION}${version}${suffix}`,
        files: outputs.map(({ file, content }) => {
            const before = gitEntry(base, file);
            return { file, before, after: { mode: before?.mode ?? '100644', content: Buffer.from(content).toString('base64') } };
        }),
    };
    if (selectedHeadRef() !== headRef || resolveHead() !== base) fail('生成发布计划期间，当前分支或提交发生改变。');
    const versionPaths = new Set(versionStep.files.map(({ file }) => file));
    const manifests = gitOutput(['ls-tree', '-r', '--name-only', '-z', base]).split('\0')
        .filter(file => path.posix.basename(file) === 'package.json');
    const inputs = [...new Set([...controls, ...declarations, ...manifests])].filter(file => !versionPaths.has(file))
        .map(file => ({ file, before: gitEntry(base, file) }));
    const pending = { id: randomUUID(), base, owner: worktreeGitDir(), headRef, version, versionStep, changelogStep, inputs };
    checkInputs(pending);
    for (const { label, files } of [versionStep, changelogStep]) {
        for (const { file, before } of files) {
            if (!sameEntry(worktreeEntry(file), before) || !sameEntry(gitEntry('', file), before)) {
                fail(`${label}包含本地改动：${file}。请先保留并移开改动，再重试。`);
            }
        }
    }
    if (dryRun) {
        step('[dry-run] 将提交 Changesets 版本改动与根 CHANGELOG');
        nextReleaseSteps(nextTag);
        return;
    }

    saveReleasePlan(stateFile, pending);
    await resumePrepare(pending, stateFile, base);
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
