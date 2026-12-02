#!/usr/bin/env node
/**
 * 中英双语文档文件名镜像与大小写冲突校验守卫
 */

import { readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { formatPosixPath, getRepoRoot } from './shared/path.mjs'

const ZH_DOCS_PATH = 'apps/docs'
const EN_DOCS_PATH = `${ZH_DOCS_PATH}/en`

const RULES = {
  collision: 'i18n/casing-collision',
  mismatch: 'i18n/casing-mismatch',
  missingEn: 'i18n/missing-en-mirror',
  missingZh: 'i18n/missing-zh-source',
}

const SKIP_DIRS = new Set([
  '.vitepress',
  'en',
  'node_modules',
  'dist',
  'public',
  'cache',
  '.temp',
  'changelog',
])

function walkMd(dir, base = dir) {
  const out = []
  let entries
  try {
    entries = readdirSync(dir)
  } catch {
    return out
  }
  for (const name of entries) {
    if (SKIP_DIRS.has(name)) continue
    const p = path.join(dir, name)
    let s
    try {
      s = statSync(p)
    } catch {
      continue
    }
    if (s.isDirectory()) {
      out.push(...walkMd(p, base))
    } else if (name.endsWith('.md')) {
      const rel = formatPosixPath(path.relative(base, p), { hostSepOnly: true })
      out.push(rel)
    }
  }
  return out
}

function groupByCasing(files) {
  const groups = new Map()
  for (const file of files) {
    const key = file.toLowerCase()
    const group = groups.get(key) ?? []
    group.push(file)
    groups.set(key, group)
  }
  return groups
}

function diagnostic(ruleId, file, message) {
  return { file, line: 1, ruleId, message, severity: 'error' }
}

function casingCollision(root, files) {
  const paths = files.toSorted().map(file => `${root}/${file}`)
  return diagnostic(RULES.collision, paths[0], `同一语言目录存在大小写冲突：${paths.join('、')}`)
}

export function collectMirrorDiagnostics(zhFiles, enFiles) {
  const zhGroups = groupByCasing(zhFiles)
  const enGroups = groupByCasing(enFiles)
  const keys = new Set([...zhGroups.keys(), ...enGroups.keys()])
  const diagnostics = []

  for (const key of [...keys].sort()) {
    const zh = zhGroups.get(key) ?? []
    const en = enGroups.get(key) ?? []
    if (zh.length > 1) diagnostics.push(casingCollision(ZH_DOCS_PATH, zh))
    if (en.length > 1) diagnostics.push(casingCollision(EN_DOCS_PATH, en))

    // 碰撞组需先确定唯一文件名，才能判断镜像缺失或大小写错位。
    if (zh.length > 1 || en.length > 1) continue

    const [zhFile] = zh
    const [enFile] = en
    if (zhFile === enFile) continue

    if (!enFile) {
      diagnostics.push(diagnostic(
        RULES.missingEn, `${ZH_DOCS_PATH}/${zhFile}`, `缺少英文镜像文档：应补充 ${EN_DOCS_PATH}/${zhFile}`,
      ))
    } else if (!zhFile) {
      diagnostics.push(diagnostic(
        RULES.missingZh, `${EN_DOCS_PATH}/${enFile}`, `缺少中文源文档：应补充 ${ZH_DOCS_PATH}/${enFile}`,
      ))
    } else {
      diagnostics.push(diagnostic(
        RULES.mismatch, `${ZH_DOCS_PATH}/${zhFile}`,
        `双语文档大小写错位：中文为 ${ZH_DOCS_PATH}/${zhFile}，英文为 ${EN_DOCS_PATH}/${enFile}`,
      ))
    }
  }

  return diagnostics
}

function main(args) {
  const isJson = args.includes('--json')
  const isStrict = !args.includes('--report')
  const isVerbose = args.includes('--verbose') || args.includes('-v')
  const root = getRepoRoot()
  const zhFiles = new Set(walkMd(path.join(root, ZH_DOCS_PATH)))
  const enFiles = new Set(walkMd(path.join(root, EN_DOCS_PATH)))
  const diagnostics = collectMirrorDiagnostics(zhFiles, enFiles)
  const isClean = diagnostics.length === 0
  const summary = isClean
    ? `i18n: 中英双语文件名完全镜像 (${zhFiles.size} 个文档)`
    : `i18n: 发现 ${diagnostics.length} 处双语文档镜像异常`

  if (isJson) {
    console.log(JSON.stringify({ status: isClean ? 'success' : 'error', summary, diagnostics }, null, 2))
    return isClean || !isStrict ? 0 : 1
  }

  if (isClean && !isVerbose) {
    console.log(`✓ ${summary}`)
    return 0
  }

  console.log('=== i18n 文件镜像校验 ===\n')
  console.log(`中文目录 (${ZH_DOCS_PATH}/): ${zhFiles.size} 个 .md 文件`)
  console.log(`英文目录 (${EN_DOCS_PATH}/): ${enFiles.size} 个 .md 文件\n`)

  const sections = [
    [RULES.collision, '✗ 同语言大小写冲突'],
    [RULES.mismatch, '✗ 双语大小写错位'],
    [RULES.missingEn, '⚠ 英文缺失'],
    [RULES.missingZh, '⚠ 中文缺失'],
  ]
  for (const [rule, label] of sections) {
    const issues = diagnostics.filter(issue => issue.ruleId === rule)
    if (issues.length === 0) continue

    console.log(`${label} ${issues.length} 处：`)
    for (const issue of issues) {
      console.log(`  - ${issue.file} · ${issue.message}`)
    }
    console.log()
  }

  console.log(`合计问题：${diagnostics.length} 处`)
  if (isStrict && !isClean) {
    console.log('\n严格模式发现镜像异常。使用 --report 可仅打印报告。')
    return 1
  }
  return 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main(process.argv.slice(2))
}
