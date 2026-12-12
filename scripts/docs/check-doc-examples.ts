import fs from 'node:fs'
import path from 'node:path'
import { compareGeneratedOutputs } from '../../packages/shared/src/generation.ts'
import { getRepoRoot } from '../shared/path.mjs'
import {
  checkThemeNames, createExampleChecker, englishGuides, exampleReference, extractExamples, findExampleRegions,
  guides, listExampleDocuments,
} from './lib/doc-examples.mjs'
import { SKILL_INDEX, SKILL_ROOT } from './lib/skill-paths.mjs'
import { buildSkillIndex, readCatalog } from './skill-index.ts'

const root = getRepoRoot()
const catalog = readCatalog(root)
const check = createExampleChecker(catalog)
const read = (file: string) => fs.readFileSync(path.join(root, file), 'utf8')
const docs = listExampleDocuments(root)

type Issue = { line: number; message: string }
const diagnostics: Array<Issue & { file: string; severity: string; ruleId: string }> = []
function report(file: string, issue: Issue) {
  diagnostics.push({ file, ...issue, severity: 'error', ruleId: 'docs/examples' })
}

try {
  if (compareGeneratedOutputs(root, [buildSkillIndex(root, catalog)]).length) {
    report(SKILL_INDEX, { line: 1, message: '请运行 pnpm generate:skill 同步组件索引' })
  }
} catch (error) {
  report(SKILL_INDEX, { line: 1, message: String(error) })
}

const snippets = new Map<string, { source: string; regions: Set<string> }>()
const references = new Map<string, string[]>()
for (const file of docs) {
  const content = read(file)
  const skill = file.startsWith(SKILL_ROOT + '/')
  const { blocks, includes } = extractExamples(content)
  for (const block of blocks) {
    for (const issue of check(block, { skill })) report(file, issue)
  }
  if (skill || file.endsWith('/guide/theme.md')) {
    for (const issue of checkThemeNames(content)) report(file, issue)
  }
  if (includes.length) references.set(file, includes.map(exampleReference))
  for (const include of includes) {
    let snippet = snippets.get(include.file)
    if (!snippet) {
      if (!fs.existsSync(path.join(root, include.file))) {
        report(file, { line: include.line, message: `找不到共享示例 ${include.file}` })
        continue
      }
      const source = read(include.file)
      snippet = { source, regions: findExampleRegions(source) }
      snippets.set(include.file, snippet)
    }
    if (include.region && !snippet.regions.has(include.region)) {
      report(file, { line: include.line, message: `找不到共享示例区段 ${exampleReference(include)}` })
    }
  }
}

for (const [file, includes] of references) {
  const peer = file.startsWith(englishGuides) ? file.replace(englishGuides, guides) : file.replace(guides, englishGuides)
  if (references.get(peer)?.join('\n') !== includes.join('\n')) {
    report(file, { line: 1, message: `请核对与 ${peer} 引用的共享示例` })
  }
}

for (const [file, { source }] of snippets) {
  const language = path.extname(file.replace(/\.txt$/, '')).slice(1)
  const block = { language, line: 1, source }
  for (const issue of check(block, { config: file.endsWith('/cli-config.json') })) report(file, issue)
}

const failed = diagnostics.length > 0
const summary = failed
  ? `技能索引与示例检查发现 ${diagnostics.length} 处问题`
  : `技能索引与示例检查通过，检查 ${docs.length} 份文档和 ${snippets.size} 个共用文件`
if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ status: failed ? 'error' : 'success', summary, diagnostics }))
} else {
  for (const issue of diagnostics) console.error(`${issue.file}:${issue.line} ${issue.message}`)
  console.log(summary)
}
if (failed) process.exitCode = 1
