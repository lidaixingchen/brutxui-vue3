import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { changelogSections } from '../changelog-markdown.mjs';
import { extractReleaseNotes, parseReleaseSection } from '../extract-release-notes.mjs';

test('按文档标题提取缩进版本并跳过代码示例中的标题', () => {
    const content = [
        '~~~md', '## [1.2.3](https://example.test/fake)', '~~~', '',
        '##[1.2.3](https://example.test/missing-space)', '',
        '  ## [1.2.3](https://example.test/new)', '', '新版本', '',
        '```markdown', '## [1.2.2](https://example.test/fake-old)', '## 归档版本', '```', '',
        '    ## [1.2.2](https://example.test/fake-code)', '',
        '当前版本末尾', '',
        '   ## [1.2.2](https://example.test/old)', '', '旧版本', '',
    ].join('\r\n');
    const current = parseReleaseSection(content, 'v1.2.3');
    assert.equal(current.compareUrl, 'https://example.test/new');
    assert.match(current.body, /fake-code/);
    assert.match(current.body, /当前版本末尾$/);
    assert.equal(parseReleaseSection(content, '1.2.2').body, '旧版本');
});

test('破坏性变更的迁移正文在根日志、文档、归档和发行说明中保持完整', () => {
    const root = mkdtempSync(path.join(os.tmpdir(), 'brutx-migration-changelog-'));
    const scripts = path.join(root, 'scripts', 'release');
    const guide = path.join(root, 'apps', 'docs', 'guide', 'changelog.md');
    const read = name => readFileSync(path.join(root, name), 'utf-8');
    const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf-8' }).trim();
    const runChangelog = (version, base) => execFileSync(process.execPath, [
        path.join(scripts, 'generate-changelog.mjs'), '--version', version, '--from', base,
    ], { cwd: root, encoding: 'utf-8' });

    try {
        mkdirSync(scripts, { recursive: true });
        mkdirSync(path.dirname(guide), { recursive: true });
        mkdirSync(path.join(root, 'apps', 'docs', 'changelog'), { recursive: true });
        for (const file of ['generate-changelog.mjs', 'changelog-sections.mjs', 'changelog-markdown.mjs']) {
            copyFileSync(new URL(`../${file}`, import.meta.url), path.join(scripts, file));
        }
        writeFileSync(guide, '~~~md\n## 最新版本\n## 历史归档版本\n~~~\n\n## 最新版本\n\n初始正文\n\n## 历史归档版本\n');
        writeFileSync(path.join(root, 'apps', 'docs', 'changelog', 'index.md'),
            '~~~md\n## 归档列表\n\n索引示例\n~~~\n\n## 归档列表\n\n');
        const priorVersions = ['0.1.2', '0.1.1', '0.1.0'].map(version =>
            `## [${version}](https://example.test/${version}) - 2026-01-01\n\n${version} 正文\n\n`).join('');
        writeFileSync(path.join(root, 'CHANGELOG.md'), [
            '# 更新日志', '', '## [Unreleased]', '',
            '~~~md', '## [6.0.0](https://example.test/unreleased)', '~~~', '',
            priorVersions + '## 归档版本', '',
            '> 以下版本已归档，点击版本号查看完整变更记录：', '',
        ].join('\n'));
        git('init', '--quiet');
        git('config', 'user.name', 'Release Fixture');
        git('config', 'user.email', 'release@example.test');
        git('config', 'commit.gpgsign', 'false');
        git('config', 'core.hooksPath', path.join(root, '.git', 'hooks'));
        git('commit', '--quiet', '--allow-empty', '-m', 'fixture baseline');
        const base = git('rev-parse', 'HEAD');

        git('commit', '--quiet', '--allow-empty', '-m', 'fix(ui)!: 更新公开成员', '-m', '普通的破坏性提交正文');
        git('commit', '--quiet', '--allow-empty', '-m', 'fix(ui): 恢复公开接口', '-m',
            'BREAKING-CHANGE: 调用方需要确认参数。\n\n旧版本的实现细节');
        git('commit', '--quiet', '--allow-empty', '-m', 'fix(ui): 完善交互行为', '-m', [
            '    BREAKING CHANGE: 缩进示例', '',
            '普通提交正文', '', '~~~md', 'BREAKING CHANGE: 代码里的标记', '~~~', '', 'Migration:', '', '普通提交中的迁移标记',
        ].join('\n'));

        const migration = [
            '    const indented = <Widget>', '',
            '#### 迁移组件', '',
            '升级前使用 <OldWidget>。', '',
            '```ts',
            'const before: Promise<string> = oldWidget()',
            'const literal = `$& $1 <Widget>`',
            'Refs: 围栏中的文本',
            '```', '',
            '升级后使用新接口。', '',
            '~~~md',
            '## [7.0.0](https://example.test/version) - 2026-01-01',
            '## 归档版本',
            '点击版本号查看完整变更记录：',
            '## 历史归档版本',
            'BREAKING CHANGE: 围栏示例',
            '~~~', '',
            '  ## [8.0.0](https://example.test/example) - 2026-01-01', '',
            '**自动迁移可行性**：公开参数需要确认。',
        ];
        const message = [
            'BREAKING CHANGE: 组件入口迁移。', '适用于公开入口。', '',
            '实现过程详情', '', 'Migration:', '', ...migration, '',
            'Refs:#12', 'Co-authored-by: Contributor <dev@example.test>', '    尾注续行',
        ];
        git('commit', '--quiet', '--allow-empty', '-m', 'fix(release): 交付公开入口迁移说明', '-m', message.join('\n'));
        git('commit', '--quiet', '--allow-empty', '-m', 'fix(ui)!: 交付设置迁移', '-m', [
            'Migration:', '', 'Use the following settings.', 'Before: old', 'After: new',
        ].join('\n'));
        git('commit', '--quiet', '--allow-empty', '-m', 'fix(ui)!: 交付升级步骤', '-m', [
            'Migration:', '', 'Use the new option.', 'Refs: #13',
        ].join('\n'));
        runChangelog('0.2.0', base);

        const rootLog = read('CHANGELOG.md');
        const latestGuide = read(path.relative(root, guide));
        const releaseNotes = extractReleaseNotes('0.2.0', root);
        const expectedMigration = migration.map(line => line && `  ${line.replace('<OldWidget>', '&lt;OldWidget&gt;')}`).join('\n');
        for (const content of [rootLog, latestGuide, releaseNotes]) {
            assert.ok(content.includes(expectedMigration), content);
            assert.match(content, /  组件入口迁移。\n  适用于公开入口。/);
            assert.match(content, /  调用方需要确认参数。/);
            assert.match(content, /Use the following settings\.\n  Before: old\n  After: new/);
            assert.match(content, /Use the new option\.\n  Refs: #13/);
            assert.doesNotMatch(content, /普通的破坏性提交正文|旧版本的实现细节|普通提交正文|普通提交中的迁移标记|缩进示例|实现过程详情|Refs:#12|Co-authored-by:|尾注续行/);
        }
        assert.match(releaseNotes, /### 🐛 Bug Fixes\n\n\* \*\*ui:\*\* 完善交互行为/);
        assert.match(releaseNotes, /\*\*Full Changelog\*\*/);
        assert.deepEqual(changelogSections(rootLog).flatMap(({ version }) => version ?? []), ['Unreleased', '0.2.0', '0.1.2', '0.1.1']);
        assert.deepEqual(changelogSections(latestGuide).flatMap(({ version }) => version ?? []), ['0.2.0', '0.1.2', '0.1.1']);
        assert.match(read('apps/docs/changelog/v0.1.0.md'), /0\.1\.0 正文/);
        assert.match(read('apps/docs/changelog/index.md'), /索引示例\n~~~\n\n## 归档列表\n\n\* \*\*\[v0\.1\.0\]/);

        for (const version of ['0.3.0', '0.4.0', '0.5.0']) {
            const previous = git('rev-parse', 'HEAD');
            git('commit', '--quiet', '--allow-empty', '-m', 'fix(ui): 发布后续版本');
            runChangelog(version, previous);
        }

        const archived = read('apps/docs/changelog/v0.2.0.md');
        assert.ok(archived.includes(expectedMigration));
        const finalRootLog = read('CHANGELOG.md');
        assert.doesNotMatch(finalRootLog, /#### 迁移组件/);
        assert.deepEqual(changelogSections(finalRootLog).flatMap(({ version }) => version ?? []), ['Unreleased', '0.5.0', '0.4.0', '0.3.0']);
        assert.match(finalRootLog, /\* \*\*\[0\.2\.0\]\(apps\/docs\/changelog\/v0\.2\.0\.md\)/);
        assert.match(read('apps/docs/changelog/index.md'), /\* \*\*\[v0\.2\.0\]\(\.\/v0\.2\.0\.md\)/);
        assert.deepEqual(changelogSections(read(path.relative(root, guide))).flatMap(({ version }) => version ?? []), ['0.5.0', '0.4.0', '0.3.0']);
        assert.equal(extractReleaseNotes('0.2.0', root), releaseNotes);
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});

test('显式日期、起始引用和作用域可以重算同一版本日志', () => {
    const root = mkdtempSync(path.join(os.tmpdir(), 'brutx-explicit-changelog-'));
    const scripts = path.join(root, 'scripts', 'release');
    const rootPath = path.join(root, 'CHANGELOG.md');
    const guide = path.join(root, 'apps', 'docs', 'guide', 'changelog.md');
    const readRoot = () => readFileSync(rootPath, 'utf-8');
    const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf-8' }).trim();
    const commit = message => git('commit', '--quiet', '--allow-empty', '-m', message);
    const version = '1.1.0+candidate.2';
    const previousVersion = '1.0.0+build.1';
    const betaVersion = '1.1.0-beta.0+build.1';
    const rcVersion = '1.1.0-rc.0+build.2';
    const runForVersion = (target, ...args) => execFileSync(process.execPath, [
        path.join(scripts, 'generate-changelog.mjs'), '--version', target, ...args,
    ], { cwd: root, encoding: 'utf-8' });
    const run = (...args) => runForVersion(version, ...args);

    try {
        mkdirSync(scripts, { recursive: true });
        mkdirSync(path.dirname(guide), { recursive: true });
        for (const file of ['generate-changelog.mjs', 'changelog-sections.mjs', 'changelog-markdown.mjs']) {
            copyFileSync(new URL(`../${file}`, import.meta.url), path.join(scripts, file));
        }
        git('init', '--quiet');
        git('config', 'user.name', 'Release Fixture');
        git('config', 'user.email', 'release@example.test');
        git('config', 'commit.gpgsign', 'false');
        git('config', 'core.hooksPath', path.join(root, '.git', 'hooks'));
        commit('chore: 初始版本');
        git('tag', `v${previousVersion}`);
        commit('feat(ui): 增加首个示例');
        git('tag', `v${betaVersion}`);
        commit('fix(cli): 修订参数示例');
        git('tag', `v${rcVersion}`);
        commit('fix(ui): 修订组件示例');
        git('tag', '-a', `v${version}`, '-m', '正式发行');

        const rcNotes = runForVersion(rcVersion, '--dry-run');
        assert.ok(rcNotes.includes(`/compare/v${betaVersion}...v${rcVersion}`));
        assert.match(rcNotes, /修订参数示例/);
        assert.doesNotMatch(rcNotes, /增加首个示例/);

        const unreleased = '## [Unreleased](https://example.test/unreleased)\n\n手写的待发布说明。';
        const manual = '## [使用说明](https://example.test/manual)\n\n手写的发布指南。';
        const previous = `## [${previousVersion}](https://example.test/old) - 2026-01-01\n\n上一版正文。\n`;
        writeFileSync(rootPath, ['# 更新日志', unreleased,
            `## [${version}](https://example.test/old-range) - 2026-02-01\n\n待重算的正文。`,
            manual, previous].join('\n\n'));
        writeFileSync(guide, ['## 最新版本', manual, previous.trimEnd(), '## 历史归档版本\n'].join('\n\n'));

        run('--date', '2026-03-01');
        const dated = readRoot();
        assert.ok(dated.includes(`/compare/v${previousVersion}...v${version}) - 2026-03-01`));
        assert.match(dated, /增加首个示例/);
        assert.doesNotMatch(dated, /待重算的正文/);

        run('--from', `v${betaVersion}`);
        const rebased = readRoot();
        assert.ok(rebased.includes(`/compare/v${betaVersion}...v${version}) - 2026-03-01`));
        assert.doesNotMatch(rebased, /增加首个示例/);

        const scopeArguments = ['--from', `v${betaVersion}`, '--scope', 'ui'];
        run(...scopeArguments);
        const scoped = readRoot();
        assert.match(scoped, /修订组件示例/);
        assert.doesNotMatch(scoped, /修订参数示例/);
        assert.ok(scoped.includes(unreleased));
        assert.ok(scoped.endsWith(`${manual}\n\n${previous}`));
        assert.equal(changelogSections(scoped).filter(section => section.version === version).length, 1);
        const scopedGuide = readFileSync(guide, 'utf-8');
        assert.ok(scopedGuide.includes(manual));
        assert.deepEqual(changelogSections(scopedGuide).map(section => section.version), [version, previousVersion]);
        assert.match(extractReleaseNotes(version, root), /修订组件示例/);
        run(...scopeArguments);
        assert.equal(readRoot(), scoped);
        assert.equal(readFileSync(guide, 'utf-8'), scopedGuide);
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});
