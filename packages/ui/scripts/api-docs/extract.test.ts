import fs from 'node:fs'
import path from 'node:path'
import ts from 'typescript'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createChecker } from 'vue-component-meta'
import { apiAnchorPart, apiMemberId, type ApiComponent, type ApiKind, type ApiMember } from '../../../../apps/docs/.vitepress/api-types.js'
import type { CatalogMember } from './catalog.js'
import { collectComponentDefaultExpressions, collectDefaultExpressions, createApiExtractor, extractExplicitExposes, extractPropDefault } from './extract.js'
import { createApiType, isVueRefType } from './type-shape.js'
import { evaluateFactoryExpression, evaluateStaticExpression, isFactoryExpression } from './default-static-evaluator.js'

const ROOT = path.resolve(__dirname, '../../../..')
const API_EXTRACTOR_INITIALIZATION_TIMEOUT_MS = 90_000
let extractor: ReturnType<typeof createApiExtractor> | undefined

beforeAll(() => {
    extractor = createApiExtractor(ROOT)
    extractor.extract(catalogMember('Button', 'packages/ui/src/components/button/Button.vue'))
}, API_EXTRACTOR_INITIALIZATION_TIMEOUT_MS)

afterAll(() => extractor?.dispose())

function catalogMember(name: string, source: string): CatalogMember {
    return { id: `component:${name.toLowerCase()}/${name}`, name, source, sourceName: 'default', classification: 'component' }
}

function extract(name: string, source: string): ApiComponent {
    if (!extractor) throw new Error('API extractor is not initialized')
    return extractor.extract(catalogMember(name, source))
}

function member(component: ApiComponent, kind: ApiKind, name: string): ApiMember {
    const result = component.members.find(item => item.kind === kind && item.name === name)
    expect(result, `${component.name}.${kind}.${name}`).toBeDefined()
    return result!
}

describe('Vue 组件 API 结构提取', () => {
    it('事件遵循具名元组和函数重载的声明顺序', () => {
        const eventNames = (component: ApiComponent) =>
            component.members.filter(item => item.kind === 'events').map(item => item.name)

        const image = extract('Image', 'packages/ui/src/components/image/Image.vue')
        const scratchCard = extract('ScratchCard', 'packages/ui/src/components/scratch-card/ScratchCard.vue')
        const input = extract('Input', 'packages/ui/src/components/input/Input.vue')
        const tree = extract('TreeView', 'packages/ui/src/components/tree-view/TreeView.vue')
        expect(eventNames(image)).toEqual(['load', 'error', 'show', 'close', 'switch'])
        expect(eventNames(scratchCard)).toEqual(['progress', 'completed'])
        expect(eventNames(input)).toEqual(['update:modelValue', 'clear'])
        expect(eventNames(tree).slice(0, 4)).toEqual(['update:modelValue', 'update:checkedIds', 'update:expanded', 'update:nodes'])
    })

    it('按依赖的声明顺序展示定位属性，保留本地声明位置', () => {
        const tooltip = extract('TooltipContent', 'packages/ui/src/components/tooltip/TooltipContent.vue')
        const props = tooltip.members.filter(item => item.kind === 'props').map(item => item.name)
        expect(props.slice(0, 2)).toEqual(['class', 'to'])
        const placement = ['side', 'sideOffset', 'align', 'alignOffset', 'avoidCollisions', 'collisionBoundary', 'collisionPadding']
        expect(props.filter(name => placement.includes(name))).toEqual(placement)
    })

    it('按 Vue 生成的运行时类型区分类型宏中的回调和默认值工厂', () => {
        const componentChecker = createChecker(path.join(ROOT, 'packages/ui/tsconfig.json'))
        const readDefaults = (name: string) => {
            const filename = path.join(import.meta.dirname, `${name}.fixture.vue`)
            componentChecker.updateFile(filename, fs.readFileSync(filename, 'utf8'))
            const metadata = componentChecker.getComponentMeta(filename)
            const program = componentChecker.getProgram()!
            const checker = program.getTypeChecker()
            const defaults = collectComponentDefaultExpressions(program.getSourceFile(filename)!, checker)
            return new Map(metadata.props.map(prop => [
                prop.name, extractPropDefault(filename, defaults.get(prop.name), prop.default, checker),
            ]))
        }
        let typed: ReturnType<typeof readDefaults>
        let destructured: ReturnType<typeof readDefaults>
        try {
            typed = readDefaults('typed-defaults')
            destructured = readDefaults('destructured-defaults')
        } finally {
            componentChecker.clearCache()
        }

        for (const [component, name, expression] of [
            [typed, 'callback', '() => 7'],
            [destructured, 'callback', '() => 9'],
            [destructured, 'modelValue', '() => 10'],
        ] as const) {
            expect(component.get(name)).toMatchObject({
                declaration: { kind: 'expression', text: expression },
                resolution: { kind: 'expression', text: expression },
            })
        }
        expect(typed.get('options')).toMatchObject({
            declaration: { kind: 'factory' },
            resolution: { kind: 'resolved', text: '{ "count": 3 }' },
        })
        expect(typed.get('union')).toMatchObject({
            declaration: { kind: 'factory' },
            resolution: { kind: 'resolved', text: '{ "count": 11 }' },
        })
        expect(destructured.get('rows')).toMatchObject({
            declaration: { kind: 'value' },
            resolution: { kind: 'resolved', text: '[2]' },
        })
    })

    it.each(['AlertDialogAction', 'AlertDialogCancel'])('%s 区分原生透传属性与原语配置的来源', component => {
        const control = extract(component, `packages/ui/src/components/alert-dialog/${component}.vue`)
        for (const name of ['form', 'disabled', 'onClick', 'aria-labelledby']) {
            expect(member(control, 'props', name).origin).toBe('fallthrough')
        }
        for (const name of ['class', 'as', 'asChild']) {
            expect(member(control, 'props', name).origin).toBe('declared')
        }
        if (component === 'AlertDialogAction') expect(member(control, 'props', 'variant').origin).toBe('declared')
    })

    it('提取 Button 别名联合值并静态解析常量默认值', () => {
        const button = extract('Button', 'packages/ui/src/components/button/Button.vue')
        const glitchSpeed = member(button, 'props', 'glitchSpeed')
        const glitchDirection = member(button, 'props', 'glitchDirection')
        const glitchInterval = member(button, 'props', 'glitchInterval')

        expect(glitchSpeed.type.text).toBe('ButtonGlitchSpeed | undefined')
        expect(glitchSpeed.type.displayText).toBeUndefined()
        expect(glitchSpeed.required).toBe(false)
        expect(glitchSpeed.nullable).toBe(false)
        expect(glitchSpeed.type.literals).toEqual(['"fast"', '"medium"', '"slow"'])
        const speedReference = glitchSpeed.type.references.find(reference => reference.name === 'ButtonGlitchSpeed')
        expect(speedReference?.text).toBe("type ButtonGlitchSpeed = NonNullable<ButtonVariantProps['glitchSpeed']>")
        expect(speedReference?.id).toBe(`type-${encodeURIComponent('packages/ui/src/components/button/Button.vue#ButtonGlitchSpeed')}`)
        expect(glitchDirection.type.literals).toEqual(['"both"', '"horizontal"', '"vertical"'])
        expect(glitchSpeed.default).toEqual(expect.objectContaining({
            declaration: expect.objectContaining({ kind: 'value', text: "'medium'" }),
            resolution: { kind: 'resolved', text: '"medium"' },
        }))
        expect(glitchInterval.default).toEqual(expect.objectContaining({
            declaration: expect.objectContaining({ kind: 'expression', text: 'DEFAULT_AUTOPLAY_INTERVAL_MS' }),
            resolution: { kind: 'resolved', text: '3000' },
        }))
        expect(glitchSpeed.id).toBe(apiMemberId(button.id, 'props', 'glitchSpeed'))
    })

    it('生成 Toggle variant 的语义类型显示并保留外层 undefined', () => {
        const toggle = extract('Toggle', 'packages/ui/src/components/toggle/Toggle.vue')
        const variant = member(toggle, 'props', 'variant')

        expect(variant.type.text).toBe('NonNullable<"default" | "outline" | null | undefined> | undefined')
        expect(variant.type.displayText).toBe('"default" | "outline" | undefined')
    })

    it('为 API 成员生成稳定且无分隔符碰撞的锚点', () => {
        expect(apiAnchorPart('a-b')).toBe('a_2Db')
        expect(apiAnchorPart('a-b')).not.toBe(apiAnchorPart('a_2Db'))
        expect(apiMemberId('component:button/Button', 'props', 'glitchSpeed'))
            .toBe('api-component_3Abutton_2FButton-props-glitchSpeed')
    })

    it('提取 Input 的 v-model 属性和具名更新参数', () => {
        const input = extract('Input', 'packages/ui/src/components/input/Input.vue')
        const modelValue = member(input, 'props', 'modelValue')
        const update = member(input, 'events', 'update:modelValue')

        expect(modelValue.type.text).toBe('string | undefined')
        expect(modelValue.required).toBe(false)
        expect(modelValue.default?.declaration).toEqual(expect.objectContaining({ kind: 'value', text: 'undefined' }))
        expect(update.type.text).toBe('[value: string]')
        expect(update.source.file).toBe(input.source.file)
        expect(input.members.some(item => item.name.includes('__@'))).toBe(false)
        expect(member(input, 'exposes', 'ref')).toMatchObject({
            type: { text: 'HTMLInputElement | null' },
            nullable: true,
            readonly: false,
        })
        expect(input.members.some(item => item.kind === 'exposes' && item.name.startsWith('ref.'))).toBe(false)
    })

    it('按公开实例类型提取与 prop 同名的开关及泛型组件的顶层 Ref', () => {
        const picker = extract('ColorPicker', 'packages/ui/src/components/color-picker/ColorPicker.vue')
        const combobox = extract('Combobox', 'packages/ui/src/components/combobox/Combobox.vue')
        const virtualScroll = extract('VirtualScroll', 'packages/ui/src/components/virtual-scroll/VirtualScroll.vue')

        for (const component of [picker, combobox]) {
            expect(member(component, 'exposes', 'open')).toMatchObject({
                type: { text: 'boolean' },
                nullable: false,
                readonly: false,
            })
        }
        expect(member(combobox, 'exposes', 'selectedValue')).toMatchObject({
            type: { text: 'string | string[] | undefined' },
            readonly: true,
        })
        expect(member(virtualScroll, 'exposes', 'virtualizer')).toMatchObject({
            type: { text: 'VirtualizerInstance | null' },
            nullable: true,
        })
        expect(virtualScroll.members.some(item => item.kind === 'exposes' && item.name.startsWith('virtualizer.'))).toBe(false)
    })

    it('以显式 defineExpose 类型为准并保留嵌套 Ref', () => {
        const source = 'packages/ui/scripts/api-docs/public-expose.fixture.vue'
        const absolutePath = path.join(ROOT, source)
        const componentChecker = createChecker(path.join(ROOT, 'packages/ui/tsconfig.json'))
        componentChecker.updateFile(absolutePath, `
<script setup lang="ts">
import { ref, type Ref } from 'vue'
interface Exposed {
    readonly count: Ref<number | null>
    namespace: { active: Ref<boolean> }
}
const bindings = { count: ref<number | null>(null), namespace: { active: ref(true) }, internal: 'internal' }
defineExpose<Exposed>(bindings)
</script>
`)
        try {
            const meta = componentChecker.getComponentMeta(absolutePath)
            const program = componentChecker.getProgram()!
            const sourceFile = program.getSourceFile(absolutePath)!
            const metadata = new Map(meta.exposed.map(exposure => [exposure.name, exposure]))
            const exposed = extractExplicitExposes('fixture', source, ROOT, sourceFile, program.getTypeChecker(), metadata)

            expect([...exposed.keys()]).toEqual(['count', 'namespace', 'namespace.active'])
            expect(exposed.get('count')).toMatchObject({ type: { text: 'number | null' }, nullable: true, readonly: true })
            expect(exposed.get('namespace.active')).toMatchObject({ type: { text: 'Ref<boolean, boolean>' }, readonly: false })
        } finally {
            componentChecker.clearCache()
        }
    })

    it('NonNullable 类型显示保留外层 nullable 的 null 与 undefined', () => {
        const fileName = path.join(ROOT, 'packages/ui/scripts/api-docs/api-type-display.fixture.ts')
        const fixture = `type NullableVariant = NonNullable<'value' | null | undefined> | null | undefined\ndeclare const variant: NullableVariant`
        const options: ts.CompilerOptions = { target: ts.ScriptTarget.Latest, strictNullChecks: true, noEmit: true }
        const host = ts.createCompilerHost(options)
        const originalFileExists = host.fileExists.bind(host)
        const originalReadFile = host.readFile.bind(host)
        const originalGetSourceFile = host.getSourceFile.bind(host)
        host.fileExists = file => path.resolve(file) === fileName || originalFileExists(file)
        host.readFile = file => path.resolve(file) === fileName ? fixture : originalReadFile(file)
        host.getSourceFile = (file, languageVersion, onError, shouldCreateNewSourceFile) => path.resolve(file) === fileName
            ? ts.createSourceFile(file, fixture, languageVersion, true, ts.ScriptKind.TS)
            : originalGetSourceFile(file, languageVersion, onError, shouldCreateNewSourceFile)
        const program = ts.createProgram([fileName], options, host)
        const sourceFile = program.getSourceFile(fileName)!
        const checker = program.getTypeChecker()
        const declaration = sourceFile.statements.find(ts.isTypeAliasDeclaration)!
        const variable = sourceFile.statements.find(ts.isVariableStatement)!.declarationList.declarations[0]
        const text = declaration.type.getText(sourceFile)
        const type = checker.getTypeAtLocation(variable.name)
        const apiType = createApiType(text, type, checker, ROOT, sourceFile)

        expect(apiType.text).toBe("NonNullable<'value' | null | undefined> | null | undefined")
        expect(apiType.displayText).toBe('"value" | null | undefined')
    })

    it('简单 nullable 类型保留原始 null 与 undefined', () => {
        const colorPickerInput = extract('ColorPickerInput', 'packages/ui/src/components/color-picker/ColorPickerInput.vue')
        const modelValue = member(colorPickerInput, 'props', 'modelValue')

        expect(modelValue.type.text).toBe('string | null | undefined')
        expect(modelValue.type.displayText).toBeUndefined()
    })

    it('保留自定义 NonNullable 别名的 nullable 语义与定义', () => {
        const fileName = path.join(ROOT, 'packages/ui/scripts/api-docs/custom-non-nullable.fixture.ts')
        const fixture = `export type NonNullable<T> = T | null\ndeclare const variant: NonNullable<'value'>`
        const options: ts.CompilerOptions = { target: ts.ScriptTarget.Latest, strictNullChecks: true, noEmit: true }
        const host = ts.createCompilerHost(options)
        const originalGetSourceFile = host.getSourceFile.bind(host)
        host.getSourceFile = (file, languageVersion, onError, shouldCreateNewSourceFile) => path.resolve(file) === fileName
            ? ts.createSourceFile(file, fixture, languageVersion, true, ts.ScriptKind.TS)
            : originalGetSourceFile(file, languageVersion, onError, shouldCreateNewSourceFile)
        const program = ts.createProgram([fileName], options, host)
        const sourceFile = program.getSourceFile(fileName)!
        const checker = program.getTypeChecker()
        const variable = sourceFile.statements.find(ts.isVariableStatement)!.declarationList.declarations[0]
        const apiType = createApiType(variable.type!.getText(sourceFile), checker.getTypeAtLocation(variable.name), checker, ROOT, sourceFile)

        expect(program.getSemanticDiagnostics(sourceFile)).toHaveLength(0)
        expect(apiType.text).toBe("NonNullable<'value'>")
        expect(apiType.displayText).toBeUndefined()
        expect(apiType.literals).toEqual(['"value"', 'null'])
        expect(apiType.references).toEqual([expect.objectContaining({
            name: 'NonNullable',
            text: 'export type NonNullable<T> = T | null',
        })])
    })

    it('将顶层 Ref 暴露值作为实例属性并跳过内部 value 路径', () => {
        const input = extract('HardcoreInput', 'packages/ui/src/components/hardcore-input/HardcoreInput.vue')
        const validationState = member(input, 'exposes', 'validationState')
        const errorMessage = member(input, 'exposes', 'errorMessage')

        expect(validationState.type.text).toBe('ValidationState')
        expect(errorMessage.type.text).toBe('string')
        expect(validationState.readonly).toBe(true)
        expect(errorMessage.readonly).toBe(true)
        expect(input.members.some(item => item.kind === 'exposes' && item.name.endsWith('.value'))).toBe(false)
    })

    it('识别 Readonly 与 DeepReadonly 包装的 Vue Ref，但保留普通 value 属性对象', () => {
        const fileName = path.join(ROOT, 'packages/ui/scripts/api-docs/extract-ref.fixture.ts')
        const fixture = `
import type { Ref } from 'vue'
type DeepReadonly<T> = T extends (...args: never[]) => unknown ? T : T extends object ? { readonly [K in keyof T]: DeepReadonly<T[K]> } : T
declare const readonlyRef: Readonly<Ref<string>>
declare const deepReadonlyRef: DeepReadonly<Ref<string>>
declare const ordinaryObject: { value: string }
`
        const options: ts.CompilerOptions = {
            target: ts.ScriptTarget.Latest,
            module: ts.ModuleKind.ESNext,
            moduleResolution: ts.ModuleResolutionKind.Bundler,
            strict: true,
            skipLibCheck: true,
            noEmit: true,
        }
        const host = ts.createCompilerHost(options)
        const originalFileExists = host.fileExists.bind(host)
        const originalReadFile = host.readFile.bind(host)
        const originalGetSourceFile = host.getSourceFile.bind(host)
        host.fileExists = file => path.resolve(file) === fileName || originalFileExists(file)
        host.readFile = file => path.resolve(file) === fileName ? fixture : originalReadFile(file)
        host.getSourceFile = (file, languageVersion, onError, shouldCreateNewSourceFile) => path.resolve(file) === fileName
            ? ts.createSourceFile(file, fixture, languageVersion, true, ts.ScriptKind.TS)
            : originalGetSourceFile(file, languageVersion, onError, shouldCreateNewSourceFile)
        const program = ts.createProgram([fileName], options, host)
        const sourceFile = program.getSourceFile(fileName)
        expect(sourceFile).toBeDefined()
        const declarations = sourceFile!.statements.filter(ts.isVariableStatement)
            .flatMap(statement => [...statement.declarationList.declarations])
        const checker = program.getTypeChecker()
        const type = (name: string): ts.Type => {
            const declaration = declarations.find(item => ts.isIdentifier(item.name) && item.name.text === name)
            expect(declaration, name).toBeDefined()
            return checker.getTypeAtLocation(declaration!)
        }

        expect(isVueRefType(type('readonlyRef'), checker)).toBe(true)
        expect(isVueRefType(type('deepReadonlyRef'), checker)).toBe(true)
        expect(isVueRefType(type('ordinaryObject'), checker)).toBe(false)
    })

    it('提取 Select 的解构默认、model 事件和子插槽', () => {
        const select = extract('Select', 'packages/ui/src/components/select/Select.vue')
        const options = member(select, 'props', 'options')
        const size = member(select, 'props', 'size')

        expect(options.default).toEqual(expect.objectContaining({
            declaration: expect.objectContaining({ kind: 'value', text: '[]' }),
            resolution: { kind: 'resolved', text: '[]' },
        }))
        expect(options.type.references).toContainEqual(expect.objectContaining({ name: 'SelectOption' }))
        const optionReference = options.type.references.find(reference => reference.name === 'SelectOption')
        expect(optionReference?.text).toContain('interface SelectOption {')
        expect(optionReference?.text).toContain('label: string')
        expect(optionReference?.text).toContain('[key: string]: unknown')
        expect(optionReference?.id).not.toContain(ROOT)
        expect(size.type.literals).toEqual(['"default"', '"lg"', '"sm"'])
        expect(member(select, 'events', 'update:modelValue').type.text).toBe('[value: string | undefined]')
        expect(select.members.filter(item => item.kind === 'slots').map(item => item.name)).toEqual(['default', 'trigger'])
    })

    it('提取 DialogContent 的 variant 聯合值', () => {
        const dialog = extract('DialogContent', 'packages/ui/src/components/dialog/DialogContent.vue')
        const size = member(dialog, 'props', 'size')
        const entrance = member(dialog, 'props', 'entrance')

        expect(size.type.literals).toEqual(['"default"', '"full"', '"lg"', '"sm"', '"xl"'])
        expect(entrance.type.literals).toEqual(['"fade-zoom"', '"shutter"'])
    })

    it('保留组件显式声明的 class 属性并过滤 Vue 自动全局属性', () => {
        const button = extract('Button', 'packages/ui/src/components/button/Button.vue')
        const alert = extract('Alert', 'packages/ui/src/components/alert/Alert.vue')

        for (const component of [button, alert]) {
            expect(member(component, 'props', 'class').source.file).toBe(component.source.file)
            expect(component.members.some(item => item.kind === 'props' && ['key', 'ref', 'ref_for', 'ref_key', 'style'].includes(item.name))).toBe(false)
        }
        expect(button.members.filter(item => item.kind === 'events').map(item => item.name)).toEqual([])
        expect(alert.members.filter(item => item.kind === 'events').map(item => item.name)).toEqual(['close'])
    })

    it('静态值评估不会调用工厂之外的业务表达式', () => {
        let calls = 0
        const values = { sideEffect() { calls += 1; return 42 } }
        const sourceFile = ts.createSourceFile(
            'default-expression.ts',
            'const eager = values.sideEffect(); const factory = () => values.sideEffect();',
            ts.ScriptTarget.Latest,
            true,
            ts.ScriptKind.TS,
        )
        const program = ts.createProgram({ rootNames: [], options: { target: ts.ScriptTarget.Latest } })
        const declarations = sourceFile.statements.filter(ts.isVariableStatement).flatMap(statement => [...statement.declarationList.declarations])
        const eager = declarations.find(declaration => ts.isIdentifier(declaration.name) && declaration.name.text === 'eager')!.initializer!
        const factory = declarations.find(declaration => ts.isIdentifier(declaration.name) && declaration.name.text === 'factory')!.initializer!

        expect(evaluateStaticExpression(eager, program.getTypeChecker())).toEqual({ kind: 'expression' })
        expect(isFactoryExpression(factory)).toBe(true)
        expect(evaluateFactoryExpression(factory, program.getTypeChecker())).toEqual({ kind: 'expression' })
        expect(calls).toBe(0)
        void values
    })

    it('区分 runtime defineProps 选项、withDefaults 和具名 defineModel 默认值', () => {
        const fileName = path.join(ROOT, 'packages/ui/scripts/api-docs/extract-defaults.fixture.ts')
        const fixture = `
const RUNTIME_DEFAULT = 'runtime-value'
const Callback = Function
declare function defineProps(value?: unknown): unknown
declare function withDefaults(value: unknown, defaults: Record<string, unknown>): unknown
declare function defineModel(...args: unknown[]): unknown

defineProps({
    title: { type: String, default: RUNTIME_DEFAULT },
    rows: { type: Array, default: () => [1, 2] },
    callback: { type: Callback as FunctionConstructor, default: () => 7 },
    options: { type: Object, default() { return { count: 3 } } },
    alternative: { type: [Array, Function], default() { return [2] } },
    method: { type: Function, default() { return 5 } },
    required: { type: String, required: true },
    dynamic: { type: String, default: createDefault() },
})
withDefaults(defineProps(), { heading: 'heading-default' })
const { count = 3 } = defineProps()
defineModel('query', { default: 'query-default' })
defineModel({ default: 4 })
`
        const options: ts.CompilerOptions = { target: ts.ScriptTarget.Latest, module: ts.ModuleKind.ESNext, noEmit: true }
        const host = ts.createCompilerHost(options)
        const originalFileExists = host.fileExists.bind(host)
        const originalReadFile = host.readFile.bind(host)
        const originalGetSourceFile = host.getSourceFile.bind(host)
        host.fileExists = file => path.resolve(file) === fileName || originalFileExists(file)
        host.readFile = file => path.resolve(file) === fileName ? fixture : originalReadFile(file)
        host.getSourceFile = (file, languageVersion, onError, shouldCreateNewSourceFile) => path.resolve(file) === fileName
            ? ts.createSourceFile(file, fixture, languageVersion, true, ts.ScriptKind.TS)
            : originalGetSourceFile(file, languageVersion, onError, shouldCreateNewSourceFile)
        const program = ts.createProgram([fileName], options, host)
        const sourceFile = program.getSourceFile(fileName)
        expect(sourceFile).toBeDefined()
        const defaults = collectDefaultExpressions(sourceFile!)
        const checker = program.getTypeChecker()
        const value = (name: string): string => defaults.get(name)!.initializer.getText(sourceFile)

        expect(value('title')).toBe('RUNTIME_DEFAULT')
        const extractDefault = (name: string) => extractPropDefault(fileName, defaults.get(name), undefined, checker)
        expect(extractDefault('title').resolution).toEqual({ kind: 'resolved', text: '"runtime-value"' })
        expect(value('rows')).toBe('() => [1, 2]')
        expect(evaluateFactoryExpression(defaults.get('rows')!.initializer, checker)).toEqual({ kind: 'resolved', value: [1, 2] })
        expect(extractDefault('callback')).toMatchObject({
            declaration: { kind: 'expression', text: '() => 7' },
            resolution: { kind: 'expression', text: '() => 7' },
        })
        expect(extractDefault('options')).toMatchObject({
            declaration: { kind: 'factory', text: 'default() { return { count: 3 } }' },
            resolution: { kind: 'resolved', text: '{ "count": 3 }' },
        })
        expect(extractDefault('alternative')).toMatchObject({
            declaration: { kind: 'factory' },
            resolution: { kind: 'resolved', text: '[2]' },
        })
        expect(extractDefault('method')).toMatchObject({
            declaration: { kind: 'expression', text: 'default() { return 5 }' },
            resolution: { kind: 'expression', text: 'default() { return 5 }' },
        })
        expect(defaults.has('required')).toBe(false)
        expect(value('dynamic')).toBe('createDefault()')
        expect(extractDefault('dynamic').resolution).toEqual({ kind: 'expression', text: 'createDefault()' })
        expect(value('heading')).toBe("'heading-default'")
        expect(value('count')).toBe('3')
        expect(value('query')).toBe("'query-default'")
        expect(value('modelValue')).toBe('4')
    })

    it('保留 DataTable 泛型、nullable 事件、常量工厂預設和嵌套暴露成员', () => {
        const table = extract('DataTable', 'packages/ui/src/components/data-table/DataTable.vue')
        const data = member(table, 'props', 'data')
        const columns = member(table, 'props', 'columns')
        const pageSize = member(table, 'props', 'pageSize')
        const defaultPageSize = member(table, 'props', 'defaultPageSize')
        const pageSizeOptions = member(table, 'props', 'pageSizeOptions')
        const updatePageSize = member(table, 'events', 'update:pageSize')
        const pageSizeChange = member(table, 'events', 'page-size-change')
        const sort = member(table, 'events', 'sort')
        const select = member(table, 'events', 'select')
        const expandChange = member(table, 'events', 'expand-change')

        expect(data.required).toBe(true)
        expect(data.type.text).toBe('T[]')
        expect(columns.type.text).toBe('DataTableColumn<T>[]')
        expect(columns.type.references).toContainEqual(expect.objectContaining({ name: 'DataTableColumn' }))
        expect(pageSize.required).toBe(false)
        expect(pageSize.type.text).toBe('number | undefined')
        expect(pageSize.default).toEqual({ declaration: { kind: 'absent' } })
        expect(defaultPageSize.default).toEqual(expect.objectContaining({
            declaration: expect.objectContaining({ kind: 'expression', text: 'DEFAULT_PAGE_SIZE' }),
            resolution: { kind: 'resolved', text: '10' },
        }))
        expect(pageSizeOptions.default).toEqual(expect.objectContaining({
            declaration: expect.objectContaining({ kind: 'factory', text: '() => [...DEFAULT_PAGE_SIZE_OPTIONS]' }),
            resolution: { kind: 'resolved', text: '[10, 20, 50, 100]' },
        }))
        expect(updatePageSize.type.text).toBe('[size: number]')
        expect(pageSizeChange.type.text).toBe('[size: number]')
        expect(sort.type.text).toBe('[column: string, direction: "asc" | "desc" | null]')
        expect(sort.type.literals).toContain('null')
        expect(select.type.text).toBe('[rows: T[]]')
        expect(expandChange.type.text).toBe('[row: T, expanded: boolean]')
        for (const name of ['sort.toggleSort', 'sort.sortState', 'filter.setGlobalFilter', 'selection.clearSelection', 'pagination.setPageSize', 'expand.isRowExpanded']) {
            expect(table.members.some(item => item.kind === 'exposes' && item.name === name), name).toBe(true)
        }
        for (const name of ['sort.sortState', 'filter.filterState', 'selection.selectedRows', 'pagination.pageIndex', 'pagination.pageCount', 'expand.expandedRowKeys']) {
            expect(member(table, 'exposes', name).readonly, name).toBe(true)
        }
        expect(member(table, 'exposes', 'sort.sortState').type.text).toMatch(/^Readonly<Ref</u)
    })
})
