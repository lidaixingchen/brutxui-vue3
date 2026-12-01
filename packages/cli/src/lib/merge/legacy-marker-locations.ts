import path from 'node:path';
import { parse as parseSfc } from '@vue/compiler-sfc';
import { SfcAstEngine } from 'brutx-shared-vue/ast';
import { createScanner, SyntaxKind } from 'jsonc-parser';

const MERGE_MARKER_DIAGNOSTIC = 'TS_SYNTAX_ERROR_1185';
const SCRIPT_EXTENSION = /^\.(?:[cm]?[jt]s|[jt]sx)$/;
// CSS 注释、字符串和 URL 中的标记属于数据。
const CSS_DATA = /\/\*[\s\S]*?(?:\*\/|$)|(["'])(?:\\[\s\S]|(?!\1)[^\\\n])*(?:\1|(?=\n|$))|\burl\((?:\\[\s\S]|[^\\)])*(?:\)|$)/gi;
const MARKUP_PREFIX = '<template>\n';
const MARKUP_COMMENT_START = '<!--';
const MARKUP_COMMENT_END = '-->';
const HTML_TEXT_ELEMENTS = new Set(['textarea', 'title', 'xmp']);

type SourceRange = { start: number; end: number };
type MarkerLocation = (offset: number) => boolean;
type MarkupTemplate = NonNullable<ReturnType<typeof parseSfc>['descriptor']['template']>;
type MarkupNode = NonNullable<MarkupTemplate['ast']>['children'][number];

function contains({ start, end }: SourceRange, offset: number): boolean {
    return start <= offset && offset < end;
}

function outside(ranges: readonly SourceRange[]): MarkerLocation {
    return offset => !ranges.some(range => contains(range, offset));
}

function cssMarkerLocations(source: string): MarkerLocation {
    return outside(Array.from(source.matchAll(CSS_DATA), token => ({ start: token.index, end: token.index + token[0].length })));
}

function jsonMarkerLocations(source: string): MarkerLocation {
    const ranges: SourceRange[] = [];
    const scanner = createScanner(source);
    for (let token = scanner.scan(); token !== SyntaxKind.EOF; token = scanner.scan()) {
        if (token === SyntaxKind.StringLiteral || token === SyntaxKind.BlockCommentTrivia || token === SyntaxKind.LineCommentTrivia) {
            const start = scanner.getTokenOffset();
            ranges.push({ start, end: start + scanner.getTokenLength() });
        }
    }
    return outside(ranges);
}

function scriptMarkerOffsets(parsed: ReturnType<typeof SfcAstEngine.parse>): ReadonlySet<number> {
    return new Set((parsed.diagnostics ?? []).flatMap(diagnostic =>
        diagnostic.code === MERGE_MARKER_DIAGNOSTIC && diagnostic.range ? [diagnostic.range.startOffset] : []));
}

function markupCommentRanges(source: string, dataRanges: readonly SourceRange[]): SourceRange[] {
    const ranges: SourceRange[] = [];
    let start = source.indexOf(MARKUP_COMMENT_START);
    while (start !== -1) {
        const data = dataRanges.find(range => contains(range, start));
        if (data) {
            start = source.indexOf(MARKUP_COMMENT_START, data.end);
            continue;
        }
        const close = source.indexOf(MARKUP_COMMENT_END, start + MARKUP_COMMENT_START.length);
        const end = close === -1 ? source.length : close + MARKUP_COMMENT_END.length;
        ranges.push({ start, end });
        start = source.indexOf(MARKUP_COMMENT_START, end);
    }
    return ranges;
}

function htmlMarkerLocations(source: string, filePath: string): MarkerLocation {
    const { descriptor } = parseSfc(`${MARKUP_PREFIX}${source}\n</template>`, { filename: filePath });
    const sourceOffset = MARKUP_PREFIX.length;
    const ignored: SourceRange[] = [];
    const embedded: Array<SourceRange & { isMarker: MarkerLocation }> = [];
    const getRange = (loc: MarkupNode['loc']) => ({ start: loc.start.offset - sourceOffset, end: loc.end.offset - sourceOffset });

    const visit = (nodes: readonly MarkupNode[]) => {
        for (const node of nodes) {
            if (!('tag' in node)) continue;
            const tag = node.tag.toLowerCase();
            if (HTML_TEXT_ELEMENTS.has(tag)) {
                ignored.push(getRange(node.loc));
                continue;
            }
            ignored.push(...node.props.map(prop => getRange(prop.loc)));
            const body = node.children[0]?.loc;
            if (body && (tag === 'script' || tag === 'style')) {
                const range = getRange(body);
                const scriptMarkers = tag === 'script' ? scriptMarkerOffsets(SfcAstEngine.parse(body.source, `${filePath}.ts`)) : undefined;
                const isMarker = scriptMarkers ? (offset: number) => scriptMarkers.has(offset) : cssMarkerLocations(body.source);
                embedded.push({ ...range, isMarker });
            } else {
                visit(node.children);
            }
        }
    };
    visit(descriptor.template?.ast?.children ?? []);
    ignored.push(...markupCommentRanges(source, [...ignored, ...embedded]));
    const outsideIgnored = outside(ignored);
    return offset => {
        const section = embedded.find(range => contains(range, offset));
        return outsideIgnored(offset) && (!section || section.isMarker(offset - section.start));
    };
}

export function legacyMarkerLocations(source: string, filePath: string): MarkerLocation | undefined {
    const extension = path.extname(filePath).toLowerCase();
    if (extension === '.css') return cssMarkerLocations(source);
    if (extension === '.json' || extension === '.jsonc') return jsonMarkerLocations(source);
    if (extension === '.html' || extension === '.htm') return htmlMarkerLocations(source, filePath);

    const isScript = SCRIPT_EXTENSION.test(extension);
    if (!isScript && extension !== '.vue') return;
    const parsed = SfcAstEngine.parse(source, filePath);
    const markerOffsets = scriptMarkerOffsets(parsed);
    if (isScript) return offset => markerOffsets.has(offset);

    const scripts = [parsed.script, parsed.scriptSetup].flatMap(script => script ? [{ start: script.startOffset, end: script.endOffset }] : []);
    const styles = parsed.styles.map(style => ({ start: style.startOffset, end: style.endOffset, isMarker: cssMarkerLocations(style.content) }));
    const outsideComments = outside(markupCommentRanges(source, [...scripts, ...styles]));
    return offset => {
        if (scripts.some(range => contains(range, offset))) return markerOffsets.has(offset);
        const style = styles.find(range => contains(range, offset));
        if (style) return style.isMarker(offset - style.start);
        return outsideComments(offset);
    };
}
