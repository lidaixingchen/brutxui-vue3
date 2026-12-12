import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { ApiExportsManifest } from '../../packages/shared/src/api-contract.ts'
import { COMPONENT_METADATA } from '../../packages/shared/src/component-metadata.ts'
import { compareGeneratedOutputs, writeGeneratedOutputs } from '../../packages/shared/src/generation.ts'
import { traverseMarkdownLines } from '../shared/markdown-lexer.mjs'
import { getRepoRoot } from '../shared/path.mjs'
import { slugify } from './lib/doc-link-engine.mjs'
import { SKILL_INDEX } from './lib/skill-paths.mjs'

export function readCatalog(root: string) {
  const read = (name: string) => JSON.parse(fs.readFileSync(path.join(root, 'packages/ui', name), 'utf8'))
  const api: ApiExportsManifest = read('exports-manifest.json')
  const registry: Record<string, { files: string[] }> = read('registry-manifest.json')
  return { api, registry }
}

type Catalog = ReturnType<typeof readCatalog>
type Chapter = { label: string; link: string; group: string }

function readChapters(root: string, catalog: Catalog) {
  const normalize = (name: string) => name.toLowerCase().replaceAll('-', '')
  const ids = new Map(Object.keys(catalog.registry).map(id => [
    normalize(COMPONENT_METADATA[id]?.docsSlug ?? id), id,
  ]))
  const exports = new Set(catalog.api.entries.flatMap(entry => entry.exports.map(symbol => symbol.publicName)))
  const chapters = new Map<string, Chapter>()

  for (const directory of ['components', 'blocks']) {
    const folder = path.join(root, path.dirname(SKILL_INDEX), directory)
    for (const file of fs.readdirSync(folder).filter(file => file.endsWith('.md')).sort()) {
      const content = fs.readFileSync(path.join(folder, file), 'utf8')
      const title = content.match(/^# (.+)$/m)?.[1]
      if (!title) throw new Error(`${directory}/${file} 缺少分册标题`)
      traverseMarkdownLines(content, ({ masked, line }) => {
        const heading = masked.match(/^## (([A-Z]\w*)(?:\s+.*)?)$/)
        if (!heading) return
        const [, text, label] = heading
        const id = ids.get(normalize(label))
        if (!id) {
          if (exports.has(label)) return
          throw new Error(`${directory}/${file}:${line} 找不到组件组或公开导出 ${label}`)
        }
        if (chapters.has(id)) throw new Error(`${directory}/${file}:${line} 重复登记 ${id}`)
        const group = directory === 'blocks' ? '页面区块' : title
        chapters.set(id, { label, link: `./${directory}/${file}#${slugify(text)}`, group })
      })
    }
  }
  return chapters
}

export function buildSkillIndex(root: string, catalog = readCatalog(root)) {
  const { api, registry } = catalog
  const chapters = readChapters(root, catalog)
  const entries = new Map(api.entries.map(entry => [entry.id, entry]))
  const components = new Map(api.registry.map(item => [item.componentId, item.entryId]))
  const groups = new Map<string, string[]>()
  const code = (value: string) => '`' + value + '`'

  for (const id of [...new Set([...Object.keys(registry), ...components.keys()])].sort()) {
    const entry = entries.get(components.get(id) ?? '')
    const meta = COMPONENT_METADATA[id]
    const chapter = chapters.get(id)
    if (!entry || !registry[id] || !meta) throw new Error(`${id} 缺少公开入口、注册表记录或组件元数据`)
    if (!chapter) throw new Error(`请在技能分册中为 ${id} 添加二级标题和用法`)
    const parts = entry.exports.filter(part => part.kind === 'value' && part.source.endsWith('.vue'))
    if (!parts.length) throw new Error(`${id} 缺少可导入的 Vue 组件`)
    const names = parts.map(({ publicName, source }) => {
      const file = source.replace(/^\.\//, '')
      if (!registry[id].files.includes(file)) throw new Error(`${id} 注册表缺少 ${file}`)
      return file === publicName + '.vue' ? code(publicName) : `${code(publicName)} → ${code(file)}`
    })
    const link = `[${meta.titleZh} · ${chapter.label}](${chapter.link})`
    const specifier = entry.subpath.replace(/^\./, 'brutx-ui-vue')
    const row = `| ${link} | ${code(id)} | ${code(specifier)} | ${names.join('、')} |`
    if (!groups.has(chapter.group)) groups.set(chapter.group, [])
    groups.get(chapter.group)!.push(row)
  }

  const lines = [
    '# 组件与区块索引',
    '',
    '按用途查第一列的用法。组名用于查找，导入时使用最后一列的部件名。组合式函数见[函数索引](./composables.md)。',
    '',
    '- **npm** 从表中入口具名导入，如 `import { Button } from \'brutx-ui-vue/button\'`。',
    '- **CLI** 用安装名运行 `pnpm dlx brutx-vue@latest add button`。默认 Vite 项目从 `@/components/ui/<安装名>/<部件名>.vue` 默认导入，如 `@/components/ui/button/Button.vue`。自定义目录见[接入项目](./installation.md)。',
    '- **组合组件** 按用法小节补齐所需的外部原语。例如 [Dialog](./components/feedback.md#dialog) 的根与触发器来自 `reka-ui`。',
  ]
  for (const [group, rows] of groups) {
    lines.push('', `## ${group}`, '', '| 用途与用法 | CLI 安装名 | npm 入口 | 部件名 |', '| --- | --- | --- | --- |', ...rows)
  }
  return { relativePath: SKILL_INDEX, content: lines.join('\n') + '\n' }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = getRepoRoot()
  const output = buildSkillIndex(root)
  if (process.argv.includes('--check')) {
    if (compareGeneratedOutputs(root, [output]).length) {
      console.error(`${SKILL_INDEX} 需要同步，请运行 pnpm generate:skill`)
      process.exitCode = 1
    }
  } else {
    writeGeneratedOutputs(root, [output])
    console.log(`已同步 ${SKILL_INDEX}`)
  }
}
