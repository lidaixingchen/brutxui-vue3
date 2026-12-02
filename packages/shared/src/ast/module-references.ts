import ts from 'typescript';
import type {
    ClassifiedModuleSpecifier,
    ModuleAnalysisResult,
    ModuleCompleteness,
    ModuleReference,
    SourceDiagnostic,
} from './types.js';
import { createSourceRange, type ParseSession } from './source-parser.js';
import { findTemplateAssetReferences } from './template-assets.js';
import { findStyleAssetReferences, isStyleReference } from './style-assets.js';

function isEntirelyTypeOnlyBindings(
    bindings: ts.NamedImportBindings | ts.NamedExportBindings | undefined,
): boolean {
    if (!bindings) return false;
    if (ts.isNamedImports(bindings) || ts.isNamedExports(bindings)) {
        return bindings.elements.length > 0 && bindings.elements.every(el => el.isTypeOnly);
    }
    return false;
}

function createBindingChecker(sourceFile: ts.SourceFile): ts.TypeChecker {
    const { fileName, text } = sourceFile;
    const sourcePath = ts.sys.resolvePath(fileName);
    const isSourceFile = (filename: string) => ts.sys.resolvePath(filename) === sourcePath;
    return ts.createProgram([fileName], { allowJs: true, noResolve: true, noLib: true, types: [] }, {
        getSourceFile: filename => isSourceFile(filename) ? sourceFile : undefined,
        getDefaultLibFileName: () => '',
        getCurrentDirectory: ts.sys.getCurrentDirectory,
        getCanonicalFileName: filename => filename,
        getNewLine: () => '\n',
        useCaseSensitiveFileNames: () => true,
        fileExists: isSourceFile,
        readFile: filename => isSourceFile(filename) ? text : undefined,
        writeFile: () => undefined,
    }).getTypeChecker();
}

function declaresRuntimeBinding(declaration: ts.Declaration): boolean {
    if (ts.getCombinedModifierFlags(declaration) & ts.ModifierFlags.Ambient) return false;
    if (ts.isImportClause(declaration) || ts.isImportEqualsDeclaration(declaration)) return !declaration.isTypeOnly;
    if (ts.isNamespaceImport(declaration)) return !declaration.parent.isTypeOnly;
    if (ts.isImportSpecifier(declaration)) return !declaration.isTypeOnly && !declaration.parent.parent.isTypeOnly;
    return true;
}

export function analyzeModuleReferences(session: ParseSession): ModuleAnalysisResult {
    const { input, scriptBlocks } = session;
    const rawSource = input.source;
    const filename = input.filename;

    const references: ModuleReference[] = [];
    const diagnostics: SourceDiagnostic[] = [...session.diagnostics];
    let hasPartialWarning = false;

    // 普通 script 顶层绑定也可被 script setup 的运行时代码引用。
    const moduleScript = scriptBlocks.find(block => !block.setup)?.sourceFile;
    const bindingCheckers = new Map<ts.SourceFile, ts.TypeChecker>();
    const hasLocalRequireBinding = (sourceFile: ts.SourceFile, location: ts.Node): boolean => {
        let checker = bindingCheckers.get(sourceFile);
        if (!checker) {
            checker = createBindingChecker(sourceFile);
            bindingCheckers.set(sourceFile, checker);
        }
        const symbol = checker.resolveName('require', location, ts.SymbolFlags.Value | ts.SymbolFlags.Alias, false);
        return symbol?.declarations?.some(declaresRuntimeBinding) ?? false;
    };

    for (const block of scriptBlocks) {
        const sourceFile = block.sourceFile;
        const baseOffset = block.baseOffset;

        const recordLiteralReference = (
            kind: ModuleReference['kind'],
            literalNode: ts.StringLiteral | ts.NoSubstitutionTemplateLiteral,
            isTypeOnly: boolean,
            isDynamic: boolean,
            hasVerbatimSideEffect?: boolean
        ): void => {
            const specifier = literalNode.text;
            const nodeStart = literalNode.getStart(sourceFile);
            const nodeEnd = literalNode.getEnd();
            const absStart = baseOffset + nodeStart;
            const absEnd = baseOffset + nodeEnd;

            const firstChar = rawSource[absStart];
            const quoteChar: '\'' | '"' | '`' =
                firstChar === '\'' || firstChar === '"' || firstChar === '`' ? firstChar : '\'';

            const range = createSourceRange(rawSource, absStart, absEnd);

            references.push({
                kind,
                specifier,
                isTypeOnly,
                isDynamic,
                hasVerbatimSideEffect,
                range,
                quoteChar,
            });
        };

        const visit = (node: ts.Node): void => {
            // 1. Static import: import ... from '...'
            if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
                const clause = node.importClause;
                const isTopLevelType = clause?.isTypeOnly === true;
                const isInlineType = clause?.name === undefined && isEntirelyTypeOnlyBindings(clause?.namedBindings);
                const isTypeOnly = isTopLevelType || isInlineType;
                const hasVerbatimSideEffect = !isTopLevelType && isInlineType;

                recordLiteralReference('import-declaration', node.moduleSpecifier, isTypeOnly, false, hasVerbatimSideEffect);
            }
            // 2. Static export: export ... from '...'
            else if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
                const isTopLevelType = node.isTypeOnly === true;
                const isInlineType = isEntirelyTypeOnlyBindings(node.exportClause);
                const isTypeOnly = isTopLevelType || isInlineType;
                const hasVerbatimSideEffect = !isTopLevelType && isInlineType;

                recordLiteralReference('export-declaration', node.moduleSpecifier, isTypeOnly, false, hasVerbatimSideEffect);
            }
            // 3. TypeScript import type: import('...').Type / typeof import('...')
            else if (
                ts.isImportTypeNode(node) &&
                ts.isLiteralTypeNode(node.argument) &&
                ts.isStringLiteral(node.argument.literal)
            ) {
                recordLiteralReference('import-type', node.argument.literal, true, false, false);
            }
            // 4. Dynamic import: import('...')
            else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
                const arg = node.arguments[0];
                if (arg && (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg))) {
                    recordLiteralReference('dynamic-import', arg, false, true, false);
                } else if (arg) {
                    hasPartialWarning = true;
                    const nodeStart = arg.getStart(sourceFile);
                    const nodeEnd = arg.getEnd();
                    diagnostics.push({
                        code: 'AST_DYNAMIC_IMPORT_NON_LITERAL',
                        severity: 'warning',
                        message: `Non-literal dynamic import detected in ${filename}`,
                        filename,
                        range: createSourceRange(rawSource, baseOffset + nodeStart, baseOffset + nodeEnd),
                    });
                }
            }
            // 5. TS import-equals: import x = require('...')
            else if (
                ts.isImportEqualsDeclaration(node) &&
                ts.isExternalModuleReference(node.moduleReference) &&
                ts.isStringLiteral(node.moduleReference.expression)
            ) {
                recordLiteralReference('import-equals', node.moduleReference.expression, node.isTypeOnly, false, false);
            }
            // 6. CommonJS require: require('...')
            else if (
                ts.isCallExpression(node) &&
                ts.isIdentifier(node.expression) &&
                node.expression.text === 'require' &&
                node.arguments.length === 1 &&
                !hasLocalRequireBinding(sourceFile, node.expression) &&
                !(block.setup && moduleScript && hasLocalRequireBinding(moduleScript, moduleScript))
            ) {
                const arg = node.arguments[0];
                hasPartialWarning = true;
                const nodeStart = node.getStart(sourceFile);
                const nodeEnd = node.getEnd();
                if (arg && ts.isStringLiteral(arg)) {
                    references.push({
                        kind: 'require',
                        specifier: arg.text,
                        isTypeOnly: false,
                        isDynamic: false,
                        hasVerbatimSideEffect: true,
                        range: createSourceRange(rawSource, baseOffset + nodeStart, baseOffset + nodeEnd),
                        quoteChar: '\'',
                    });
                }
                diagnostics.push({
                    code: 'AST_REQUIRE_CANDIDATE',
                    severity: 'warning',
                    message: `CommonJS require call found in ${filename}`,
                    filename,
                    range: createSourceRange(rawSource, baseOffset + nodeStart, baseOffset + nodeEnd),
                });
            }

            ts.forEachChild(node, visit);
        };

        for (const statement of sourceFile.statements) {
            visit(statement);
        }
    }

    references.push(...findTemplateAssetReferences(session));
    references.push(...findStyleAssetReferences(session));

    // 聚合依赖事实
    const seen = new Map<string, {
        specifier: string;
        isTypeOnly: boolean;
        isDynamic: boolean;
        hasVerbatimSideEffect: boolean;
        isTemplateAsset?: true;
    }>();

    for (const ref of references) {
        // 样式引用有独立的解析语义，不参与脚本和模板的依赖聚合。
        if (ref.kind === 'require' || isStyleReference(ref.kind)) continue;
        const existing = seen.get(ref.specifier);
        if (!existing) {
            seen.set(ref.specifier, {
                specifier: ref.specifier,
                isTypeOnly: ref.isTypeOnly,
                isDynamic: ref.isDynamic,
                hasVerbatimSideEffect: Boolean(ref.hasVerbatimSideEffect),
                ...(ref.kind === 'template-asset' && { isTemplateAsset: true }),
            });
        } else {
            // 只要存在任一非 type 引用，或存在动态引用，该模块即为运行时依赖
            if (!ref.isTypeOnly || ref.isDynamic) {
                existing.isTypeOnly = false;
            }
            if (ref.isDynamic) {
                existing.isDynamic = true;
            }
            if (ref.hasVerbatimSideEffect) {
                existing.hasVerbatimSideEffect = true;
            }
            if (ref.kind === 'template-asset') existing.isTemplateAsset = true;
        }
    }

    const dependencies: ClassifiedModuleSpecifier[] = Array.from(seen.values());

    // 完整性评估
    let completeness: ModuleCompleteness = 'complete';
    const hasError = diagnostics.some(d => d.severity === 'error');
    if (hasError) {
        completeness = 'invalid';
    } else if (hasPartialWarning) {
        completeness = 'partial';
    }

    return {
        references,
        dependencies,
        diagnostics,
        completeness,
    };
}
