import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { extractReleaseNotes } from '../extract-release-notes.mjs';
import { installFakePnpm } from './fake-pnpm.mjs';

const REPO_ROOT = fileURLToPath(new URL('../../..', import.meta.url));
const CHANGESETS_CLI = fileURLToPath(import.meta.resolve('@changesets/cli/bin.js'));
const publishWorkflow = fs.readFileSync(path.join(REPO_ROOT, '.github', 'workflows', 'publish.yml'), 'utf-8');
const publishGate = /- name: Verify changesets consumed\r?\n\s+env:\r?\n\s+TAG: \$\{\{ github\.ref_name \}\}\r?\n\s+run: (node [^\r\n]+)/.exec(publishWorkflow)?.[1];

test('发布准备核对发行计划、预发布状态和更新日志提交范围', () => {
    const fixtureRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'brutx-release-prepare-'));
    const binDir = fs.mkdtempSync(path.join(os.tmpdir(), 'brutx-release-pnpm-'));
    const archiveDir = path.join(fixtureRoot, 'apps', 'docs', 'changelog');
    const preparePath = path.join(fixtureRoot, 'scripts', 'release', 'prepare.mjs');
    try {
        assert.ok(publishGate, '发布工作流须在 Changesets 门禁中传入 tag');
        const [gateCommand, gateScript] = publishGate.split(' ');
        fs.mkdirSync(path.join(fixtureRoot, 'packages', 'ui'), { recursive: true });
        fs.mkdirSync(path.join(fixtureRoot, 'packages', 'cli'), { recursive: true });
        fs.mkdirSync(path.join(fixtureRoot, '.changeset'), { recursive: true });
        fs.mkdirSync(path.join(fixtureRoot, 'apps', 'docs', 'guide'), { recursive: true });
        fs.mkdirSync(archiveDir, { recursive: true });
        fs.mkdirSync(path.dirname(preparePath), { recursive: true });
        fs.mkdirSync(binDir, { recursive: true });
        for (const script of ['prepare', 'check-record', 'changeset-commit', 'generate-changelog', 'changelog-sections', 'changelog-markdown']) {
            const file = `${script}.mjs`;
            fs.copyFileSync(new URL(`../${file}`, import.meta.url), path.join(path.dirname(preparePath), file));
        }
        fs.copyFileSync(path.join(REPO_ROOT, gateScript), path.join(fixtureRoot, gateScript));
        fs.copyFileSync(path.join(REPO_ROOT, '.changeset', 'config.json'), path.join(fixtureRoot, '.changeset', 'config.json'));
        const changesetsScope = path.join(fixtureRoot, 'node_modules', '@changesets');
        fs.mkdirSync(changesetsScope, { recursive: true });
        fs.symlinkSync(path.dirname(CHANGESETS_CLI), path.join(changesetsScope, 'cli'),
            process.platform === 'win32' ? 'junction' : 'dir');
        fs.writeFileSync(path.join(fixtureRoot, '.gitignore'), 'node_modules/\n');
        fs.writeFileSync(path.join(fixtureRoot, 'package.json'), JSON.stringify({ name: 'release-prepare-fixture', private: true }));
        fs.writeFileSync(path.join(fixtureRoot, 'note.txt'), '原始内容\n');
        fs.writeFileSync(path.join(fixtureRoot, 'pnpm-workspace.yaml'), 'packages:\n  - packages/*\n  - apps/*\n');
        fs.writeFileSync(path.join(fixtureRoot, 'apps', 'docs', 'package.json'), JSON.stringify({ name: 'docs', version: '0.2.0', private: true }));
        const uiManifest = path.join(fixtureRoot, 'packages', 'ui', 'package.json');
        const uiPackageName = 'brutx-ui-fixture';
        const readPackage = name => JSON.parse(fs.readFileSync(path.join(fixtureRoot, 'packages', name, 'package.json'), 'utf-8'));
        fs.writeFileSync(uiManifest, JSON.stringify({ name: uiPackageName, version: '0.2.0' }, null, 2));
        fs.writeFileSync(path.join(fixtureRoot, 'packages', 'cli', 'package.json'), JSON.stringify({ name: 'brutx-vue', version: '0.2.0' }, null, 2));
        const cliChangeset = path.join(fixtureRoot, '.changeset', 'cli-fix.md');
        fs.writeFileSync(cliChangeset, '---\n"brutx-vue": patch\n---\n更新 CLI。\n');
        for (const file of ['README.md', 'AGENTS.md', 'CLAUDE.md', 'GEMINI.md']) {
            fs.writeFileSync(path.join(path.dirname(cliChangeset), file), '# 变更声明指南\n');
        }
        const priorVersions = ['0.2.0', '0.1.0', '0.0.5', '0.0.4'].map(version =>
            `## [${version}](https://example.test/${version}) - 2026-01-01\n\n${version} 正文\n\n`).join('');
        fs.writeFileSync(path.join(fixtureRoot, 'CHANGELOG.md'), `# 更新日志\n\n${priorVersions}`);
        fs.writeFileSync(path.join(fixtureRoot, 'apps', 'docs', 'guide', 'changelog.md'), '## 最新版本\n\nold\n\n## 历史归档版本\n');
        fs.writeFileSync(path.join(archiveDir, 'index.md'), '# 归档版本\n\n## 归档列表\n');
        for (const version of ['0.0.1', '0.0.2', '0.0.3', '0.0.4']) {
            fs.writeFileSync(path.join(archiveDir, `v${version}.md`), `# v${version}\n`);
        }
        const git = args => execFileSync('git', args, { cwd: fixtureRoot, encoding: 'utf-8' }).trim();
        git(['init', '--quiet', '--initial-branch=release/prepare']);
        git(['config', 'user.name', 'Release Test']);
        git(['config', 'user.email', 'release@example.test']);
        git(['config', 'commit.gpgsign', 'false']);
        git(['config', 'core.hooksPath', path.join(fixtureRoot, '.git', 'hooks')]);
        git(['add', '.']);
        git(['commit', '--quiet', '-m', 'fixture baseline']);
        git(['tag', 'v0.2.0']);
        assert.equal(git(['for-each-ref', '--format=%(refname)', 'refs/heads', 'refs/remotes']), 'refs/heads/release/prepare');

        const injector = path.join(binDir, 'interrupt.cjs');
        const hookLog = path.join(binDir, 'hooks.log');
        fs.writeFileSync(injector, `
const fs = require('node:fs');
const child = require('node:child_process');
const path = require('node:path');
const { syncBuiltinESMExports } = require('node:module');
const root = fs.realpathSync(${JSON.stringify(fixtureRoot)});
const interrupt = () => process.exit(73);
const inject = process.env.RELEASE_FIXTURE_INJECT;
const write = fs.writeFileSync;
const spawn = child.spawnSync;
if (inject === 'scratch-half' && process.argv[1] === ${JSON.stringify(CHANGESETS_CLI)}) {
    const writeAsync = fs.promises.writeFile;
    fs.promises.writeFile = async (target, data, ...options) => {
        if (target === path.join(process.cwd(), 'packages', 'ui', 'package.json')) {
            await writeAsync(target, data.slice(0, Math.floor(data.length / 2)), ...options);
            interrupt();
        }
        return writeAsync(target, data, ...options);
    };
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(${JSON.stringify(preparePath)})) {
    const link = fs.linkSync;
    fs.linkSync = (source, target) => {
        const result = link(source, target);
        if (inject === 'registration-link' && target.endsWith('brutx-release-changelog.json')) interrupt();
        return result;
    };
    let versionCommit = false;
    const userGit = (...args) => child.execFileSync('git', args, { cwd: root, env: {
        ...process.env, RELEASE_FIXTURE_HOOK_LOG: '',
    } });
    const stageOwnContent = (file, marker) => {
        const target = path.join(root, file);
        const releaseContents = fs.readFileSync(target);
        write(target, marker + '\\n');
        userGit('add', '--', file);
        write(target, releaseContents);
    };
    fs.writeFileSync = (target, data, ...options) => {
        const temporaryOutput = typeof target === 'string' && target.includes('.brutx-release-');
        if (temporaryOutput && (
            inject === 'version-half' && path.basename(target).startsWith('.package.json.') ||
            inject === 'root-half' && path.dirname(target).endsWith(path.join('docs', 'guide'))
        )) {
            write(target, data.subarray(0, Math.floor(data.length / 2)), ...options);
            interrupt();
        }
        return write(target, data, ...options);
    };
    child.spawnSync = (command, args, options) => {
        const local = command === 'git' && fs.realpathSync(options.cwd) === root;
        const isCommit = local && args[0] === 'commit';
        const isVersion = isCommit && args[2]?.startsWith('chore(release):');
        if (isVersion && ['late-stage', 'late-stage-after-version'].includes(inject)) {
            userGit('add', '--', 'apps/docs/changelog/research-note.md');
            versionCommit = true;
        }
        if (isCommit && (inject === 'advance-head-version' && isVersion ||
            inject === 'advance-head-root' && args[2]?.startsWith('docs: 更新根 CHANGELOG'))) {
            write(path.join(root, 'note.txt'), inject + '\\n');
            userGit('commit', '--quiet', '--only', '-m', 'fix: 并行用户提交', '--', 'note.txt');
        }
        if (local && args[0] === 'read-tree' && args[1] === '-m') {
            if (inject === 'version-index-conflict') {
                stageOwnContent('packages/ui/package.json', '{"name":"user-staged-ui"}');
            }
            if (inject === 'root-index-conflict' && userGit('log', '-1', '--format=%s').toString().startsWith('docs: 更新根 CHANGELOG')) {
                stageOwnContent('CHANGELOG.md', '用户单独暂存的根日志');
            }
        }
        const result = spawn(command, args, options);
        if (local && args[0] === 'symbolic-ref' && versionCommit && inject === 'late-stage-after-version' &&
            userGit('log', '-1', '--format=%s').toString().startsWith('chore(release):')) {
            if (process.platform === 'win32') interrupt();
            process.kill(process.pid, 'SIGKILL');
        }
        return result;
    };
}
syncBuiltinESMExports();
`);

        const runPrepare = (args, injection) => spawnSync(process.execPath, [preparePath, ...args], {
            cwd: fixtureRoot,
            encoding: 'utf-8',
            env: {
                ...process.env,
                ...(injection && { NODE_OPTIONS: `--require="${injector}"`, RELEASE_FIXTURE_INJECT: injection }),
                RELEASE_FIXTURE_HOOK_LOG: hookLog,
            },
        });
        const prepare = (...args) => runPrepare(args);
        const changelog = (...args) => spawnSync(process.execPath, [path.join(path.dirname(preparePath), 'generate-changelog.mjs'), ...args], {
            cwd: fixtureRoot,
            encoding: 'utf-8',
        });
        const verifyPublish = tag => spawnSync(gateCommand, [gateScript], {
            cwd: fixtureRoot,
            encoding: 'utf-8',
            env: { ...process.env, TAG: `v${tag}` },
        });
        const assertPublishGate = (version, pending = []) => {
            const result = verifyPublish(version);
            assert.equal(result.status, pending.length ? 1 : 0, `${result.stdout}\n${result.stderr}`);
            assert.deepEqual(result.stderr.split(/\r?\n/).filter(line => line.startsWith('.changeset/')).sort(), pending.sort());
        };

        const cliOnlyHead = git(['rev-parse', 'HEAD']);
        const cliOnly = prepare();
        assert.equal(cliOnly.status, 1, `${cliOnly.stdout}\n${cliOnly.stderr}`);
        assert.match(cliOnly.stderr, /未提升 UI 版本/);
        assert.equal(git(['rev-parse', 'HEAD']), cliOnlyHead);
        assert.ok(fs.existsSync(cliChangeset));
        assert.equal(git(['status', '--short']), '');

        const uiChangeset = path.join(fixtureRoot, '.changeset', 'ui-fix.md');
        fs.writeFileSync(uiChangeset, `---\n"${uiPackageName}": patch\n---\n更新 UI。\n`);
        git(['add', '--', '.changeset/ui-fix.md']);
        git(['commit', '--quiet', '-m', 'fix(ui): 更新 UI']);
        const combinedHead = git(['rev-parse', 'HEAD']);
        assertPublishGate('0.2.1', ['.changeset/cli-fix.md', '.changeset/ui-fix.md']);
        git(['tag', 'v0.2.1', cliOnlyHead]);
        const existingTag = prepare();
        assert.equal(existingTag.status, 1, `${existingTag.stdout}\n${existingTag.stderr}`);
        assert.match(existingTag.stderr, /v0.2.1 已存在/);
        assert.equal(git(['rev-parse', 'HEAD']), combinedHead);
        assert.ok(fs.existsSync(cliChangeset));
        assert.ok(fs.existsSync(uiChangeset));
        assert.equal(git(['status', '--short']), '');
        git(['tag', '-d', 'v0.2.1']);

        const gitIndex = path.join(fixtureRoot, '.git', 'index');
        const earlier = new Date(0);
        fs.utimesSync(uiChangeset, earlier, earlier);
        const indexBeforeDryRun = fs.readFileSync(gitIndex);
        const dryRun = prepare('--dry-run');
        assert.equal(dryRun.status, 0, `${dryRun.stdout}\n${dryRun.stderr}`);
        assert.match(dryRun.stdout, /计划发行 tag v0.2.1/);
        assert.deepEqual(fs.readFileSync(gitIndex), indexBeforeDryRun);
        assert.equal(git(['rev-parse', 'HEAD']), combinedHead);
        assert.equal(git(['status', '--short']), '');

        const unrelatedPath = path.join(archiveDir, 'research-note.md');
        fs.writeFileSync(unrelatedPath, 'Keep this local note out of the release commit.\n');
        const existingArchive = path.join(archiveDir, 'v0.0.4.md');
        const newArchive = path.join(archiveDir, 'v0.0.5.md');
        const editedArchive = '本地补充的归档说明。\n';
        const archiveBefore = fs.readFileSync(existingArchive, 'utf-8');
        const rootLog = path.join(fixtureRoot, 'CHANGELOG.md');
        const rootBefore = fs.readFileSync(rootLog, 'utf-8');
        fs.appendFileSync(existingArchive, editedArchive);
        const edited = changelog('--version', '0.2.1');
        assert.equal(edited.status, 1, `${edited.stdout}\n${edited.stderr}`);
        assert.match(edited.stderr, /归档文件包含本地内容.*v0\.0\.4\.md/);
        assert.equal(fs.readFileSync(existingArchive, 'utf-8'), archiveBefore + editedArchive);
        assert.equal(fs.existsSync(newArchive), false);
        assert.equal(fs.readFileSync(rootLog, 'utf-8'), rootBefore);
        fs.writeFileSync(existingArchive, archiveBefore);

        fs.writeFileSync(newArchive, editedArchive);
        const collision = prepare();
        assert.equal(collision.status, 1, `${collision.stdout}\n${collision.stderr}`);
        assert.match(collision.stderr, /归档文件包含本地内容.*v0\.0\.5\.md/);
        assert.equal(fs.readFileSync(newArchive, 'utf-8'), editedArchive);
        assert.equal(fs.readFileSync(rootLog, 'utf-8'), rootBefore);
        assert.equal(git(['rev-parse', 'HEAD']), combinedHead);
        assert.equal(readPackage('ui').version, '0.2.0');
        fs.unlinkSync(newArchive);

        const hook = path.join(fixtureRoot, '.git', 'hooks', 'commit-msg');
        const rejectCommit = prefix => fs.writeFileSync(hook,
            `#!/bin/sh\nif grep -q '^${prefix}' "$1"; then\n  exit 1\nfi\n`, { mode: 0o755 });

        const pendingPath = path.join(fixtureRoot, '.git', 'brutx-release-changelog.json');
        const scratchHalf = runPrepare([], 'scratch-half');
        assert.equal(scratchHalf.status, 1, scratchHalf.stderr);
        assert.match(scratchHalf.stderr, /隔离目录生成版本改动/);
        assert.equal(fs.existsSync(pendingPath), false);
        assert.deepEqual(fs.readFileSync(uiManifest), Buffer.from(git(['show', 'HEAD:packages/ui/package.json'])));
        assert.equal(git(['rev-parse', 'HEAD']), combinedHead);

        rejectCommit('chore(release):');
        const versionRejected = runPrepare([], 'late-stage');
        assert.equal(versionRejected.status, 1, `${versionRejected.stdout}\n${versionRejected.stderr}`);
        assert.match(versionRejected.stderr, /提交版本改动失败/);
        assert.equal(git(['rev-parse', 'HEAD']), combinedHead);
        assert.equal(readPackage('ui').version, '0.2.1');
        assert.equal(fs.readFileSync(rootLog, 'utf-8'), rootBefore);
        assert.equal(git(['diff', '--cached', '--name-only']), 'apps/docs/changelog/research-note.md');
        assert.ok(fs.existsSync(pendingPath));
        const blockedTag = prepare('--tag', '--dry-run', '--force');
        assert.equal(blockedTag.status, 1);
        assert.match(blockedTag.stderr, /发布准备尚未完成/);

        const frozenManifest = fs.readFileSync(uiManifest, 'utf-8');
        const editedManifest = frozenManifest.replace('"version":', '"description": "USER EDIT", "version":');
        fs.writeFileSync(uiManifest, editedManifest);
        const editRejected = prepare();
        assert.equal(editRejected.status, 1, editRejected.stderr);
        assert.match(editRejected.stderr, /版本改动包含本地改动：packages\/ui\/package.json/);
        assert.equal(fs.readFileSync(uiManifest, 'utf-8'), editedManifest);
        assert.equal(git(['rev-parse', 'HEAD']), combinedHead);
        git(['add', '--', 'packages/ui/package.json']);
        fs.writeFileSync(uiManifest, frozenManifest);
        assert.match(prepare().stderr, /版本改动包含本地改动：packages\/ui\/package.json/);
        assert.ok(git(['show', ':packages/ui/package.json']).includes('USER EDIT'));
        git(['restore', '--staged', '--', 'packages/ui/package.json']);

        const configFile = path.join(fixtureRoot, '.changeset', 'config.json');
        const frozenConfig = fs.readFileSync(configFile);
        fs.writeFileSync(configFile, JSON.stringify({ ...JSON.parse(frozenConfig), changelog: false }));
        assert.match(prepare().stderr, /Changesets 输入包含本地改动：\.changeset\/config.json/);
        assert.equal(JSON.parse(fs.readFileSync(configFile)).changelog, false);
        assert.equal(git(['rev-parse', 'HEAD']), combinedHead);
        fs.writeFileSync(configFile, frozenConfig);

        const notePath = path.relative(fixtureRoot, unrelatedPath).split(path.sep).join('/');
        const stagedNote = git(['show', `:${notePath}`]);
        fs.appendFileSync(unrelatedPath, 'Unstaged note.\n');
        const retryVersionPreview = prepare('--dry-run');
        assert.equal(retryVersionPreview.status, 0, retryVersionPreview.stderr);
        assert.match(retryVersionPreview.stdout, /将继续提交 v0\.2\.1 的版本改动/);
        assert.equal(git(['rev-parse', 'HEAD']), combinedHead);

        rejectCommit('docs: 更新根 CHANGELOG');
        const siteLog = path.join(fixtureRoot, 'apps', 'docs', 'guide', 'changelog.md');
        const siteLogBefore = fs.readFileSync(siteLog);
        const rootHalf = runPrepare([], 'root-half');
        assert.equal(rootHalf.status, 73, `${rootHalf.stdout}\n${rootHalf.stderr}`);
        assert.deepEqual(fs.readFileSync(siteLog), siteLogBefore);
        assert.equal(git(['rev-list', '--count', `${combinedHead}..HEAD`]), '1');
        assert.match(prepare('--tag', '--dry-run').stderr, /发布准备尚未完成/);
        const changelogRejected = prepare();
        assert.equal(changelogRejected.status, 1, `${changelogRejected.stdout}\n${changelogRejected.stderr}`);
        assert.match(changelogRejected.stderr, /提交根 CHANGELOG失败/);
        const versionHead = git(['rev-parse', 'HEAD']);
        assert.equal(git(['rev-list', '--count', `${combinedHead}..HEAD`]), '1');
        assert.equal(git(['show', `:${notePath}`]), stagedNote);
        assert.match(prepare('--tag', '--dry-run').stderr, /发布准备尚未完成/);
        const pending = fs.readFileSync(pendingPath);
        assert.match(git(['log', '-1', '--format=%s']), /^chore\(release\):/);
        assert.notEqual(versionHead, combinedHead);
        assert.equal(git(['show', 'HEAD:CHANGELOG.md']), rootBefore.trim());
        const linked = path.join(binDir, 'linked');
        git(['worktree', 'add', '--quiet', '--detach', linked, versionHead]);
        const linkedGuard = spawnSync(process.execPath, [path.join(linked, 'scripts', 'release', 'prepare.mjs'), '--tag', '--force'], {
            cwd: linked, encoding: 'utf-8',
        });
        assert.equal(linkedGuard.status, 1, linkedGuard.stderr);
        assert.match(linkedGuard.stderr, /发布准备尚未完成/);
        assert.equal(git(['tag', '--list', 'v0.2.1']), '');
        git(['worktree', 'remove', linked]);

        const generatedRoot = fs.readFileSync(rootLog, 'utf-8');
        const handwritten = `${generatedRoot}\n## 手工补充说明\n`;
        fs.writeFileSync(rootLog, handwritten);
        git(['add', '--', 'CHANGELOG.md']);
        fs.writeFileSync(rootLog, generatedRoot);
        const stageRejected = prepare();
        assert.equal(stageRejected.status, 1, `${stageRejected.stdout}\n${stageRejected.stderr}`);
        assert.match(stageRejected.stderr, /根 CHANGELOG包含本地改动：CHANGELOG.md/);
        assert.equal(git(['show', ':CHANGELOG.md']), handwritten.trim());
        git(['restore', '--staged', '--worktree', '--', 'CHANGELOG.md']);

        git(['commit', '--quiet', '--only', '--allow-empty', '-m', 'docs: 独立说明']);
        const wrongHead = prepare();
        assert.equal(wrongHead.status, 1, `${wrongHead.stdout}\n${wrongHead.stderr}`);
        assert.match(wrongHead.stderr, /当前 HEAD 与发布准备记录不一致/);
        assert.equal(fs.readFileSync(rootLog, 'utf-8'), rootBefore);
        git(['reset', '--soft', versionHead]);
        fs.unlinkSync(hook);

        const resumePreview = prepare('--dry-run');
        assert.equal(resumePreview.status, 0, `${resumePreview.stdout}\n${resumePreview.stderr}`);
        assert.match(resumePreview.stdout, /将继续提交 v0\.2\.1/);
        assert.equal(fs.readFileSync(rootLog, 'utf-8'), rootBefore);

        const result = prepare();
        assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
        assert.equal(fs.existsSync(pendingPath), false);
        assert.equal(fs.existsSync(cliChangeset), false);
        assert.equal(fs.existsSync(uiChangeset), false);
        assertPublishGate('0.2.1');
        for (const name of ['ui', 'cli']) {
            assert.equal(readPackage(name).version, '0.2.1');
        }

        const committedPaths = execFileSync('git', ['diff-tree', '--no-commit-id', '--name-only', '-r', 'HEAD'], {
            cwd: fixtureRoot,
            encoding: 'utf-8',
        }).trim().split('\n');
        assert.deepEqual(committedPaths, ['CHANGELOG.md', 'apps/docs/changelog/index.md', 'apps/docs/changelog/v0.0.4.md',
            'apps/docs/changelog/v0.0.5.md', 'apps/docs/guide/changelog.md']);
        assert.match(fs.readFileSync(existingArchive, 'utf-8'), /0\.0\.4 正文/);
        assert.match(fs.readFileSync(newArchive, 'utf-8'), /0\.0\.5 正文/);
        assert.equal(git(['status', '--short']), 'AM apps/docs/changelog/research-note.md');

        const changelogHead = git(['rev-parse', 'HEAD']);
        fs.writeFileSync(pendingPath, pending);
        fs.writeFileSync(rootLog, handwritten);
        const completedPreview = prepare('--dry-run');
        assert.equal(completedPreview.status, 0, `${completedPreview.stdout}\n${completedPreview.stderr}`);
        assert.deepEqual(fs.readFileSync(pendingPath), pending);
        const completed = prepare();
        assert.equal(completed.status, 0, `${completed.stdout}\n${completed.stderr}`);
        assert.match(completed.stdout, /根 CHANGELOG 已提交/);
        assert.equal(fs.existsSync(pendingPath), false);
        assert.equal(git(['rev-parse', 'HEAD']), changelogHead);
        assert.equal(fs.readFileSync(rootLog, 'utf-8'), handwritten);
        assert.equal(git(['status', '--short']), 'M CHANGELOG.md\nAM apps/docs/changelog/research-note.md');
        git(['restore', '--worktree', '--', 'CHANGELOG.md']);
        git(['restore', '--staged', '--', 'apps/docs/changelog/research-note.md']);

        const repeat = changelog();
        assert.equal(repeat.status, 0, `${repeat.stdout}\n${repeat.stderr}`);
        assert.equal(git(['status', '--short']), '?? apps/docs/changelog/research-note.md');
        git(['tag', 'v0.2.1']);

        const changesetDir = path.dirname(cliChangeset);
        const prereleaseState = path.join(changesetDir, 'pre.json');
        const preDir = path.join(changesetDir, 'pre');
        const legacyState = JSON.stringify({ mode: 'pre', tag: 'beta', changesets: ['ui-fix'], initialVersions: { [uiPackageName]: '0.2.0' } });
        fs.writeFileSync(uiChangeset, `---\n"${uiPackageName}": minor\n---\n预发布 UI。\n`);
        fs.writeFileSync(prereleaseState, legacyState);
        for (const args of [['--dry-run'], []]) {
            const unsupportedState = prepare(...args);
            assert.equal(unsupportedState.status, 1, `${unsupportedState.stdout}\n${unsupportedState.stderr}`);
            assert.match(unsupportedState.stderr, /mode\/tag.*pnpm changeset status/);
            assert.equal(fs.readFileSync(prereleaseState, 'utf-8'), legacyState);
            assert.ok(fs.existsSync(uiChangeset));
            assert.equal(fs.existsSync(preDir), false);
            assert.equal(git(['status', '--short']), '?? .changeset/pre.json\n?? .changeset/ui-fix.md\n?? apps/docs/changelog/research-note.md');
        }
        fs.unlinkSync(prereleaseState);

        const changesets = (...args) => execFileSync(process.execPath, [CHANGESETS_CLI, ...args], { cwd: fixtureRoot });
        const channel = 'beta-next';
        const dottedChannel = 'preview.next';
        const checkPreview = (version, count, mode, tag = channel) => {
            const head = git(['rev-parse', 'HEAD']);
            const state = fs.readFileSync(prereleaseState, 'utf-8');
            const pending = fs.readdirSync(changesetDir);
            const processed = fs.existsSync(preDir) ? fs.readdirSync(preDir) : [];
            assert.deepEqual(JSON.parse(state), { mode, tag });
            const preview = prepare('--dry-run');
            assert.equal(preview.status, 0, `${preview.stdout}\n${preview.stderr}`);
            assert.ok(preview.stdout.includes(`计划发行 tag v${version}`));
            assert.ok(preview.stdout.includes(`检测到 ${count} 个待发布 changeset`));
            assert.equal(git(['rev-parse', 'HEAD']), head);
            assert.equal(fs.readFileSync(prereleaseState, 'utf-8'), state);
            assert.deepEqual(fs.readdirSync(changesetDir), pending);
            assert.deepEqual(fs.existsSync(preDir) ? fs.readdirSync(preDir) : [], processed);
            assert.equal(git(['status', '--short', '--untracked-files=no']), '');
        };
        const applyRelease = (uiVersion, cliVersion) => {
            const release = prepare();
            assert.equal(release.status, 0, `${release.stdout}\n${release.stderr}`);
            assert.equal(readPackage('ui').version, uiVersion);
            assert.equal(readPackage('cli').version, cliVersion);
            assert.equal(git(['status', '--short']), '?? apps/docs/changelog/research-note.md');
        };

        changesets('pre', 'enter', dottedChannel);
        fs.writeFileSync(uiManifest, JSON.stringify({ ...readPackage('ui'), dependencies: { 'brutx-vue': 'workspace:^' } }, null, 2));
        fs.writeFileSync(cliChangeset, '---\n"brutx-vue": minor\n---\n预发布 CLI。\n');
        git(['add', '--', '.changeset/ui-fix.md', '.changeset/cli-fix.md', 'packages/ui/package.json']);
        git(['commit', '--quiet', '-m', 'feat(ui)!: 更换组件入口', '-m', 'Migration:\n\n从新的组件入口导入。']);
        const preStateHead = git(['rev-parse', 'HEAD']);
        const preStateBefore = fs.readFileSync(prereleaseState, 'utf-8');
        for (const args of [['--dry-run'], []]) {
            const untrackedPreState = prepare(...args);
            assert.equal(untrackedPreState.status, 1, `${untrackedPreState.stdout}\n${untrackedPreState.stderr}`);
            assert.match(untrackedPreState.stderr, /请先提交预发布状态：\.changeset\/pre\.json/);
            assert.equal(git(['rev-parse', 'HEAD']), preStateHead);
            assert.equal(fs.readFileSync(prereleaseState, 'utf-8'), preStateBefore);
            assert.equal(readPackage('ui').version, '0.2.1');
            assert.ok(fs.existsSync(uiChangeset));
        }
        git(['add', '--', '.changeset/pre.json']);
        git(['commit', '--quiet', '-m', 'chore: 进入预发布']);
        const invalidChannelHead = git(['rev-parse', 'HEAD']);
        for (const args of [['--dry-run'], []]) {
            const invalidChannel = prepare(...args);
            assert.equal(invalidChannel.status, 1, `${invalidChannel.stdout}\n${invalidChannel.stderr}`);
            assert.match(invalidChannel.stderr, /preview\.next.*单段.*preview-next/);
            assert.equal(git(['rev-parse', 'HEAD']), invalidChannelHead);
            assert.equal(git(['status', '--porcelain', '--untracked-files=no']), '');
            assert.equal(fs.existsSync(preDir), false);
        }
        fs.writeFileSync(prereleaseState, JSON.stringify({ mode: 'pre', tag: channel }));
        git(['add', '--', '.changeset/pre.json']);
        git(['commit', '--quiet', '-m', 'chore: 设置预发布渠道']);

        const firstPrerelease = `0.3.0-${channel}.0`;
        checkPreview(firstPrerelease, 2, 'pre');
        applyRelease(firstPrerelease, firstPrerelease);
        git(['tag', '-a', `v${firstPrerelease}`, '-m', `Release v${firstPrerelease}`]);
        assert.match(extractReleaseNotes(firstPrerelease, fixtureRoot), /从新的组件入口导入。/);
        assert.deepEqual(fs.readdirSync(preDir).sort(), ['cli-fix.md', 'ui-fix.md']);
        assertPublishGate(firstPrerelease);
        assertPublishGate('0.3.0-rc.0', ['.changeset/pre/cli-fix.md', '.changeset/pre/ui-fix.md']);

        fs.writeFileSync(path.join(changesetDir, 'next-cli.md'), '---\n"brutx-vue": major\n---\n修订 CLI 预发布。\n');
        git(['add', '--', '.changeset/next-cli.md']);
        git(['commit', '--quiet', '-m', 'fix(cli): 修正预发布命令参数']);
        assertPublishGate(firstPrerelease, ['.changeset/next-cli.md']);
        const secondPrerelease = `0.3.0-${channel}.1`;
        checkPreview(secondPrerelease, 1, 'pre');
        applyRelease(secondPrerelease, `1.0.0-${channel}.1`);
        git(['tag', `v${secondPrerelease}`]);
        const betaNotes = extractReleaseNotes(secondPrerelease, fixtureRoot);
        assert.ok(betaNotes.includes(`v${firstPrerelease}...v${secondPrerelease}`));
        assert.match(betaNotes, /修正预发布命令参数/);
        assert.doesNotMatch(betaNotes, /从新的组件入口导入。/);
        assert.deepEqual(fs.readdirSync(preDir).sort(), ['cli-fix.md', 'next-cli.md', 'ui-fix.md']);
        assertPublishGate(secondPrerelease);

        fs.writeFileSync(prereleaseState, JSON.stringify({ mode: 'pre', tag: dottedChannel }));
        assertPublishGate(`0.3.0-${dottedChannel}.0`);
        changesets('pre', 'exit');
        git(['add', '--', '.changeset/pre.json']);
        git(['commit', '--quiet', '-m', 'exit prerelease']);
        assertPublishGate('0.3.0', ['.changeset/pre/cli-fix.md', '.changeset/pre/next-cli.md', '.changeset/pre/ui-fix.md']);
        checkPreview('0.3.0', 3, 'exit', dottedChannel);
        applyRelease('0.3.0', '1.0.0');
        assert.equal(fs.existsSync(prereleaseState), false);
        assert.deepEqual(fs.readdirSync(preDir), []);
        assertPublishGate('0.3.0');
        const stableNotes = extractReleaseNotes('0.3.0', fixtureRoot);
        assert.match(stableNotes, /v0\.2\.1\.\.\.v0\.3\.0/);
        assert.match(stableNotes, /从新的组件入口导入。/);
        assert.match(stableNotes, /修正预发布命令参数/);

        git(['tag', 'v0.3.0']);
        fs.writeFileSync(uiChangeset, `---\n"${uiPackageName}": patch\n---\n恢复版本准备。\n`);
        git(['add', '--', '.changeset/ui-fix.md']);
        git(['commit', '--quiet', '-m', 'fix(ui): 恢复版本准备']);
        const beforeInterruptedRelease = git(['rev-parse', 'HEAD']);
        const hookDirectory = path.join(fixtureRoot, '.git', 'hooks');
        fs.writeFileSync(path.join(hookDirectory, 'pre-commit'), `#!/bin/sh
set -e
if test -n "$RELEASE_FIXTURE_HOOK_LOG"; then
    printf 'pre|%s|%s\n' "$(git rev-parse --show-toplevel)" "$(git diff --cached --name-only | paste -sd ',' -)" >> "$RELEASE_FIXTURE_HOOK_LOG"
fi
`, { mode: 0o755 });
        fs.writeFileSync(path.join(hookDirectory, 'commit-msg'), `#!/bin/sh
set -e
if test -n "$RELEASE_FIXTURE_HOOK_LOG"; then
    printf 'msg|%s\n' "$(head -n 1 "$1")" >> "$RELEASE_FIXTURE_HOOK_LOG"
fi
`, { mode: 0o755 });
        const registration = runPrepare([], 'registration-link');
        assert.equal(registration.status, 73, registration.stderr);
        const registrationPlan = JSON.parse(fs.readFileSync(pendingPath, 'utf-8'));
        const registrationStaging = `${pendingPath}.${registrationPlan.id}`;
        assert.equal(fs.statSync(registrationStaging, { bigint: true }).ino, fs.statSync(pendingPath, { bigint: true }).ino);
        const unrelatedRegistration = `${pendingPath}.unrelated`;
        fs.writeFileSync(unrelatedRegistration, 'keep');
        assert.equal(prepare('--dry-run').status, 0);
        assert.ok(fs.existsSync(registrationStaging));
        const earlyExit = runPrepare([], 'version-half');
        assert.equal(fs.existsSync(registrationStaging), false);
        assert.equal(fs.readFileSync(unrelatedRegistration, 'utf-8'), 'keep');
        assert.equal(earlyExit.status, 73, earlyExit.stderr);
        const savedPlan = fs.readFileSync(pendingPath);
        assert.equal(readPackage('ui').version, '0.3.0');
        assert.equal(git(['rev-parse', 'HEAD']), beforeInterruptedRelease);
        const earlyPreview = prepare('--dry-run');
        assert.equal(earlyPreview.status, 0, earlyPreview.stderr);
        assert.match(earlyPreview.stdout, /将继续提交 v0\.3\.1 的版本改动/);
        assert.deepEqual(fs.readFileSync(pendingPath), savedPlan);
        const interrupted = runPrepare([], 'late-stage-after-version');
        if (process.platform === 'win32') assert.equal(interrupted.status, 73, interrupted.stderr);
        else assert.equal(interrupted.signal, 'SIGKILL', interrupted.stderr);
        assert.equal(readPackage('ui').version, '0.3.1');
        assert.equal(fs.existsSync(uiChangeset), false);
        const completedVersion = git(['rev-parse', 'HEAD']);
        assert.equal(git(['rev-list', '--count', `${beforeInterruptedRelease}..HEAD`]), '1');
        assert.doesNotMatch(git(['show', '--format=', '--name-only', 'HEAD']), /research-note/);
        assert.ok(git(['diff', '--cached', '--name-only']).includes(notePath));
        assert.deepEqual(fs.readFileSync(pendingPath), savedPlan);
        assert.doesNotMatch(fs.readFileSync(rootLog, 'utf-8'), /\[0\.3\.1\]/);
        assert.match(prepare('--tag', '--dry-run').stderr, /发布准备尚未完成/);
        const versionIndexConflict = runPrepare([], 'version-index-conflict');
        assert.equal(versionIndexConflict.status, 1, versionIndexConflict.stderr);
        assert.match(versionIndexConflict.stderr, /同步版本改动至暂存区失败[\s\S]*packages\/ui\/package.json/);
        assert.equal(git(['rev-parse', 'HEAD']), completedVersion);
        assert.equal(JSON.parse(git(['show', ':packages/ui/package.json'])).name, 'user-staged-ui');
        assert.equal(readPackage('ui').version, '0.3.1');
        assert.ok(git(['diff', '--cached', '--name-only']).includes(notePath));
        git(['restore', '--staged', '--', 'packages/ui/package.json']);
        const rootIndexConflict = runPrepare([], 'root-index-conflict');
        assert.equal(rootIndexConflict.status, 1, rootIndexConflict.stderr);
        assert.match(rootIndexConflict.stderr, /同步根 CHANGELOG至暂存区失败[\s\S]*CHANGELOG.md/);
        assert.equal(git(['show', ':CHANGELOG.md']), '用户单独暂存的根日志');
        assert.match(fs.readFileSync(rootLog, 'utf-8'), /\[0\.3\.1\]/);
        assert.ok(git(['diff', '--cached', '--name-only']).includes(notePath));
        assert.equal(git(['rev-list', '--count', `${beforeInterruptedRelease}..HEAD`]), '2');
        git(['restore', '--staged', '--', 'CHANGELOG.md']);
        const recovered = prepare();
        assert.equal(recovered.status, 0, recovered.stderr);
        const hooks = fs.readFileSync(hookLog, 'utf-8').trim().split('\n');
        assert.equal(hooks.length, 4);
        assert.match(hooks[0], /^pre\|.*\|.*packages\/ui\/package.json/);
        assert.match(hooks[1], /^msg\|chore\(release\):/);
        assert.match(hooks[2], /^pre\|.*\|CHANGELOG.md/);
        assert.match(hooks[3], /^msg\|docs: 更新根 CHANGELOG/);
        for (const hook of [hooks[0], hooks[2]]) {
            assert.equal(fs.realpathSync(hook.split('|')[1]), fs.realpathSync(fixtureRoot));
            assert.doesNotMatch(hook, /research-note/);
        }
        assert.ok(recovered.stdout.includes('git push --no-follow-tags origin refs/tags/v0.3.1:refs/tags/v0.3.1'));
        assert.equal(git(['rev-parse', 'HEAD^']), completedVersion);
        assert.equal(git(['rev-list', '--count', `${beforeInterruptedRelease}..HEAD`]), '2');
        assert.match(fs.readFileSync(rootLog, 'utf-8'), /\[0\.3\.1\]/);
        assert.equal(git(['status', '--short']), `A  ${notePath}`);
        assert.equal(fs.existsSync(pendingPath), false);
        git(['restore', '--staged', '--', notePath]);

        const remote = path.join(fixtureRoot, '.git', 'origin.git');
        execFileSync('git', ['init', '--quiet', '--bare', remote]);
        git(['remote', 'add', 'origin', remote]);
        git(['branch', '-M', 'main']);
        git(['push', '--quiet', 'origin', 'refs/tags/v0.2.0']);
        git(['config', 'push.followTags', 'true']);
        git(['tag', '-a', 'fixture-unrelated', '-m', 'Unrelated annotated tag']);
        const unrelatedRemoteTag = git(['ls-remote', '--tags', 'origin', 'refs/tags/v0.2.0']);
        git(['tag', '--force', 'v0.2.0', 'HEAD']);
        const assertPushHint = (result, commit, refspec) => {
            assert.equal(result.status, 0, result.stderr);
            const commands = ['git push --no-follow-tags origin main', `--branch main --event push --commit ${commit}`, `git push --no-follow-tags origin ${refspec}`];
            const positions = commands.map(command => result.stdout.indexOf(command));
            assert.ok(positions.every(position => position >= 0), result.stdout);
            assert.deepEqual(positions, positions.toSorted((a, b) => a - b));
            assert.doesNotMatch(result.stdout, /pushp|--tags/);
        };
        const current = git(['rev-parse', 'HEAD']);
        const ref = 'refs/tags/v0.3.1';
        assertPushHint(prepare('--tag', '--dry-run'), current, `${ref}:${ref}`);
        assert.equal(git(['tag', '--list', 'v0.3.1']), '');
        assertPushHint(prepare('--tag'), current, `${ref}:${ref}`);
        assertPushHint(prepare('--tag'), current, `${ref}:${ref}`);
        git(['push', '--no-follow-tags', 'origin', 'main']);
        assert.equal(git(['ls-remote', 'origin', ref]), '');
        git(['push', '--no-follow-tags', 'origin', `${ref}:${ref}`]);
        const firstTagObject = git(['rev-parse', ref]);
        assert.match(git(['ls-remote', 'origin', ref]), new RegExp(firstTagObject));

        git(['commit', '--quiet', '--allow-empty', '-m', 'fix(ui): 修正发布候选']);
        const fixed = git(['rev-parse', 'HEAD']);
        assertPushHint(prepare('--tag', '--force', '--dry-run'), fixed, `+${ref}:${ref}`);
        assert.equal(git(['rev-parse', ref]), firstTagObject);
        assertPushHint(prepare('--tag', '--force'), fixed, `+${ref}:${ref}`);
        const fixedTagObject = git(['rev-parse', ref]);
        assert.notEqual(fixedTagObject, firstTagObject);
        assertPushHint(prepare('--tag', '--force'), fixed, `+${ref}:${ref}`);
        assert.equal(git(['rev-parse', ref]), fixedTagObject);
        git(['push', '--no-follow-tags', 'origin', 'main']);
        git(['push', '--no-follow-tags', 'origin', `+${ref}:${ref}`]);
        assert.match(git(['ls-remote', 'origin', ref]), new RegExp(fixedTagObject));
        assert.equal(git(['ls-remote', '--tags', 'origin', 'refs/tags/v0.2.0']), unrelatedRemoteTag);
        assert.equal(git(['ls-remote', 'origin', 'refs/tags/fixture-unrelated']), '');

        fs.writeFileSync(uiChangeset, `---\n"${uiPackageName}": patch\n---\n并发校验。\n`);
        git(['add', '--', '.changeset/ui-fix.md']);
        git(['commit', '--quiet', '-m', 'fix(ui): 并发校验']);
        const concurrentBase = git(['rev-parse', 'HEAD']);
        const versionRace = runPrepare([], 'advance-head-version');
        assert.equal(versionRace.status, 1, versionRace.stderr);
        assert.match(versionRace.stderr, /更新版本改动引用失败/);
        assert.equal(git(['rev-parse', 'HEAD^']), concurrentBase);
        assert.equal(git(['show', 'HEAD:note.txt']), 'advance-head-version');
        assert.equal(git(['show', '--format=', '--name-only', 'HEAD']), 'note.txt');
        assert.equal(JSON.parse(git(['show', 'HEAD:packages/ui/package.json'])).version, '0.3.1');
        git(['branch', 'fixture/version-race']);
        git(['reset', '--hard', concurrentBase]);

        const rootRace = runPrepare([], 'advance-head-root');
        assert.equal(rootRace.status, 1, rootRace.stderr);
        assert.match(rootRace.stderr, /更新根 CHANGELOG引用失败/);
        const rootRaceParent = git(['rev-parse', 'HEAD^']);
        assert.equal(git(['rev-parse', 'HEAD^^']), concurrentBase);
        assert.equal(git(['show', 'HEAD:note.txt']), 'advance-head-root');
        assert.equal(git(['show', '--format=', '--name-only', 'HEAD']), 'note.txt');
        assert.doesNotMatch(git(['show', 'HEAD:CHANGELOG.md']), /\[0\.3\.2\]/);
        git(['branch', 'fixture/root-race']);
        git(['reset', '--hard', rootRaceParent]);
        assert.equal(prepare().status, 0);
        assert.equal(git(['rev-list', '--count', `${concurrentBase}..HEAD`]), '2');
        assert.equal(git(['show', 'fixture/version-race:note.txt']), 'advance-head-version');
        assert.equal(git(['show', 'fixture/root-race:note.txt']), 'advance-head-root');
        assert.equal(git(['status', '--short']), '?? apps/docs/changelog/research-note.md');
    } finally {
        fs.rmSync(fixtureRoot, { recursive: true, force: true });
        fs.rmSync(binDir, { recursive: true, force: true });
    }
});

test('fake pnpm fixture emits a Windows command shim for its explicit CJS entry', () => {
    const binDir = fs.mkdtempSync(path.join(os.tmpdir(), 'brutx-release-pnpm-shim-'));
    const nodePath = 'C:\\Program Files\\nodejs\\node.exe';
    try {
        const shimPath = installFakePnpm(binDir, 'process.exit(0);', { platform: 'win32', nodePath });
        assert.equal(path.basename(shimPath), 'pnpm.cmd');
        assert.equal(fs.readFileSync(shimPath, 'utf-8'), `@echo off\r\n"${nodePath}" "%~dp0pnpm-fixture.cjs" %*\r\nexit /b %ERRORLEVEL%\r\n`);
        assert.equal(fs.readFileSync(path.join(binDir, 'pnpm-fixture.cjs'), 'utf-8'), 'process.exit(0);');
    } finally {
        fs.rmSync(binDir, { recursive: true, force: true });
    }
});
