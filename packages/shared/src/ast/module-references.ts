import ts from 'typescript';
import type {
    ClassifiedModuleSpecifier,
    ModuleAnalysisResult,
    ModuleCompleteness,
    ModuleDependency,
    ModuleDependencyKind,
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

export function getModuleDependencyKind(
    reference: Pick<ModuleReference, 'kind' | 'isTypeOnly' | 'hasVerbatimSideEffect'>,
): ModuleDependencyKind {
    const { kind } = reference;
    if (kind === 'template-asset' || isStyleReference(kind)) return kind;
    return requiresRuntimeModule(reference) ? 'script-runtime' : 'script-type';
}

export function getModuleDependencyKey(kind: ModuleDependencyKind, specifier: string): string {
    return `${kind}:${specifier}`;
}

export function requiresRuntimeModule(reference: Pick<ClassifiedModuleSpecifier, 'isTypeOnly' | 'hasVerbatimSideEffect'>): boolean {
    return !reference.isTypeOnly || reference.hasVerbatimSideEffect === true;
}

export function getModuleDependencyResolutionMode(kind: ModuleDependencyKind) {
    switch (kind) {
        case 'script-runtime':
            return 'runtime';
        case 'script-type':
            return 'type';
        case 'template-asset':
            return 'asset';
        default:
            return kind;
    }
}

type DependencyFlags = Omit<ClassifiedModuleSpecifier, 'specifier' | 'isTemplateAsset'>;

function mergeDependencyFlags(
    { isTypeOnly, isDynamic, hasVerbatimSideEffect }: DependencyFlags,
    existing: DependencyFlags | undefined,
): DependencyFlags {
    return {
        isTypeOnly: isTypeOnly && !isDynamic && (existing?.isTypeOnly ?? true),
        isDynamic: isDynamic || (existing?.isDynamic ?? false),
        hasVerbatimSideEffect: Boolean(hasVerbatimSideEffect || existing?.hasVerbatimSideEffect),
    };
}

export function mergeModuleDependencies(dependencies: Iterable<ModuleDependency>): ModuleDependency[] {
    const merged = new Map<string, ModuleDependency>();
    for (const dependency of dependencies) {
        const { kind, specifier } = dependency;
        const key = getModuleDependencyKey(kind, specifier);
        merged.set(key, { kind, specifier, ...mergeDependencyFlags(dependency, merged.get(key)) });
    }
    return [...merged.values()];
}

export function projectModuleSpecifiers(dependencies: readonly ModuleDependency[]): ClassifiedModuleSpecifier[] {
    const specifiers = new Map<string, ClassifiedModuleSpecifier>();
    for (const dependency of dependencies) {
        const { kind, specifier } = dependency;
        if (isStyleReference(kind)) continue;
        const existing = specifiers.get(specifier);
        specifiers.set(specifier, {
            specifier,
            ...mergeDependencyFlags(dependency, existing),
            ...((kind === 'template-asset' || existing?.isTemplateAsset) && { isTemplateAsset: true }),
        });
    }
    return [...specifiers.values()];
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
        // TypeScript 不为声明文件发射运行时代码。
        const isDeclaration = sourceFile.isDeclarationFile;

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
                isTypeOnly: isDeclaration || isTypeOnly,
                isDynamic,
                hasVerbatimSideEffect: !isDeclaration && hasVerbatimSideEffect,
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
                        isTypeOnly: isDeclaration,
                        isDynamic: false,
                        hasVerbatimSideEffect: !isDeclaration,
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

    const dependencies = mergeModuleDependencies(references
        .filter(ref => ref.kind !== 'require')
        .map(ref => ({ ...ref, kind: getModuleDependencyKind(ref) })));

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
