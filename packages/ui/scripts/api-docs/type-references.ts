import ts from 'typescript'
import { publicImportStatements, type PublicBinding } from './public-symbols.js'
import { typeDefinition, typeSymbols, unalias } from './type-shape.js'

export interface TypeReferenceDoc {
    id: string
    name: string
    text: string
    imports: string[]
    dependencies: string[]
}

export function collectTypeReferenceDocs(
    root: string,
    checker: ts.TypeChecker,
    bindings: ReadonlyMap<ts.Symbol, readonly PublicBinding[]>,
): { getReferences: (symbol: ts.Symbol) => string[]; definitions: Map<string, TypeReferenceDoc> } {
    const definitions = new Map<string, TypeReferenceDoc>()
    const getReferences = (symbol: ts.Symbol): string[] => {
        const references = new Set<string>()
        const add = (candidate: ts.Symbol): void => {
            if (candidate === symbol) return
            const definition = typeDefinition(candidate, checker, root)
            if (!definition) return
            references.add(definition.id)
            if (definitions.has(definition.id)) return
            const doc = { ...definition, imports: publicImportStatements(bindings.get(candidate) ?? [], 'type'), dependencies: [] as string[] }
            definitions.set(definition.id, doc)
            doc.dependencies = getReferences(candidate)
        }
        const addType = (type: ts.Type): void => typeSymbols(type, checker).forEach(add)
        const visit = (node: ts.Node): void => {
            if (ts.isBlock(node)) return
            if (ts.isTypeReferenceNode(node) || ts.isExpressionWithTypeArguments(node)) {
                const name = ts.isTypeReferenceNode(node) ? node.typeName : node.expression
                const target = checker.getSymbolAtLocation(name)
                if (target) add(unalias(target, checker))
            } else if (ts.isImportTypeNode(node) && node.qualifier) {
                const target = checker.getSymbolAtLocation(node.qualifier)
                if (target) add(unalias(target, checker))
            }
            ts.forEachChild(node, visit)
        }
        for (const declaration of symbol.declarations ?? []) {
            visit(declaration)
            if (!(ts.isFunctionDeclaration(declaration) || ts.isVariableDeclaration(declaration))) continue
            const type = checker.getTypeOfSymbolAtLocation(symbol, declaration)
            addType(type)
            for (const signature of type.getCallSignatures()) {
                addType(signature.getReturnType())
                signature.parameters.forEach(parameter => addType(checker.getTypeOfSymbolAtLocation(parameter, declaration)))
            }
        }
        return [...references]
    }
    return { getReferences, definitions }
}

export function collectPublicTypeImports(root: string, checker: ts.TypeChecker, bindings: ReadonlyMap<ts.Symbol, readonly PublicBinding[]>): Map<string, string[]> {
    const imports = new Map<string, string[]>()
    for (const [symbol, locations] of bindings) {
        const statements = publicImportStatements(locations, 'type')
        if (!statements.length) continue
        const definition = typeDefinition(symbol, checker, root)
        if (definition) imports.set(definition.id, statements)
    }
    return imports
}
