import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, lstatSync, existsSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    ARCHIVE_TITLE, RELEASE_VERSION, STABLE_VERSION, UNRELEASED_TITLE,
    changelogSections, levelTwoSections, markdownLines, trimBlankLines,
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
const TRAILER_LINE = /^[\w-]+[ \t]*:/;
const TRAILER_CONTINUATION = /^[ \t]+\S/;
const ROOT_CHANGELOG = 'CHANGELOG.md';
const GUIDE_CHANGELOG = 'apps/docs/guide/changelog.md';
const ARCHIVE_DIR = 'apps/docs/changelog';
const ARCHIVE_INDEX = `${ARCHIVE_DIR}/index.md`;
export const CHANGELOG_COMMIT_DESCRIPTION = '更新根 CHANGELOG 至 ';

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

function resolveTagSha(tag) {
    // annotated tag 需要解引用到 commit；^{commit} 对轻量级 tag 也安全
    return git(['rev-parse', '--verify', `refs/tags/${tag}^{commit}`]);
}

function getVersionFromPackageJson() {
    const pkgPath = path.join(repoRoot, 'packages', 'ui', 'package.json');
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'));
    return pkg.version;
}

function getCommitsBetween(fromRef, toRef) {
    const range = `${fromRef}..${toRef}`;
    const raw = git(['log', '--format=%H%x1f%s%x1f%b%x1f%an%x1f%ae%x1e', '--end-of-options', range, '--']);
    if (raw === null) throw new Error(`无法读取发行说明的提交范围：${range}`);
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

export function readOutput(file) {
    const target = path.join(repoRoot, file);
    const stat = lstatSync(target, { throwIfNoEntry: false });
    if (!stat) return undefined;
    if (!stat.isFile()) throw new Error(`更新日志输出路径须为普通文件：${file}`);
    return readFileSync(target, 'utf-8');
}

function addOutput(outputs, file, before, content) {
    if (before !== content) outputs.push({ file, before, content });
}

function archiveOldestVersion(fullContent, outputs, archivedVersions) {
    const sections = changelogSections(fullContent);
    const versions = sections.filter(({ version, date }) => STABLE_VERSION.test(version) && date);
    if (versions.length <= MAX_LIVE_VERSIONS) return fullContent;

    const oldest = versions[MAX_LIVE_VERSIONS];
    const { version, date } = oldest;
    const archivePath = `${ARCHIVE_DIR}/v${version}.md`;
    const before = readOutput(archivePath);
    if (before !== undefined && (!git(['ls-files', '--', archivePath]) ||
        git(['--no-optional-locks', 'status', '--porcelain', '--', archivePath]) !== '')) {
        throw new Error(`归档文件包含本地内容：${archivePath}。请先核对并提交需要保留的内容，或移开此文件，再重试。`);
    }
    const archiveText = escapeBareAngles(trimBlankLines(fullContent.slice(oldest.start, oldest.end)));
    addOutput(outputs, archivePath, before, `# v${version}\n\n> [← 返回主 CHANGELOG](../guide/changelog.md)\n\n${archiveText}\n`);
    archivedVersions.push({ version, date });

    const cleanedBody = fullContent.slice(0, oldest.start) + fullContent.slice(oldest.end);
    const rootLink = `* **[${version}](apps/docs/changelog/v${version}.md)** - ${date}`;
    const archiveSection = changelogSections(cleanedBody).find(({ title }) => title === ARCHIVE_TITLE);
    const descriptionEnd = '点击版本号查看完整变更记录：';
    const archiveDescription = `> 以下版本已归档至 [apps/docs/changelog/](apps/docs/changelog/)，${descriptionEnd}`;
    const updatedContent = archiveSection
        ? insertArchiveLink(cleanedBody, archiveSection, rootLink, descriptionEnd)
        : `${cleanedBody.trimEnd()}\n\n## ${ARCHIVE_TITLE}\n\n${archiveDescription}\n\n${rootLink}\n`;

    return archiveOldestVersion(updatedContent, outputs, archivedVersions);
}

function planArchiveIndex(outputs, archivedVersions) {
    if (archivedVersions.length === 0) return;
    const docsListTitle = '归档列表';
    const before = readOutput(ARCHIVE_INDEX);
    let index = before ?? `# ${ARCHIVE_TITLE}\n\n> 本页面汇总了所有已归档的历史版本日志。\n\n## ${docsListTitle}\n\n`;
    for (const { version, date } of archivedVersions) {
        const docsList = levelTwoSections(index).find(({ title }) => title === docsListTitle);
        index = insertArchiveLink(index, docsList, `* **[v${version}](./v${version}.md)** - ${date}`);
    }
    addOutput(outputs, ARCHIVE_INDEX, before, index);
}

function planGuide(changelogContent, outputs) {
    const sections = changelogSections(changelogContent);
    const firstVersion = sections.find(({ version }) => STABLE_VERSION.test(version));
    if (!firstVersion) {
        console.warn('[Docs] 根 CHANGELOG 无版本段落，跳过 guide 同步');
        return;
    }
    const archive = sections.find(({ title }) => title === ARCHIVE_TITLE);
    const latestVersions = sections
        .filter(({ version, start }) => RELEASE_VERSION.test(version) && start >= firstVersion.start &&
            (!archive || start < archive.start))
        .map(({ start, end }) => escapeBareAngles(trimBlankLines(changelogContent.slice(start, end))))
        .join('\n\n');

    const guide = readOutput(GUIDE_CHANGELOG);
    if (guide === undefined) {
        console.warn('[Docs] apps/docs/guide/changelog.md 不存在，跳过同步');
        return;
    }
    const guideSections = levelTwoSections(guide);
    const latest = guideSections.find(({ title }) => title === '最新版本');
    const history = guideSections.find(({ title, start }) => title === '历史归档版本' && start > latest?.start);
    if (!latest || !history) {
        console.warn('[Docs] guide/changelog.md 缺少「## 最新版本 / ## 历史归档版本」锚点，跳过同步（需先按模板迁移）');
        return;
    }
    const versionStarts = new Set(changelogSections(guide).filter(({ version }) => RELEASE_VERSION.test(version))
        .map(({ start }) => start));
    const manualSections = guideSections
        .filter(({ start }) => start >= latest.end && start < history.start && !versionStarts.has(start))
        .map(({ start, end }) => guide.slice(start, end)).join('');
    addOutput(outputs, GUIDE_CHANGELOG, guide,
        `${guide.slice(0, latest.bodyStart)}\n${latestVersions}\n\n${manualSections}${guide.slice(history.start)}`);
}

function planOutput(newEntry, version, replace = false) {
    const defaultHeader =
        '# 更新日志\n\n' +
        '根 `CHANGELOG.md` 仅保留**最近 3 个版本**的完整变更记录，历史版本详见[归档版本](#归档版本)。\n\n';

    const before = readOutput(ROOT_CHANGELOG);
    let fullContent = before ?? defaultHeader;
    const sections = changelogSections(fullContent);
    const target = sections.find(section => section.version === version);
    if (target && replace) {
        const after = fullContent.slice(target.end);
        fullContent = fullContent.slice(0, target.start) + newEntry + (after ? '\n' + after : '');
    } else if (!target) {
        const first = sections.find(({ unreleased }) => !unreleased);
        const start = first?.start ?? fullContent.length;
        const header = fullContent.slice(0, start);
        const body = fullContent.slice(start);
        const unreleased = sections.find(section => section.unreleased);
        const unreleasedHeading = `## [${UNRELEASED_TITLE}](${REPO_URL}/compare/v${version}...HEAD)\n`;
        const updatedHeader = unreleased && unreleased.start < start
            ? header.slice(0, unreleased.start) + unreleasedHeading + header.slice(unreleased.bodyStart)
            : `${trimBlankLines(header)}\n\n${unreleasedHeading}\n`;
        fullContent = updatedHeader + newEntry + (body ? '\n' + body : '');
    }

    const outputs = [];
    const archivedVersions = [];
    const finalContent = archiveOldestVersion(fullContent, outputs, archivedVersions);
    planArchiveIndex(outputs, archivedVersions);
    planGuide(finalContent, outputs);
    addOutput(outputs, ROOT_CHANGELOG, before, finalContent);
    return { outputs, archivedVersions: archivedVersions.map(({ version }) => version) };
}

export function writeChangelogOutputs(outputs) {
    for (const { file, before } of outputs) {
        if (readOutput(file) !== before) throw new Error(`生成期间更新日志文件发生改变：${file}`);
    }
    for (const { file, before, content } of outputs) {
        const target = path.join(repoRoot, file);
        mkdirSync(path.dirname(target), { recursive: true });
        writeFileSync(target, content, { encoding: 'utf-8', flag: before === undefined ? 'wx' : 'w' });
        console.log(`[CHANGELOG] 已更新 ${file}`);
    }
}

function resolveFromTag(version, rangeEnd) {
    const isStable = STABLE_VERSION.test(version);
    const eligibleVersion = isStable ? STABLE_VERSION : RELEASE_VERSION;
    const tags = git(['tag', '--list', 'v*'])?.split('\n')
        .filter(tag => eligibleVersion.test(tag.slice(1)));
    if (!tags?.length) return undefined;

    const revision = rangeEnd === 'HEAD' ? rangeEnd : `${rangeEnd}^`;
    return git(['describe', '--tags', '--abbrev=0', `--candidates=${tags.length}`,
        ...tags.map(tag => `--match=${tag}`), revision]);
}

function releaseEntry({ version, from, date, scope, allowEmpty = false }) {
    const currentTag = `v${version}`;
    const rangeEnd = resolveTagSha(currentTag) ? `refs/tags/${currentTag}` : 'HEAD';
    const fromTag = from || resolveFromTag(version, rangeEnd);

    if (!fromTag) {
        throw new Error('无法确定起始 tag，请用 --from <tag> 显式指定（例如 --from v0.9.4）');
    }

    const now = new Date();
    const releaseDate = date || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    const commits = getCommitsBetween(fromTag, rangeEnd);
    if (commits.length === 0 && !allowEmpty) {
        console.log(`No commits between ${fromTag}..${rangeEnd}. Skipping changelog update.`);
        return undefined;
    }

    const parsed = commits
        .map(parseCommit)
        .filter((c) => !EXCLUDED_TYPES.includes(c.type))
        .filter((c) => !c.isChore || c.isBreaking)
        .filter(({ type, scope, subject }) => !(type === 'docs' && !scope && subject.startsWith(CHANGELOG_COMMIT_DESCRIPTION)));

    const filtered = scope
        ? parsed.filter((c) => !c.scope || c.scope === scope)
        : parsed;

    const categorized = categorize(filtered);
    return renderMarkdown(version, releaseDate, categorized, fromTag);
}

export function planChangelog(version) {
    return planOutput(releaseEntry({ version, allowEmpty: true }), version);
}

function main() {
    const isDryRun = process.argv.includes('--dry-run');
    if (process.argv.includes('--sync-guide-only')) {
        if (isDryRun) return;
        const content = readOutput(ROOT_CHANGELOG);
        if (content === undefined) throw new Error(`${ROOT_CHANGELOG} 不存在`);
        const outputs = [];
        planGuide(content, outputs);
        writeChangelogOutputs(outputs);
        return;
    }

    const version = getArgValue('--version') || getVersionFromPackageJson();
    const from = getArgValue('--from');
    const date = getArgValue('--date');
    const scope = getArgValue('--scope');
    const replace = Boolean(from || date || scope);
    const existing = changelogSections(readOutput(ROOT_CHANGELOG) ?? '').find(section => section.version === version);
    const entry = releaseEntry({ version, from, date: date ?? existing?.date, scope, allowEmpty: replace });
    if (!entry) return;

    if (isDryRun) {
        console.log(entry);
    } else {
        writeChangelogOutputs(planOutput(entry, version, replace).outputs);
    }
}

const entryPoint = process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]);
if (entryPoint === fileURLToPath(import.meta.url)) {
    try {
        main();
    } catch (error) {
        console.error(`[CHANGELOG] ${error.message}`);
        process.exitCode = 1;
    }
}
