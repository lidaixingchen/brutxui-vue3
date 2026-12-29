import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { parseSource } from '../../../packages/shared/src/ast/source-parser.ts'
import { TOKEN_TO_CSS_VAR } from '../../../packages/shared/src/design-tokens.ts'
import { validateBrutalistConfig } from '../../../packages/cli/src/lib/config.ts'
import { DEFAULT_ALIASES } from '../../../packages/cli/src/lib/constants.ts'
import { traverseMarkdownLines } from '../../shared/markdown-lexer.mjs'
import { getRepoRoot, toPosixPath } from '../../shared/path.mjs'
import { SKILL_ROOT } from './skill-paths.mjs'

const cssVariables = new Set(Object.values(TOKEN_TO_CSS_VAR).map(name => '--' + name))
const componentDirectory = DEFAULT_ALIASES.components + '/ui/'

export const guides = 'apps/docs/guide'
export const englishGuides = 'apps/docs/en/guide'

export function listExampleDocuments(root, { includeReferencePages = false } = {}) {
  const docs = ['README.md', 'docs/README-en.md', 'CONTRIBUTING.md', 'docs/guides/API_MIGRATION.md']
  const directories = [SKILL_ROOT, guides, englishGuides]
  if (includeReferencePages) {
    for (const site of ['apps/docs', 'apps/docs/en']) {
      directories.push(`${site}/components`, `${site}/blocks`)
    }
  }
  for (const dir of directories) {
    for (const file of readdirSync(path.join(root, dir), { recursive: true, encoding: 'utf8' })) {
      if (file.endsWith('.md') && file !== 'changelog.md') docs.push(toPosixPath(path.join(dir, file)))
    }
  }
  for (const dir of readdirSync(path.join(root, 'packages'), { withFileTypes: true })) {
    if (!dir.isDirectory()) continue
    for (const name of ['README.md', 'README-en.md']) {
      const file = `packages/${dir.name}/${name}`
      if (existsSync(path.join(root, file))) docs.push(file)
    }
  }
  return docs.sort()
}

export function extractExamples(content) {
  const blocks = []
  const includes = []
  let block
  traverseMarkdownLines(content, ({ inFence, inComment, raw, line }) => {
    if (inComment) return
    if (!inFence) {
      const include = raw.match(/^\s*<<<\s+@\/(\.vitepress\/examples\/[^\s#{]+)(?:#([^\s{]+))?/)
      if (include) {
        const [, path, region] = include
        includes.push({ file: 'apps/docs/' + path, region, line })
      }
      return
    }
    if (!block) {
      const [, fence, language] = raw.trim().match(/^([`~]+)\s*([^\s{]*)/)
      block = { fence, language, line: line + 1, source: '' }
    } else if (/^\s*(?:`{3,}|~{3,})\s*$/.test(raw) && raw.trim().startsWith(block.fence)) {
      blocks.push(block)
      block = undefined
    } else {
      block.source += raw + '\n'
    }
  })
  return { blocks, includes }
}

export function exampleReference({ file, region }) {
  return region ? file + '#' + region : file
}

export function findExampleRegions(content) {
  const regions = new Set()
  const open = new Set()
  for (const line of content.split('\n')) {
    const marker = line.match(/^\s*\/\/\s*#(region|endregion)\s+(\S+)\s*$/)
    if (!marker) continue
    const [, kind, name] = marker
    if (kind === 'region') open.add(name)
    else if (open.delete(name)) regions.add(name)
  }
  return regions
}

export function isCompleteVueExample({ language, source }) {
  return language === 'vue' && /<script(?:\s|>)/i.test(source) && /<template(?:\s|>)/i.test(source)
}

export function isBrutxComponentExample(block) {
  return isCompleteVueExample(block) && (block.source.includes('brutx-ui-vue') || block.source.includes(componentDirectory))
}

function readComponentModels() {
  const directory = path.join(getRepoRoot(), 'apps/docs/.vitepress/api-generated')
  const models = new Map()
  for (const file of readdirSync(directory).filter(name => name.endsWith('.zh-CN.json'))) {
    const { components } = JSON.parse(readFileSync(path.join(directory, file), 'utf8'))
    for (const { name, members } of components) {
      const events = new Set(members.filter(m => m.kind === 'events').map(m => m.name))
      models.set(name, new Set(members
        .filter(m => m.kind === 'props' && events.has('update:' + m.name))
        .map(m => m.name)))
    }
  }
  return models
}

export function createExampleChecker({ api, registry }) {
  const models = readComponentModels()
  const entries = new Map(api.entries.map(entry => [entry.subpath.replace(/^\./, 'brutx-ui-vue'), entry]))
  const components = new Set(api.entries.flatMap(entry => entry.exports
    .filter(item => item.kind === 'value' && item.source.endsWith('.vue'))
    .map(item => item.publicName)))

  return function check({ source, language, line }, { skill = false, config = false } = {}) {
    const issues = []
    const report = (message, offset = 0) => issues.push({ line: line + offset, message })
    if (config || (language === 'json' && /"aliases"\s*:/.test(source))) {
      try {
        validateBrutalistConfig(JSON.parse(source))
      } catch (error) {
        report(`components.json 配置无效，${error.message}`)
      }
    }
    if (!['vue', 'ts', 'typescript', 'js', 'javascript'].includes(language)) return issues
    const vue = language === 'vue'
    const firstBlock = vue && source.match(/^\s*<(script|template)(?:\s|>)/i)?.[1]
    if (firstBlock && firstBlock !== firstBlock.toLowerCase()) {
      report(`Vue 示例的顶层标签应写为 <${firstBlock.toLowerCase()}>`)
      return issues
    }
    const fragment = vue && !firstBlock
    const session = parseSource({
      filename: vue ? 'example.vue' : 'example.ts',
      source: fragment ? `<template>${source}</template>` : source,
    })
    const bindings = new Set()
    for (const { sourceFile, baseOffset } of session.scriptBlocks) {
      for (const statement of sourceFile.statements) {
        if (statement.declarationList) {
          for (const { name } of statement.declarationList.declarations) {
            if (name.text) bindings.add(name.text)
          }
        }
        if (!('importClause' in statement)) continue
        const module = statement.moduleSpecifier.text
        const clause = statement.importClause
        const named = clause?.namedBindings?.elements ?? []
        const offset = source.slice(0, baseOffset + statement.getStart()).split('\n').length - 1
        if (!clause?.isTypeOnly) {
          if (clause?.name) bindings.add(clause.name.text)
          for (const item of named) if (!item.isTypeOnly) bindings.add(item.name.text)
        }
        if (module === 'brutx-ui-vue' || module.startsWith('brutx-ui-vue/')) {
          const entry = entries.get(module)
          if (!entry) {
            report(`没有公开入口 ${module}`, offset)
            continue
          }
          if (clause?.name) report(`${module} 需要具名导入`, offset)
          for (const item of named) {
            const name = (item.propertyName ?? item.name).text
            const exported = entry.exports.find(part => part.publicName === name)
            if (!exported) report(`${module} 未导出 ${name}`, offset)
            else if (exported.kind === 'type' && !clause.isTypeOnly && !item.isTypeOnly) {
              report(`${name} 需要通过 type 导入`, offset)
            }
          }
        }
        if (module.startsWith(componentDirectory) && module.endsWith('.vue')) {
          const [id, ...parts] = module.slice(componentDirectory.length).split('/')
          const file = parts.join('/')
          if (!registry[id]?.files.includes(file) || !clause?.name) {
            report(`请核对 CLI 默认文件路径与默认导入 ${module}`, offset)
          }
        }
      }
    }
    if ((skill && vue) || isCompleteVueExample({ source, language })) {
      for (const diagnostic of session.diagnostics) report(diagnostic.message)
      const visit = (node) => {
        if (/^[A-Z]/.test(node.tag ?? '') && !bindings.has(node.tag) && !(fragment && components.has(node.tag))) {
          report(`请确认模板中 ${node.tag} 的导入来源`, node.loc.start.line - 1)
        }
        const component = node.tag?.replace(/(?:^|-)([a-z])/g, (_, ch) => ch.toUpperCase())
        if (fragment && models.has(component)) {
          for (const directive of node.props) {
            if (directive.name !== 'model' || directive.arg?.isStatic === false) continue
            const field = (directive.arg?.content ?? 'modelValue').replace(/-([a-z])/g, (_, ch) => ch.toUpperCase())
            if (!models.get(component).has(field)) {
              report(`${node.tag} 缺少 ${field} 或 update:${field}，请核对 v-model`, directive.loc.start.line - 1)
            }
          }
        }
        if (Array.isArray(node.children)) node.children.forEach(visit)
      }
      if (session.template?.ast) visit(session.template.ast)
    }
    return issues
  }
}

export function checkThemeNames(content) {
  const issues = []
  for (const [index, line] of content.split('\n').entries()) {
    for (const [name] of line.matchAll(/--brutal-[a-z][a-z0-9-]*/g)) {
      if (!cssVariables.has(name)) issues.push({ line: index + 1, message: `主题未定义 ${name}` })
    }
  }
  return issues
}
