import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, relative, resolve, sep } from 'node:path'
import { decode, encode, type SourceMapMappings } from '@jridgewell/sourcemap-codec'
import { proxyCreateProgram } from '@volar/typescript'
import { createParsedCommandLine, createVueLanguagePlugin, type Language } from '@vue/language-core'
import type { ApiExportsManifest } from 'brutx-shared-vue/api-contract'
import ts from 'typescript'
import type { Plugin } from 'vite'

const declarationExtension = /\.d\.(ts|mts|cts)$/u
const relativeSpecifier = /^\.\.?\//u
const sourceAlias = '@/'
const navigationSourceDirectory = 'sources'
const runtimeExtensions = { ts: '.js', mts: '.mjs', cts: '.cjs' } as const

function absolutePath(...parts: string[]): string {
    return resolve(...parts).split(sep).join('/')
}

function moduleSpecifier(from: string, to: string): string {
    const path = relative(dirname(from), to).split(sep).join('/').replace(
        declarationExtension,
        (_, extension: keyof typeof runtimeExtensions) => runtimeExtensions[extension],
    )
    return relativeSpecifier.test(path) ? path : `./${path}`
}

interface Edit {
    start: number
    end: number
    text: string
}

function isInternalSpecifier(specifier: string): boolean {
    return relativeSpecifier.test(specifier) || specifier.startsWith(sourceAlias)
}

function declarationEdits(source: ts.SourceFile, findTarget: (specifier: string) => string | undefined): Edit[] {
    const edits: Edit[] = []
    function visit(node: ts.Node) {
        let literal: ts.Node | undefined
        if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
            literal = node.moduleSpecifier
        } else if (ts.isExternalModuleReference(node)) {
            literal = node.expression
        } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
            literal = node.argument.literal
        } else if (ts.isModuleDeclaration(node)) {
            literal = node.name
        }
        if (literal && ts.isStringLiteral(literal) && isInternalSpecifier(literal.text)) {
            // 构建将组件样式合入 CSS 产物，样式导入没有声明依赖。
            if (ts.isImportDeclaration(node) && !node.importClause && literal.text.endsWith('.css')) {
                edits.push({ start: node.getStart(source), end: node.end, text: '' })
                return
            }
            const target = findTarget(literal.text)
            if (target && target !== literal.text) {
                edits.push({ start: literal.getStart(source), end: literal.end, text: JSON.stringify(target) })
            }
        }
        ts.forEachChild(node, visit)
    }
    visit(source)
    return edits
}

interface DeclarationMap {
    sourceRoot: string
    sources: string[]
    mappings: string
}

function vueSourcePosition(language: Language<string>, program: ts.Program, path: string) {
    const script = language.scripts.get(path)
    const generated = script?.generated
    const service = generated?.languagePlugin.typescript?.getServiceScript(generated.root)
    const virtualSource = program.getSourceFile(path)
    if (!script || !service || !virtualSource) return
    const mapper = language.maps.get(service.code, script)
    const source = ts.createSourceFile(path, script.snapshot.getText(0, script.snapshot.getLength()), ts.ScriptTarget.Latest)
    const leadingOffset = service.preventLeadingOffset ? 0 : script.snapshot.getLength()

    return (line: number, character: number) => {
        const offset = virtualSource.getPositionOfLineAndCharacter(line, character) - leadingOffset
        for (const [sourceOffset] of mapper.toSourceLocation(offset)) {
            return source.getLineAndCharacterOfPosition(sourceOffset)
        }
    }
}

function updateDeclarationMap(
    map: DeclarationMap,
    sourcePaths: readonly string[],
    source: ts.SourceFile,
    edited: ts.SourceFile,
    edits: readonly Edit[],
    language: Language<string>,
    program: ts.Program,
): void {
    const vuePositions = sourcePaths.map(path => path.endsWith('.vue') ? vueSourcePosition(language, program, path) : undefined)
    if (edits.length === 0 && !vuePositions.some(Boolean)) return

    const mappings: SourceMapMappings = []
    let editIndex = 0
    let offset = 0
    for (const [line, segments] of decode(map.mappings).entries()) {
        for (const segment of segments) {
            const position = source.getPositionOfLineAndCharacter(line, segment[0])
            let edit = edits[editIndex]
            while (edit && position >= edit.end) {
                offset += edit.text.length - (edit.end - edit.start)
                edit = edits[++editIndex]
            }
            if (edit && (position > edit.start || (position === edit.start && !edit.text))) continue

            const { line: updatedLine, character } = edited.getLineAndCharacterOfPosition(position + offset)
            const updated = mappings[updatedLine] ??= []
            if (segment.length !== 1) {
                const toSource = vuePositions[segment[1]]
                if (toSource) {
                    const location = toSource(segment[2], segment[3])
                    // Volar 的虚拟辅助代码没有对应的 Vue 源位置。
                    if (!location) {
                        updated.push([character])
                        continue
                    }
                    segment[2] = location.line
                    segment[3] = location.character
                }
            }
            segment[0] = character
            updated.push(segment)
        }
    }
    map.mappings = encode(Array.from(mappings, line => line ?? []))
}

function normalizeDeclarations(
    files: Map<string, string>,
    sourceRoot: string,
    outDir: string,
    language: Language<string>,
    program: ts.Program,
): Map<string, string> {
    const productionSources = new Set(program.getRootFileNames())
    const navigationSources = new Map<string, string>()
    const bundlerOptions = {
        module: ts.ModuleKind.ESNext,
        moduleResolution: ts.ModuleResolutionKind.Bundler,
        paths: { [`${sourceAlias}*`]: [`${outDir}/*`] },
    }
    const host: ts.ModuleResolutionHost = {
        getCurrentDirectory: () => outDir,
        fileExists: path => files.has(path),
        readFile: path => files.get(path),
    }
    const nodeOptions = { module: ts.ModuleKind.NodeNext, moduleResolution: ts.ModuleResolutionKind.NodeNext }
    const bundlerCache = ts.createModuleResolutionCache(outDir, path => path, bundlerOptions)
    const nodeCache = ts.createModuleResolutionCache(outDir, path => path, nodeOptions)
    for (const [path, content] of files) {
        if (!declarationExtension.test(path)) continue
        const source = ts.createSourceFile(path, content, ts.ScriptTarget.Latest)
        const edits = declarationEdits(source, specifier => {
            const target = ts.resolveModuleName(specifier, path, bundlerOptions, host, bundlerCache).resolvedModule?.resolvedFileName
            if (!target || !declarationExtension.test(target)) return
            const esmTarget = ts.resolveModuleName(specifier, path, nodeOptions, host, nodeCache, undefined, ts.ModuleKind.ESNext)
                .resolvedModule?.resolvedFileName
            return esmTarget === target ? specifier : moduleSpecifier(path, target)
        })
        const normalized = edits.reduceRight(
            (text, edit) => text.slice(0, edit.start) + edit.text + text.slice(edit.end),
            content,
        )
        files.set(path, normalized)
        const mapPath = `${path}.map`
        const mapContent = files.get(mapPath)
        if (mapContent) {
            const map = JSON.parse(mapContent) as DeclarationMap
            const sourcePaths = map.sources.map(sourcePath => absolutePath(dirname(mapPath), map.sourceRoot, sourcePath))
            const edited = edits.length ? ts.createSourceFile(path, normalized, ts.ScriptTarget.Latest) : source
            updateDeclarationMap(map, sourcePaths, source, edited, edits, language, program)
            map.sourceRoot = ''
            map.sources = sourcePaths.map(original => {
                if (!productionSources.has(original)) {
                    throw new Error(`声明映射引用了生产编译范围之外的文件：${original}`)
                }
                const destination = absolutePath(outDir, navigationSourceDirectory, relative(sourceRoot, original))
                navigationSources.set(destination, original)
                return relative(dirname(mapPath), destination).split(sep).join('/')
            })
            files.set(mapPath, JSON.stringify(map))
        }
    }
    return navigationSources
}

function emitDeclarations(root: string, outDir: string, manifest: ApiExportsManifest) {
    const configPath = resolve(root, 'tsconfig.declarations.json')
    const { vueOptions } = createParsedCommandLine(ts, ts.sys, configPath)
    const plugin = createVueLanguagePlugin<string>(ts, {}, vueOptions, path => path)
    const config = ts.readConfigFile(configPath, ts.sys.readFile)
    const report = (diagnostics: readonly ts.Diagnostic[]) => {
        if (diagnostics.length) throw new Error(ts.formatDiagnosticsWithColorAndContext(diagnostics, ts.createCompilerHost({})))
    }
    if (config.error) report([config.error])
    const project = ts.parseJsonConfigFileContent(config.config, ts.sys, root, { outDir }, configPath, undefined, plugin.typescript?.extraFileExtensions)
    report(project.errors)

    let vueLanguage: Language<string> | undefined
    const createProgram = proxyCreateProgram(ts, ts.createProgram, (_, { options }) => ({
        languagePlugins: [createVueLanguagePlugin<string>(ts, options, vueOptions, path => path)],
        setup(language) { vueLanguage = language },
    }))
    // Vue 单文件组件以 Volar 虚拟脚本参与 TypeScript 编译。
    const options = { ...project.options, allowNonTsExtensions: true }
    const program = createProgram({
        rootNames: project.fileNames,
        options,
        host: ts.createCompilerHost(options),
    })
    report(ts.getPreEmitDiagnostics(program))
    const files = new Map<string, string>()
    const result = program.emit(undefined, (path, content) => files.set(path, content))
    report(result.diagnostics)
    if (result.emitSkipped || !vueLanguage) throw new Error('UI 类型声明生成失败')
    const sourceRoot = absolutePath(root, 'src')
    const navigationSources = normalizeDeclarations(files, sourceRoot, outDir, vueLanguage, program)

    for (const entry of manifest.entries) {
        if (!entry.output.types) continue
        const output = absolutePath(outDir, relative(resolve(root, 'dist'), resolve(root, entry.output.types)))
        if (files.has(output)) continue
        const source = absolutePath(outDir, relative(sourceRoot, resolve(root, entry.source)).replace(/\.ts$/u, '.d.ts'))
        if (!files.has(source)) throw new Error(`找不到公开入口 ${entry.subpath} 的声明文件`)
        files.set(output, `export * from '${moduleSpecifier(output, source)}'\n`)
    }

    for (const [path, original] of navigationSources) {
        mkdirSync(dirname(path), { recursive: true })
        copyFileSync(original, path)
    }
    for (const [path, content] of files) {
        mkdirSync(dirname(path), { recursive: true })
        writeFileSync(path, content)
    }
}

export function buildDeclarations(manifest: ApiExportsManifest): Plugin {
    let root: string
    return {
        name: 'brutx-ui-declarations',
        apply: 'build',
        configResolved(config) { root = config.root },
        writeBundle({ dir }) {
            if (!dir) throw new Error('UI 构建需要声明输出目录')
            emitDeclarations(root, absolutePath(root, dir), manifest)
        },
    }
}
