// 版本日志使用二级标题分段，条目正文可以包含列表、围栏和缩进代码。
const FENCE_PATTERN = /^[ \t]*(`{3,}|~{3,})(.*)$/;
const LIST_ITEM_PATTERN = /^( {0,3})(?:[*+-]|\d+[.)])[ \t]+/;
const SECTION_PATTERN = /^ {0,3}##[ \t]+(.+?)[ \t]*$/;
const VERSION_PATTERN = /^\[([^\]]+)\]\(([^)]+)\)(?:[ \t]+-[ \t]+(\d{4}-\d{2}-\d{2}))?/;
const INDENTED_CODE_WIDTH = 4;

const VERSION_CORE = /\d+\.\d+\.\d+/.source;
const VERSION_IDENTIFIERS = /[\da-zA-Z-]+(?:\.[\da-zA-Z-]+)*/.source;
const VERSION_BUILD = `(?:\\+${VERSION_IDENTIFIERS})?`;
export const STABLE_VERSION = new RegExp(`^${VERSION_CORE}${VERSION_BUILD}$`);
export const RELEASE_VERSION = new RegExp(`^${VERSION_CORE}(?:-${VERSION_IDENTIFIERS})?${VERSION_BUILD}$`);

export function* markdownLines(markdown) {
    let fence;
    let listIndent = 0;
    for (const match of markdown.matchAll(/([^\r\n]*)(?:\r?\n|$)/g)) {
        if (!match[0]) continue;

        const [rawLine, line] = match;
        const start = match.index;
        const end = start + rawLine.length;
        if (fence) {
            yield { line, start, end, code: true, fenced: true, listIndent };
            const delimiter = line.match(FENCE_PATTERN);
            if (delimiter && delimiter[1][0] === fence[0] &&
                delimiter[1].length >= fence.length && !delimiter[2].trim()) {
                fence = undefined;
            }
            continue;
        }

        const indent = line.match(/^[ \t]*/)[0]
            .replace(/\t/g, ' '.repeat(INDENTED_CODE_WIDTH)).length;
        if (line.trim() && indent < listIndent) listIndent = 0;
        const indentedCode = indent >= listIndent + INDENTED_CODE_WIDTH;
        const delimiter = indentedCode ? null : line.match(FENCE_PATTERN);
        fence = delimiter?.[1];
        const fenced = Boolean(fence);
        yield { line, start, end, code: indentedCode || fenced, fenced, listIndent };

        const listItem = !listIndent && !indentedCode && !fence && line.match(LIST_ITEM_PATTERN);
        if (listItem) listIndent = listItem[0].length;
    }
}

export function levelTwoSections(markdown) {
    const sections = [];
    for (const { line, start, end, code, listIndent } of markdownLines(markdown)) {
        if (code || listIndent) continue;
        const match = line.match(SECTION_PATTERN);
        if (!match) continue;

        const previous = sections.at(-1);
        if (previous) previous.end = start;
        sections.push({ title: match[1], start, bodyStart: end, end: markdown.length });
    }
    return sections;
}

export const ARCHIVE_TITLE = '归档版本';
export const UNRELEASED_TITLE = 'Unreleased';

export function changelogSections(markdown) {
    return levelTwoSections(markdown)
        .map(section => {
            const [, version, compareUrl, date] = section.title.match(VERSION_PATTERN) ?? [];
            const unreleased = section.title === `[${UNRELEASED_TITLE}]` || version === UNRELEASED_TITLE;
            return { ...section, version, compareUrl, date, unreleased };
        })
        .filter(({ title, version, unreleased }) => unreleased || RELEASE_VERSION.test(version) || title === ARCHIVE_TITLE);
}

export function trimBlankLines(markdown) {
    return markdown.replace(/^(?:[ \t]*\r?\n)+|(?:\r?\n[ \t]*)+$/g, '');
}
