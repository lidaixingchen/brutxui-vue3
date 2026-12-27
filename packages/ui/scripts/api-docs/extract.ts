import fs from 'node:fs'
import path from 'node:path'
import ts from 'typescript'
import { createChecker, type Declaration, type ExposeMeta, type PropertyMeta } from 'vue-component-meta'
import { compileScript, parse, registerTS, type SFCDescriptor } from 'vue/compiler-sfc'
type ApiComponent = import('../../../../apps/docs/.vitepress/api-types.js').ApiComponent
type ApiDefault = import('../../../../apps/docs/.vitepress/api-types.js').ApiDefault
type ApiKind = import('../../../../apps/docs/.vitepress/api-types.js').ApiKind
type ApiMember = import('../../../../apps/docs/.vitepress/api-types.js').ApiMember
type ApiSource = import('../../../../apps/docs/.vitepress/api-types.js').ApiSource
// eslint-disable-next-line no-restricted-imports
import { apiMemberId } from '../../../../apps/docs/.vitepress/api-types.js'
import type { CatalogMember } from './catalog.js'
import { evaluateFactoryExpression, evaluateStaticExpression, isFactoryExpression, serializeStaticValue, type StaticEvaluation, unwrapExpression } from './default-static-evaluator.js'
import { createApiType, isReadonlyApiType, isVueRefType, typeIncludesNull, typeToDisplayText } from './type-shape.js'

const VUE_DOM_PACKAGE = '/@vue/runtime-dom/'
const IGNORED_PROP_NAMES = new Set(['key', 'ref', 'ref_for', 'ref_key', 'style'])
export interface DefaultExpression {
    initializer: ts.Expression | ts.MethodDeclaration
    runtimeType?: ts.Expression
    skipFactory?: ts.Expression
    compiled?: 'typed' | 'destructure'
    functionValue?: boolean
}

function absolutePath(root: string, file: string): string {
    return path.resolve(root, file)
}

function relativePath(root: string, file: string): string {
    return path.relative(root, file).split(path.sep).join('/')
}

function propertyName(name: ts.PropertyName | ts.BindingName): string | undefined {
    if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name)) return name.text
    return undefined
}

function propertyInitializer(property: ts.ObjectLiteralElementLike | undefined): ts.Expression | undefined {
    if (property && ts.isPropertyAssignment(property)) return property.initializer
    if (property && ts.isShorthandPropertyAssignment(property)) return property.objectAssignmentInitializer ?? property.name
    return undefined
}

export function collectDefaultExpressions(
    sourceFile: ts.SourceFile,
    checker?: ts.TypeChecker,
    authoredDefaults?: ReadonlyMap<string, DefaultExpression>,
): Map<string, DefaultExpression> {
    const result = new Map<string, DefaultExpression>()
    const findOption = (object: ts.ObjectLiteralExpression, name: string): ts.ObjectLiteralElementLike | undefined =>
        [...object.properties].reverse().find(property => property.name && propertyName(property.name) === name)
    const addOptionDefault = (name: string, object: ts.ObjectLiteralExpression, compiled = false): void => {
        const option = findOption(object, 'default')
        const initializer = option && ts.isMethodDeclaration(option) ? option : propertyInitializer(option)
        if (initializer) {
            result.set(name, {
                initializer,
                runtimeType: propertyInitializer(findOption(object, 'type')),
                skipFactory: propertyInitializer(findOption(object, 'skipFactory')),
                compiled: compiled ? 'typed' : undefined,
            })
        }
    }
    const addDirectDefaults = (object: ts.ObjectLiteralExpression | undefined): void => {
        if (!object) return
        for (const property of object.properties) {
            const name = property.name && propertyName(property.name)
            const initializer = ts.isMethodDeclaration(property) ? property : propertyInitializer(property)
            if (name && initializer) result.set(name, { initializer, compiled: 'typed' })
        }
    }
    const addRuntimePropDefaults = (object: ts.ObjectLiteralExpression | undefined): void => {
        if (!object) return
        for (const property of object.properties) {
            if (!ts.isPropertyAssignment(property) || !ts.isObjectLiteralExpression(property.initializer)) continue
            const name = propertyName(property.name)
            if (!name) continue
            addOptionDefault(name, property.initializer)
        }
    }

    const visit = (node: ts.Node): void => {
        if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
            if (node.expression.text === 'withDefaults') addDirectDefaults(node.arguments[1] && ts.isObjectLiteralExpression(node.arguments[1]) ? node.arguments[1] : undefined)
            if (node.expression.text === 'defineProps' && node.arguments[0] && ts.isObjectLiteralExpression(node.arguments[0])) {
                addRuntimePropDefaults(node.arguments[0])
            }
            if (node.expression.text === 'defineModel') {
                const firstArgument = node.arguments[0]
                const modelName = firstArgument && ts.isStringLiteralLike(firstArgument) ? firstArgument.text : 'modelValue'
                const options = firstArgument && ts.isObjectLiteralExpression(firstArgument)
                    ? firstArgument
                    : node.arguments.find((argument, index): argument is ts.ObjectLiteralExpression => index > 0 && ts.isObjectLiteralExpression(argument))
                if (options) addOptionDefault(modelName, options, Boolean(node.typeArguments?.length))
            }
        }

        if (ts.isVariableDeclaration(node) && ts.isObjectBindingPattern(node.name) && node.initializer) {
            const binding = ts.isIdentifier(node.initializer) && checker?.getSymbolAtLocation(node.initializer)?.valueDeclaration
            const initializer = binding && ts.isVariableDeclaration(binding) ? binding.initializer : node.initializer
            if (initializer && ts.isCallExpression(initializer) && ts.isIdentifier(initializer.expression)
                && initializer.expression.text === 'defineProps') {
                for (const element of node.name.elements) {
                    const name = propertyName(element.propertyName ?? element.name)
                    if (!name || !element.initializer) continue
                    const authored = authoredDefaults?.get(name)
                    // vue-component-meta 将解构对应的宏调用提升为独立变量。
                    if (binding && (authored?.compiled !== 'destructure'
                        || authored.initializer.getText() !== element.initializer.getText(sourceFile))) continue
                    result.set(name, { initializer: element.initializer, compiled: 'destructure' })
                }
            }
        }
        ts.forEachChild(node, visit)
    }

    visit(sourceFile)
    return result
}

function objectOptions(expression: ts.Expression): Map<string, ts.ObjectLiteralElementLike> {
    const options = new Map<string, ts.ObjectLiteralElementLike>()
    const node = unwrapExpression(expression)
    if (!ts.isObjectLiteralExpression(node)) return options
    for (const property of node.properties) {
        if (ts.isSpreadAssignment(property)) {
            for (const [name, value] of objectOptions(property.expression)) options.set(name, value)
        } else if (property.name) {
            const name = propertyName(property.name)
            if (name !== undefined) options.set(name, property)
        }
    }
    return options
}

function compiledProps(expression: ts.Expression): Map<string, ReturnType<typeof objectOptions>> {
    const props = new Map<string, ReturnType<typeof objectOptions>>()
    const node = unwrapExpression(expression)
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
        const [first, second] = node.arguments
        if (!first || !second) return props
        const merged = compiledProps(first)
        if (node.expression.text === '_mergeModels') {
            for (const [name, options] of compiledProps(second)) merged.set(name, options)
        } else if (node.expression.text === '_mergeDefaults') {
            const defaults = objectOptions(second)
            for (const [name, options] of merged) {
                const value = defaults.get(name)
                const skip = defaults.get(`__skip_${name}`)
                if (value) options.set('default', value)
                if (skip) options.set('skipFactory', skip)
            }
        }
        return merged
    }
    for (const [name, property] of objectOptions(node)) {
        const expression = propertyInitializer(property)
        if (!expression) continue
        const options = objectOptions(expression)
        if (!ts.isObjectLiteralExpression(unwrapExpression(expression))) options.set('type', property)
        props.set(name, options)
    }
    return props
}

registerTS(() => ts)

function resolveCompiledFunctionDefaults(descriptor: SFCDescriptor, defaults: Map<string, DefaultExpression>): void {
    const candidates = [...defaults].filter(([, entry]) => entry.compiled && isFactoryExpression(entry.initializer))
    if (candidates.length === 0 || !descriptor.scriptSetup) return
    const filename = descriptor.filename
    const compiled = compileScript(descriptor, { id: filename, isProd: false, fs: ts.sys })
    const script = ts.createSourceFile(filename + '.ts', compiled.content, ts.ScriptTarget.Latest, true)
    const component = script.statements.find(ts.isExportAssignment)?.expression
    const options = component && (ts.isCallExpression(component) ? component.arguments[0] : component)
    const props = options && propertyInitializer(objectOptions(options).get('props'))
    if (!props) return
    const emitted = compiledProps(props)
    for (const [name, entry] of candidates) {
        const options = emitted.get(name)
        if (!options) continue
        const type = propertyInitializer(options.get('type'))
        const skip = propertyInitializer(options.get('skipFactory'))
        const value = propertyInitializer(options.get('default'))
        const initializer = ts.isMethodDeclaration(entry.initializer) ? entry.initializer : unwrapExpression(entry.initializer)
        // Vue 可以将解构得到的默认值包在工厂中。
        const wrappedValue = value && ts.isArrowFunction(value) && !ts.isBlock(value.body)
            && unwrapExpression(value.body).getText(script) === initializer.getText()
        entry.functionValue = skip?.kind === ts.SyntaxKind.TrueKeyword
            || Boolean(type && ts.isIdentifier(unwrapExpression(type)) && unwrapExpression(type).getText(script) === 'Function')
            || Boolean(wrappedValue)
    }
}

export function collectComponentDefaultExpressions(sourceFile: ts.SourceFile, checker: ts.TypeChecker): Map<string, DefaultExpression> {
    const filename = sourceFile.fileName
    if (!filename.endsWith('.vue')) return collectDefaultExpressions(sourceFile, checker)
    const { descriptor } = parse(fs.readFileSync(filename, 'utf8'), { filename })
    const authored = descriptor.scriptSetup && ts.createSourceFile(
        filename + '.ts', descriptor.scriptSetup.content, ts.ScriptTarget.Latest, true,
    )
    const defaults = collectDefaultExpressions(sourceFile, checker, authored ? collectDefaultExpressions(authored) : undefined)
    resolveCompiledFunctionDefaults(descriptor, defaults)
    return defaults
}

function sourceFromDeclarations(root: string, componentSource: string, declarations: Declaration[]): ApiSource {
    const candidate = declarations.find(declaration => {
        const file = path.resolve(declaration.file)
        const relative = relativePath(root, file)
        return !relative.startsWith('../') && !relative.includes('/node_modules/')
    })
    if (!candidate) return { file: componentSource }

    const file = path.resolve(candidate.file)
    const source = relativePath(root, file)
    try {
        const start = candidate.range[0]
        const contents = fs.readFileSync(file, 'utf8')
        if (start >= 0 && start <= contents.length) {
            const line = contents.slice(0, start).split(/\r?\n/u).length
            return { file: source, line }
        }
    } catch {
        return { file: source }
    }
    return { file: source }
}

function isDirectStaticValue(initializer: ts.Expression): boolean {
    const node = unwrapExpression(initializer)
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isNumericLiteral(node)
        || node.kind === ts.SyntaxKind.TrueKeyword || node.kind === ts.SyntaxKind.FalseKeyword
        || node.kind === ts.SyntaxKind.NullKeyword || (ts.isIdentifier(node) && node.text === 'undefined')) return true
    if (ts.isPrefixUnaryExpression(node)) return isDirectStaticValue(node.operand)
    if (ts.isArrayLiteralExpression(node)) {
        return node.elements.every(element => !ts.isSpreadElement(element) && !ts.isOmittedExpression(element) && isDirectStaticValue(element))
    }
    if (ts.isObjectLiteralExpression(node)) {
        return node.properties.every(property => ts.isPropertyAssignment(property)
            && isDirectStaticValue(property.initializer))
    }
    return false
}

function keepsFunctionDefault(expression: DefaultExpression | undefined, checker: ts.TypeChecker): boolean {
    if (expression?.functionValue) return true
    if (expression?.skipFactory) {
        const result = evaluateStaticExpression(expression.skipFactory, checker)
        if (result.kind === 'resolved' && result.value) return true
    }
    if (!expression?.runtimeType) return false
    // Vue 将运行时的 type 选项直接与 Function 比较。
    const constructor = checker.resolveName('FunctionConstructor', undefined, ts.SymbolFlags.Type, false)
    return constructor !== undefined
        && checker.getTypeAtLocation(unwrapExpression(expression.runtimeType)).getSymbol() === constructor
}

export function extractPropDefault(
    componentSource: string,
    expression: DefaultExpression | undefined,
    metaDefault: string | undefined,
    checker: ts.TypeChecker,
): ApiDefault {
    if (!expression && metaDefault === undefined) return { declaration: { kind: 'absent' } }
    let initializer = expression?.initializer
    if (!initializer && metaDefault !== undefined) {
        const fallbackSource = ts.createSourceFile('api-default-fallback.ts', `const __api_default__ = ${metaDefault};`, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
        const fallbackDeclaration = fallbackSource.statements.find(ts.isVariableStatement)?.declarationList.declarations[0]
        initializer = fallbackDeclaration?.initializer
    }
    if (!initializer) {
        const text = metaDefault ?? ''
        return {
            declaration: { kind: 'expression', text, source: { file: componentSource } },
            resolution: { kind: 'expression', text },
        }
    }

    const nodeSourceFile = initializer.getSourceFile()
    const text = initializer.getText(nodeSourceFile).trim()
    const source = { file: componentSource }
    const factory = isFactoryExpression(initializer) && !keepsFunctionDefault(expression, checker)
    const evaluation: StaticEvaluation = factory
        ? evaluateFactoryExpression(initializer, checker)
        : ts.isMethodDeclaration(initializer) ? { kind: 'expression' } : evaluateStaticExpression(initializer, checker)
    const declarationKind = factory ? 'factory' : !ts.isMethodDeclaration(initializer) && isDirectStaticValue(initializer) ? 'value' : 'expression'
    return {
        declaration: { kind: declarationKind, text, source },
        resolution: evaluation.kind === 'resolved'
            ? { kind: 'resolved', text: serializeStaticValue(evaluation.value) }
            : { kind: 'expression', text },
    }
}

function createMember(
    componentId: string,
    componentSource: string,
    root: string,
    checker: ts.TypeChecker,
    kind: ApiKind,
    name: string,
    rawType: string,
    type: ts.Type | undefined,
    description: string,
    source: ApiSource,
    fields: Pick<ApiMember, 'required' | 'nullable' | 'readonly' | 'default' | 'origin'> = {},
    referenceScope?: ts.Node,
): ApiMember {
    return {
        id: apiMemberId(componentId, kind, name),
        name,
        kind,
        type: createApiType(rawType, type, checker, root, referenceScope),
        description,
        notes: [],
        source,
        origin: 'declared',
        ...fields,
    }
}

function ignoredProp(root: string, property: PropertyMeta): boolean {
    if (property.name.startsWith('onVue:')) return true
    if (!property.global) return false
    const hasLocalDeclaration = property.getDeclarations().some(declaration => {
        const relative = relativePath(root, path.resolve(declaration.file))
        return relative.startsWith('packages/ui/src/') || relative.startsWith('packages/shared/src/')
    })
    return !hasLocalDeclaration || IGNORED_PROP_NAMES.has(property.name)
}

function publicInstanceType(checker: ts.TypeChecker, sourceFile: ts.SourceFile, exportName: string): ts.Type | undefined {
    const module = checker.getSymbolAtLocation(sourceFile)
    const component = module && checker.getExportsOfModule(module).find(symbol => symbol.getName() === exportName)
    if (!component) return undefined
    const type = checker.getTypeOfSymbolAtLocation(component, sourceFile)
    const constructor = type.getConstructSignatures()[0]
    if (constructor) return constructor.getReturnType()

    // 泛型 SFC 的公开实例由组件签名的 expose 回调参数声明。
    const [, , expose] = type.getCallSignatures()[0]?.getParameters() ?? []
    if (!expose) return undefined
    const callback = checker.getNonNullableType(checker.getTypeOfSymbolAtLocation(expose, sourceFile))
    const instance = callback.getCallSignatures()[0]?.getParameters()[0]
    return instance && checker.getTypeOfSymbolAtLocation(instance, sourceFile)
}

export function extractExplicitExposes(
    componentId: string,
    componentSource: string,
    root: string,
    sourceFile: ts.SourceFile,
    checker: ts.TypeChecker,
    metadata: ReadonlyMap<string, ExposeMeta>,
): Map<string, ApiMember> {
    const members = new Map<string, ApiMember>()
    const visit = (node: ts.Node): void => {
        if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'defineExpose') {
            const bindings = node.typeArguments?.[0] ?? node.arguments[0]
            if (!bindings) return
            const bindingsType = checker.getTypeAtLocation(bindings)
            if (bindingsType.flags & ts.TypeFlags.Any) {
                throw new Error(`API_EXPOSE_EXTRACTION_FAILED ${componentSource}: 无法解析 defineExpose 成员`)
            }
            const properties = checker.getPropertiesOfType(bindingsType)
            if (properties.length === 0) return
            const instance = publicInstanceType(checker, sourceFile, 'default')

            const addProperty = (symbol: ts.Symbol, name: string, type: ts.Type, bindingType: ts.Type): void => {
                const meta = metadata.get(name)
                members.set(name, createMember(
                    componentId,
                    componentSource,
                    root,
                    checker,
                    'exposes',
                    name,
                    meta?.getTypeObject() === type ? meta.type : typeToDisplayText(type, checker),
                    type,
                    meta?.description ?? ts.displayPartsToString(symbol.getDocumentationComment(checker)),
                    meta ? sourceFromDeclarations(root, componentSource, meta.getDeclarations()) : { file: componentSource },
                    { nullable: typeIncludesNull(type, checker), readonly: isReadonlyApiType(bindingType, symbol, checker) },
                    sourceFile,
                ))
            }

            for (const property of properties) {
                const name = property.getName()
                if (name.startsWith('__@')) continue
                const publicProperty = instance && checker.getPropertyOfType(instance, name)
                if (!publicProperty) throw new Error(`API_EXPOSE_EXTRACTION_FAILED ${componentSource}: 公开实例缺少 ${name}`)
                const propertyType = checker.getTypeOfSymbolAtLocation(publicProperty, sourceFile)
                const bindingType = checker.getTypeOfSymbolAtLocation(property, bindings)
                addProperty(property, name, propertyType, bindingType)

                if (propertyType.getCallSignatures().length > 0 || propertyType.getConstructSignatures().length > 0) continue
                if (isVueRefType(bindingType, checker)) continue
                if (propertyType.flags & (ts.TypeFlags.StringLike | ts.TypeFlags.NumberLike | ts.TypeFlags.BooleanLike | ts.TypeFlags.Null | ts.TypeFlags.Undefined)) continue
                const children = checker.getPropertiesOfType(propertyType)
                if (children.length === 0) continue
                for (const child of children) {
                    if (child.getName().startsWith('__@')) continue
                    const childType = checker.getTypeOfSymbolAtLocation(child, bindings)
                    const childName = `${name}.${child.getName()}`
                    addProperty(child, childName, childType, childType)
                }
            }
        }
        ts.forEachChild(node, visit)
    }
    visit(sourceFile)
    return members
}

function fromPropertyMeta(root: string, componentSource: string, componentId: string, checker: ts.TypeChecker, defaults: Map<string, DefaultExpression>, sourceFile: ts.SourceFile, property: PropertyMeta): ApiMember {
    const type = property.getTypeObject()
    const declarations = property.getDeclarations()
    // 同名属性以组件本地声明为准，只有完全来自 Vue DOM 类型的成员才归入原生透传。
    const native = declarations.length > 0 && declarations.every(declaration =>
        relativePath(root, declaration.file).includes(VUE_DOM_PACKAGE),
    )
    return createMember(
        componentId,
        componentSource,
        root,
        checker,
        'props',
        property.name,
        property.type,
        type,
        property.description,
        sourceFromDeclarations(root, componentSource, declarations),
        {
            origin: native ? 'fallthrough' : 'declared',
            required: property.required,
            nullable: typeIncludesNull(type, checker),
            default: extractPropDefault(componentSource, defaults.get(property.name), property.default, checker),
        },
        sourceFile,
    )
}

interface InheritedProp {
    slot: number
    start: number
    member: ApiMember
}

// 类型检查器会按解析先后枚举交叉类型的属性。同一依赖中的属性按声明位置占用各自的展示行。
function orderInheritedProps(members: ApiMember[], sources: Map<string, InheritedProp[]>) {
    for (const props of sources.values()) {
        const rows = props.map(prop => prop.slot)
        props.sort((left, right) => left.start - right.start || left.member.name.localeCompare(right.member.name, 'en'))
        for (const [index, prop] of props.entries()) members[rows[index]!] = prop.member
    }
}

// Vue 运行时的事件类型经过交叉和重载转换，同一事件列表的枚举顺序会受到其他组件的解析顺序影响。
function orderEvents<T extends { name: string }>(events: T[], sourceFile: ts.SourceFile, checker: ts.TypeChecker) {
    if (events.length < 2) return events
    const order = new Map<string, number>()
    const remember = (name: string) => {
        if (!order.has(name)) order.set(name, order.size)
    }
    function visit(node: ts.Node): void {
        if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)
            && node.expression.text === 'defineEmits' && node.typeArguments?.[0]) {
            const type = checker.getTypeFromTypeNode(node.typeArguments[0])
            for (const property of type.getProperties()) remember(property.name)
            for (const signature of type.getCallSignatures()) {
                const parameter = signature.getParameters()[0]
                if (!parameter) continue
                const event = checker.getTypeOfSymbolAtLocation(parameter, node)
                for (const option of event.isUnion() ? event.types : [event]) {
                    if (option.isStringLiteral()) remember(option.value)
                }
            }
            return
        }
        ts.forEachChild(node, visit)
    }
    visit(sourceFile)
    return events.sort((a, b) => (order.get(a.name) ?? order.size) - (order.get(b.name) ?? order.size)
        || a.name.localeCompare(b.name, 'en'))
}

export function createApiExtractor(root: string): { extract(member: CatalogMember): ApiComponent; dispose(): void } {
    const absoluteRoot = path.resolve(root)
    const tsconfigPath = absolutePath(absoluteRoot, 'packages/ui/tsconfig.json')
    const componentChecker = createChecker(tsconfigPath, { schema: true })
    let disposed = false

    return {
        extract(member) {
            if (disposed) throw new Error('API_EXTRACTOR_DISPOSED: 提取器已释放')
            const componentPath = absolutePath(absoluteRoot, member.source)
            const meta = componentChecker.getComponentMeta(componentPath, member.sourceName)
            const program = componentChecker.getProgram()
            const sourceFile = program?.getSourceFile(componentPath)
            if (!program || !sourceFile) throw new Error(`API_SOURCE_NOT_IN_PROJECT ${member.source}`)
            const checker = program.getTypeChecker()
            const defaults = collectComponentDefaultExpressions(sourceFile, checker)
            const members: ApiMember[] = []

            const inherited = new Map<string, InheritedProp[]>()
            for (const property of meta.props) {
                if (ignoredProp(absoluteRoot, property)) continue
                const prop = fromPropertyMeta(absoluteRoot, member.source, member.id, checker, defaults, sourceFile, property)
                const slot = members.length
                members.push(prop)
                if (prop.origin !== 'declared' || prop.source.line !== undefined) continue
                const declaration = property.getDeclarations()[0]
                if (!declaration) continue
                const group = inherited.get(declaration.file) ?? []
                group.push({ slot, member: prop, start: declaration.range[0] })
                inherited.set(declaration.file, group)
            }
            orderInheritedProps(members, inherited)
            const events = meta.events.filter(event => !event.name.startsWith('vue:') && !event.name.startsWith('hook:'))
            for (const event of orderEvents(events, sourceFile, checker)) {
                const type = event.getTypeObject()
                members.push(createMember(
                    member.id,
                    member.source,
                    absoluteRoot,
                    checker,
                    'events',
                    event.name,
                    event.type,
                    type,
                    event.description,
                    sourceFromDeclarations(absoluteRoot, member.source, event.getDeclarations()),
                    { nullable: typeIncludesNull(type, checker) },
                    sourceFile,
                ))
            }
            for (const slot of meta.slots) {
                const type = slot.getTypeObject()
                members.push(createMember(
                    member.id,
                    member.source,
                    absoluteRoot,
                    checker,
                    'slots',
                    slot.name,
                    slot.type,
                    type,
                    slot.description,
                    sourceFromDeclarations(absoluteRoot, member.source, slot.getDeclarations()),
                    { nullable: typeIncludesNull(type, checker) },
                    sourceFile,
                ))
            }

            const metadata = new Map(meta.exposed.map(exposure => [exposure.name, exposure]))
            const explicit = member.sourceName === 'default'
                ? extractExplicitExposes(member.id, member.source, absoluteRoot, sourceFile, checker, metadata)
                : new Map<string, ApiMember>()
            for (const exposure of metadata.values()) {
                const declared = explicit.get(exposure.name)
                if (declared) {
                    members.push(declared)
                    explicit.delete(exposure.name)
                    continue
                }
                const type = exposure.getTypeObject()
                members.push(createMember(
                    member.id,
                    member.source,
                    absoluteRoot,
                    checker,
                    'exposes',
                    exposure.name,
                    exposure.type,
                    type,
                    exposure.description,
                    sourceFromDeclarations(absoluteRoot, member.source, exposure.getDeclarations()),
                    { nullable: typeIncludesNull(type, checker), readonly: type ? isReadonlyApiType(type, type.getSymbol(), checker) : undefined },
                    sourceFile,
                ))
            }
            members.push(...explicit.values())

            return {
                id: member.id,
                name: member.name,
                source: { file: member.source },
                members,
            }
        },
        dispose() {
            if (disposed) return
            disposed = true
            componentChecker.clearCache()
        },
    }
}
