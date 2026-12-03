import MagicString from 'magic-string';
import ts from 'typescript';
import { CN_FUNCTION_BODY_TEMPLATE, UTILS_TEMPLATE } from './constants.js';
import type { ProjectContext } from './project-context.js';
import { createUtilityProgram, utilityModuleFormat } from './utils-program.js';

const CN = 'cn';
const FOCUS_RING = 'FOCUS_RING_CLASSES';
const utilityNames = [CN, FOCUS_RING] as const;
type UtilityName = typeof utilityNames[number];
type ModuleFormat = Awaited<ReturnType<typeof utilityModuleFormat>>;

function findImport(
    source: ts.SourceFile,
    moduleName: string,
    importedName: string,
    typeOnly: boolean,
    acceptsDefault = false,
): string | undefined {
    for (const statement of source.statements) {
        if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)
            || statement.moduleSpecifier.text !== moduleName) continue;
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
const generatedLocals = cnStatements.flatMap(statement => ts.isVariableStatement(statement)
    ? statement.declarationList.declarations.map(declaration => declaration.name.getText(template))
    : []);

function hasValue(checker: ts.TypeChecker, symbol: ts.Symbol): boolean {
    let target: ts.Symbol | undefined = symbol;
    const visited = new Set<ts.Symbol>();
    while (target && !visited.has(target)) {
        visited.add(target);
        if (target.declarations?.some(ts.isTypeOnlyImportOrExportDeclaration)) return false;
        if (!(target.flags & ts.SymbolFlags.Alias)) {
            return Boolean(target.flags & ts.SymbolFlags.Value)
                && (target.declarations ?? []).some(declaration => declaration.getSourceFile().isDeclarationFile
                    || !(ts.getCombinedModifierFlags(declaration) & ts.ModifierFlags.Ambient));
        }
        target = checker.getImmediateAliasedSymbol(target);
    }
    return false;
}

function exportsValue(checker: ts.TypeChecker, module: ts.Symbol, name: string, visited = new Set<ts.Symbol>()): boolean {
    if (visited.has(module)) return false;
    visited.add(module);
    const candidate = checker.getExportsOfModule(module).find(symbol => symbol.name === name);
    if (!candidate || !hasValue(checker, candidate)) return false;
    const source = module.valueDeclaration;
    if (!source || !ts.isSourceFile(source)) return true;
    const direct = candidate.declarations?.filter(declaration => declaration.getSourceFile() === source);
    if (direct?.length) {
        return direct.some(declaration => {
            if (!ts.isExportSpecifier(declaration)) return true;
            const from = declaration.parent.parent.moduleSpecifier;
            if (!from) return true;
            const target = checker.getSymbolAtLocation(from);
            const imported = (declaration.propertyName ?? declaration.name).text;
            return target !== undefined && exportsValue(checker, target, imported, new Set(visited));
        });
    }
    return source.statements.some(statement => {
        if (!ts.isExportDeclaration(statement) || statement.isTypeOnly || statement.exportClause || !statement.moduleSpecifier) return false;
        const target = checker.getSymbolAtLocation(statement.moduleSpecifier);
        return target !== undefined && exportsValue(checker, target, name, new Set(visited));
    });
}

function renderAdditions(
    source: ts.SourceFile,
    format: ModuleFormat,
    bindings: Set<string>,
    exports: ReadonlyMap<UtilityName, string>,
    localsToExport: ReadonlySet<UtilityName>,
): string {
    const results: string[] = [];
    const exportsDirectly = (name: UtilityName) => format !== 'cjs'
        && exports.get(name) === name && !localsToExport.has(name);
    if (exports.has(CN) && !localsToExport.has(CN)) {
        const importBinding = (moduleName: string, name: string, typeOnly = false, acceptsDefault = false) => {
            const existing = findImport(source, moduleName, name, typeOnly, acceptsDefault);
            if (existing) return existing;
            const local = reserveName(bindings, name);
            const binding = name === local ? name : `${name} as ${local}`;
            results.push(format === 'cjs'
                ? `const { ${name === local ? name : `${name}: ${local}`} } = require("${moduleName}");`
                : `import ${typeOnly ? 'type ' : ''}{ ${binding} } from "${moduleName}";`);
            return local;
        };
        const names: Record<string, string> = {
            cn: exports.get(CN)!,
            clsx: importBinding('clsx', 'clsx', false, true),
            extendTailwindMerge: importBinding('tailwind-merge', 'extendTailwindMerge'),
            ClassValue: format === 'ts' ? importBinding('clsx', 'ClassValue', true) : 'ClassValue',
        };
        for (const name of generatedLocals) names[name] = reserveName(bindings, name);
        names.inputs = reserveName(bindings, 'inputs');
        const cnBody = cnStatements.map(statement =>
            statement.getText(template).replace(/\b\w+\b/g, word => Object.hasOwn(names, word) ? names[word] : word),
        );
        if (format !== 'ts') {
            const declaration = cnBody.pop()!;
            cnBody.push(`/** @param {...import("clsx").ClassValue} ${names.inputs} */\n${declaration}`);
        }
        results.push(...(exportsDirectly(CN) ? cnBody : cnBody.map(statement => statement.replace(/^(.*\n)?export /, '$1'))));
    }
    const focus = exports.get(FOCUS_RING);
    if (focus && !localsToExport.has(FOCUS_RING)) {
        const declaration = focusDeclaration.getText(template).replace(FOCUS_RING, focus);
        results.push(exportsDirectly(FOCUS_RING) ? declaration : declaration.replace(/^export /, ''));
    }

    for (const [publicName, localName] of exports) {
        if (exportsDirectly(publicName)) continue;
        results.push(format === 'cjs'
            ? `module.exports.${publicName} = ${localName};`
            : `export { ${publicName === localName ? localName : `${localName} as ${publicName}`} };`);
    }

    const content = results.join('\n\n') + '\n';
    if (format === 'ts' || results.length === 0) return results.length ? content : '';
    return ts.transpileModule(content, {
        compilerOptions: {
            target: ts.ScriptTarget.ESNext,
            module: ts.ModuleKind.ESNext,
            moduleDetection: ts.ModuleDetectionKind.Legacy,
            alwaysStrict: false,
        },
    }).outputText;
}

export async function renderUtilityTemplate(context: ProjectContext, filePath: string): Promise<string> {
    const format = await utilityModuleFormat(context, filePath);
    if (format === 'ts') return UTILS_TEMPLATE;
    const source = ts.createSourceFile(filePath, '', ts.ScriptTarget.Latest);
    return renderAdditions(source, format, new Set(utilityNames), new Map(utilityNames.map(name => [name, name])), new Set());
}

function updateTypeExports(
    source: ts.SourceFile,
    edits: MagicString,
    changes: ReadonlyMap<ts.ExportDeclaration, ReadonlySet<ts.ExportSpecifier>>,
): void {
    for (const [declaration, specifiers] of changes) {
        const clause = declaration.exportClause;
        if (!clause || !ts.isNamedExports(clause)) continue;
        const elements = clause.elements.filter(specifier => !specifiers.has(specifier))
            .map(specifier => specifier.getText(source));
        const keyword = declaration.isTypeOnly ? 'export type' : 'export';
        const tail = source.text.slice(clause.getEnd(), declaration.getEnd());
        const replacement = elements.length ? `${keyword} { ${elements.join(', ')} }${tail}` : '';
        edits.overwrite(declaration.getStart(source), declaration.getEnd(), replacement);
    }
}

function typeForwarding(checker: ts.TypeChecker, specifier: ts.ExportSpecifier, localName: string): string | undefined {
    const declaration = specifier.parent.parent;
    const target = checker.getSymbolAtLocation(specifier.name);
    const type = target && (target.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(target) : target);
    const typeDeclaration = type?.declarations?.find(item => ts.isTypeAliasDeclaration(item) || ts.isInterfaceDeclaration(item));
    if (!typeDeclaration || !(ts.isTypeAliasDeclaration(typeDeclaration) || ts.isInterfaceDeclaration(typeDeclaration))) return;
    const typeParameters = typeDeclaration.typeParameters ?? [];
    const localType = (specifier.propertyName ?? specifier.name).getText();
    const parameterNames = new Set(typeParameters.map(parameter => parameter.name.text));
    const hasExternalReferences = (node: ts.Node): boolean => {
        if (ts.isIdentifier(node)) {
            if (ts.isPropertySignature(node.parent) && node.parent.name === node) return false;
            return !parameterNames.has(node.text);
        }
        return ts.isImportTypeNode(node) || Boolean(ts.forEachChild(node, child => hasExternalReferences(child) || undefined));
    };
    if (typeDeclaration.getSourceFile() !== specifier.getSourceFile()
        && typeParameters.some(parameter => hasExternalReferences(parameter))) return;
    const parameters = typeParameters.length ? `<${typeParameters.map(parameter => parameter.getText()).join(', ')}>` : '';
    const argumentsList = typeParameters.length ? `<${[...parameterNames].join(', ')}>` : '';
    const reference = declaration.moduleSpecifier
        ? `import(${declaration.moduleSpecifier.getText()}).${localType}`
        : localType;
    return `type ${localName}${parameters} = ${reference}${argumentsList};`;
}

export async function analyzeUtilitySource(context: ProjectContext, filePath: string, content: string) {
    const program = await createUtilityProgram(context, filePath, content);
    const source = program.getSourceFile(filePath)!;
    const checker = program.getTypeChecker();
    const symbol = checker.getSymbolAtLocation(source);
    const format = await utilityModuleFormat(context, filePath, source);
    const commonJsType = symbol && format === 'cjs' ? checker.getTypeOfSymbolAtLocation(symbol, source) : undefined;
    const hasUtility = (name: UtilityName) => symbol !== undefined && (
        exportsValue(checker, symbol, name)
        || (commonJsType !== undefined && checker.getPropertyOfType(commonJsType, name) !== undefined)
    );
    const localSymbols = checker.getSymbolsInScope(source, ts.SymbolFlags.Value | ts.SymbolFlags.Type | ts.SymbolFlags.Alias | ts.SymbolFlags.Namespace);
    const moduleExports = symbol && checker.getExportsOfModule(symbol);

    return {
        hasCn: hasUtility(CN),
        hasFocusRing: hasUtility(FOCUS_RING),
        planCompletion(): { content: string; failures: string[] } {
            const bindings = new Set(localSymbols.map(local => local.name));
            const exports = new Map<UtilityName, string>();
            const localsToExport = new Set<UtilityName>();
            const edits = new MagicString(content);
            const typeExports = new Map<ts.ExportDeclaration, Set<ts.ExportSpecifier>>();
            const typeDeclarations: string[] = [];
            const failures: string[] = [];
            for (const name of utilityNames) {
                if (hasUtility(name)) continue;
                const existing = moduleExports?.find(item => item.name === name);
                const specifier = existing?.declarations?.find((declaration): declaration is ts.ExportSpecifier =>
                    ts.isExportSpecifier(declaration) && declaration.getSourceFile() === source,
                );
                const local = localSymbols.find(item => item.name === name);
                if (specifier) {
                    const generated = reserveName(bindings, name);
                    const bridge = typeForwarding(checker, specifier, generated);
                    if (!bridge) {
                        failures.push(`Export "${name}" requires a manual repair to preserve the existing type.`);
                        continue;
                    }
                    typeDeclarations.push(generated === name ? `export ${bridge}` : bridge);
                    exports.set(name, generated);
                    const declaration = specifier.parent.parent;
                    const changes = typeExports.get(declaration) ?? new Set<ts.ExportSpecifier>();
                    changes.add(specifier);
                    typeExports.set(declaration, changes);
                    continue;
                }
                if (local && hasValue(checker, local)) {
                    localsToExport.add(name);
                    exports.set(name, name);
                } else if (local && local.flags & ts.SymbolFlags.Alias) {
                    exports.set(name, reserveName(bindings, name));
                } else if (local && local.flags & ts.SymbolFlags.Value) {
                    failures.push(`Export "${name}" requires a manual repair to preserve the existing binding.`);
                } else {
                    exports.set(name, name);
                    bindings.add(name);
                }
            }
            updateTypeExports(source, edits, typeExports);
            const addition = [
                ...typeDeclarations,
                renderAdditions(source, format, bindings, exports, localsToExport),
            ].filter(Boolean).join('\n');
            return {
                content: addition ? edits.toString() + (content.trim() ? '\n' : '') + addition : content,
                failures,
            };
        },
    };
}
