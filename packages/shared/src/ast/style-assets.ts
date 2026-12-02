import {
    isTokenCloseParen,
    isTokenFunction,
    isTokenString,
    isTokenURL,
    isTokenWhiteSpaceOrComment,
    tokenize,
} from '@csstools/css-tokenizer';
import { NodeTypes, parse } from '@vue/compiler-dom';
import { createSourceRange, type ParseSession } from './source-parser.js';
import { isCssLanguage, isCssStylesheet } from './style-syntax.js';
import type { ModuleDependencyKind, ModuleReference, ModuleReferenceKind } from './types.js';

type StyleReferenceKind = 'style-asset' | 'style-src';
const ASCII_CONTROL_END = 0x1F;
const ASCII_DELETE = 0x7F;
const CSS_LEADING_WHITESPACE = /^[\t\n\f\r ]*/u;
const CSS_TRAILING_WHITESPACE = /[\t\n\f\r ]*$/u;

export function isStyleReference(kind: ModuleReferenceKind | ModuleDependencyKind): kind is StyleReferenceKind {
    return kind === 'style-asset' || kind === 'style-src';
}

export function escapeStyleAsset(value: string, quote?: ModuleReference['quoteChar']): string {
    return Array.from(value, character => {
        const code = character.codePointAt(0)!;
        const escapes = character === '\\' || character === '<' || character === quote
            || (!quote && /[ ()'"]/u.test(character)) || code <= ASCII_CONTROL_END || code === ASCII_DELETE;
        return escapes ? `\\${code.toString(16)} ` : character;
    }).join('');
}

export function findStyleAssetReferences(session: ParseSession): ModuleReference[] {
    const { source, filename } = session.input;
    const references: ModuleReference[] = [];

    const add = (kind: StyleReferenceKind, specifier: string, start: number, end: number): void => {
        if (!specifier.trim() || /^(?:[?#]|\/\/|[a-z][a-z\d+.-]*:)/iu.test(specifier.trimStart())) return;
        const first = source[start];
        references.push({
            kind,
            specifier,
            isTypeOnly: false,
            isDynamic: false,
            range: createSourceRange(source, start, end),
            quoteChar: first === '"' || first === "'" ? first : undefined,
        });
    };

    const scan = (css: string, offset: number): void => {
        const tokens = tokenize({ css }).filter(token => !isTokenWhiteSpaceOrComment(token));
        for (const [index, token] of tokens.entries()) {
            if (isTokenURL(token)) {
                const [, rawToken, , closingParen, { value }] = token;
                if (!rawToken.endsWith(')')) continue;
                const rawValue = rawToken.slice(rawToken.indexOf('(') + 1, -1);
                const before = rawValue.match(CSS_LEADING_WHITESPACE)?.[0].length ?? 0;
                const after = rawValue.match(CSS_TRAILING_WHITESPACE)?.[0].length ?? 0;
                add('style-asset', value, offset + closingParen - rawValue.length + before, offset + closingParen - after);
            } else if (isTokenFunction(token) && token[4].value.toLowerCase() === 'url') {
                const argument = tokens[index + 1];
                if (isTokenString(argument) && isTokenCloseParen(tokens[index + 2])) {
                    const [, , start, end, { value }] = argument;
                    add('style-asset', value, offset + start, offset + end + 1);
                }
            }
        }
    };

    if (isCssStylesheet(filename)) scan(source, 0);
    const styles = session.descriptor.styles.filter(style => isCssLanguage(style.lang));
    for (const style of styles) {
        if (!style.src) scan(style.content, style.startOffset);
    }

    if (styles.some(style => style.src)) {
        const ast = parse(source, { parseMode: 'sfc', onError: () => undefined });
        for (const node of ast.children) {
            if (node.type !== NodeTypes.ELEMENT || node.tag !== 'style') continue;
            const lang = node.props.find(prop => prop.type === NodeTypes.ATTRIBUTE && prop.name === 'lang');
            if (lang?.type === NodeTypes.ATTRIBUTE && !isCssLanguage(lang.value?.content)) continue;
            for (const prop of node.props) {
                if (prop.type !== NodeTypes.ATTRIBUTE || prop.name !== 'src' || !prop.value) continue;
                const { content, loc } = prop.value;
                add('style-src', content, loc.start.offset, loc.end.offset);
            }
        }
    }
    return references;
}
