import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { parseSource } from 'brutx-shared-vue/ast'
import ts from 'typescript'
import { expect, it } from 'vitest'

const iconModule = '@lucide/vue'

function unnamedIcons(filename: string, source: string) {
    const { scriptBlocks, template } = parseSource({ filename, source })
    const icons = new Set<string>()
    for (const block of scriptBlocks) {
        for (const statement of block.sourceFile.statements) {
            if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)
                || statement.moduleSpecifier.text !== iconModule) continue
            const imports = statement.importClause?.namedBindings
            if (imports && ts.isNamedImports(imports)) {
                for (const icon of imports.elements) icons.add(icon.name.text)
            }
        }
    }

    const missing: string[] = []
    const root = template?.ast
    if (!root) return missing
    function visit(children: NonNullable<typeof root>['children']) {
        for (const node of children) {
            if (!('tag' in node)) continue
            const attributes = new Map(node.props.map(prop => {
                if (prop.name === 'bind' && 'arg' in prop && prop.arg && 'content' in prop.arg) {
                    return [prop.arg.content, prop.exp?.loc.source]
                }
                return [prop.name, 'value' in prop ? prop.value?.content : undefined]
            }))
            if (attributes.get('aria-hidden') === 'true') continue
            if (icons.has(node.tag) && !attributes.get('aria-label') && !attributes.get('aria-labelledby')
                && !['none', 'presentation'].includes(attributes.get('role') ?? '')) {
                missing.push(`${filename}:${node.loc.start.line} <${node.tag}>`)
            }
            visit(node.children)
        }
    }
    visit(root.children)
    return missing
}

it('识别图标别名和隐藏的图标容器，保留带名称的状态图标', () => {
    const source = `<script setup lang="ts">
import { Check as Done, X } from '@lucide/vue'
</script>
<template>
    <span aria-hidden="true"><Done /></span>
    <Done :aria-label="status" />
    <X aria-labelledby="reason" />
    <Done />
</template>`
    expect(unnamedIcons('State.vue', source)).toEqual(['State.vue:8 <Done>'])
})

it.each(['src/components', '../../apps/docs/.vitepress/theme/components/demos'])(
    '%s 中直接引入的图标提供可读名称或标明装饰用途',
    directory => {
        const missing: string[] = []
        for (const file of readdirSync(directory, { recursive: true, encoding: 'utf8' })) {
            if (!file.endsWith('.vue')) continue
            const filename = join(directory, file)
            const source = readFileSync(filename, 'utf8')
            if (source.includes(iconModule)) missing.push(...unnamedIcons(filename, source))
        }
        expect(missing).toEqual([])
    },
)
