import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { expect, it } from 'vitest'
import type { ApiComponent } from '../../../../apps/docs/.vitepress/api-types.js'
import { collectApiMarkdown, createComponentDoc, renderComponentMarkdown } from './markdown.js'
import { publishApiDocuments } from './publication.js'

const source = { file: 'packages/ui/src/components/input/Input.vue' }
const component: ApiComponent = {
    id: 'component:input/Input',
    name: 'Input',
    source,
    members: [
        {
            id: 'input-value',
            name: 'modelValue',
            kind: 'props',
            type: { text: 'string | null | undefined', literals: [], references: [] },
            description: '输入值',
            notes: [],
            source,
            required: false,
            default: {
                declaration: { kind: 'value', text: 'undefined' },
                resolution: { kind: 'resolved', text: 'undefined' },
            },
        },
        {
            id: 'input-ref',
            name: 'ref',
            kind: 'exposes',
            type: { text: 'HTMLInputElement | null', literals: [], references: [] },
            description: '输入元素',
            notes: [],
            source,
        },
    ],
}

it('Markdown 保留结构化类型、显式 undefined 和实例暴露成员', () => {
    const markdown = renderComponentMarkdown(createComponentDoc(component, 'component:input'))

    expect(markdown).toContain('| `modelValue` | `string \\| null \\| undefined` | 否 | `undefined` | 输入值 |')
    expect(markdown).toContain('| `ref` | `HTMLInputElement \\| null` | 输入元素 |')
})

it('表格保留行内代码与说明中的反斜杠，并将回车和换行收进同一行', () => {
    const member = component.members[0]!
    const example = {
        ...member,
        type: { ...member.type, text: String.raw`'C:\demo' | null` },
        description: String.raw`路径 C:\demo\|示例` + '\r第二段\r\n第三段',
    }
    const markdown = renderComponentMarkdown(createComponentDoc({ ...component, members: [example] }, 'component:input'))
    const row = markdown.split('\n').find(line => line.includes('`modelValue`'))
    expect(row).toContain("`'C:\\demo' \\| null`")
    expect(row).toContain(String.raw`路径 C:\\demo\\\|示例 第二段 第三段 |`)
})

it('索引、侧栏和类型汇总与公开页面同步，并清理失效页面', () => {
    const output = fs.mkdtempSync(path.join(os.tmpdir(), 'api-markdown-'))
    const componentDirectory = path.join(output, 'components')
    const composableDirectory = path.join(output, 'composables')
    fs.mkdirSync(componentDirectory)
    fs.mkdirSync(path.join(composableDirectory, 'functions'), { recursive: true })
    fs.writeFileSync(path.join(componentDirectory, 'CalendarComponent.md'),
        '# CalendarComponent\n\n## 基本信息\n\n| 属性 | 值 |\n|------|-----|\n| 文件路径 | `src/components/calendar/CalendarComponent.vue` |\n')
    fs.writeFileSync(path.join(composableDirectory, 'useClearableSelection.md'),
        '# useClearableSelection\n\n**文件路径**: `src/composables/useClearableSelection.ts`\n\n## 函数签名\n')
    fs.writeFileSync(path.join(componentDirectory, 'Editions.md'), '# Editions')
    fs.writeFileSync(path.join(composableDirectory, 'Patterns.md'), '# Patterns')
    fs.writeFileSync(path.join(composableDirectory, 'README.md'), '# TypeDoc')
    fs.writeFileSync(path.join(composableDirectory, 'functions', 'useLocale.md'), '# useLocale')
    try {
        const vue = collectApiMarkdown([createComponentDoc(component, 'component:input')], [{
            name: 'useLocale',
            filePath: 'src/composables/useLocale.ts',
            exports: [{
                name: 'useLocale',
                kind: 'value',
                description: '',
                declarations: ['function useLocale(): LocaleOptions'],
                importPaths: ['brutx-ui-vue/composables'],
            }],
        }])
        publishApiDocuments(output, { vue })

        expect(fs.readdirSync(componentDirectory).sort()).toEqual(['CalendarComponent.md', 'Editions.md', 'Input.md'])
        expect(fs.readdirSync(composableDirectory).sort()).toEqual(['Patterns.md', 'README.md', 'functions', 'useClearableSelection.md', 'useLocale.md'])
        expect(fs.readFileSync(path.join(composableDirectory, 'functions', 'useLocale.md'), 'utf8')).toBe('# useLocale')
        expect(fs.readFileSync(path.join(output, 'index.md'), 'utf8')).toContain('./composables/useLocale.md')
        expect(fs.readFileSync(path.join(output, '.vitepress', 'sidebar.ts'), 'utf8')).toContain('/api/components/Input')
        expect(fs.readFileSync(path.join(output, 'types.md'), 'utf8')).toContain('"modelValue"?: string | null | undefined')
        publishApiDocuments(output, { vue: collectApiMarkdown([], []) })
        expect(fs.readdirSync(componentDirectory).sort()).toEqual(['CalendarComponent.md', 'Editions.md'])
        expect(fs.readdirSync(composableDirectory).sort()).toEqual(['Patterns.md', 'README.md', 'functions', 'useClearableSelection.md'])
    } finally {
        fs.rmSync(output, { recursive: true, force: true })
    }
})
