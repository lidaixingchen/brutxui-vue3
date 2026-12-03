import path from 'node:path'
import {
    Application,
    Comment,
    Converter,
    DeclarationReflection,
    makeRecursiveVisitor,
    ParameterReflection,
    ReflectionKind,
    SignatureReflection,
    TypeParameterReflection,
    type Context,
} from 'typedoc'
import ts from 'typescript'
import { buildPublicEntryContent, type ApiContract, type PublicExport } from 'brutx-shared-vue/api-contract'
import { collectPublicBindings, createDocsChecker, getDocsProgram, groupPublicBindings, isComposableEntry, isUtilityExport, publicImportStatements, type PublicBinding } from './public-symbols.js'

const MODULES = {
    composables: { name: 'composables', title: '组合式函数及其公开类型' },
    utilities: { name: 'utilities', title: '工具及其公开类型' },
    references: { name: 'referenced-types', title: '签名引用的类型' },
} as const

function entryContent(title: string, exports: PublicExport[]): string {
    return `/** ${title}\n * @module\n */\n${buildPublicEntryContent(exports)}export {}\n`
}

function projectEntries(bindings: PublicBinding[], packageRoot: string): Record<'composables' | 'utilities', PublicExport[]> {
    const entries: Record<'composables' | 'utilities', PublicExport[]> = { composables: [], utilities: [] }
    for (const locations of groupPublicBindings(bindings).values()) {
        const aggregate = locations.find(item => item.entry.id === 'composables')
        const utility = locations.find(item => isUtilityExport(item, packageRoot))
        const selected = aggregate ?? utility ?? locations.find(item => isComposableEntry(item.entry))
        if (!selected) continue
        const { publicName, kind } = selected.exported
        const category = aggregate || !utility ? 'composables' : 'utilities'
        entries[category].push({
            source: `./${selected.entryFile.slice('src/'.length).replace(/\.ts$/u, '')}`,
            sourceName: publicName,
            publicName,
            kind,
        })
    }
    return entries
}

function includeReferencedTypes(context: Context, packageRoot: string): void {
    const { checker, program } = context
    const seen = new Set<string>()
    const visitor = makeRecursiveVisitor({
        reference(type) {
            const id = type.symbolId
            if (type.reflection || !id?.fileName || seen.has(id.getStableKey())) return
            if (!path.relative(packageRoot, id.fileName).startsWith(`src${path.sep}`)) return
            seen.add(id.getStableKey())
            const source = program.getSourceFile(id.fileName)
            const declaration = source?.statements.find((statement): statement is ts.TypeAliasDeclaration | ts.InterfaceDeclaration | ts.EnumDeclaration | ts.ClassDeclaration =>
                (ts.isTypeAliasDeclaration(statement) || ts.isInterfaceDeclaration(statement) || ts.isEnumDeclaration(statement)
                    || ts.isClassDeclaration(statement)) && statement.name?.text === id.qualifiedName)
            const symbol = declaration?.name
                ? checker.getSymbolAtLocation(declaration.name)
                : undefined
            if (symbol) context.converter.convertSymbol(context, symbol)
        },
    })
    const visited = new Set<number>()
    const pending = Object.values(context.project.reflections)
    context.converter.permitDeferredConversion()
    while (pending.length) {
        for (const reflection of pending) {
            visited.add(reflection.id)
            if (reflection instanceof DeclarationReflection) {
                reflection.type?.visit(visitor)
                reflection.extendedTypes?.forEach(type => type.visit(visitor))
                reflection.implementedTypes?.forEach(type => type.visit(visitor))
            } else if (reflection instanceof SignatureReflection || reflection instanceof ParameterReflection || reflection instanceof TypeParameterReflection) {
                reflection.type?.visit(visitor)
                if (reflection instanceof TypeParameterReflection) reflection.default?.visit(visitor)
            }
        }
        context.converter.finalizeDeferredConversion()
        pending.splice(0, pending.length, ...Object.values(context.project.reflections).filter(reflection => !visited.has(reflection.id)))
        if (pending.length) context.converter.permitDeferredConversion()
    }
}

function getSourceFile(program: ts.Program, filename: string): ts.SourceFile {
    const source = program.getSourceFile(filename)
    if (!source) throw new Error(`API_TYPEDOC_SOURCE_MISSING ${filename}`)
    return source
}

export async function generateTypeDoc(packageRoot: string, contract: ApiContract, out: string): Promise<void> {
    const loader = createDocsChecker(packageRoot, contract)
    const projection = projectEntries(collectPublicBindings(packageRoot, contract, getDocsProgram(loader)), packageRoot)
    const entryPoints = (Object.keys(MODULES) as (keyof typeof MODULES)[]).map(key => {
        const module = MODULES[key]
        const displayName = module.name
        const filename = path.join(packageRoot, 'src', `api-docs-${displayName}.ts`)
        loader.updateFile(filename, entryContent(module.title, key === 'references' ? [] : projection[key]))
        return { displayName, filename }
    })

    const program = getDocsProgram(loader)
    const bindings = groupPublicBindings(collectPublicBindings(packageRoot, contract, program))
    const app = await Application.bootstrapWithPlugins({ options: path.join(packageRoot, 'typedoc.json'), out })
    // TypeDoc 校验 TypeScript 源文件，Vue 模板由独立的 vue-tsc 入口校验。
    const diagnostics = [
        ...program.getOptionsDiagnostics(),
        ...program.getGlobalDiagnostics(),
        ...program.getSourceFiles().filter(source => !source.isDeclarationFile && source.fileName.endsWith('.ts'))
            .flatMap(source => [...program.getSyntacticDiagnostics(source), ...program.getSemanticDiagnostics(source)]),
    ]
    if (diagnostics.length) {
        throw new Error(ts.formatDiagnostics(diagnostics, {
            getCurrentDirectory: () => packageRoot,
            getCanonicalFileName: filename => filename,
            getNewLine: () => '\n',
        }))
    }
    let referenceContext: Context | undefined
    app.converter.on(Converter.EVENT_CREATE_DECLARATION, (context, reflection) => {
        if (reflection.kindOf(ReflectionKind.Module) && reflection.name === MODULES.references.name) {
            referenceContext = context.withScope(reflection)
        }
    })
    app.converter.on(Converter.EVENT_RESOLVE_BEGIN, context => {
        if (!referenceContext) throw new Error('API_TYPEDOC_REFERENCE_MODULE_MISSING')
        includeReferencedTypes(referenceContext, packageRoot)
        for (const reflection of context.project.children?.flatMap(module => module.children ?? []) ?? []) {
            const symbol = context.getSymbolFromReflection(reflection)
            if (!symbol) continue
            const imports = publicImportStatements(bindings.get(symbol) ?? [])
            const text = imports.length
                ? `导入路径\n\n${imports.map(statement => `\`\`\`typescript\n${statement}\n\`\`\``).join('\n\n')}\n\n`
                : '可通过引用该类型的参数或返回值推导此结构。\n\n'
            reflection.comment ??= new Comment()
            reflection.comment.summary.unshift({ kind: 'text', text })
        }
    })
    const project = app.converter.convert(entryPoints.map(({ displayName, filename }) => ({
        displayName,
        program,
        sourceFile: getSourceFile(program, filename),
    })))
    if (app.logger.hasErrors()) throw new Error('API_TYPEDOC_CONVERSION_FAILED')
    app.validate(project)
    if (app.logger.hasErrors() || app.logger.hasWarnings()) throw new Error('API_TYPEDOC_VALIDATION_FAILED')
    await app.generateOutputs(project)
    if (app.logger.hasErrors() || app.logger.hasWarnings()) throw new Error('API_TYPEDOC_OUTPUT_FAILED')
}
