import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readPassedReleaseCheck } from './check-record.mjs';

// 发布准备一体化脚本：
//   prepare 模式：守卫（工作区/待发布 changeset）→ pnpm version-packages（bump + 包 CHANGELOG + 版本提交）
//                 → pnpm changelog（根 CHANGELOG + 自动归档）→ 自动提交根 CHANGELOG
//   --tag 模式：  读取 ui 版本自动打 annotated tag `v<version>`；--force 覆盖已存在 tag（发布后补修重打场景）
//
// 打 tag 独立成命令而非并入 prepare：tag 必须在 `pnpm release`（门禁）通过之后打，
// 否则门禁失败修复后再提交会让 tag 指向过期 commit。用户手动流程：
//   pnpm release:prepare → pnpm release → pnpm release:tag → git pushp origin main --tags

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const isWin = process.platform === 'win32';
const UI_PKG_PATH = path.join(repoRoot, 'packages', 'ui', 'package.json');
const ARCHIVE_DIR = path.join(repoRoot, 'apps', 'docs', 'changelog');
// generate-changelog.mjs 的 syncDocsChangelogGuide 会同步此文件，须随根 CHANGELOG 一并提交
const GUIDE_CHANGELOG_PATH = path.join(repoRoot, 'apps', 'docs', 'guide', 'changelog.md');
const ARCHIVE_FILE_RE = /^v\d+\.\d+\.\d+\.md$/;

// ---------- helpers ----------

function git(args, opts = {}) {
    const result = spawnSync('git', args, { cwd: repoRoot, encoding: 'utf-8', ...opts });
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

async function readReleasePlan() {
    const [{ getPackages }, { readConfig }, { readChangesets }, { assembleReleasePlan }] = await Promise.all([
        loadChangesetsModule('@manypkg/get-packages'),
        loadChangesetsModule('@changesets/config'),
        loadChangesetsModule('@changesets/read'),
        loadChangesetsModule('@changesets/assemble-release-plan'),
    ]);
    const packages = await getPackages(repoRoot);
    const { config, errors } = await readConfig(packages.rootDir, packages);
    if (errors) throw new Error(errors.join('\n'));
    const preStateFile = path.join(repoRoot, '.changeset', 'pre.json');
    const preState = existsSync(preStateFile) ? JSON.parse(readFileSync(preStateFile, 'utf-8')) : undefined;
    const changesets = new Map((await readChangesets(repoRoot)).map(changeset => [changeset.id, changeset]));
    const legacyPreFiles = preState?.changesets == null && preState?.initialVersions == null
        ? []
        : ['.changeset/pre.json'];
    // 旧版预发布状态用 changesets 记录已处理的声明。预演只在计划中将它们归入 pre/。
    for (const id of preState?.changesets ?? []) {
        const changeset = changesets.get(id);
        if (changeset) {
            changesets.delete(id);
            const migratedId = `pre/${id}`;
            changesets.set(migratedId, { ...changeset, id: migratedId });
            legacyPreFiles.push(`.changeset/${id}.md`, `.changeset/${migratedId}.md`);
        }
    }
    return { ...assembleReleasePlan([...changesets.values()], packages, config, preState), legacyPreFiles };
}

function archivedVersions() {
    if (!existsSync(ARCHIVE_DIR)) return [];
    return readdirSync(ARCHIVE_DIR)
        .filter((f) => ARCHIVE_FILE_RE.test(f))
        .map((f) => f.slice(1, -3))
        .sort();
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

async function prepare(dryRun) {
    step('守卫检查');

    if (trackedDirty()) {
        fail(`工作区有已跟踪文件的未提交改动，发布前必须全部提交（含本次发布的相关改动）。\n${git(['status', '--short']).stdout}`);
    }
    const untracked = untrackedFiles();
    if (untracked.length > 0) {
        console.warn(`⚠️  检测到 ${untracked.length} 个未跟踪文件（不影响发布，但请确认不是漏提交的组件源码/文档）：`);
        console.warn(untracked.join('\n'));
    }

    const { changesets, releases, legacyPreFiles } = await readReleasePlan();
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
    step(`计划发行 tag ${nextTag}`);

    if (dryRun) {
        step('[dry-run] 将执行: pnpm version-packages（bump 版本 + 生成包 CHANGELOG + 版本提交）');
        step('[dry-run] 将执行: pnpm changelog（更新根 CHANGELOG + 自动归档）');
        step('[dry-run] 将自动提交根 CHANGELOG（docs: 更新根 CHANGELOG 至 <新版本>[并归档 ...]）');
        logNext('门禁与发布', 'pnpm release');
        return;
    }

    const archivedBefore = archivedVersions();

    if (legacyPreFiles.length) {
        // 先迁移旧声明，让 version 一次读取已整理的目录，并随版本提交迁移文件。
        const { readPreState } = await loadChangesetsModule('@changesets/pre');
        await readPreState(repoRoot);
        const add = git(['add', '--', ...legacyPreFiles]);
        if (add.status !== 0) fail(`暂存预发布声明迁移失败：${add.stderr}`);
    }

    step('执行 pnpm version-packages（bump 版本 + 生成包 CHANGELOG + 版本提交）');
    pnpm(['version-packages']);

    const { version } = uiPackage();
    step(`ui 版本已提升至 ${version}`);

    step('执行 pnpm changelog（更新根 CHANGELOG + 自动归档）');
    pnpm(['changelog']);

    // 自动提交根 CHANGELOG 与本次生成的归档文件
    const archivedNew = archivedVersions().filter((v) => !archivedBefore.includes(v));
    const suffix = archivedNew.length ? `并归档 ${archivedNew.join(', ')}` : '';
    const commitMsg = `docs: 更新根 CHANGELOG 至 ${version}${suffix}`;

    const addPaths = [];
    if (existsSync(path.join(repoRoot, 'CHANGELOG.md'))) addPaths.push('CHANGELOG.md');
    if (archivedNew.length > 0) {
        addPaths.push(...archivedNew.map((version) =>
            path.relative(repoRoot, path.join(ARCHIVE_DIR, `v${version}.md`)).split(path.sep).join('/')
        ));
        const archiveIndexPath = path.join(ARCHIVE_DIR, 'index.md');
        if (existsSync(archiveIndexPath)) {
            addPaths.push(path.relative(repoRoot, archiveIndexPath).split(path.sep).join('/'));
        }
    }
    if (existsSync(GUIDE_CHANGELOG_PATH)) addPaths.push('apps/docs/guide/changelog.md');
    const add = git(['add', '--', ...addPaths]);
    if (add.status !== 0) fail(`git add 根 CHANGELOG 失败：${add.stderr}`);

    const staged = git(['diff', '--cached', '--name-only']).stdout.trim();
    if (!staged) {
        step('根 CHANGELOG 无变化（两 tag 间没有新提交可记录），跳过提交');
    } else {
        const commit = git(['commit', '-m', commitMsg]);
        if (commit.status !== 0) fail(`提交根 CHANGELOG 失败：${commit.stderr}`);
        step(`已提交：${commitMsg}`);
    }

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

const argv = process.argv.slice(2);
const dryRun = argv.includes('--dry-run') || argv.includes('-n');
const force = argv.includes('--force') || argv.includes('-f');

try {
    if (argv.includes('--tag')) {
        tag(force, dryRun);
    } else {
        await prepare(dryRun);
    }
} catch (error) {
    fail(error.message);
}
