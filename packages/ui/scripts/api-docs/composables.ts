import path from 'node:path'
import ts from 'typescript'
import { getApiEntrySource, type ApiContract, type PublicExport } from 'brutx-shared-vue/api-contract'

export interface ComposableExportDoc {
    name: string
    kind: PublicExport['kind']
    description: string
    declarations: string[]
    importPaths: string[]
    callable?: boolean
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

export function collectComposableDocs(packageRoot: string, contract: ApiContract): ComposableDoc[] {
    const tsconfig = path.join(packageRoot, 'tsconfig.typedoc.json')
    const config = ts.getParsedCommandLineOfConfigFile(tsconfig, {}, {
        ...ts.sys,
        onUnRecoverableConfigFileDiagnostic: diagnostic => {
            throw new Error(ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'))
        },
    })
    if (!config) throw new Error(`API_COMPOSABLE_CONFIG_MISSING ${tsconfig}`)

    const entries = contract.entries.filter(entry => entry.kind === 'composable' || entry.id === 'composables')
    const exportSources = entries.flatMap(entry => {
        const importer = path.join(packageRoot, getApiEntrySource(entry))
        return entry.exports.map(exported => {
            const resolution = ts.resolveModuleName(exported.source, importer, config.options, ts.sys).resolvedModule
            if (!resolution) throw new Error(`API_COMPOSABLE_SOURCE_MISSING ${entry.id}/${exported.publicName}`)
            return { entry, exported, sourcePath: resolution.resolvedFileName }
        })
    })
    const rootFiles = [...new Set(exportSources.map(item => item.sourcePath))]
    const program = ts.createProgram(rootFiles, config.options)
    const checker = program.getTypeChecker()
    const groups = new Map<string, ComposableDoc>()
    for (const { entry, exported, sourcePath } of exportSources) {
        const source = program.getSourceFile(sourcePath)
        const module = source && checker.getSymbolAtLocation(source)
        const binding = module && checker.getExportsOfModule(module).find(symbol => symbol.getName() === exported.sourceName)
        if (!source || !binding) throw new Error(`API_COMPOSABLE_EXPORT_MISSING ${entry.id}/${exported.publicName}`)
        const symbol = binding.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(binding) : binding
        const filePath = path.relative(packageRoot, sourcePath).split(path.sep).join('/')
        let group = groups.get(filePath)
        if (!group) {
            group = { name: path.basename(sourcePath, path.extname(sourcePath)), filePath, exports: [] }
            groups.set(filePath, group)
        }
        const importPath = entry.subpath.replace(/^\./u, 'brutx-ui-vue')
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
    return pages.sort((left, right) => (left.slug ?? left.name).localeCompare(right.slug ?? right.name, 'en'))
}
