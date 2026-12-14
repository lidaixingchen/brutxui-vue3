import type { ModuleReference } from './types.js';
import { createSourceRange, type ParseSession } from './source-parser.js';

const ELEMENT_NODE = 1;
const ATTRIBUTE_NODE = 6;
const ASSET_ATTRIBUTES = new Map([
    ['img', ['src', 'srcset']],
    ['video', ['src', 'poster']],
    ['source', ['src', 'srcset']],
    ['image', ['href', 'xlink:href']],
    ['use', ['href', 'xlink:href']],
]);

function srcsetCandidates(content: string): { url: string; start: number }[] {
    const candidates: { url: string; start: number }[] = [];
    const input = content.replace(/\\[tnfr]/gu, '  ');
    const urlToken = /[,\t\n\f\r ]*([^,\t\n\f\r ][^\t\n\f\r ]*)/uy;
    const descriptors = /(?:[^,(]|\([^)]*(?:\)|$))*(?:,|$)/uy;
    for (let token = urlToken.exec(input); token; token = urlToken.exec(input)) {
        // URL 中的逗号属于 URL，只有结尾的逗号直接结束候选项。
        const rawUrl = token[1];
        let end = rawUrl.length;
        while (rawUrl[end - 1] === ',') end -= 1;
        candidates.push({ url: rawUrl.slice(0, end), start: urlToken.lastIndex - rawUrl.length });
        if (end !== rawUrl.length) continue;

        descriptors.lastIndex = urlToken.lastIndex;
        descriptors.exec(input);
        urlToken.lastIndex = descriptors.lastIndex;
    }
    return candidates;
}

function templateAssetSpecifier(url: string): string | undefined {
    const assetUrl = url.trim();
    if (!assetUrl || /^(?:#|\/\/|[a-z][a-z\d+.-]*:)/iu.test(assetUrl)) return undefined;
    const withoutTilde = assetUrl.replace(/^~\/?/u, '');
    if (!withoutTilde) return undefined;
    const [importPath, ...fragment] = withoutTilde.split('#');
    let decoded = importPath;
    try {
        decoded = decodeURIComponent(importPath);
    } catch {
        // Vue 会保留导入路径中无法解码的百分号转义。
    }
    return [decoded, ...fragment].join('#');
}

export function formatTemplateAssetSpecifier(specifier: string): string {
    const fragmentOffset = specifier.indexOf('#');
    const importPath = fragmentOffset < 0 ? specifier : specifier.slice(0, fragmentOffset);
    const suffix = fragmentOffset < 0 ? '' : specifier.slice(fragmentOffset);
    return encodeURI(importPath).replace(/,/gu, '%2C') + suffix;
}

export function findTemplateAssetReferences(session: ParseSession): ModuleReference[] {
    const template = session.template;
    const ast = template?.ast;
    if (!ast || (template.lang && template.lang !== 'html')) return [];

    const source = session.input.source;
    const references: ModuleReference[] = [];
    const visit = (node: (typeof ast.children)[number]): void => {
        if (node.type !== ELEMENT_NODE) return;
        for (const attr of node.props) {
            if (attr.type !== ATTRIBUTE_NODE || !attr.value || !ASSET_ATTRIBUTES.get(node.tag)?.includes(attr.name)) continue;
            const content = attr.value.content;
            const { start, end } = attr.value.loc;
            const first = source[start.offset];
            const quoteChar = first === '"' || first === "'" ? first : undefined;
            const range = createSourceRange(source, start.offset, end.offset);
            const candidates = attr.name === 'srcset'
                ? srcsetCandidates(content)
                : [{ url: content, start: 0 }];

            for (const candidate of candidates) {
                const specifier = templateAssetSpecifier(candidate.url);
                if (!specifier) continue;
                references.push({
                    kind: 'template-asset',
                    specifier,
                    isTypeOnly: false,
                    isDynamic: false,
                    range,
                    quoteChar,
                    templateValue: { content, start: candidate.start, end: candidate.start + candidate.url.length },
                });
            }
        }
        node.children.forEach(visit);
    };
    ast.children.forEach(visit);
    return references;
}
