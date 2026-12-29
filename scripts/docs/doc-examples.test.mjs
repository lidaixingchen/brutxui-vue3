import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, readdirSync, rmdirSync, symlinkSync, unlinkSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { getRepoRoot, toPosixPath } from '../shared/path.mjs'
import { buildSkillIndex, readCatalog } from './skill-index.ts'
import { SKILL_ROOT } from './lib/skill-paths.mjs'
import {
  checkThemeNames, createExampleChecker, exampleReference, extractExamples, findExampleRegions,
  isBrutxComponentExample, isCompleteVueExample, listExampleDocuments,
} from './lib/doc-examples.mjs'

const root = getRepoRoot()
const catalog = readCatalog(root)
const check = createExampleChecker(catalog)
const read = name => readFileSync(path.join(root, name), 'utf8')
const configFile = 'apps/docs/.vitepress/examples/cli-config.json'

test('索引按安装名去重，每组链接到对应分册并列出公开部件', () => {
  const { content } = buildSkillIndex(root, catalog)
  const rows = content.split('\n').filter(line => line.startsWith('| ['))
  const ids = rows.map(row => row.split('|')[2].trim().slice(1, -1))
  assert.deepEqual(ids.sort(), Object.keys(catalog.registry).sort())
  assert.match(content, /\[看板 · KanbanBoard\].*brutx-ui-vue\/kanban`/)
  assert.match(content, /\[对话框 · Dialog\].*`DialogContent`/)
  const missing = structuredClone(catalog)
  missing.registry.button.files = []
  assert.throws(() => buildSkillIndex(root, missing), /Button\.vue/)
})

test('按入口检查导入，区分外部原语、模板片段和完整组件', () => {
  const vue = source => check({ language: 'vue', source, line: 1 }, { skill: true })
  const ts = source => check({ language: 'ts', source, line: 1 })
  assert.deepEqual(vue('<Button>确定</Button>'), [])
  assert.deepEqual(vue('<Toggle v-model="selected" />'), [])
  assert.deepEqual(vue('<Upload v-model:file-list="files" />'), [])
  assert.match(vue('<Toggle v-model:checked="selected" />')[0].message, /update:checked/)
  assert.match(vue('<toggle v-model:pressed="selected" />')[0].message, /update:pressed/)
  assert.match(vue('<Form v-model="values" />')[0].message, /update:modelValue/)
  assert.deepEqual(vue(`<script setup>
import { DialogRoot as Root } from 'reka-ui'
import { DialogContent } from 'brutx-ui-vue/dialog'
</script>
<template><Root><DialogContent /></Root></template>`), [])
  const guide = (source) => check({ language: 'vue', line: 1, source })
  assert.match(guide('<script setup>const open = true</script><template><Dialog v-if="open" /></template>')[0].message, /Dialog/)
  assert.deepEqual(guide(`<script setup>
import { defineAsyncComponent } from 'vue'
const Lazy = defineAsyncComponent(() => import('./Lazy.vue'))
</script><template><Lazy /></template>`), [])
  assert.match(vue('<section><UnknownPanel /></section>')[0].message, /UnknownPanel/)
  assert.match(vue('<template><Button /></template>')[0].message, /Button/)
  assert.match(ts("import { Dialog } from 'brutx-ui-vue'")[0].message, /未导出 Dialog/)
  assert.match(ts("import { Button } from 'brutx-ui-vue/card'")[0].message, /未导出 Button/)
  assert.match(ts("import Button from '@/components/ui/Button.vue'")[0].message, /默认文件路径/)
  assert.deepEqual(ts("import Button from '@/components/ui/button/Button.vue'"), [])
  assert.deepEqual(checkThemeNames('var(--brutal-shadow-offset-x)'), [])
  assert.equal(checkThemeNames('var(--brutal-shadow-offset)').length, 1)
})

test('识别大小写混用的 Vue 示例块并提示正确的顶层标签', () => {
  const script = '<SCRIPT setup>import { Button } from "brutx-ui-vue/button"</SCRIPT>'
  const template = '<Template><Button /></Template>'
  for (const [source, tag] of [[script + template, 'script'], [template + script, 'template']]) {
    const block = { language: 'vue', line: 3, source: '  ' + source }
    assert.equal(isCompleteVueExample(block), true)
    assert.equal(isBrutxComponentExample(block), true)
    assert.deepEqual(check(block), [{ line: 3, message: `Vue 示例的顶层标签应写为 <${tag}>` }])
  }
  assert.equal(isCompleteVueExample({ language: 'vue', source: '<ScriptPanel />' + template }), false)
})

test('代码围栏保留实际行号，引用片段与示例文本分开解析', () => {
  const { blocks, includes } = extractExamples([
    '# 示例', '~~~~md', '```ts', '<<< @/.vitepress/examples/inside.ts', '```', '~~~~',
    '<<< @/.vitepress/examples/cli-config.json{json}', '``` ts', "import { Missing } from 'brutx-ui-vue'", '```',
  ].join('\n'))
  assert.deepEqual(includes, [{ file: configFile, region: undefined, line: 7 }])
  assert.equal(check(blocks[1])[0].line, 9)
  const config = JSON.parse(read(configFile))
  delete config.aliases.composables
  assert.match(check({ language: 'json', source: JSON.stringify(config), line: 1 })[0].message, /composables/)
})

test('双语站点共享文件时区分命名区段和完整文件', () => {
  const reference = '<<< @/.vitepress/examples/migration-api.ts'
  const { includes } = extractExamples([reference, reference + '#imports{ts}', reference + '#missing'].join('\n'))
  const [whole, valid, invalid] = includes
  assert.notEqual(exampleReference(whole), exampleReference(valid))
  assert.notEqual(exampleReference(valid), exampleReference(invalid))
  const regions = findExampleRegions(read(whole.file))
  assert.ok(regions.has(valid.region))
  assert.ok(!regions.has(invalid.region))
  assert.equal(findExampleRegions('// #region open\n// #endregion other').size, 0)
})

function project(t) {
  const dir = mkdtempSync(path.join(tmpdir(), 'brutx-docs-'))
  const files = new Set()
  const write = (name, source) => {
    const file = path.join(dir, name)
    writeFileSync(file, source)
    files.add(file)
  }
  t.after(() => {
    for (const file of files) unlinkSync(file)
    for (const name of readdirSync(dir, { withFileTypes: true })) {
      if (name.isSymbolicLink()) unlinkSync(path.join(dir, name.name))
      if (name.isDirectory()) rmdirSync(path.join(dir, name.name))
    }
    rmdirSync(dir)
  })
  return { dir, write }
}

test('Vite 初始化预览覆盖默认、指南、已有配置与自定义共享目录', t => {
  const { dir, write } = project(t)
  const ui = JSON.parse(read('packages/ui/package.json'))
  mkdirSync(path.join(dir, 'src'))
  write('package.json', JSON.stringify({
    name: 'docs-consumer', private: true, type: 'module',
    packageManager: JSON.parse(read('package.json')).packageManager,
    dependencies: { vue: ui.peerDependencies.vue },
    devDependencies: { tailwindcss: ui.peerDependencies.tailwindcss, vite: ui.devDependencies.vite },
  }))
  write('src/index.css', '@import "tailwindcss";\n')
  write('vite.config.ts', 'export default {}\n')
  write('tsconfig.json', JSON.stringify({ compilerOptions: { paths: { '@/*': ['./src/*'] } } }))
  function preview(config, expected) {
    if (config) write('components.json', JSON.stringify(config))
    const output = execFileSync(process.execPath, [
      '--import', 'tsx', 'packages/cli/src/index.ts', '--dry-run', 'init', '--yes',
      ...(config ? ['--force'] : []), '--cwd', dir,
    ], { cwd: root, encoding: 'utf8' })
    assert.ok(toPosixPath(output).includes(expected), output)
    assert.deepEqual(readdirSync(path.join(dir, 'src')), ['index.css'])
  }
  const guide = JSON.parse(read(configFile))
  const migration = extractExamples(read('docs/guides/API_MIGRATION.md')).blocks
    .find(block => block.language === 'json' && block.source.includes('"aliases"'))
  const shared = guide.sharedBase.replace('@/', 'src/') + '/utils.ts'
  preview(undefined, shared)
  preview(guide, shared)
  preview(JSON.parse(migration.source), 'src/lib/utils.ts')
  preview({ ...guide, aliases: { ...guide.aliases, components: '@/widgets' }, sharedBase: '@/app/base' }, 'src/app/base/utils.ts')
})

test('技能与文档的完整 BrutxUI 示例使用当前包声明进行严格模板检查', t => {
  const { dir, write } = project(t)
  const ui = path.join(root, 'packages/ui')
  symlinkSync(path.join(root, 'apps/docs/node_modules'), path.join(dir, 'node_modules'), 'junction')
  const paths = Object.fromEntries(catalog.api.entries.filter(entry => entry.output.types)
    .map(entry => [entry.subpath.replace(/^\./, 'brutx-ui-vue'), [path.resolve(ui, entry.output.types)]]))
  const { aliases, sharedBase } = JSON.parse(read(configFile))
  paths[`${aliases.components}/ui/*.vue`] = [path.join(ui, 'dist/components/*.vue.d.ts')]
  paths[`${aliases.components}/ui/*`] = [path.join(ui, 'dist/components/*/index.d.ts')]
  paths[`${sharedBase}/hooks/*`] = [path.join(ui, 'dist/composables/*.d.ts')]
  write('tsconfig.json', JSON.stringify({
    compilerOptions: {
      target: 'ES2022', module: 'ESNext', moduleResolution: 'bundler', strict: true, skipLibCheck: true,
      allowJs: true, checkJs: true, noEmit: true, types: [], paths,
    },
    vueCompilerOptions: { strictTemplates: true },
    include: ['*.vue'],
  }))
  const shared = new Set()
  let skillCount = 0
  let guideCount = 0
  let componentCount = 0
  let blockCount = 0
  for (const file of listExampleDocuments(root, { includeReferencePages: true })) {
    const { blocks, includes } = extractExamples(read(file))
    for (const include of includes) {
      if (/\.vue(?:\.txt)?$/.test(include.file)) shared.add(include.file)
    }
    const skill = file.startsWith(SKILL_ROOT + '/')
    for (const block of blocks) {
      if (!(skill ? isCompleteVueExample(block) : isBrutxComponentExample(block))) continue
      write(`${file.replaceAll('/', '-')}-L${block.line}.vue`, block.source)
      if (skill) skillCount++
      else if (file.includes('/components/')) componentCount++
      else if (file.includes('/blocks/')) blockCount++
      else guideCount++
    }
  }
  for (const file of shared) {
    const source = read(file)
    if (!isBrutxComponentExample({ source, language: 'vue' })) continue
    write(file.replaceAll('/', '-') + '.vue', source)
    guideCount++
  }
  assert.ok(skillCount > 0 && guideCount > 0 && componentCount > 0 && blockCount > 0)
  t.diagnostic(`提取技能示例 ${skillCount} 个，组件页 ${componentCount} 个，区块页 ${blockCount} 个，指南、README 与共享示例 ${guideCount} 个`)
  execFileSync(process.execPath, [path.join(ui, 'node_modules/vue-tsc/bin/vue-tsc.js'), '-p', dir], {
    cwd: dir, encoding: 'utf8', stdio: 'inherit',
  })
})
