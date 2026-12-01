import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { installFakePnpm } from './fake-pnpm.mjs';

const PREPARE_SOURCE = fileURLToPath(new URL('../prepare.mjs', import.meta.url));
const REPO_ROOT = fileURLToPath(new URL('../../..', import.meta.url));
const CHANGESETS_CLI = fileURLToPath(import.meta.resolve('@changesets/cli/bin.js'));

test('发布分支检查发行计划并精确提交生成的更新日志', () => {
    const fixtureRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'brutx-release-prepare-'));
    const binDir = fs.mkdtempSync(path.join(os.tmpdir(), 'brutx-release-pnpm-'));
    const archiveDir = path.join(fixtureRoot, 'apps', 'docs', 'changelog');
    const preparePath = path.join(fixtureRoot, 'scripts', 'release', 'prepare.mjs');
    try {
        fs.mkdirSync(path.join(fixtureRoot, 'packages', 'ui'), { recursive: true });
        fs.mkdirSync(path.join(fixtureRoot, 'packages', 'cli'), { recursive: true });
        fs.mkdirSync(path.join(fixtureRoot, '.changeset'), { recursive: true });
        fs.mkdirSync(path.join(fixtureRoot, 'apps', 'docs', 'guide'), { recursive: true });
        fs.mkdirSync(archiveDir, { recursive: true });
        fs.mkdirSync(path.dirname(preparePath), { recursive: true });
        fs.mkdirSync(binDir, { recursive: true });
        fs.writeFileSync(preparePath, fs.readFileSync(PREPARE_SOURCE, 'utf-8'));
        fs.copyFileSync(new URL('../check-record.mjs', import.meta.url), path.join(path.dirname(preparePath), 'check-record.mjs'));
        fs.copyFileSync(new URL('../changeset-commit.mjs', import.meta.url), path.join(path.dirname(preparePath), 'changeset-commit.mjs'));
        fs.copyFileSync(path.join(REPO_ROOT, '.changeset', 'config.json'), path.join(fixtureRoot, '.changeset', 'config.json'));
        fs.symlinkSync(path.join(REPO_ROOT, 'node_modules'), path.join(fixtureRoot, 'node_modules'),
            process.platform === 'win32' ? 'junction' : 'dir');
        fs.writeFileSync(path.join(fixtureRoot, '.gitignore'), 'node_modules/\n');
        fs.writeFileSync(path.join(fixtureRoot, 'package.json'), JSON.stringify({ name: 'release-prepare-fixture', private: true }));
        fs.writeFileSync(path.join(fixtureRoot, 'pnpm-workspace.yaml'), 'packages:\n  - packages/*\n  - apps/*\n');
        fs.writeFileSync(path.join(fixtureRoot, 'apps', 'docs', 'package.json'), JSON.stringify({ name: 'docs', version: '0.2.0', private: true }));
        const uiManifest = path.join(fixtureRoot, 'packages', 'ui', 'package.json');
        const uiPackageName = 'brutx-ui-fixture';
        const readPackage = name => JSON.parse(fs.readFileSync(path.join(fixtureRoot, 'packages', name, 'package.json'), 'utf-8'));
        fs.writeFileSync(uiManifest, JSON.stringify({ name: uiPackageName, version: '0.2.0' }, null, 2));
        fs.writeFileSync(path.join(fixtureRoot, 'packages', 'cli', 'package.json'), JSON.stringify({ name: 'brutx-vue', version: '0.2.0' }, null, 2));
        const cliChangeset = path.join(fixtureRoot, '.changeset', 'cli-fix.md');
        fs.writeFileSync(cliChangeset, '---\n"brutx-vue": patch\n---\n更新 CLI。\n');
        fs.writeFileSync(path.join(fixtureRoot, 'CHANGELOG.md'), '# 更新日志\n');
        fs.writeFileSync(path.join(fixtureRoot, 'apps', 'docs', 'guide', 'changelog.md'), '## 最新版本\n\nold\n\n## 历史归档版本\n');
        fs.writeFileSync(path.join(archiveDir, 'index.md'), '# 归档版本\n\n## 归档列表\n');
        for (const version of ['0.0.1', '0.0.2', '0.0.3']) {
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

        installFakePnpm(binDir, `
const { execFileSync } = require('node:child_process');
const { writeFileSync } = require('node:fs');
const path = require('node:path');
const root = process.cwd();
if (process.argv[2] === 'version-packages') {
    execFileSync(process.execPath, [${JSON.stringify(CHANGESETS_CLI)}, 'version'], { cwd: root, stdio: 'inherit' });
} else if (process.argv[2] === 'changelog') {
    writeFileSync(path.join(root, 'CHANGELOG.md'), '# 更新日志\\n\\n## [0.2.1]\\n');
    writeFileSync(path.join(root, 'apps', 'docs', 'changelog', 'v0.0.4.md'), '# v0.0.4\\n');
    writeFileSync(path.join(root, 'apps', 'docs', 'changelog', 'index.md'), '# 归档版本\\n\\n## 归档列表\\n\\n* [v0.0.4](./v0.0.4.md)\\n');
    writeFileSync(path.join(root, 'apps', 'docs', 'guide', 'changelog.md'), '## 最新版本\\n\\n0.2.1\\n\\n## 历史归档版本\\n');
} else {
    throw new Error('Unexpected pnpm command: ' + process.argv[2]);
}
`);

        const prepare = (...args) => spawnSync(process.execPath, [preparePath, ...args], {
            cwd: fixtureRoot,
            encoding: 'utf-8',
            env: { ...process.env, PATH: `${binDir}${path.delimiter}${process.env.PATH ?? ''}` },
        });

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
        git(['commit', '--quiet', '-m', 'declare UI release']);
        const combinedHead = git(['rev-parse', 'HEAD']);
        git(['tag', 'v0.2.1', cliOnlyHead]);
        const existingTag = prepare();
        assert.equal(existingTag.status, 1, `${existingTag.stdout}\n${existingTag.stderr}`);
        assert.match(existingTag.stderr, /v0.2.1 已存在/);
        assert.equal(git(['rev-parse', 'HEAD']), combinedHead);
        assert.ok(fs.existsSync(cliChangeset));
        assert.ok(fs.existsSync(uiChangeset));
        assert.equal(git(['status', '--short']), '');
        git(['tag', '-d', 'v0.2.1']);

        const dryRun = prepare('--dry-run');
        assert.equal(dryRun.status, 0, `${dryRun.stdout}\n${dryRun.stderr}`);
        assert.match(dryRun.stdout, /计划发行 tag v0.2.1/);
        assert.equal(git(['rev-parse', 'HEAD']), combinedHead);
        assert.equal(git(['status', '--short']), '');

        const unrelatedPath = path.join(archiveDir, 'research-note.md');
        fs.writeFileSync(unrelatedPath, 'Keep this local note out of the release commit.\n');
        const result = prepare();
        assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
        assert.equal(fs.existsSync(cliChangeset), false);
        assert.equal(fs.existsSync(uiChangeset), false);
        for (const name of ['ui', 'cli']) {
            assert.equal(readPackage(name).version, '0.2.1');
        }

        const committedPaths = execFileSync('git', ['diff-tree', '--no-commit-id', '--name-only', '-r', 'HEAD'], {
            cwd: fixtureRoot,
            encoding: 'utf-8',
        }).trim().split('\n');
        assert.ok(committedPaths.includes('apps/docs/changelog/v0.0.4.md'));
        assert.ok(committedPaths.includes('apps/docs/changelog/index.md'));
        assert.ok(committedPaths.includes('CHANGELOG.md'));
        assert.ok(committedPaths.includes('apps/docs/guide/changelog.md'));
        assert.equal(committedPaths.includes('apps/docs/changelog/research-note.md'), false);
        assert.equal(fs.readFileSync(path.join(archiveDir, 'v0.0.4.md'), 'utf-8'), '# v0.0.4\n');
        assert.equal(execFileSync('git', ['status', '--short'], { cwd: fixtureRoot, encoding: 'utf-8' }).trim(), '?? apps/docs/changelog/research-note.md');

        fs.writeFileSync(uiManifest, JSON.stringify({ ...readPackage('ui'), dependencies: { 'brutx-vue': 'workspace:^' } }, null, 2));
        fs.writeFileSync(cliChangeset, '---\n"brutx-vue": minor\n---\n更新 CLI。\n');
        const changesetDir = path.dirname(cliChangeset);
        const prereleaseState = path.join(changesetDir, 'pre.json');
        const previouslyReleased = path.join(changesetDir, 'previous-ui.md');
        fs.writeFileSync(previouslyReleased, `---\n"${uiPackageName}": minor\n---\n已处理的 UI 声明。\n`);
        fs.writeFileSync(prereleaseState, JSON.stringify({ mode: 'pre', tag: 'beta', changesets: ['previous-ui'] }));
        git(['add', '--', '.changeset', 'packages/ui/package.json']);
        git(['commit', '--quiet', '-m', 'declare prerelease']);
        const prereleaseHead = git(['rev-parse', 'HEAD']);
        const prereleasePreview = prepare('--dry-run');
        assert.equal(prereleasePreview.status, 0, `${prereleasePreview.stdout}\n${prereleasePreview.stderr}`);
        assert.match(prereleasePreview.stdout, /计划发行 tag v0\.2\.2-beta\.0/);
        assert.equal(git(['rev-parse', 'HEAD']), prereleaseHead);
        assert.equal(git(['status', '--short', '--untracked-files=no']), '');

        const prereleaseResult = prepare();
        assert.equal(prereleaseResult.status, 0, `${prereleaseResult.stdout}\n${prereleaseResult.stderr}`);
        assert.equal(readPackage('ui').version, '0.2.2-beta.0');
        assert.equal(readPackage('cli').version, '0.3.0-beta.0');
        assert.ok(fs.existsSync(path.join(changesetDir, 'pre', 'previous-ui.md')));
        assert.ok(fs.existsSync(path.join(changesetDir, 'pre', 'cli-fix.md')));
        assert.equal(git(['status', '--short', '--untracked-files=no']), '');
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
