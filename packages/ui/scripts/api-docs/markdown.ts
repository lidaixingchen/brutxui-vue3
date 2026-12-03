import fs from 'node:fs'
import path from 'node:path'
import { CATEGORY_LABELS_ZH, COMPONENT_METADATA } from 'brutx-shared-vue'
import type { ApiEntryContract } from 'brutx-shared-vue/api-contract'
import ts from 'typescript'
import { parse } from 'vue/compiler-sfc'
// eslint-disable-next-line no-restricted-imports
import { API_KINDS, type ApiComponent, type ApiDefault, type ApiKind } from '../../../../apps/docs/.vitepress/api-types.js'
import type { ComposableDoc } from './composables.js'

const COMPONENT_DIRECTORY = 'components'
const COMPOSABLE_DIRECTORY = 'composables'
const PACKAGE_PREFIX = 'packages/ui/'
const GENERATOR_MARK = '<!-- 由 generate-api-docs.ts 自动生成 -->'
const PROPS_COLUMNS = ['属性', '类型', '必填', '默认值', '说明']
const SECTION_LABELS: Record<ApiKind, string> = { props: 'Props', events: 'Events', slots: 'Slots', exposes: 'Exposes' }

export interface ComponentDoc {
    component: ApiComponent
    category: string
    description: string
    generic?: string
    entry?: ApiEntryContract
}

function componentGeneric(root: string, component: ApiComponent): string | undefined {
    const filename = path.resolve(root, component.source.file)
    const generic = parse(fs.readFileSync(filename, 'utf8'), { filename }).descriptor.scriptSetup?.attrs.generic
    if (typeof generic !== 'string') return undefined
    const source = ts.createSourceFile('api-generic.ts', `type Props<${generic}> = unknown`, ts.ScriptTarget.Latest)
    const template = source.statements[0]
    if (!template || !ts.isTypeAliasDeclaration(template) || !template.typeParameters) return generic
    const typeName = `${component.name}Props`
    const propFiles = new Set(component.members.filter(member => member.kind === 'props' && member.source.file.endsWith('.ts'))
        .map(member => member.source.file))
    for (const file of propFiles) {
        const absolute = path.resolve(root, file)
        const fileSource = ts.createSourceFile(absolute, fs.readFileSync(absolute, 'utf8'), ts.ScriptTarget.Latest)
        const props = fileSource.statements.find((statement): statement is ts.InterfaceDeclaration | ts.TypeAliasDeclaration =>
            (ts.isInterfaceDeclaration(statement) || ts.isTypeAliasDeclaration(statement)) && statement.name.text === typeName,
        )
        if (!props?.typeParameters) continue
        const parameters = new Map(props.typeParameters.map(parameter => [parameter.name.text, parameter]))
        return template.typeParameters.map(parameter => {
            const declared = parameters.get(parameter.name.text)
            const modifiers = parameter.modifiers?.map(modifier => modifier.getText(source)) ?? []
            const constraint = parameter.constraint?.getText(source) ?? declared?.constraint?.getText(fileSource)
            const fallback = parameter.default?.getText(source) ?? declared?.default?.getText(fileSource)
            const name = [...modifiers, parameter.name.text].join(' ')
            return name + (constraint ? ` extends ${constraint}` : '') + (fallback ? ` = ${fallback}` : '')
        }).join(', ')
    }
    return generic
}

export function createComponentDoc(
    component: ApiComponent,
    groupId: string,
    options?: { root: string; entry?: ApiEntryContract },
): ComponentDoc {
    const group = COMPONENT_METADATA[groupId.replace(/^component:/u, '')]
    return {
        component,
        category: group ? CATEGORY_LABELS_ZH[group.category] : '其他',
        description: group?.description ?? `${component.name} 组件`,
        generic: options && componentGeneric(options.root, component),
        entry: options?.entry,
    }
}

function cell(text: string): string {
    return text.replace(/\r?\n/gu, ' ').replace(/\|/gu, '\\|')
}

function code(text: string): string {
    const fence = '`'.repeat(Math.max(0, ...Array.from(text.matchAll(/`+/gu), ([segment]) => segment.length)) + 1)
    return fence.length === 1 ? `${fence}${text}${fence}` : `${fence} ${text} ${fence}`
}

function tableRow(cells: readonly string[]): string {
    return `| ${cells.map(cell).join(' | ')} |`
}

function table(columns: readonly string[], rows: readonly string[][]): string[] {
    return [tableRow(columns), tableRow(columns.map(() => '---')), ...rows.map(tableRow), '']
}

function formatDefault(value: ApiDefault | undefined): string {
    if (!value || value.declaration.kind === 'absent') return '—'
    const text = value.resolution?.kind === 'resolved' ? value.resolution.text : value.declaration.text
    return code(text)
}

function codeBlock(declarations: readonly string[]): string[] {
    return ['```typescript', ...declarations, '```', '']
}

export function renderComponentMarkdown({ component, category, description }: ComponentDoc): string {
    const file = component.source.file.replace(PACKAGE_PREFIX, '')
    const lines = [
        `# ${component.name}`, '', GENERATOR_MARK, '', `> ${description}`, '', '## 基本信息', '',
        ...table(['属性', '值'], [['文件路径', code(file)], ['分类', category]]),
    ]
    for (const kind of API_KINDS) {
        const members = component.members.filter(member => member.kind === kind)
        if (members.length === 0) continue
        const rows = members.map(member => {
            const fields = [code(member.name), code(member.type.text)]
            if (kind === 'props') fields.push(member.required ? '是' : '否', formatDefault(member.default))
            fields.push([member.description, ...member.notes, member.default?.fallback].filter(Boolean).join(' ') || '—')
            return fields
        })
        lines.push(`## ${SECTION_LABELS[kind]}`, '', ...table(kind === 'props' ? PROPS_COLUMNS : ['名称', '类型', '说明'], rows))
    }
    const references = new Map(component.members.flatMap(member => member.type.references).map(reference => [reference.id, reference]))
    if (references.size > 0) {
        lines.push('## 类型定义', '')
        for (const reference of references.values()) {
            lines.push(`### ${reference.name}`, '', ...codeBlock([reference.text]))
        }
    }
    return lines.join('\n')
}

function renderComposableMarkdown(doc: ComposableDoc): string {
    const lines = [`# ${doc.name}`, '', GENERATOR_MARK, '', `**文件路径** ${code(doc.filePath)}`, '']
    for (const item of doc.exports) {
        lines.push(`## ${item.name}`, '')
        const keyword = item.kind === 'type' ? 'import type' : 'import'
        lines.push(...codeBlock(item.importPaths.map(importPath => `${keyword} { ${item.name} } from '${importPath}'`)))
        if (item.description) lines.push(item.description, '')
        if (item.declarations.length > 0) lines.push(...codeBlock(item.declarations))
    }
    return lines.join('\n')
}

function componentCategories(components: readonly ComponentDoc[]): Map<string, ComponentDoc[]> {
    const categories = new Map<string, ComponentDoc[]>()
    for (const doc of components) {
        const group = categories.get(doc.category) ?? []
        group.push(doc)
        categories.set(doc.category, group)
    }
    return categories
}

function renderIndex(components: readonly ComponentDoc[], composables: readonly ComposableDoc[]): string {
    const lines = ['# BrutxUI API 文档', '', '## 组件', '']
    for (const [category, group] of componentCategories(components)) {
        const rows = group.map(({ component, description }) => [`[${component.name}](./${COMPONENT_DIRECTORY}/${component.name}.md)`, description])
        lines.push(`### ${category}`, '', ...table(['组件', '说明'], rows))
    }
    lines.push('## 组合式函数', '', ...table(['名称', '公开导出'], composables.map(doc => [
        `[${doc.name}](./${COMPOSABLE_DIRECTORY}/${doc.slug ?? doc.name}.md)`, doc.exports.map(item => code(item.name)).join('、'),
    ])))
    lines.push('[类型定义汇总](./types.md)', '')
    return lines.join('\n')
}

function renderSidebar(components: readonly ComponentDoc[], composables: readonly ComposableDoc[]): string {
    const sections = [...componentCategories(components)].map(([text, group]) => ({
        text,
        items: group.map(({ component }) => ({ text: component.name, link: `/api/${COMPONENT_DIRECTORY}/${component.name}` })),
    }))
    sections.push({
        text: '组合式函数',
        items: composables.map(({ name, slug }) => ({ text: name, link: `/api/${COMPOSABLE_DIRECTORY}/${slug ?? name}` })),
    })
    const indent = 2
    return `// 由 generate-api-docs.ts 自动生成\nexport const sidebar = ${JSON.stringify({ '/api/': sections }, null, indent)}\n`
}

function typeImports(declarations: readonly string[], entry: ApiEntryContract | undefined): string[] {
    if (!entry) return []
    const available = new Set(entry.exports.filter(item => item.kind === 'type').map(item => item.publicName))
    if (available.size === 0) return []
    const source = ts.createSourceFile('api-types.ts', declarations.join('\n'), ts.ScriptTarget.Latest)
    const names = new Set<string>()
    const visit = (node: ts.Node): void => {
        if (ts.isTypeReferenceNode(node) && ts.isIdentifier(node.typeName) && available.has(node.typeName.text)) {
            names.add(node.typeName.text)
        }
        ts.forEachChild(node, visit)
    }
    visit(source)
    if (!names.size) return []
    return [`import type { ${[...names].join(', ')} } from 'brutx-ui-vue${entry.subpath.slice(1)}'`, '']
}

function renderTypes(components: readonly ComponentDoc[], composables: readonly ComposableDoc[]): string {
    const lines = ['# 类型定义汇总', '', '## 组件属性', '']
    for (const { component, entry, generic } of components) {
        const props = component.members.filter(member => member.kind === 'props')
        if (!props.length) continue
        const name = `${component.name}Props`
        const declaration = [
            `interface ${name}${generic ? `<${generic}>` : ''} {`,
            ...props.map(prop => `  ${JSON.stringify(prop.name)}${prop.required ? '' : '?'}: ${prop.type.text}`),
            '}',
        ]
        lines.push(`### ${name}`, '', ...codeBlock([...typeImports(declaration, entry), ...declaration]))
    }
    lines.push('## 组合式函数类型', '')
    for (const { name, exports } of composables) {
        const declarations = exports.filter(item => item.kind === 'type').flatMap(item => item.declarations)
        if (declarations.length) lines.push(`### ${name}`, '', ...codeBlock(declarations))
    }
    return lines.join('\n')
}

function generatedPage(contents: string, name: string, kind: typeof COMPONENT_DIRECTORY | typeof COMPOSABLE_DIRECTORY): boolean {
    const [heading, spacer, marker] = contents.split(/\r?\n/u)
    if (heading.startsWith('# ') && spacer === '' && marker === GENERATOR_MARK) return true
    // 识别旧版输出的标题和源码元数据，保留其他文档。
    if (heading !== `# ${path.basename(name, '.md')}`) return false
    if (kind === COMPONENT_DIRECTORY) {
        return /^## 基本信息\r?\n\r?\n\| 属性 \| 值 \|\r?\n[^\r\n]+\r?\n\| 文件路径 \| `src\/components\/.+\.vue` \|$/mu.test(contents)
    }
    return /^\*\*文件路径\*\*:? `src\/composables\/.+\.ts`$/mu.test(contents)
        && (/^## 函数签名$/mu.test(contents) || /^## \w+\r?\n\r?\n```typescript\r?\nimport /mu.test(contents))
}

function writePages(output: string, kind: typeof COMPONENT_DIRECTORY | typeof COMPOSABLE_DIRECTORY, pages: ReadonlyMap<string, string>): void {
    const directory = path.join(output, kind)
    fs.mkdirSync(directory, { recursive: true })
    for (const [name, contents] of pages) {
        const file = path.join(directory, name)
        const existing = fs.lstatSync(file, { throwIfNoEntry: false })
        if (existing && (!existing.isFile() || !generatedPage(fs.readFileSync(file, 'utf8'), name, kind))) {
            throw new Error(`API_MARKDOWN_PATH_CONFLICT ${file}`)
        }
        fs.writeFileSync(file, contents)
    }
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
        if (entry.isFile() && entry.name.endsWith('.md') && !pages.has(entry.name)) {
            const file = path.join(directory, entry.name)
            if (generatedPage(fs.readFileSync(file, 'utf8'), entry.name, kind)) fs.unlinkSync(file)
        }
    }
}

export function writeApiMarkdown(output: string, components: readonly ComponentDoc[], composables: readonly ComposableDoc[]): void {
    writePages(output, COMPONENT_DIRECTORY, new Map(components.map(doc => [
        `${doc.component.name}.md`, renderComponentMarkdown(doc),
    ])))
    writePages(output, COMPOSABLE_DIRECTORY, new Map(composables.map(doc => [
        `${doc.slug ?? doc.name}.md`, renderComposableMarkdown(doc),
    ])))
    const configDirectory = path.join(output, '.vitepress')
    fs.mkdirSync(configDirectory, { recursive: true })
    fs.writeFileSync(path.join(output, 'index.md'), renderIndex(components, composables))
    fs.writeFileSync(path.join(output, 'types.md'), renderTypes(components, composables))
    fs.writeFileSync(path.join(configDirectory, 'sidebar.ts'), renderSidebar(components, composables))
}
