import MagicString from 'magic-string';
import type {
    ImportRewriteContext,
    ImportRewriterFn,
    ModuleReference,
    SourceDiagnostic,
    SourceInput,
    TransformResult,
} from './types.js';
import { parseSource } from './source-parser.js';
import { analyzeModuleReferences } from './module-references.js';
import { formatTemplateAssetSpecifier } from './template-assets.js';
import { escapeStyleAsset } from './style-assets.js';

export function escapeSpecifier(value: string, quoteChar: '\'' | '"' | '`'): string {
    // 统一处理反斜杠转义
    let escaped = value.replace(/\\/g, '\\\\');

    if (quoteChar === '\'') {
        escaped = escaped.replace(/'/g, '\\\'');
    } else if (quoteChar === '"') {
        escaped = escaped.replace(/"/g, '\\"');
    } else if (quoteChar === '`') {
        escaped = escaped.replace(/`/g, '\\`').replace(/\${/g, '\\${');
    }

    return escaped.replace(/\r/g, '\\r').replace(/\n/g, '\\n');
}

function escapeTemplateAttribute(value: string, quote: string): string {
    const escaped = value.replace(/&/gu, '&amp;').replace(/</gu, '&lt;');
    return quote === "'" ? escaped.replace(/'/gu, '&#39;') : escaped.replace(/"/gu, '&quot;');
}

export function transformImportsInternal(
    input: SourceInput,
    references: readonly ModuleReference[],
    rewriter: ImportRewriterFn
): TransformResult {
    const rawSource = input.source;
    const diagnostics: SourceDiagnostic[] = [];
    const s = new MagicString(rawSource);
    let changed = false;

    // 过滤出可改写的字符串字面量引用，按起点排序
    const rewritableRefs = references
        .filter(r => r.kind !== 'require' && !r.templateValue && !r.genericAttribute?.decodedValue)
        .sort((a, b) => a.range.startOffset - b.range.startOffset);

    // 检查范围是否有重叠
    for (let i = 0; i < rewritableRefs.length - 1; i++) {
        const curr = rewritableRefs[i];
        const next = rewritableRefs[i + 1];
        if (curr.range.endOffset > next.range.startOffset) {
            diagnostics.push({
                code: 'AST_OVERLAPPING_REWRITE_RANGE',
                severity: 'error',
                message: `Overlapping import ranges detected at offsets ${curr.range.startOffset} and ${next.range.startOffset} in ${input.filename}`,
                filename: input.filename,
                range: curr.range,
            });
            return {
                code: rawSource,
                changed: false,
                diagnostics,
            };
        }
    }

    const rewrite = (ref: ModuleReference): string | undefined | null => {
        const quoteChar = ref.quoteChar ?? '\'';
        const ctx: ImportRewriteContext = {
            kind: ref.kind,
            specifier: ref.specifier,
            isTypeOnly: ref.isTypeOnly,
            isDynamic: ref.isDynamic,
            hasVerbatimSideEffect: ref.hasVerbatimSideEffect,
            quoteChar,
            startOffset: ref.range.startOffset,
            endOffset: ref.range.endOffset,
        };

        return rewriter(ctx);
    };

    for (const ref of rewritableRefs) {
        const replacement = rewrite(ref);
        if (replacement !== undefined && replacement !== null && replacement !== ref.specifier) {
            const quote = ref.quoteChar ?? (ref.kind === 'style-asset' ? '' : ref.kind === 'style-src' ? '"' : "'");
            let escaped = ref.kind === 'style-asset' ? escapeStyleAsset(replacement, ref.quoteChar)
                : ref.kind === 'style-src' ? escapeTemplateAttribute(replacement, quote)
                    : escapeSpecifier(replacement, quote || "'");
            if (ref.genericAttribute) {
                // 属性原文必须同时是有效的 HTML 属性值和 TypeScript 字面量。
                const outerQuote = ref.genericAttribute.quote;
                escaped = escaped.replaceAll('&', '\\u0026')
                    .replaceAll(outerQuote, outerQuote === '"' ? '\\u0022' : '\\u0027');
            }
            if (ref.inJsDoc) escaped = escaped.replaceAll('*/', '\\u002a/');
            s.overwrite(ref.range.startOffset, ref.range.endOffset, `${quote}${escaped}${quote}`);
            changed = true;
        }
    }

    // 同一个属性中的多处引用共享解码后的坐标，从后往前编辑后一次写回。
    const attributeEdits = new Map<number, { ref: ModuleReference; content: string }>();
    for (const ref of [...references].reverse()) {
        const value = ref.templateValue ?? ref.genericAttribute?.decodedValue;
        if (!value) continue;
        const replacement = rewrite(ref);
        if (replacement === undefined || replacement === null || replacement === ref.specifier) continue;
        const key = ref.range.startOffset;
        const content = attributeEdits.get(key)?.content ?? value.content;
        const literalQuote = ref.quoteChar ?? "'";
        const updatedValue = ref.genericAttribute
            ? `${literalQuote}${escapeSpecifier(replacement, literalQuote)}${literalQuote}`
            : formatTemplateAssetSpecifier(replacement);
        attributeEdits.set(key, {
            ref,
            content: content.slice(0, value.start) + updatedValue + content.slice(value.end),
        });
    }
    for (const { ref, content } of attributeEdits.values()) {
        const quote = ref.genericAttribute?.quote ?? ref.quoteChar ?? '"';
        const escaped = escapeTemplateAttribute(content, quote);
        s.overwrite(ref.range.startOffset, ref.range.endOffset, `${quote}${escaped}${quote}`);
        changed = true;
    }

    if (!changed) {
        return {
            code: rawSource,
            changed: false,
            diagnostics,
        };
    }

    const transformedCode = s.toString();

    // 重新解析验证正确性与语法完整性
    const verifySession = parseSource({
        source: transformedCode,
        filename: input.filename,
        language: input.language,
    });

    const verifyAnalysis = analyzeModuleReferences(verifySession);

    if (verifyAnalysis.completeness === 'invalid') {
        diagnostics.push({
            code: 'AST_TRANSFORM_VERIFICATION_FAILED',
            severity: 'error',
            message: `Transformed code failed verification parse in ${input.filename}`,
            filename: input.filename,
        });
        return {
            code: rawSource,
            changed: false,
            diagnostics: [...diagnostics, ...verifyAnalysis.diagnostics],
        };
    }

    return {
        code: transformedCode,
        changed: true,
        diagnostics: [...diagnostics, ...verifyAnalysis.diagnostics],
    };
}
