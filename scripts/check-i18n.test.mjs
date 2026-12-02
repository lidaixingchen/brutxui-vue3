import assert from 'node:assert/strict'
import test from 'node:test'
import { collectMirrorDiagnostics } from './check-i18n.mjs'

function compare(zh, en) {
  return collectMirrorDiagnostics(new Set(zh), new Set(en))
}

const widget = 'guide/widget.md'
const widgetVariant = 'guide/Widget.md'

test('英文目录有大小写变体时，定位英文目录的两个实际路径', () => {
  assert.deepEqual(compare([widget], [widget, widgetVariant]), [{
    file: `apps/docs/en/${widgetVariant}`,
    line: 1,
    ruleId: 'i18n/casing-collision',
    message: `同一语言目录存在大小写冲突：apps/docs/en/${widgetVariant}、apps/docs/en/${widget}`,
    severity: 'error',
  }])
})

test('中文目录有大小写变体时，定位中文目录的两个实际路径', () => {
  assert.deepEqual(compare([widgetVariant, widget], [widget]), [{
    file: `apps/docs/${widgetVariant}`,
    line: 1,
    ruleId: 'i18n/casing-collision',
    message: `同一语言目录存在大小写冲突：apps/docs/${widgetVariant}、apps/docs/${widget}`,
    severity: 'error',
  }])
})

test('双边有同一组大小写变体时，每种语言报告一次碰撞', () => {
  const folderVariant = 'Guide/Widget.md'
  const zh = [widget, widgetVariant, folderVariant]
  const en = [folderVariant, widgetVariant, widget]
  const diagnostics = compare(zh, en)

  assert.deepEqual(diagnostics.map(({ file, ruleId }) => [file, ruleId]), [
    [`apps/docs/${folderVariant}`, 'i18n/casing-collision'],
    [`apps/docs/en/${folderVariant}`, 'i18n/casing-collision'],
  ])
  const [zhIssue, enIssue] = diagnostics
  for (const file of zh) {
    assert.ok(zhIssue.message.includes(`apps/docs/${file}`))
    assert.ok(enIssue.message.includes(`apps/docs/en/${file}`))
  }
})

test('各有一个文档但目录大小写不同，仅报告双语错位', () => {
  assert.deepEqual(compare([widget], ['Guide/widget.md']), [{
    file: `apps/docs/${widget}`,
    line: 1,
    ruleId: 'i18n/casing-mismatch',
    message: `双语文档大小写错位：中文为 apps/docs/${widget}，英文为 apps/docs/en/Guide/widget.md`,
    severity: 'error',
  }])
})

test('两侧单独存在的文档分别报告缺失，精确镜像不产生问题', () => {
  const diagnostics = compare([widget, 'guide/中文.md'], [widget, 'guide/english.md'])

  assert.deepEqual(diagnostics.map(({ file, ruleId, message }) => [file, ruleId, message]), [
    ['apps/docs/en/guide/english.md', 'i18n/missing-zh-source', '缺少中文源文档：应补充 apps/docs/guide/english.md'],
    ['apps/docs/guide/中文.md', 'i18n/missing-en-mirror', '缺少英文镜像文档：应补充 apps/docs/en/guide/中文.md'],
  ])
  assert.deepEqual(compare([widget, 'reference/Widget.md'], ['reference/Widget.md', widget]), [])
})
