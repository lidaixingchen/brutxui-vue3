import path from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { createApiType } from './type-shape.js'

const ROOT = path.resolve(import.meta.dirname, '../../../..')

function createTypeFixture(text: string) {
    const fileName = path.join(ROOT, 'type-shape.fixture.ts')
    const options: ts.CompilerOptions = { strict: true, target: ts.ScriptTarget.ES2022, types: [] }
    const host = ts.createCompilerHost(options)
    const getSourceFile = host.getSourceFile
    const sourceFile = ts.createSourceFile(fileName, text, ts.ScriptTarget.ES2022, true)
    host.getSourceFile = (name, ...args) => name === fileName ? sourceFile : getSourceFile(name, ...args)
    const program = ts.createProgram([fileName], options, host)
    const checker = program.getTypeChecker()
    expect(program.getSemanticDiagnostics(sourceFile)).toEqual([])

    return (name: string, typeText?: string) => {
        const declaration = sourceFile.statements.filter(ts.isTypeAliasDeclaration)
            .find(statement => statement.name.text === name)
        if (!declaration) throw new Error(`未找到类型夹具 ${name}`)
        const type = checker.getTypeAtLocation(declaration.type)
        return createApiType(typeText ?? declaration.type.getText(sourceFile), type, checker, ROOT, declaration)
    }
}

describe('API 类型投影', () => {
    it('收集嵌套泛型参数的类型定义和布尔字面量', () => {
        const projectType = createTypeFixture(`
            interface Box<T> { value: T }
            type Variant = 'first' | 'second'
            type Shape = Box<[Variant, true, false, null]>
            type Always = true
            type Disabled = false
            type BooleanValue = boolean
        `)

        const shape = projectType('Shape')
        expect(shape.literals).toEqual(['"first"', '"second"', 'false', 'null', 'true'])
        expect(shape.references.map(reference => reference.name)).toEqual(['Box', 'Shape', 'Variant'])
        expect(projectType('Always').literals).toEqual(['true'])
        expect(projectType('Disabled').literals).toEqual(['false'])
        expect(projectType('BooleanValue').literals).toEqual(['false', 'true'])
    })

    it('按当前作用域解析限定类型名和命名空间别名', () => {
        const projectType = createTypeFixture(`
            namespace Left { export interface Item { left: 'left' } }
            namespace Right { export interface Item { right: 'right' } }
            import Alias = Left
            type FromSyntax = unknown
        `)

        const { references } = projectType('FromSyntax', 'Left.Item | Right.Item | Alias.Item')
        expect(references.map(reference => reference.name)).toEqual(['Left.Item', 'Right.Item'])
        expect(references[0]?.text).toContain("left: 'left'")
        expect(references[1]?.text).toContain("right: 'right'")
    })

    it('收集枚举中的常量成员值', () => {
        const projectType = createTypeFixture(`
            declare function compute(): number
            enum Mode { Text = 'tag', Offset = 32, Next, Computed = compute() }
            type AllModes = Mode
            type ComputedMode = Mode.Computed
        `)

        expect(projectType('AllModes').literals).toEqual(['"tag"', '32', '33'])
        expect(projectType('ComputedMode').literals).toEqual([])
    })

    it('按完整的类型语法简化内建 NonNullable 的原始值类型', () => {
        const projectType = createTypeFixture(`
            declare namespace Scope { type Member = 'ready' | null }
            type Primitive = NonNullable<'ready' | null>
            type Qualified = NonNullable<Scope.Member>
        `)

        expect(projectType('Primitive').displayText).toBe('"ready"')
        expect(projectType('Qualified').displayText).toBeUndefined()
        expect(projectType('Primitive', "NonNullable<'ready' | null>; )").displayText).toBeUndefined()
    })
})
