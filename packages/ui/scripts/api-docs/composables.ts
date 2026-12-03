import path from 'node:path'
import ts from 'typescript'
import { type ApiContract, type PublicExport } from 'brutx-shared-vue/api-contract'
import { collectPublicBindings, createDocsChecker, getDocsProgram, groupPublicBindings, isComposableEntry, packageImportPath } from './public-symbols.js'
import { collectPublicTypeImports, collectTypeReferenceDocs, type TypeReferenceDoc } from './type-references.js'

export interface ComposableExportDoc {
    name: string
    kind: PublicExport['kind']
    description: string
    declarations: string[]
    importPaths: string[]
    callable?: boolean
    references?: string[]
}

export interface ComposableDoc {
    name: string
    slug?: string
    filePath: string
    exports: ComposableExportDoc[]
}

const FORMAT_FLAGS = ts.TypeFormatFlags.NoTruncation | ts.TypeFormatFlags.UseAliasDefinedOutsideCurrentScope

function renderDeclarations(
    symbol: ts.Symbol,
    exported: PublicExport,
    checker: ts.TypeChecker,
    source: ts.SourceFile,
): string[] {
    if (exported.kind === 'type') {
        const declarations = (symbol.declarations ?? []).filter(declaration =>
            ts.isInterfaceDeclaration(declaration) || ts.isTypeAliasDeclaration(declaration) || ts.isEnumDeclaration(declaration))
        return declarations.map(declaration => {
            const nameStart = declaration.name.getStart() - declaration.getStart()
            const nameEnd = declaration.name.getEnd() - declaration.getStart()
            const text = declaration.getText()
            return text.slice(0, nameStart) + exported.publicName + text.slice(nameEnd)
        })
    }
    const type = checker.getTypeOfSymbolAtLocation(symbol, symbol.valueDeclaration ?? source)
    const signatures = type.getCallSignatures()
    if (signatures.length > 0) {
        return signatures.map(signature => `function ${exported.publicName}${checker.signatureToString(signature, source, FORMAT_FLAGS)}`)
    }
    return [`const ${exported.publicName}: ${checker.typeToString(type, source, FORMAT_FLAGS)}`]
}

export function collectComposableDocs(packageRoot: string, repositoryRoot: string, contract: ApiContract): {
    composables: ComposableDoc[]
    references: Map<string, TypeReferenceDoc>
    publicTypeImports: Map<string, string[]>
} {
    const program = getDocsProgram(createDocsChecker(packageRoot, contract))
    const checker = program.getTypeChecker()
    const bindings = collectPublicBindings(packageRoot, contract, program)
    const bySymbol = groupPublicBindings(bindings)
    const { getReferences, definitions } = collectTypeReferenceDocs(repositoryRoot, checker, bySymbol)
    const groups = new Map<string, ComposableDoc>()
    for (const { entry, entryFile, exported, symbol } of bindings.filter(item => isComposableEntry(item.entry))) {
        const importer = path.join(packageRoot, entryFile)
        const resolution = ts.resolveModuleName(exported.source, importer, program.getCompilerOptions(), ts.sys).resolvedModule
        const source = resolution && program.getSourceFile(resolution.resolvedFileName)
        if (!source) throw new Error(`API_COMPOSABLE_SOURCE_MISSING ${entry.id}/${exported.publicName}`)
        const sourcePath = source.fileName
        const filePath = path.relative(packageRoot, sourcePath).split(path.sep).join('/')
        let group = groups.get(filePath)
        if (!group) {
            group = { name: path.basename(sourcePath, path.extname(sourcePath)), filePath, exports: [] }
            groups.set(filePath, group)
        }
        const importPath = packageImportPath(entry)
        const existing = group.exports.find(item => item.name === exported.publicName && item.kind === exported.kind)
        if (existing) {
            existing.importPaths.push(importPath)
            continue
        }
        group.exports.push({
            name: exported.publicName,
            kind: exported.kind,
            description: ts.displayPartsToString(symbol.getDocumentationComment(checker)),
            declarations: renderDeclarations(symbol, exported, checker, source),
            importPaths: [importPath],
            references: getReferences(symbol),
            callable: exported.kind === 'value' && checker.getTypeOfSymbolAtLocation(symbol, symbol.valueDeclaration ?? source).getCallSignatures().length > 0,
        })
    }
    for (const group of groups.values()) {
        const values = group.exports.filter(item => item.kind === 'value')
        if (!values.some(item => item.name === group.name) && values.length === 1) group.name = values[0].name
    }
    const pages = [...groups.values()]
    const callables = pages.flatMap(group => group.exports
        .filter(item => item.callable && item.name !== group.name)
        .map(item => ({ group, item })))
    const nameCounts = new Map<string, number>(pages.map(page => [page.name, 1]))
    for (const { item } of callables) nameCounts.set(item.name, (nameCounts.get(item.name) ?? 0) + 1)
    for (const { group, item } of callables) {
        pages.push({
            name: item.name,
            slug: nameCounts.get(item.name) === 1 ? item.name : `${group.name}.${item.name}`,
            filePath: group.filePath,
            exports: [item],
        })
    }
    return {
        composables: pages.sort((left, right) => (left.slug ?? left.name).localeCompare(right.slug ?? right.name, 'en')),
        references: definitions,
        publicTypeImports: collectPublicTypeImports(repositoryRoot, checker, bySymbol),
    }
}
