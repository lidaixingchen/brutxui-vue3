import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    ARCHIVE_TITLE, UNRELEASED_TITLE, changelogSections, levelTwoSections, markdownLines, trimBlankLines,
} from './changelog-markdown.mjs';
import { BREAKING_SECTION_LABEL, SECTION_ORDER } from './changelog-sections.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const REPO_URL = 'https://github.com/lidaixingchen/brutxui-vue3';

const TYPE_LABELS = {
    feat: '✨ Features',
    fix: '🐛 Bug Fixes',
    docs: '📝 Documentation',
    style: '🎨 Styles',
    refactor: '♻️ Code Refactoring',
    perf: '⚡ Performance',
    test: '✅ Tests',
    build: '📦 Build',
    ci: '🔧 CI',
    chore: '🧹 Chores',
    revert: '⏪ Reverts',
};

// 单一数据源校验：TYPE_LABELS 的标签必须全部被 SECTION_ORDER 收录，
// 否则该分类会被兜底逻辑静默追加到末尾、偏离固定顺序且无告警
for (const label of Object.values(TYPE_LABELS)) {
    if (!SECTION_ORDER.includes(label)) {
        throw new Error(`CHANGELOG 标签「${label}」未收录于 SECTION_ORDER，请同步更新 changelog-sections.mjs`);
    }
}

const EXCLUDED_TYPES = ['release', 'RELEASING'];

const COMMIT_PATTERN = /^(\w+)(?:\(([^)]+)\))?\s*(!)?\s*:\s*(.+)$/;
const BREAKING_CHANGE_PATTERN = /^BREAKING[ -]CHANGE:[ \t]*(.*)$/;
const MIGRATION_MARKER = 'Migration:';
const COMMIT_DETAIL_INDENT = '  ';
const MAX_LIVE_VERSIONS = 3;
const STABLE_VERSION = /^\d+\.\d+\.\d+$/;
const TRAILER_LINE = /^[\w-]+[ \t]*:/;
const TRAILER_CONTINUATION = /^[ \t]+\S/;

function migrationText(lines, migrationIndex, commitMessage) {
    if (migrationIndex === -1) return '';

    const migration = lines.slice(migrationIndex + 1);
    const lastSeparator = migration.findLastIndex(({ line, code }) => !code && !line.trim());
    const footer = migration.slice(lastSeparator + 1);
    // Git 可在混合段落中识别尾注。先确认末段全部是尾注或续行，再由 Git 核验。
    if (footer.length && TRAILER_LINE.test(footer[0].line) &&
        footer.every(({ line, fenced }) => !fenced && (TRAILER_LINE.test(line) || TRAILER_CONTINUATION.test(line))) &&
        git(['interpret-trailers', '--parse', '--no-divider'], commitMessage)) {
        return trimBlankLines(migration.slice(0, lastSeparator).map(({ line }) => line).join('\n'));
    }

    return trimBlankLines(migration.map(({ line }) => line).join('\n'));
}

function parseBreakingDetails(subject, body) {
    const lines = [...markdownLines(body)];
    const breakingIndex = lines.findIndex(({ line, code }) => !code && BREAKING_CHANGE_PATTERN.test(line));
    const migrationIndex = lines.findIndex(({ line, code }) => !code && line === MIGRATION_MARKER);
    const summary = [];
    if (breakingIndex !== -1) {
        const [first, ...rest] = lines.slice(breakingIndex);
        summary.push(first.line.match(BREAKING_CHANGE_PATTERN)[1]);
        for (const { line, code } of rest) {
            if (code || !line.trim() || line === MIGRATION_MARKER) break;
            summary.push(line);
        }
    }

    const migration = migrationText(lines, migrationIndex, `${subject}\n\n${body}\n`);
    return {
        hasBreakingMarker: breakingIndex !== -1,
        details: [summary.join('\n').trim(), migration].filter(Boolean).join('\n\n'),
    };
}

function getArgValue(flag) {
    const index = process.argv.indexOf(flag);
    if (index === -1 || index + 1 >= process.argv.length) return null;
    return process.argv[index + 1];
}

function git(args, input) {
    const result = spawnSync('git', args, { cwd: repoRoot, encoding: 'utf-8', input });
    if (result.error || result.status !== 0) return null;
    return result.stdout.trim();
}

function getLatestTag() {
    return git(['describe', '--tags', '--abbrev=0']);
}

function getPreviousTag(currentTag) {
    return git(['describe', '--tags', '--abbrev=0', `${currentTag}^`]);
}

function resolveHeadSha() {
    return git(['rev-parse', 'HEAD']);
}

function resolveTagSha(tag) {
    // annotated tag 需要解引用到 commit；^{commit} 对轻量级 tag 也安全
    return git(['rev-parse', `${tag}^{commit}`]);
}

function getVersionFromPackageJson() {
    const pkgPath = path.join(repoRoot, 'packages', 'ui', 'package.json');
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'));
    return pkg.version;
}

function getCommitsBetween(fromRef, toRef) {
    const range = `${fromRef}..${toRef}`;
    const raw = git(['log', range, '--format=%H%x1f%s%x1f%b%x1f%an%x1f%ae%x1e']);
    if (!raw) return [];
    return raw.split('\x1e').filter(Boolean);
}

function parseCommit(line) {
    const [rawHash = '', rawSubject = '', rawBody = '', rawAuthor = '', rawEmail = ''] = line.split('\x1f');
    const hash = rawHash.trim();
    const subject = rawSubject.trim();
    const body = rawBody.trimEnd();
    const author = rawAuthor.trim();
    const email = rawEmail.trim();

    const match = subject ? subject.match(COMMIT_PATTERN) : null;

    if (!match) {
        return {
            hash,
            type: 'chore',
            scope: null,
            subject: subject || '脏提交或无法解析的空提交',
            body,
            author,
            email,
            isBreaking: false,
            isChore: true,
        };
    }

    const [, type, scope, breakingMark, description] = match;
    const { hasBreakingMarker, details } = parseBreakingDetails(subject, body);
    const isBreaking = breakingMark === '!' || hasBreakingMarker;

    return {
        hash,
        type,
        scope: scope || null,
        subject: description,
        body,
        author,
        email,
        isBreaking,
        breakingDetails: isBreaking ? details : '',
        isChore: type === 'chore',
    };
}

function categorize(commits) {
    const categories = new Map();

    for (const commit of commits) {
        if (commit.isBreaking) {
            if (!categories.has(BREAKING_SECTION_LABEL)) {
                categories.set(BREAKING_SECTION_LABEL, []);
            }
            categories.get(BREAKING_SECTION_LABEL).push(commit);
            continue;
        }

        const label = TYPE_LABELS[commit.type] || '🧹 Chores';
        if (!categories.has(label)) {
            categories.set(label, []);
        }
        categories.get(label).push(commit);
    }

    return categories;
}

// 转义裸尖括号为 HTML 实体，避免 markdown-it 的 html:true 把 `Promise<boolean>` 之类
// 当作未闭合 HTML 标签（会破坏 VitePress/Vue 模板构建）。反引号代码内的尖括号保持原样。
function escapeBareAngles(text) {
    return [...markdownLines(text)]
        .map(({ line, code }) => code ? line : escapeInlineAngles(line))
        .join('\n');
}

function escapeInlineAngles(text) {
    return text
        .split('`')
        .map((part, index) => (index % 2 === 0 ? part.replace(/</g, '&lt;').replace(/>/g, '&gt;') : part))
        .join('`');
}

function renderMarkdown(version, date, categories, compareBase) {
    const lines = [];
    const compareEnd = `v${version}`;
    lines.push(`## [${version}](${REPO_URL}/compare/${compareBase}...${compareEnd}) - ${date}`);
    lines.push('');

    function renderCommit(commit) {
        const scope = commit.scope ? `**${commit.scope}:** ` : '';
        const header = `* ${scope}${escapeInlineAngles(commit.subject)} ([${commit.hash.slice(0, 7)}](${REPO_URL}/commit/${commit.hash}))`;
        if (!commit.breakingDetails) return [header];

        const details = escapeBareAngles(commit.breakingDetails).split('\n')
            .map(line => line.trim() ? COMMIT_DETAIL_INDENT + line : '');
        return [header, '', ...details, ''];
    }

    for (const label of SECTION_ORDER) {
        const commits = categories.get(label);
        if (!commits) continue;

        lines.push(`### ${label}`);
        lines.push('');
        for (const commit of commits) {
            lines.push(...renderCommit(commit));
        }
        lines.push('');
    }

    // 兜底：SECTION_ORDER 未收录的分类（理论上不出现）追加在末尾，保持原相对顺序
    for (const [label, commits] of categories) {
        if (SECTION_ORDER.includes(label)) continue;

        lines.push(`### ${label}`);
        lines.push('');
        for (const commit of commits) {
            lines.push(...renderCommit(commit));
        }
        lines.push('');
    }

    return lines.join('\n');
}

function stripUnreleasedSection(content) {
    const section = changelogSections(content).find(({ unreleased }) => unreleased);
    return section ? content.slice(0, section.start) + content.slice(section.end) : content;
}

function insertArchiveLink(content, section, link, descriptionEnd = '') {
    if (!section) return content;

    const body = content.slice(section.bodyStart, section.end);
    const lines = [...markdownLines(body)];
    if (lines.some(({ line, code }) => !code && line === link)) return content;

    const description = descriptionEnd && lines.find(({ line, code }) => !code && line.endsWith(descriptionEnd));
    const offset = description?.end ?? 0;
    const remaining = body.slice(offset).replace(/^(?:[ \t]*\r?\n)+/, '');
    return content.slice(0, section.bodyStart + offset) + `\n${link}\n${remaining}` + content.slice(section.end);
}

function archiveOldestVersion(fullContent) {
    const sections = changelogSections(fullContent);
    const versions = sections.filter(({ version, date }) => STABLE_VERSION.test(version) && date);
    if (versions.length <= MAX_LIVE_VERSIONS) return fullContent;

    const oldest = versions[MAX_LIVE_VERSIONS];
    const { version, date } = oldest;
    const docsChangelogDir = path.join(repoRoot, 'apps/docs/changelog');
    const docsIndexPath = path.join(docsChangelogDir, 'index.md');
    const archivePath = path.join(docsChangelogDir, `v${version}.md`);

    mkdirSync(docsChangelogDir, { recursive: true });
    const archiveText = escapeBareAngles(trimBlankLines(fullContent.slice(oldest.start, oldest.end)));
    writeFileSync(archivePath, `# v${version}\n\n> [← 返回主 CHANGELOG](../guide/changelog.md)\n\n${archiveText}\n`, 'utf-8');
    console.log(`[Archive] 自动归档旧版本至: apps/docs/changelog/v${version}.md`);

    const cleanedBody = fullContent.slice(0, oldest.start) + fullContent.slice(oldest.end);
    const rootLink = `* **[${version}](apps/docs/changelog/v${version}.md)** - ${date}`;
    const archiveSection = changelogSections(cleanedBody).find(({ title }) => title === ARCHIVE_TITLE);
    const descriptionEnd = '点击版本号查看完整变更记录：';
    const archiveDescription = `> 以下版本已归档至 [apps/docs/changelog/](apps/docs/changelog/)，${descriptionEnd}`;
    const updatedContent = archiveSection
        ? insertArchiveLink(cleanedBody, archiveSection, rootLink, descriptionEnd)
        : `${cleanedBody.trimEnd()}\n\n## ${ARCHIVE_TITLE}\n\n${archiveDescription}\n\n${rootLink}\n`;

    const docsListTitle = '归档列表';
    const indexContent = existsSync(docsIndexPath)
        ? readFileSync(docsIndexPath, 'utf-8')
        : `# ${ARCHIVE_TITLE}\n\n> 本页面汇总了所有已归档的历史版本日志。\n\n## ${docsListTitle}\n\n`;
    const docsList = levelTwoSections(indexContent).find(({ title }) => title === docsListTitle);
    const docsLink = `* **[v${version}](./v${version}.md)** - ${date}`;
    const updatedIndex = insertArchiveLink(indexContent, docsList, docsLink);
    if (updatedIndex !== indexContent) {
        writeFileSync(docsIndexPath, updatedIndex, 'utf-8');
        console.log('[Archive] 自动更新文档站归档索引: apps/docs/changelog/index.md');
    }

    return archiveOldestVersion(updatedContent);
}

function syncDocsChangelogGuide(changelogContent) {
    const guidePath = path.join(repoRoot, 'apps/docs/guide/changelog.md');
    const sections = changelogSections(changelogContent);
    const firstVersion = sections.find(({ version }) => STABLE_VERSION.test(version));
    if (!firstVersion) {
        console.warn('[Docs] 根 CHANGELOG 无版本段落，跳过 guide 同步');
        return;
    }
    const archive = sections.find(({ title }) => title === ARCHIVE_TITLE);
    const latestVersions = escapeBareAngles(trimBlankLines(changelogContent.slice(firstVersion.start, archive?.start)));

    if (!existsSync(guidePath)) {
        console.warn('[Docs] apps/docs/guide/changelog.md 不存在，跳过同步');
        return;
    }
    const guide = readFileSync(guidePath, 'utf-8');
    const guideSections = levelTwoSections(guide);
    const latest = guideSections.find(({ title }) => title === '最新版本');
    const history = guideSections.find(({ title, start }) => title === '历史归档版本' && start > latest?.start);
    if (!latest || !history) {
        console.warn('[Docs] guide/changelog.md 缺少「## 最新版本 / ## 历史归档版本」锚点，跳过同步（需先按模板迁移）');
        return;
    }
    writeFileSync(guidePath, `${guide.slice(0, latest.bodyStart)}\n${latestVersions}\n\n${guide.slice(history.start)}`, 'utf-8');
    console.log('[Docs] 已同步 apps/docs/guide/changelog.md 最新版本段');
}

function prependToChangelog(newEntry, version) {
    const changelogPath = path.join(repoRoot, 'CHANGELOG.md');
    const defaultHeader =
        '# 更新日志\n\n' +
        '根 `CHANGELOG.md` 仅保留**最近 3 个版本**的完整变更记录，历史版本详见[归档版本](#归档版本)。\n\n';

    const unreleasedEntry =
        `## [${UNRELEASED_TITLE}](${REPO_URL}/compare/v${version}...HEAD)\n\n`;

    try {
        let finalChangelogContent = '';
        if (existsSync(changelogPath)) {
            const existing = stripUnreleasedSection(readFileSync(changelogPath, 'utf-8'));
            const [firstSection] = changelogSections(existing);
            const header = firstSection ? existing.slice(0, firstSection.start) : defaultHeader;
            const contentWithoutHeader = firstSection ? existing.slice(firstSection.start) : existing;
            
            // 拼出带有新 Entry 的完整内容
            const fullContent = header + unreleasedEntry + newEntry + '\n' + contentWithoutHeader;
            // 触发自动归档裁剪
            finalChangelogContent = archiveOldestVersion(fullContent);
        } else {
            const fullContent = defaultHeader + unreleasedEntry + newEntry;
            finalChangelogContent = archiveOldestVersion(fullContent);
        }
        
        writeFileSync(changelogPath, finalChangelogContent, 'utf-8');
        // 同步文档站版本历史页（与根 CHANGELOG 保留的版本段保持一致）
        syncDocsChangelogGuide(finalChangelogContent);
    } catch (error) {
        console.error('Error updating CHANGELOG.md:', error instanceof Error ? error.message : String(error));
        process.exit(1);
    }
}

function resolveFromTag(currentTag) {
    // 优先级：当前版本对应的 tag 存在 → 取上一个 tag；否则用最新 tag
    const currentTagSha = resolveTagSha(currentTag);
    if (currentTagSha) {
        return getPreviousTag(currentTag);
    }
    return getLatestTag();
}

function main() {
    const isDryRun = process.argv.includes('--dry-run');
    // 仅同步文档站版本历史页（不生成新条目）：迁移/修复 apps/docs/guide/changelog.md 用
    if (process.argv.includes('--sync-guide-only')) {
        // dry-run 语义：只打印不写盘，与正常预检流程一致
        if (isDryRun) {
            console.log('[Dry-run] 跳过 guide 同步（--sync-guide-only 与 --dry-run 组合以只读为准）');
            process.exit(0);
        }
        const changelogPath = path.join(repoRoot, 'CHANGELOG.md');
        if (!existsSync(changelogPath)) {
            console.error(`Error: ${changelogPath} 不存在`);
            process.exit(1);
        }
        syncDocsChangelogGuide(readFileSync(changelogPath, 'utf-8'));
        process.exit(0);
    }
    const explicitFrom = getArgValue('--from');
    const explicitVersion = getArgValue('--version');
    const explicitDate = getArgValue('--date');
    const scopeFilter = getArgValue('--scope');

    const version = explicitVersion || getVersionFromPackageJson();
    const currentTag = `v${version}`;
    const fromTag = explicitFrom || resolveFromTag(currentTag);

    if (!fromTag) {
        console.error('Error: 无法确定起始 tag，请用 --from <tag> 显式指定（例如 --from v0.9.4）');
        process.exit(1);
    }

    const now = new Date();
    const date = explicitDate || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    // 终点：当前版本 tag 存在则用 tag，否则用 HEAD（开发中未打 tag）
    const currentTagSha = resolveTagSha(currentTag);
    const rangeEnd = currentTagSha ? currentTag : 'HEAD';

    const commits = getCommitsBetween(fromTag, rangeEnd);
    if (commits.length === 0) {
        console.log(`No commits between ${fromTag}..${rangeEnd}. Skipping changelog update.`);
        return;
    }

    const parsed = commits
        .map(parseCommit)
        .filter((c) => !EXCLUDED_TYPES.includes(c.type))
        .filter((c) => !c.isChore || c.isBreaking);

    const filtered = scopeFilter
        ? parsed.filter((c) => !c.scope || c.scope === scopeFilter)
        : parsed;

    const categorized = categorize(filtered);
    const entry = renderMarkdown(version, date, categorized, fromTag);

    if (isDryRun) {
        console.log(entry);
    } else {
        prependToChangelog(entry, version);
        console.log(`CHANGELOG.md updated with ${parsed.length} commits from ${fromTag}..${rangeEnd}.`);
    }
}

main();
