import path from 'node:path'
import ts from 'typescript'
import { createChecker } from 'vue-component-meta'
import { buildPublicEntryContent, getApiEntrySource, type ApiContract, type ApiEntryContract, type PublicExport } from 'brutx-shared-vue/api-contract'

import { unalias } from './type-shape.js'

export function createDocsChecker(packageRoot: string, contract: ApiContract): ReturnType<typeof createChecker> {
    const loader = createChecker(path.join(packageRoot, 'tsconfig.typedoc.json'))
    for (const entry of contract.entries) {
        if (entry.kind === 'style' || entry.kind === 'locales') continue
        loader.updateFile(path.join(packageRoot, getApiEntrySource(entry)), buildPublicEntryContent(entry.exports, entry.sideEffects))
    }
    return loader
}

export function getDocsProgram(loader: ReturnType<typeof createChecker>): ts.Program {
    const program = loader.getProgram()
    if (!program) throw new Error('API_DOCS_PROGRAM_MISSING')
    return program
}

export function isComposableEntry(entry: ApiEntryContract): boolean {
    return entry.kind === 'composable' || entry.id === 'composables'
}

export function isUtilityExport(item: PublicBinding, packageRoot: string): boolean {
    return item.symbol.declarations?.some(declaration =>
        path.relative(packageRoot, declaration.getSourceFile().fileName).startsWith(path.join('src', 'lib') + path.sep)) ?? false
}

export function packageImportPath(entry: ApiEntryContract): string {
    return `brutx-ui-vue${entry.subpath.slice(1)}`
}

export function importStatement(name: string, kind: PublicExport['kind'], specifier: string): string {
    return `import${kind === 'type' ? ' type' : ''} { ${name} } from '${specifier}'`
}

export interface PublicBinding {
    entry: ApiEntryContract
    exported: PublicExport
    symbol: ts.Symbol
    entryFile: string
}

export function collectPublicBindings(packageRoot: string, contract: ApiContract, program: ts.Program): PublicBinding[] {
    const checker = program.getTypeChecker()
    return contract.entries.filter(entry => entry.kind !== 'style').flatMap(entry => {
        const entryFile = getApiEntrySource(entry)
        const source = program.getSourceFile(path.join(packageRoot, entryFile))
        const module = source && checker.getSymbolAtLocation(source)
        const bindings = new Map(module && checker.getExportsOfModule(module).map(symbol => [symbol.getName(), symbol]))
        return entry.exports.map(exported => {
            const binding = bindings.get(exported.publicName)
            if (!binding) throw new Error(`API_DOCS_EXPORT_MISSING ${entry.id}/${exported.publicName}`)
            return { entry, exported, symbol: unalias(binding, checker), entryFile }
        })
    })
}

export function publicImportStatements(bindings: readonly PublicBinding[], kind?: PublicExport['kind']): string[] {
    const statements = bindings.filter(item => !kind || item.exported.kind === kind)
        .map(({ entry, exported }) => importStatement(exported.publicName, exported.kind, packageImportPath(entry)))
    return [...new Set(statements)]
}

export function groupPublicBindings(bindings: readonly PublicBinding[]): Map<ts.Symbol, PublicBinding[]> {
    const bySymbol = new Map<ts.Symbol, PublicBinding[]>()
    for (const item of bindings) {
        const locations = bySymbol.get(item.symbol) ?? []
        locations.push(item)
        bySymbol.set(item.symbol, locations)
    }
    return bySymbol
}
