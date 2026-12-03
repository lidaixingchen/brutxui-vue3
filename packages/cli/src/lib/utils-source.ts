import path from 'node:path';
import ts from 'typescript';
import { CN_FUNCTION_BODY_TEMPLATE, UTILS_TEMPLATE } from './constants.js';

const CN = 'cn';
const FOCUS_RING = 'FOCUS_RING_CLASSES';

function isJavaScript(filePath: string): boolean {
    const extension = path.extname(filePath);
    return extension === '.js' || extension === '.mjs';
}

function toJavaScript(content: string): string {
    return ts.transpileModule(content, {
        compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext },
    }).outputText;
}

export function renderUtilityTemplate(filePath: string): string {
    return isJavaScript(filePath) ? toJavaScript(UTILS_TEMPLATE) : UTILS_TEMPLATE;
}

function bindingNames(name: ts.BindingName): string[] {
    if (ts.isIdentifier(name)) return [name.text];
    return name.elements.flatMap(element => ts.isBindingElement(element) ? bindingNames(element.name) : []);
}

function readUtilityModule(source: ts.SourceFile) {
    const exports = new Set<string>();
    const values = new Set<string>();
    const bindings = new Set<string>();
    const imports: ts.ImportDeclaration[] = [];

    const addNames = (names: string[], isValue: boolean, isExported = false) => {
        for (const name of names) {
            bindings.add(name);
            if (isValue) values.add(name);
            if (isValue && isExported) exports.add(name);
        }
    };

    for (const statement of source.statements) {
        if (ts.isImportDeclaration(statement)) {
            imports.push(statement);
            const clause = statement.importClause;
            if (!clause) continue;
            if (clause.name) addNames([clause.name.text], !clause.isTypeOnly);
            const named = clause.namedBindings;
            if (named && ts.isNamespaceImport(named)) addNames([named.name.text], !clause.isTypeOnly);
            if (named && ts.isNamedImports(named)) {
                for (const element of named.elements) {
                    addNames([element.name.text], !clause.isTypeOnly && !element.isTypeOnly);
                }
            }
        } else if (ts.isExportDeclaration(statement) && !statement.isTypeOnly) {
            const clause = statement.exportClause;
            if (clause && ts.isNamedExports(clause)) {
                for (const element of clause.elements) {
                    if (!element.isTypeOnly) exports.add(element.name.text);
                }
            }
        } else if (ts.isVariableStatement(statement)) {
            addNames(
                statement.declarationList.declarations.flatMap(declaration => bindingNames(declaration.name)),
                !statement.modifiers?.some(modifier => modifier.kind === ts.SyntaxKind.DeclareKeyword),
                statement.modifiers?.some(modifier => modifier.kind === ts.SyntaxKind.ExportKeyword),
            );
        } else if ((ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement)) && statement.name) {
            const flags = ts.getCombinedModifierFlags(statement);
            addNames(
                [statement.name.text],
                !(flags & ts.ModifierFlags.Ambient),
                Boolean(flags & ts.ModifierFlags.Export) && !(flags & ts.ModifierFlags.Default),
            );
        } else if (ts.isTypeAliasDeclaration(statement) || ts.isInterfaceDeclaration(statement)) {
            addNames([statement.name.text], false);
        }
    }

    return { exports, values, bindings, imports };
}

function findImport(
    imports: readonly ts.ImportDeclaration[],
    moduleName: string,
    importedName: string,
    typeOnly: boolean,
    acceptsDefault = false,
): string | undefined {
    for (const statement of imports) {
        if (!ts.isStringLiteral(statement.moduleSpecifier) || statement.moduleSpecifier.text !== moduleName) continue;
        const clause = statement.importClause;
        if (!clause || (!typeOnly && clause.isTypeOnly)) continue;
        if (acceptsDefault && clause.name) return clause.name.text;
        const bindings = clause.namedBindings;
        if (bindings && ts.isNamespaceImport(bindings)) return `${bindings.name.text}.${importedName}`;
        if (bindings && ts.isNamedImports(bindings)) {
            const existing = bindings.elements.find(element =>
                (typeOnly || !element.isTypeOnly)
                && ((element.propertyName ?? element.name).text === importedName
                    || (acceptsDefault && element.propertyName?.text === 'default')),
            );
            if (existing) return existing.name.text;
        }
    }
}

function reserveName(bindings: Set<string>, name: string): string {
    let available = name;
    while (bindings.has(available)) available = '_' + available;
    bindings.add(available);
    return available;
}

const template = ts.createSourceFile('utils.ts', CN_FUNCTION_BODY_TEMPLATE, ts.ScriptTarget.Latest);
const focusDeclaration = template.statements.find(statement =>
    ts.isVariableStatement(statement)
    && statement.declarationList.declarations.some(declaration =>
        ts.isIdentifier(declaration.name) && declaration.name.text === FOCUS_RING,
    ),
)!;
const cnStatements = template.statements.filter(statement => statement !== focusDeclaration);
const cnTemplate = cnStatements.map(statement => statement.getText(template)).join('\n\n');
const generatedLocals = cnStatements.flatMap(statement => ts.isVariableStatement(statement)
    ? statement.declarationList.declarations.flatMap(declaration => bindingNames(declaration.name))
    : []);

export function analyzeUtilitySource(filePath: string, content: string) {
    const source = ts.createSourceFile(filePath, content, ts.ScriptTarget.Latest);
    const { exports, values, bindings, imports } = readUtilityModule(source);

    return {
        hasCn: exports.has(CN),
        hasFocusRing: exports.has(FOCUS_RING),
        complete(): string {
            const additions: string[] = [];
            if (!exports.has(CN)) {
                if (values.has(CN)) {
                    additions.push(`export { ${CN} };`);
                } else {
                    const importBinding = (moduleName: string, name: string, typeOnly = false, acceptsDefault = false) => {
                        const existing = findImport(imports, moduleName, name, typeOnly, acceptsDefault);
                        if (existing) return existing;
                        const local = reserveName(bindings, name);
                        const binding = name === local ? name : `${name} as ${local}`;
                        additions.push(`import ${typeOnly ? 'type ' : ''}{ ${binding} } from "${moduleName}";`);
                        return local;
                    };
                    const names: Record<string, string> = {
                        clsx: importBinding('clsx', 'clsx', false, true),
                        extendTailwindMerge: importBinding('tailwind-merge', 'extendTailwindMerge'),
                    };
                    if (!isJavaScript(filePath)) names.ClassValue = importBinding('clsx', 'ClassValue', true);
                    for (const name of generatedLocals) names[name] = reserveName(bindings, name);
                    names.inputs = reserveName(bindings, 'inputs');
                    const body = cnTemplate.replace(/\b\w+\b/g, word => Object.hasOwn(names, word) ? names[word] : word);
                    additions.push(body);
                }
            }
            if (!exports.has(FOCUS_RING)) {
                additions.push(values.has(FOCUS_RING)
                    ? `export { ${FOCUS_RING} };`
                    : focusDeclaration.getText(template));
            }
            const addition = additions.join('\n\n');
            if (!addition) return content;
            const rendered = isJavaScript(filePath) ? toJavaScript(addition) : addition + '\n';
            return content.trim() ? content + '\n' + rendered : rendered;
        },
    };
}
