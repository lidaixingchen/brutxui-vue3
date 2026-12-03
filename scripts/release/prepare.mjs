import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readPassedReleaseCheck } from './check-record.mjs';

// 发布准备一体化脚本：
//   prepare 模式：守卫（工作区/待发布 changeset）→ pnpm version-packages（bump + 包 CHANGELOG + 版本提交）
//                 → 更新根 CHANGELOG + 自动归档 → 自动提交更新日志
//   --tag 模式：  读取 ui 版本自动打 annotated tag `v<version>`；--force 覆盖已存在 tag（发布后补修重打场景）
//
// 打 tag 独立成命令而非并入 prepare：tag 必须在 `pnpm release`（门禁）通过之后打，
// 否则门禁失败修复后再提交会让 tag 指向过期 commit。用户手动流程：
//   pnpm release:prepare → pnpm release → pnpm release:tag → git pushp origin main --tags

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

function git(args) {
    const gitArgs = dryRun ? ['--no-optional-locks', '-c', 'core.fsmonitor=false', ...args] : args;
    const result = spawnSync('git', gitArgs, { cwd: repoRoot, encoding: 'utf-8' });
    if (result.error) {
        fail(`执行 git 失败: git ${args.join(' ')}（${result.error.message}）`);
    }
    return result;
}

function gitOk(args) {
    return git(args).status === 0;
}

/** 执行 pnpm 子命令，输出透传，非零退出码直接中止脚本 */
function pnpm(args) {
    const result = spawnSync('pnpm', args, {
        cwd: repoRoot,
        stdio: 'inherit',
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

function checkVersionCommit(base, head, { manifests, declarations, preState }) {
    if (!isDirectChild(head, base)) {
        fail('Changesets 版本提交未完成。请检查提交钩子与暂存的版本、包日志和变更声明。');
    }
    for (const { file, version } of manifests) {
        const content = gitFile(head, file);
        if (!content || JSON.parse(content).version !== version) {
            fail(`Changesets 版本提交未包含计划版本：${file} @ ${version}。`);
        }
    }
    for (const { file, destination } of declarations) {
        if (gitFile(head, file) !== undefined ||
            (destination && gitFile(head, destination) !== gitFile(base, file))) {
            fail(`Changesets 版本提交未按计划消费声明：${file}。`);
        }
    }
    if (preState?.mode === 'exit' && gitFile(head, PRE_STATE_PATH) !== undefined) {
        fail('Changesets 版本提交仍保留预发布状态。');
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

function hasCommittedChangelog(head, versionCommit, commitMsg, outputs) {
    if (!isDirectChild(head, versionCommit) || git(['show', '-s', '--format=%s', head]).stdout.trimEnd() !== commitMsg) {
        return false;
    }
    const diff = git(['diff-tree', '--no-commit-id', '--name-only', '--no-renames', '-r', '-z', head]);
    const files = new Set(diff.stdout.split('\0').filter(Boolean));
    return diff.status === 0 && files.size === outputs.length &&
        outputs.every(({ file, content }) => files.has(file) && gitFile(head, file) === content);
}

async function finishChangelog(pending, stateFile, head, dryRun) {
    const { version, versionCommit, outputs, archivedVersions } = pending;
    const { CHANGELOG_COMMIT_DESCRIPTION, readOutput, writeChangelogOutputs } = await import('./generate-changelog.mjs');
    const suffix = archivedVersions.length ? `并归档 ${archivedVersions.join(', ')}` : '';
    const commitMsg = `docs: ${CHANGELOG_COMMIT_DESCRIPTION}${version}${suffix}`;

    if (head !== versionCommit) {
        if (!hasCommittedChangelog(head, versionCommit, commitMsg, outputs)) {
            fail(`当前 HEAD 已离开发行版本提交。请核对发布准备记录与更新日志：${stateFile}`);
        }
        if (!dryRun) unlinkSync(stateFile);
        step(`根 CHANGELOG 已提交：${commitMsg}`);
        return;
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
    unlinkSync(stateFile);
    step(`已提交：${commitMsg}`);
}

async function prepare(dryRun) {
    step('守卫检查');

    const head = resolveHead();
    const statePath = git(['rev-parse', '--git-path', CHANGELOG_PLAN_FILE]);
    if (statePath.status !== 0) fail('无法定位 Git 工作区的发布准备记录。');
    const stateFile = path.resolve(repoRoot, statePath.stdout.trim());
    if (existsSync(stateFile)) {
        await finishChangelog(JSON.parse(readFileSync(stateFile, 'utf-8')), stateFile, head, dryRun);
        nextReleaseSteps();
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

    if (dryRun) {
        step('[dry-run] 将执行: pnpm version-packages（bump 版本 + 生成包 CHANGELOG + 版本提交）');
        step('[dry-run] 将更新根 CHANGELOG 并自动归档');
        step('[dry-run] 将自动提交根 CHANGELOG（docs: 更新根 CHANGELOG 至 <新版本>[并归档 ...]）');
        logNext('门禁与发布', 'pnpm release');
        return;
    }

    const { planChangelog } = await import('./generate-changelog.mjs');
    const { outputs, archivedVersions } = planChangelog(uiRelease.newVersion);
    for (const { file, before } of outputs) {
        if (before !== undefined && !gitOk(['ls-files', '--error-unmatch', '--', file])) {
            fail(`更新日志输出路径包含未跟踪文件：${file}。请先移开或提交该文件，再重试。`);
        }
    }

    step('执行 pnpm version-packages（bump 版本 + 生成包 CHANGELOG + 版本提交）');
    pnpm(['version-packages']);

    const version = uiRelease.newVersion;
    const versionCommit = resolveHead();
    checkVersionCommit(head, versionCommit, plan);
    step(`ui 版本已提升至 ${version}`);

    if (outputs.length === 0) {
        step('根 CHANGELOG 无变化，跳过提交');
    } else {
        const pending = { version, versionCommit, outputs, archivedVersions };
        writeFileSync(stateFile, JSON.stringify(pending), { encoding: 'utf-8', flag: 'wx' });
        await finishChangelog(pending, stateFile, versionCommit, dryRun);
    }

    nextReleaseSteps();
}

function nextReleaseSteps() {
    logNext(`发布前门禁检查`, `pnpm release:check`);
    logNext(`打 tag（自动读版本）`, `pnpm release:tag`);
    logNext(`推送并触发 CI 发布`, `git pushp origin main --tags`);
}

// ---------- --tag 模式 ----------

function tag(force, dryRun) {
    const { version } = uiPackage();
    const tagName = `v${version}`;

    step('守卫检查');
    if (trackedDirty()) {
        fail('工作区有未提交改动，请先提交（含发布后补修）再打 tag。');
    }

    const headCommit = git(['rev-parse', 'HEAD']).stdout.trim();
    const exists = tagExists(tagName);
    if (exists && !force) {
        const tagCommit = git(['rev-list', '-n', '1', `refs/tags/${tagName}`]).stdout.trim();
        if (tagCommit === headCommit) {
            step(`tag ${tagName} 已存在且指向当前提交 (${headCommit.slice(0, 7)})，视为已完成。`);
            const pushHint = 'git pushp origin main --tags';
            logNext('推送并触发 CI 发布', pushHint);
            return;
        }
        fail(`tag ${tagName} 已存在且指向不同提交 (${tagCommit.slice(0, 7)} vs ${headCommit.slice(0, 7)})。若需重打（如发布后补修、门禁修复后再提交），用 --force 覆盖。`);
    }

    const checkData = readPassedReleaseCheck(repoRoot, headCommit);
    if (checkData) {
        step(`验证本地发布门禁: 已在提交 ${headCommit.slice(0, 7)} 通过 release:check (${checkData.timestamp})`);
    }

    // 重打 tag 后远程已有同名 tag，普通 push 会因 non-fast-forward 被拒（publish.yml 由 push v* 触发，
    // tag 推不上去则补修不生效，故 --force 重打场景的推送提示必须带 --force）
    const pushHint = force ? 'git pushp origin main --tags --force' : 'git pushp origin main --tags';

    if (dryRun) {
        step(`[dry-run] 将打 annotated tag: git tag -a ${tagName} -m "Release ${tagName}"${force && exists ? ' --force' : ''}`);
        logNext('推送并触发 CI 发布', pushHint);
        return;
    }

    const args = ['tag', '-a', tagName, '-m', `Release ${tagName}`];
    if (force) args.push('--force');
    const r = git(args);
    if (r.status !== 0) fail(`打 tag 失败：${r.stderr}`);

    const head = git(['rev-parse', '--short', 'HEAD']).stdout.trim();
    step(`已打 annotated tag ${tagName} -> ${head}`);
    logNext('推送并触发 CI 发布', pushHint);
}

// ---------- entry ----------

try {
    if (argv.includes('--tag')) {
        tag(force, dryRun);
    } else {
        await prepare(dryRun);
    }
} catch (error) {
    fail(error.message);
}
