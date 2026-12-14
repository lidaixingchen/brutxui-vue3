import fs from 'node:fs'
import path from 'node:path'
import ts from 'typescript'
import { SfcAstEngine } from './ast/sfc-ast-engine.js'
import {
    createModuleResolver,
    type ModuleAlias,
} from './module-resolver.js'

/**
 * Types shared by the UI public API contract and build-time consumers.
 *
 * The contract deliberately separates public projections from ownership and
 * Registry installation metadata. A source module may belong to a component
 * closure without being exported from a package entry.
 */

export type PublicExportKind = 'value' | 'type'

export type ApiLayer =
    | 'runtime/helper'
    | 'foundation'
    | 'composite'
    | 'effect'
    | 'block'

export type ApiEntryKind = 'root' | 'component' | 'composable' | 'locales' | 'style'

export interface PublicExport {
    /** Module specifier relative to the generated entry that consumes it. */
    readonly source: string
    readonly sourceName: string
    readonly publicName: string
    readonly kind: PublicExportKind
}

export interface ParsedModuleExport {
    readonly sourceName: string
    readonly publicName: string
    readonly kind: PublicExportKind
    readonly moduleSpecifier?: string
    readonly isStar?: boolean
    readonly isNamespace?: boolean
}

export interface ApiModuleContract {
    /** Stable ID used to join entries, ownership and Registry mappings. */
    readonly id: string
    /** Package-relative source directory or file. */
    readonly source: string
    readonly owner: string
    readonly layer: ApiLayer
    readonly public: boolean
}

export interface ApiEntryContract {
    readonly id: string
    readonly subpath: string
    readonly kind: ApiEntryKind
    readonly moduleIds: readonly string[]
    readonly exports: readonly PublicExport[]
    readonly sideEffects?: readonly string[]
}

export interface RegistryInstallContract {
    readonly componentId: string
    readonly moduleId: string
    readonly entryId: string
}

export interface ApiDynamicDependency {
    readonly importer?: string
    readonly specifier: string
}

export interface ApiContract {
    readonly modules: readonly ApiModuleContract[]
    readonly entries: readonly ApiEntryContract[]
    readonly registry: readonly RegistryInstallContract[]
    readonly dynamicDependencies?: readonly ApiDynamicDependency[]
}

export interface ApiOutputMapping {
    readonly import?: string
    readonly types?: string
}

export interface ApiExportsManifestEntry extends ApiEntryContract {
    /** Package-relative source file consumed by the build entry. */
    readonly source: string
    /** Package-relative emitted artifacts for this entry. */
    readonly output: ApiOutputMapping
}

export interface ApiExportsManifest {
    readonly version: 1
    readonly modules: readonly ApiModuleContract[]
    readonly entries: readonly ApiExportsManifestEntry[]
    readonly registry: readonly RegistryInstallContract[]
}

export interface ComponentExportProjection {
    readonly componentId: string
    readonly exports: readonly PublicExport[]
}

export interface ApiSourceValidationOptions {
    readonly packageRoot: string
    readonly tsconfigPath?: string
    readonly aliases?: readonly ModuleAlias[]
    readonly viteAliases?: readonly ModuleAlias[]
}

export type ApiSourceValidationCode =
    | 'ENTRY_SOURCE_UNRESOLVED'
    | 'ENTRY_SOURCE_PARSE_ERROR'
    | 'PUBLIC_EXPORT_NOT_FOUND'
    | 'PUBLIC_EXPORT_KIND_MISMATCH'
    | 'PUBLIC_EXPORT_AMBIGUOUS'
    | 'PUBLIC_EXPORT_REEXPORT_UNRESOLVED'
    | 'ENTRY_EXPORT_MISSING'
    | 'ENTRY_EXPORT_KIND_MISMATCH'
    | 'ENTRY_EXPORT_AMBIGUOUS'
    | 'ENTRY_EXPORT_UNDECLARED'

export interface ApiSourceValidationIssue {
    readonly code: ApiSourceValidationCode
    readonly entryId: string
    readonly source: string
    readonly sourceName: string
    readonly publicName: string
    readonly kind: PublicExportKind
    readonly importer: string
    readonly message: string
    readonly target?: string
}

export const API_EXPORTS_MANIFEST_VERSION = 1 as const

function entryName(entry: ApiEntryContract): string {
    if (entry.subpath === '.') return 'index'
    return entry.subpath.replace(/^\.\//u, '')
}

/** Return the source file that implements a generated API entry. */
export function getApiEntrySource(entry: ApiEntryContract): string {
    if (entry.kind === 'style') {
        return entry.subpath === './preflight.css' ? 'src/preflight.css' : 'src/styles.css'
    }
    if (entry.id === 'root' || entry.subpath === '.') return 'src/index.ts'
    if (entry.id === 'composables') return 'src/composables/index.ts'
    if (entry.kind === 'locales') return 'src/locales/index.ts'
    if (entry.kind === 'component') return `src/components/${entryName(entry)}/index.ts`
    if (entry.kind === 'composable') return `src/entries/${entryName(entry)}.ts`
    return `src/${entryName(entry)}`
}

/** Return the import/types artifacts associated with a generated API entry. */
export function getApiEntryOutput(entry: ApiEntryContract): ApiOutputMapping {
    if (entry.kind === 'style') {
        const fileName = entry.subpath === './preflight.css' ? 'preflight.css' : 'styles.css'
        return { import: `./dist/${fileName}` }
    }
    if (entry.id === 'root' || entry.subpath === '.') {
        return { import: './dist/index.js', types: './dist/index.d.ts' }
    }
    if (entry.id === 'composables') {
        return { import: './dist/composables.js', types: './dist/composables.d.ts' }
    }
    if (entry.kind === 'locales') {
        return { import: './dist/locales.js', types: './dist/locales.d.ts' }
    }
    if (entry.kind === 'composable') {
        return {
            import: `./dist/composables/${entryName(entry)}.js`,
            types: `./dist/entries/${entryName(entry)}.d.ts`,
        }
    }
    const outputPath = `components/${entryName(entry)}/index`
    return { import: `./dist/${outputPath}.js`, types: `./dist/${outputPath}.d.ts` }
}

export function buildApiExportsManifest(contract: ApiContract): ApiExportsManifest {
    assertApiContractShape(contract)
    return {
        version: API_EXPORTS_MANIFEST_VERSION,
        modules: contract.modules,
        entries: contract.entries.map((entry) => ({
            ...entry,
            source: getApiEntrySource(entry),
            output: getApiEntryOutput(entry),
        })),
        registry: contract.registry,
    }
}

export function assertApiExportsManifestShape(manifest: ApiExportsManifest): void {
    if (manifest.version !== API_EXPORTS_MANIFEST_VERSION) {
        throw new Error(`Unsupported API exports manifest version: ${String(manifest.version)}`)
    }
    assertApiContractShape(manifest)
    const subpaths = new Set<string>()
    const outputPaths = new Set<string>()
    for (const entry of manifest.entries) {
        if (!entry.source || !entry.output) {
            throw new Error(`API exports manifest entry is missing source/output: ${entry.id}`)
        }
        if (subpaths.has(entry.subpath)) {
            throw new Error(`Duplicate API exports manifest subpath: ${entry.subpath}`)
        }
        subpaths.add(entry.subpath)
        for (const output of [entry.output.import, entry.output.types]) {
            if (!output) continue
            if (outputPaths.has(output)) throw new Error(`Duplicate API exports manifest output: ${output}`)
            outputPaths.add(output)
        }
    }
}

function hasExportModifier(node: ts.Node): boolean {
    return ts.canHaveModifiers(node)
        ? ts.getModifiers(node)?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword) ?? false
        : false
}

function hasDefaultModifier(node: ts.Node): boolean {
    return ts.canHaveModifiers(node)
        ? ts.getModifiers(node)?.some((modifier) => modifier.kind === ts.SyntaxKind.DefaultKeyword) ?? false
        : false
}

const exportKinds = ['value', 'type'] as const

function declarationKinds(node: ts.Statement): readonly PublicExportKind[] {
    if (ts.isClassDeclaration(node) || ts.isEnumDeclaration(node)) return exportKinds
    if (
        ts.isInterfaceDeclaration(node) ||
        ts.isTypeAliasDeclaration(node)
    ) return ['type']
    if (
        ts.isFunctionDeclaration(node) ||
        ts.isVariableStatement(node)
    ) return ['value']
    return []
}

function parseTypeScriptExports(source: string, filename: string): ParsedModuleExport[] {
    const scriptKind = filename.endsWith('.tsx')
        ? ts.ScriptKind.TSX
        : filename.endsWith('.jsx')
            ? ts.ScriptKind.JSX
            : filename.endsWith('.js') || filename.endsWith('.mjs') || filename.endsWith('.cjs')
                ? ts.ScriptKind.JS
                : ts.ScriptKind.TS
    const sourceFile = ts.createSourceFile(filename, source, ts.ScriptTarget.Latest, true, scriptKind)
    const exports: ParsedModuleExport[] = []
    interface LocalBinding {
        readonly sourceName: string
        readonly kind: PublicExportKind
        readonly moduleSpecifier?: string
        readonly isNamespace?: boolean
    }
    const localBindings = new Map<string, LocalBinding[]>()
    const addLocalBinding = (name: string, binding: LocalBinding): void => {
        const bindings = localBindings.get(name)
        if (bindings) bindings.push(binding)
        else localBindings.set(name, [binding])
    }
    const bindingNames = (name: ts.BindingName): string[] => ts.isIdentifier(name)
        ? [name.text]
        : name.elements.flatMap(element => ts.isOmittedExpression(element) ? [] : bindingNames(element.name))
    const declarationNames = (statement: ts.Statement): string[] => {
        if (
            ts.isClassDeclaration(statement) ||
            ts.isEnumDeclaration(statement) ||
            ts.isFunctionDeclaration(statement) ||
            ts.isInterfaceDeclaration(statement) ||
            ts.isTypeAliasDeclaration(statement)
        ) {
            return statement.name ? [statement.name.text] : []
        }
        if (!ts.isVariableStatement(statement)) return []
        return statement.declarationList.declarations.flatMap(declaration => bindingNames(declaration.name))
    }

    for (const statement of sourceFile.statements) {
        if (ts.isImportDeclaration(statement)) {
            const clause = statement.importClause
            const moduleSpecifier = ts.isStringLiteral(statement.moduleSpecifier)
                ? statement.moduleSpecifier.text
                : undefined
            if (!clause || !moduleSpecifier) continue
            if (clause.name) {
                addLocalBinding(clause.name.text, {
                    sourceName: 'default',
                    kind: clause.isTypeOnly ? 'type' : 'value',
                    moduleSpecifier,
                })
            }
            if (!clause.namedBindings) continue
            if (ts.isNamespaceImport(clause.namedBindings)) {
                addLocalBinding(clause.namedBindings.name.text, {
                    sourceName: '*',
                    kind: clause.isTypeOnly ? 'type' : 'value',
                    moduleSpecifier,
                    isNamespace: true,
                })
                continue
            }
            for (const element of clause.namedBindings.elements) {
                addLocalBinding(element.name.text, {
                    sourceName: element.propertyName?.text ?? element.name.text,
                    kind: clause.isTypeOnly || element.isTypeOnly ? 'type' : 'value',
                    moduleSpecifier,
                })
            }
            continue
        }

        for (const kind of declarationKinds(statement)) {
            for (const name of declarationNames(statement)) {
                addLocalBinding(name, { sourceName: name, kind })
            }
        }
    }

    const append = (item: ParsedModuleExport): void => {
        const duplicate = exports.some((candidate) =>
            candidate.publicName === item.publicName && candidate.kind === item.kind &&
            candidate.sourceName === item.sourceName && candidate.moduleSpecifier === item.moduleSpecifier &&
            candidate.isStar === item.isStar && candidate.isNamespace === item.isNamespace,
        )
        if (!duplicate) exports.push(item)
    }

    for (const statement of sourceFile.statements) {
        if (ts.isExportDeclaration(statement)) {
            const moduleSpecifier = statement.moduleSpecifier && ts.isStringLiteral(statement.moduleSpecifier)
                ? statement.moduleSpecifier.text
                : undefined
            if (!statement.exportClause) {
                append({
                    sourceName: '*',
                    publicName: '*',
                    kind: statement.isTypeOnly ? 'type' : 'value',
                    moduleSpecifier,
                    isStar: true,
                })
                continue
            }
            if (ts.isNamespaceExport(statement.exportClause)) {
                append({
                    sourceName: '*',
                    publicName: statement.exportClause.name.text,
                    kind: statement.isTypeOnly ? 'type' : 'value',
                    moduleSpecifier,
                    isNamespace: true,
                })
                continue
            }
            for (const element of statement.exportClause.elements) {
                const localName = element.propertyName?.text ?? element.name.text
                const bindings = moduleSpecifier
                    ? [{ sourceName: localName, kind: 'value', moduleSpecifier }] satisfies LocalBinding[]
                    : localBindings.get(localName) ?? []
                for (const binding of bindings) {
                    append({
                        ...binding,
                        publicName: element.name.text,
                        kind: statement.isTypeOnly || element.isTypeOnly ? 'type' : binding.kind,
                    })
                }
            }
            continue
        }

        if (ts.isExportAssignment(statement) && !statement.isExportEquals) {
            append({ sourceName: 'default', publicName: 'default', kind: 'value' })
            continue
        }

        if (!hasExportModifier(statement)) continue
        const isDefault = hasDefaultModifier(statement)
        const names = declarationNames(statement)
        for (const kind of declarationKinds(statement)) {
            if (isDefault) {
                append({ sourceName: names[0] ?? 'default', publicName: 'default', kind })
                continue
            }
            for (const name of names) {
                append({ sourceName: name, publicName: name, kind })
            }
        }
    }
    return exports
}

/**
 * Parse module-level named exports for contract bootstrap and read-only checks.
 * SFC `script setup` declarations are implementation details; a `.vue` module
 * contributes its compiler-provided default value in addition to normal script
 * exports. Star exports stay explicit so callers can reject or resolve them.
 */
export function parseModuleExports(rawSource: string, filename: string): ParsedModuleExport[] {
    if (!filename.endsWith('.vue')) return parseTypeScriptExports(rawSource, filename)
    const descriptor = SfcAstEngine.parse(rawSource, filename)
    const exports: ParsedModuleExport[] = [
        { sourceName: 'default', publicName: 'default', kind: 'value' },
    ]
    // `<script setup>` declarations are compiled into the component.
    if (descriptor.script) {
        for (const item of parseTypeScriptExports(descriptor.script.content, `${filename}.${descriptor.script.lang ?? 'js'}`)) {
            if (item.publicName !== 'default' || item.kind !== 'value') exports.push(item)
        }
    }
    return exports
}

interface ExportModule {
    readonly filename: string
    readonly external?: boolean
    readonly commonJsRuntime?: string
}

interface ModuleExports {
    readonly items: readonly (ParsedModuleExport & { readonly target?: ExportModule })[]
    readonly failures: readonly string[]
}

interface ExportBinding {
    readonly filename: string
    readonly name: string | undefined
}

const ambiguousExport = Symbol('ambiguous export')

function createDeclarationResolver(packageRoot: string, tsconfigPath?: string) {
    const config = tsconfigPath && ts.getParsedCommandLineOfConfigFile(path.resolve(tsconfigPath), {}, {
        ...ts.sys,
        readDirectory: () => [],
        onUnRecoverableConfigFileDiagnostic: () => undefined,
    })
    const compilerOptions = config ? config.options : {
        module: ts.ModuleKind.ESNext,
        moduleResolution: ts.ModuleResolutionKind.Bundler,
    }
    const canonicalName = ts.sys.useCaseSensitiveFileNames ? (filename: string) => filename : (filename: string) => filename.toLowerCase()
    const cache = ts.createModuleResolutionCache(packageRoot, canonicalName, compilerOptions)
    const runtimeCache = ts.createModuleResolutionCache(packageRoot, canonicalName, compilerOptions)
    const isTypeScript = (filename: string) => /\.(?:[cm]?ts|tsx)$/u.test(filename)
    const runtimeHost = {
        ...ts.sys,
        fileExists: (filename: string) => !isTypeScript(filename) && ts.sys.fileExists(filename),
    }
    return (importer: string, specifier: string, checkDefault: boolean): ExportModule | undefined => {
        const resolutionMode = compilerOptions.moduleResolution === ts.ModuleResolutionKind.Bundler && !/\.[cm]ts$/u.test(importer)
            ? undefined
            : ts.getImpliedNodeFormatForFile(importer, cache.getPackageJsonInfoCache(), ts.sys, compilerOptions)
        const target = ts.resolveModuleName(specifier, importer, compilerOptions, ts.sys, cache, undefined, resolutionMode).resolvedModule
        if (!target || !isTypeScript(target.resolvedFileName)) return undefined
        const runtime = checkDefault && ts.resolveModuleName(
            specifier, importer, compilerOptions, runtimeHost, runtimeCache, undefined, ts.ModuleKind.ESNext,
        ).resolvedModule
        const runtimeFilename = runtime ? runtime.resolvedFileName : undefined
        const runtimeFormat = runtimeFilename && /\.[cm]?js$/u.test(runtimeFilename)
            ? ts.getImpliedNodeFormatForFile(runtimeFilename, runtimeCache.getPackageJsonInfoCache(), ts.sys, compilerOptions)
            : undefined
        return {
            filename: target.resolvedFileName,
            external: true,
            commonJsRuntime: runtimeFormat === ts.ModuleKind.CommonJS ? runtimeFilename : undefined,
        }
    }
}

function sourceResolutionMessage(
    importer: string,
    specifier: string,
    resolution: ReturnType<ReturnType<typeof createModuleResolver>['resolve']>,
): string {
    const diagnostic = resolution.diagnostics[0]
    return diagnostic?.message ?? `无法解析模块引用：${specifier}（来自 ${importer}）`
}

/**
 * Validate every contract export against the real source module it names.
 *
 * The resolver supplies extension, directory, package-root and case checks;
 * the recursive export walk supplies actual named/type export checks. This is
 * intentionally read-only so generation and `--check` share the same gate.
 */
export function validateApiContractSourceExports(
    contract: ApiContract,
    options: ApiSourceValidationOptions,
): ApiSourceValidationIssue[] {
    const packageRoot = path.resolve(options.packageRoot)
    const resolver = createModuleResolver({
        rootDir: packageRoot,
        tsconfigPath: options.tsconfigPath,
        aliases: options.aliases,
        viteAliases: options.viteAliases,
    })
    const resolveDeclaration = createDeclarationResolver(packageRoot, options.tsconfigPath)
    const moduleCache = new Map<string, ModuleExports>()

    const resolveExportModule = (
        importer: ExportModule,
        specifier: string,
        checkDefault: boolean,
    ): ExportModule | { failure: string, candidate?: string } => {
        const resolution = importer.external ? undefined : resolver.resolve(importer.filename, specifier)
        if (!resolution || resolution.kind === 'external') {
            return resolveDeclaration(importer.filename, specifier, checkDefault)
                ?? { failure: `外部模块无法解析声明：${specifier}（来自 ${importer.filename}）` }
        }
        if (resolution.kind === 'internal' && resolution.resolvedPath) {
            return { filename: resolution.resolvedPath }
        }
        return {
            failure: sourceResolutionMessage(importer.filename, specifier, resolution),
            candidate: resolution.candidates[0],
        }
    }

    const readModuleExports = (module: ExportModule): ModuleExports => {
        const filename = path.resolve(module.filename)
        const key = `${module.external ? 'external' : 'source'}:${filename}`
        const cached = moduleCache.get(key)
        if (cached) return cached
        let parsed: ParsedModuleExport[]
        try {
            parsed = parseModuleExports(fs.readFileSync(filename, 'utf-8'), filename)
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error)
            const result = { items: [], failures: [`无法解析 ${filename}: ${message}`] }
            moduleCache.set(key, result)
            return result
        }

        const failures = new Set<string>()
        const items = parsed.map(item => {
            if (!item.moduleSpecifier) return item
            const target = resolveExportModule(module, item.moduleSpecifier, item.sourceName === 'default')
            if ('failure' in target) {
                failures.add(target.failure)
                return item
            }
            return { ...item, target }
        })
        const result = { items, failures: [...failures] }
        moduleCache.set(key, result)
        return result
    }

    const resolveBinding = (
        module: ExportModule,
        name: string,
        kind: PublicExportKind,
        resolving = new Set<string>(),
    ): ExportBinding | typeof ambiguousExport | undefined => {
        const key = JSON.stringify([module.filename, name, kind])
        if (resolving.has(key)) return undefined
        resolving.add(key)
        try {
            const { items } = readModuleExports(module)
            const explicit = items.filter(item => !item.isStar && item.publicName === name)
            // 显式名称决定转发目标，星号只在当前模块未声明该名称时参与解析。
            const candidates = explicit.length > 0 || name === 'default' ? explicit : items.filter(item => item.isStar)
            let binding: ExportBinding | undefined
            for (const item of candidates) {
                if (kind === 'value' && item.kind === 'type') continue

                let candidate: ReturnType<typeof resolveBinding>
                if (!item.moduleSpecifier) {
                    if (!item.isStar && item.kind === kind) {
                        candidate = { filename: module.filename, name: item.sourceName }
                    }
                } else if (item.target) {
                    if (item.isNamespace) {
                        if (item.kind === kind) candidate = { filename: item.target.filename, name: undefined }
                    } else {
                        candidate = resolveBinding(item.target, item.isStar ? name : item.sourceName, kind, resolving)
                        if (!candidate && kind === 'type' && item.kind === 'type' && !item.isStar) {
                            candidate = resolveBinding(item.target, item.sourceName, 'value', resolving)
                        }
                    }
                }

                if (candidate === ambiguousExport) return ambiguousExport
                if (!candidate) continue
                if (binding && (binding.filename !== candidate.filename || binding.name !== candidate.name)) {
                    return ambiguousExport
                }
                binding = candidate
            }
            // Node 将 CommonJS 的 module.exports 作为默认导出，声明仍可只列出具名属性。
            return binding ?? (kind === 'value' && name === 'default' && module.commonJsRuntime
                ? { filename: module.commonJsRuntime, name }
                : undefined)
        } finally {
            resolving.delete(key)
        }
    }

    const collectExportNames = (module: ExportModule, visited = new Set<string>()): Set<string> => {
        const names = new Set<string>()
        if (visited.has(module.filename)) return names
        visited.add(module.filename)
        for (const item of readModuleExports(module).items) {
            if (!item.isStar) names.add(item.publicName)
            else if (item.target) {
                for (const name of collectExportNames(item.target, visited)) {
                    if (name !== 'default') names.add(name)
                }
            }
        }
        return names
    }

    const collectFailures = (module: ExportModule, visited = new Set<string>()): Set<string> => {
        if (visited.has(module.filename)) return new Set()
        visited.add(module.filename)
        const { items, failures } = readModuleExports(module)
        const messages = new Set(failures)
        for (const item of items) {
            if (!item.target) continue
            for (const failure of collectFailures(item.target, visited)) messages.add(failure)
        }
        return messages
    }

    const resolveKinds = (module: ExportModule, name: string) => new Map(
        exportKinds.map(kind => [kind, resolveBinding(module, name, kind)] as const),
    )
    const availableKinds = (bindings: ReturnType<typeof resolveKinds>) => exportKinds.filter(kind => {
        const binding = bindings.get(kind)
        return binding && binding !== ambiguousExport
    })

    const issues: ApiSourceValidationIssue[] = []
    const issueKeys = new Set<string>()
    const addIssue = (issue: ApiSourceValidationIssue): void => {
        const key = `${issue.entryId}:${issue.source}:${issue.sourceName}:${issue.publicName}:${issue.kind}:${issue.code}`
        if (issueKeys.has(key)) return
        issueKeys.add(key)
        issues.push(issue)
    }

    for (const entry of contract.entries) {
        if (entry.kind === 'style') continue
        const entrySource = getApiEntrySource(entry)
        const importer = path.resolve(packageRoot, entrySource)
        if (entry.kind === 'locales') {
            // 手写子入口的实际导出决定消费者可访问的名称与种类。
            const module = { filename: importer }
            const actualExports = new Map(
                [...collectExportNames(module)].map(name => [name, resolveKinds(module, name)] as const),
            )
            for (const item of entry.exports) {
                const bindings = actualExports.get(item.publicName)
                const actual = bindings ? availableKinds(bindings) : []
                const ambiguous = bindings?.get(item.kind) === ambiguousExport
                if (actual.includes(item.kind)) continue
                addIssue({
                    code: ambiguous ? 'ENTRY_EXPORT_AMBIGUOUS'
                        : actual.length ? 'ENTRY_EXPORT_KIND_MISMATCH' : 'ENTRY_EXPORT_MISSING',
                    entryId: entry.id,
                    source: entrySource,
                    sourceName: item.publicName,
                    publicName: item.publicName,
                    kind: item.kind,
                    importer,
                    message: ambiguous ? '入口包含同名星号转发冲突'
                        : actual.length ? `入口导出种类为 ${actual.join('/')}，契约声明为 ${item.kind}`
                            : '入口缺少契约登记的公开导出',
                })
            }
            for (const [publicName, bindings] of actualExports) {
                if (entry.exports.some(item => item.publicName === publicName)) continue
                for (const kind of availableKinds(bindings)) {
                    addIssue({
                        code: 'ENTRY_EXPORT_UNDECLARED',
                        entryId: entry.id,
                        source: entrySource,
                        sourceName: publicName,
                        publicName,
                        kind,
                        importer,
                        message: '入口包含待登记的公开导出',
                    })
                }
            }
        }
        for (const item of entry.exports) {
            const target = resolveExportModule({ filename: importer }, item.source, item.sourceName === 'default')
            const context = {
                entryId: entry.id,
                source: item.source,
                sourceName: item.sourceName,
                publicName: item.publicName,
                kind: item.kind,
                importer,
            }
            if ('failure' in target) {
                addIssue({
                    ...context,
                    code: 'ENTRY_SOURCE_UNRESOLVED',
                    target: target.candidate,
                    message: target.failure,
                })
                continue
            }

            const bindings = resolveKinds(target, item.sourceName)
            const matching = availableKinds(bindings)
            const sourceLabel = target.external ? '外部模块' : '源码'
            if (bindings.get(item.kind) === ambiguousExport) {
                addIssue({
                    ...context,
                    code: 'PUBLIC_EXPORT_AMBIGUOUS',
                    target: target.filename,
                    message: `${sourceLabel}的具名符号 ${item.sourceName} 存在同名星号转发冲突`,
                })
                continue
            }
            if (matching.length === 0) {
                const failures = [...collectFailures(target)]
                addIssue({
                    ...context,
                    code: failures.length > 0 ? 'PUBLIC_EXPORT_REEXPORT_UNRESOLVED' : 'PUBLIC_EXPORT_NOT_FOUND',
                    target: target.filename,
                    message: failures.length > 0
                        ? failures.join('; ')
                        : `${sourceLabel}未导出具名符号 ${item.sourceName}`,
                })
                continue
            }

            if (!matching.includes(item.kind)) {
                addIssue({
                    ...context,
                    code: 'PUBLIC_EXPORT_KIND_MISMATCH',
                    target: target.filename,
                    message: `${sourceLabel}符号 ${item.sourceName} 的实际种类为 ${matching.join('/')}，契约声明为 ${item.kind}`,
                })
            }
        }
    }
    return issues
}

export function assertApiContractSourceExports(
    contract: ApiContract,
    options: ApiSourceValidationOptions,
): void {
    const issues = validateApiContractSourceExports(contract, options)
    if (issues.length === 0) return
    throw new Error(
        `API contract source validation failed (${issues.length}):\n` +
        issues.map((issue) =>
            `  - [${issue.code}] ${issue.entryId} ${issue.publicName} ← ${issue.source}#${issue.sourceName}: ${issue.message}`,
        ).join('\n'),
    )
}

/**
 * Return the explicitly declared public projection for a component.
 *
 * This function does not inspect the file system or expand a source directory.
 * A missing component ID therefore fails loudly instead of making a newly
 * discovered source file public by accident.
 */
export function projectComponentExports(
    contract: ApiContract,
    componentId: string,
): ComponentExportProjection {
    const entry = contract.entries.find(
        (candidate) => candidate.kind === 'component' && candidate.id === `component:${componentId}`,
    )
    if (!entry) {
        throw new Error(`API contract has no component projection for "${componentId}"`)
    }
    return {
        componentId,
        exports: entry.exports,
    }
}

function quote(value: string): string {
    return `'${value.replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`
}

function renderExport(item: PublicExport): string {
    const imported = item.sourceName === 'default'
        ? `default as ${item.publicName}`
        : item.sourceName === item.publicName
            ? item.publicName
            : `${item.sourceName} as ${item.publicName}`

    if (item.kind === 'type') {
        return `export type { ${imported} } from ${quote(item.source)}`
    }
    return `export { ${imported} } from ${quote(item.source)}`
}

/**
 * Render a named-only entry barrel from an explicit public projection.
 * Duplicate public names are rejected before output so a source rename cannot
 * silently change the consumer-facing binding.
 */
export function buildPublicEntryContent(
    exports: readonly PublicExport[],
    sideEffects: readonly string[] = [],
): string {
    const seen = new Map<string, PublicExport>()
    for (const item of exports) {
        if (!item.source || !item.sourceName || !item.publicName) {
            throw new Error('API contract export entries require source, sourceName and publicName')
        }
        const key = `${item.publicName}:${item.kind}`
        const previous = seen.get(key)
        if (previous) {
            throw new Error(
                `Duplicate public export "${item.publicName}" (${item.kind}) from ` +
                `${previous.source} and ${item.source}`,
            )
        }
        seen.set(key, item)
    }

    const lines = [
        '/**',
        ' * AUTO-GENERATED from packages/ui/api-contract.ts — DO NOT EDIT.',
        ' */',
        ...sideEffects.map((source) => `import ${quote(source)}`),
        ...exports.map(renderExport),
    ]
    return `${lines.join('\n')}\n`
}

export function assertApiContractShape(contract: ApiContract): void {
    const moduleIds = new Set<string>()
    for (const module of contract.modules) {
        if (moduleIds.has(module.id)) throw new Error(`Duplicate API contract module ID: ${module.id}`)
        moduleIds.add(module.id)
        if (!module.source || !module.owner) throw new Error(`Incomplete API contract module: ${module.id}`)
    }

    const entryIds = new Set<string>()
    const entrySubpaths = new Set<string>()
    for (const entry of contract.entries) {
        if (entryIds.has(entry.id)) throw new Error(`Duplicate API contract entry ID: ${entry.id}`)
        if (entrySubpaths.has(entry.subpath)) throw new Error(`Duplicate API contract subpath: ${entry.subpath}`)
        entryIds.add(entry.id)
        entrySubpaths.add(entry.subpath)
        for (const moduleId of entry.moduleIds) {
            if (!moduleIds.has(moduleId)) {
                throw new Error(`API entry "${entry.id}" references unknown module "${moduleId}"`)
            }
        }
        const seen = new Set<string>()
        for (const item of entry.exports) {
            const key = `${item.publicName}:${item.kind}`
            if (seen.has(key)) throw new Error(`Duplicate public export "${key}" in entry "${entry.id}"`)
            seen.add(key)
        }
    }

    const registryIds = new Set<string>()
    const componentEntryIds = new Set(
        contract.entries
            .filter((entry) => entry.kind === 'component')
            .map((entry) => entry.id),
    )
    const registeredComponentEntryIds = new Set<string>()
    for (const mapping of contract.registry) {
        const key = `${mapping.componentId}:${mapping.moduleId}:${mapping.entryId}`
        if (registryIds.has(key)) throw new Error(`Duplicate Registry mapping: ${key}`)
        registryIds.add(key)
        if (!moduleIds.has(mapping.moduleId)) {
            throw new Error(`Registry mapping references unknown module "${mapping.moduleId}"`)
        }
        if (!entryIds.has(mapping.entryId)) {
            throw new Error(`Registry mapping references unknown entry "${mapping.entryId}"`)
        }
        const componentEntryId = `component:${mapping.componentId}`
        if (!componentEntryIds.has(componentEntryId) || mapping.entryId !== componentEntryId) {
            throw new Error(`Registry mapping does not target component entry "${componentEntryId}"`)
        }
        registeredComponentEntryIds.add(componentEntryId)
    }
    for (const componentEntryId of componentEntryIds) {
        if (!registeredComponentEntryIds.has(componentEntryId)) {
            throw new Error(`Component entry "${componentEntryId}" has no Registry mapping`)
        }
    }
}
