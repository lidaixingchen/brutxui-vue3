/** 按文档生命周期检查本地链接，修复时只替换目标路径。 */

import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { normalizeRealPath } from '../../shared/fs-native.mjs'
import { isInsideDir } from '../../shared/path.mjs'
import { SKILL_INDEX, SKILL_ROOT } from './skill-paths.mjs'

/** 忽略扫描的目录集合 */
const IGNORED_DIRS = new Set(['node_modules', '.git', 'dist', '.turbo', 'coverage'])

/** 通用文件名不足以判断目标文档，跳过同名文件推断。 */
export const HEURISTIC_EXCLUDE_BASENAMES = new Set([
  'readme.md',
  'readme-en.md',
  'index.md',
  'skill.md',
  'package.json',
  'tsconfig.json',
  'license',
  'changelog.md',
  'contributing.md',
  'summary.md',
])

/** 路径转 posix 风格 */
export function toPosix(p) {
  return p.split(path.sep).join('/')
}

/** 安全解码 URL 百分号编码 */
export function safeDecodeURI(uri) {
  try {
    return decodeURI(uri)
  } catch {
    return uri
  }
}

// GitHub 的行号链接可以指向 Markdown 源码。
function isLineAnchor(anchor) {
  return /^L\d+(?:C\d+)?(?:-L\d+(?:C\d+)?)?$/.test(anchor)
}

/** 是否为外部网络协议 */
export function isExternal(target) {
  return /^[a-z][a-z0-9+.-]*:/i.test(target)
}

/** 拆分链接目标与锚点 */
export function splitTarget(rawTarget) {
  const hashIndex = rawTarget.indexOf('#')
  if (hashIndex === -1) {
    return { href: rawTarget, anchor: '' }
  }
  return {
    href: rawTarget.slice(0, hashIndex),
    anchor: rawTarget.slice(hashIndex + 1),
  }
}

/**
 * 将 file:/// URL 还原为标准绝对物理路径（自动剥离 fragment 与 query）
 */
export function fileUrlToAbsPath(fileUrl) {
  if (typeof fileUrl === 'string' && fileUrl.startsWith('file:')) {
    const cleanUrl = fileUrl.split(/[?#]/)[0]
    return path.resolve(fileURLToPath(cleanUrl))
  }
  return path.resolve(fileUrl)
}

/**
 * 遮蔽行内代码片段，保留原有长度与物理偏移量，防止行内代码被误判为 Markdown 链接
 * 依循 CommonMark 规范：匹配由 N 个反引号起始并由精确 N 个反引号闭合的代码区间
 */
export function maskInlineCodeSpans(line) {
  return line.replace(/(`+)([\s\S]*?)\1/g, (match) => ' '.repeat(match.length))
}

/**
 * GitHub 与 VitePress 兼容的标题 Slugify
 */
export function slugify(heading) {
  let s = heading.trim().toLowerCase()
  let prev = ''
  while (s !== prev) {
    prev = s
    s = s.replace(/<[^>]+>/g, '')
  }
  return s
    .replace(/[`*_~]/g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
}

function nextMarkdownFence(line, activeFence) {
  const trimmed = line.trimStart()
  const marker = trimmed.match(/^(`{3,}|~{3,})/)?.[0]
  if (!marker) return activeFence

  const remainder = trimmed.slice(marker.length)
  if (activeFence) {
    return marker.startsWith(activeFence) && /^[\t \r]*$/.test(remainder) ? null : activeFence
  }

  return marker.startsWith('`') && remainder.includes('`') ? null : marker
}

/** 保留链接目标在原文中的偏移，供修复操作使用。 */
export function extractMarkdownLinks(content) {
  const links = []
  const lines = content.split('\n')
  let currentOffset = 0
  let activeFence = null
  let inHtmlComment = false

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const line = lines[lineIndex]
    const trimmed = line.trim()

    // 处理 HTML 注释区间
    if (!activeFence) {
      if (inHtmlComment) {
        if (trimmed.includes('-->')) {
          inHtmlComment = false
        }
        currentOffset += line.length + 1
        continue
      }
      if (trimmed.startsWith('<!--')) {
        if (!trimmed.includes('-->')) {
          inHtmlComment = true
        }
        currentOffset += line.length + 1
        continue
      }
    }

    const previousFence = activeFence
    activeFence = nextMarkdownFence(line, previousFence)
    if (previousFence || activeFence) {
      currentOffset += line.length + 1
      continue
    }

    // 遮蔽行内代码块干扰，保证字符偏移量完全一致
    const maskedLine = maskInlineCodeSpans(line)

    const definition = /^ {0,3}\[([^\]]+)\]:\s*(<[^>]+>|\S+)/d.exec(maskedLine)
    const inline = /(!?)\[([^\]]*)\]\((<[^>]+>|[^)\s]+)(?:\s+["'][^"']*["'])?\)/dg
    const record = (text, isImage, [start, end]) => {
      const rawTargetWithAngle = line.slice(start, end)
      const target = rawTargetWithAngle.startsWith('<') && rawTargetWithAngle.endsWith('>')
        ? rawTargetWithAngle.slice(1, -1)
        : rawTargetWithAngle
      links.push({
        line: lineIndex + 1,
        isImage,
        text,
        target,
        rawTargetWithAngle,
        targetOffsetStart: currentOffset + start,
        targetOffsetEnd: currentOffset + end,
      })
    }

    if (definition) {
      record(definition[1], false, definition.indices[2])
    } else {
      for (const match of maskedLine.matchAll(inline)) {
        record(match[2], match[1] === '!', match.indices[3])
      }
    }

    currentOffset += line.length + 1
  }

  return links
}

/**
 * 提取 Markdown 标题锚点集合（支持 VitePress {#custom-id} 与内联 HTML 清洗）
 */
export function extractHeadingAnchors(content) {
  const anchors = new Set()
  const counts = new Map()
  let activeFence = null

  for (const line of content.split('\n')) {
    const previousFence = activeFence
    activeFence = nextMarkdownFence(line, previousFence)
    if (previousFence || activeFence) continue

    const headingMatch = line.match(/^#{1,6}\s+(.+)$/)
    if (!headingMatch) continue

    let rawTitle = headingMatch[1].trim()

    // 匹配并剥离 VitePress 自定义 id: ## 标题 {#custom-id}
    const customIdMatch = rawTitle.match(/\{#([\w-]+)\}$/)
    if (customIdMatch) {
      anchors.add(customIdMatch[1])
      rawTitle = rawTitle.replace(/\{#[\w-]+\}$/, '').trim()
    }

    const slug = slugify(rawTitle)
    if (!slug) continue

    const count = counts.get(slug) ?? 0
    counts.set(slug, count + 1)
    anchors.add(count === 0 ? slug : `${slug}-${count}`)
  }

  return anchors
}

/**
 * 从后向前替换，使前面的目标区间保持原始偏移。
 */
export function applySpanReplacements(content, replacements) {
  if (replacements.length === 0) return content

  // 按起点降序排序
  const sorted = [...replacements].sort((a, b) => b.startOffset - a.startOffset)

  for (let i = 0; i < sorted.length - 1; i++) {
    if (sorted[i + 1].endOffset > sorted[i].startOffset) {
      throw new Error(
        `[applySpanReplacements] 检测到切片区间重叠: [${sorted[i + 1].startOffset}, ${sorted[i + 1].endOffset}) 与 [${sorted[i].startOffset}, ${sorted[i].endOffset})`
      )
    }
  }

  let result = content
  for (const item of sorted) {
    result = result.slice(0, item.startOffset) + item.replacement + result.slice(item.endOffset)
  }

  return result
}

/**
 * 文档链接检查与自愈引擎
 */
export class DocLinkEngine {
  /**
   * @param {import('./doc-link-fs.mjs').DiskFileSystemAdapter | import('./doc-link-fs.mjs').MemoryFileSystemAdapter} fsAdapter
   * @param {object} options
   * @param {string} options.rootDir
   * @param {boolean} [options.verbose]
   * @param {string[]} [options.targetFiles]
   */
  constructor(fsAdapter, options) {
    this.fs = fsAdapter
    this.rootDir = path.resolve(options.rootDir)
    this.verbose = Boolean(options.verbose)
    this.explicitTargetFiles = options.targetFiles ?? null

    /** Basename 倒排索引：Map<lowerBasename, string[] (posix rel paths)> */
    this.invertIndex = new Map()
    /** 锚点缓存：Map<absPath, Set<string>> */
    this.anchorCache = new Map()
  }

  /**
   * 仓库相对路径（posix）
   */
  relOf(absPath) {
    return toPosix(path.relative(this.rootDir, absPath))
  }

  /**
   * 是否位于仓库内
   */
  inRepo(absPath) {
    const a = path.normalize(absPath).toLowerCase()
    const r = path.normalize(this.rootDir).toLowerCase()
    return a === r || a.startsWith(r + path.sep) || a.startsWith(r + '/')
  }

  /**
   * 递归收集目录下全部 Markdown 文件
   */
  async collectMarkdownFiles(dirPath, list = []) {
    let entries = []
    try {
      entries = await this.fs.readdir(dirPath, { withFileTypes: true })
    } catch {
      return list
    }

    for (const e of entries) {
      const full = path.join(dirPath, e.name)
      if (e.isDirectory()) {
        if (!IGNORED_DIRS.has(e.name)) {
          await this.collectMarkdownFiles(full, list)
        }
      } else if (e.isFile() && e.name.endsWith('.md')) {
        list.push(full)
      }
    }
    return list
  }

  /**
   * 收集待检查的目标文件全集
   */
  async getTargetFiles() {
    if (this.explicitTargetFiles) {
      return this.explicitTargetFiles.map((p) => path.resolve(this.rootDir, p)).sort()
    }

    const files = await this.collectMarkdownFiles(path.join(this.rootDir, 'docs'))

    await this.collectMarkdownFiles(path.join(this.rootDir, 'skills'), files)
    const roots = ['AGENTS.md', 'README.md', 'CONTRIBUTING.md']
    const packages = path.join(this.rootDir, 'packages')
    if (await this.fs.pathExists(packages)) {
      for (const entry of await this.fs.readdir(packages, { withFileTypes: true })) {
        if (!entry.isDirectory() || IGNORED_DIRS.has(entry.name)) continue
        for (const name of ['README.md', 'README-en.md']) {
          roots.push(path.join('packages', entry.name, name))
        }
      }
    }
    for (const name of roots) {
      const p = path.join(this.rootDir, name)
      if (await this.fs.pathExists(p)) {
        files.push(p)
      }
    }

    return files.sort()
  }

  /**
   * 构建全仓 Basename 倒排拓扑索引
   */
  async buildInvertIndex() {
    this.invertIndex.clear()
    const allMdFiles = await this.getTargetFiles()

    for (const abs of allMdFiles) {
      const base = path.basename(abs).toLowerCase()
      const rel = this.relOf(abs)
      const list = this.invertIndex.get(base) ?? []
      list.push(rel)
      this.invertIndex.set(base, list)
    }
  }

  /**
   * 获取并缓存目标 Markdown 文件的锚点集合
   */
  async getAnchors(absPath) {
    if (this.anchorCache.has(absPath)) {
      return this.anchorCache.get(absPath)
    }
    try {
      const content = await this.fs.readFile(absPath)
      const anchors = extractHeadingAnchors(content)
      this.anchorCache.set(absPath, anchors)
      return anchors
    } catch {
      const empty = new Set()
      this.anchorCache.set(absPath, empty)
      return empty
    }
  }

  /**
   * 检查路径各层级的大小写，并保留工作区符号链接使用的路径。
   */
  async verifyCase(absPath) {
    const exists = await this.fs.pathExists(absPath)
    if (!exists) {
      return { exists: false, exactCase: false, realPath: null }
    }

    try {
      const normalizeDrive = (p) => p.replace(/^[a-zA-Z]:/, (drive) => drive.toUpperCase())
      const realPath = normalizeRealPath(await this.fs.realpath(absPath))
      const exactCase = normalizeDrive(normalizeRealPath(absPath)) === normalizeDrive(realPath)
      if (!exactCase && isInsideDir(this.rootDir, absPath)) {
        let physicalRoot = this.rootDir
        try {
          physicalRoot = normalizeRealPath(await this.fs.realpath(this.rootDir))
        } catch {}
        if (isInsideDir(physicalRoot, realPath)) {
          const logicalRelative = path.relative(this.rootDir, absPath)
          const physicalRelative = path.relative(physicalRoot, realPath)
          return {
            exists: true,
            exactCase: logicalRelative === physicalRelative,
            realPath,
            correctedPath: path.resolve(this.rootDir, physicalRelative),
          }
        }
      }

      return { exists: true, exactCase, realPath, correctedPath: realPath }
    } catch {
      return { exists: false, exactCase: false, realPath: null }
    }
  }

  /**
   * 判断文件生命周期级别：Tier 1 (常青核心区) vs Tier 2 (历史快照区)
   */
  getLifeCycleTier(relPath) {
    const p = relPath.toLowerCase()
    if (p.startsWith('docs/archive/') || p.startsWith('docs/reports/')) {
      return 'tier2'
    }
    return 'tier1'
  }

  /**
   * 从相对路径中安全解析所属领域（如 cli / ui / styles / core）
   */
  extractDomain(relPath) {
    const normalized = toPosix(relPath).toLowerCase()
    const match = normalized.match(/^docs\/(?:plans|archive\/\d{4})\/([^/]+)/)
    return match ? match[1] : null
  }

  /**
   * 目标不存在时，查找同名文件并计算相对路径。
   */
  heuristicResolve(fromAbs, rawHref) {
    const decodedHref = safeDecodeURI(rawHref)
    const baseName = path.basename(decodedHref).toLowerCase()
    if (HEURISTIC_EXCLUDE_BASENAMES.has(baseName)) {
      return null
    }

    const matches = this.invertIndex.get(baseName)
    if (!matches || matches.length === 0) {
      return null
    }

    const fromRel = this.relOf(fromAbs)
    const fromTier = this.getLifeCycleTier(fromRel)

    let targetRel = null
    if (matches.length === 1) {
      const candidateRel = matches[0]
      const candidateTier = this.getLifeCycleTier(candidateRel)
      // 现行指南中的方案链接可以跟随归档迁移，其他链接仍指向现行文档。
      if (fromTier === 'tier1' && candidateTier === 'tier2') {
        const isPlanLike =
          rawHref.includes('plans/') ||
          rawHref.includes('archive/') ||
          baseName.endsWith('方案.md') ||
          baseName.endsWith('设计.md')
        if (!isPlanLike) {
          return null
        }
      }
      targetRel = candidateRel
    } else {
      // 多重同名项：按领域目录优先匹配（如 cli vs ui）
      const fromDomain = this.extractDomain(fromRel)
      if (fromDomain) {
        const domainMatches = matches.filter((m) => {
          const candidateDomain = this.extractDomain(m)
          return candidateDomain === fromDomain
        })
        if (domainMatches.length === 1) {
          targetRel = domainMatches[0]
        }
      }
    }

    if (!targetRel || (fromRel.startsWith(SKILL_ROOT + '/') && !targetRel.startsWith(SKILL_ROOT + '/'))) {
      return null
    }

    const targetAbs = path.resolve(this.rootDir, targetRel)
    return toPosix(path.relative(path.dirname(fromAbs), targetAbs))
  }

  /**
   * 执行扫描检查
   */
  async scan() {
    await this.buildInvertIndex()
    const files = await this.getTargetFiles()

    const dead = []
    const absLinks = []
    const caseErrors = []
    const anchorWarn = []
    const staleSnapshots = []
    function missingAnchor(rel, line, target, anchor) {
      if (rel.startsWith(SKILL_ROOT + '/')) {
        dead.push({ rel, line, target: target + '#' + anchor, reason: '技能参考缺少目标标题' })
      } else {
        anchorWarn.push({ rel, line, target, anchor })
      }
    }

    for (const abs of files) {
      const rel = this.relOf(abs)
      const tier = this.getLifeCycleTier(rel)
      let content = ''
      try {
        content = await this.fs.readFile(abs)
      } catch {
        continue
      }

      const extracted = extractMarkdownLinks(content)

      for (const item of extracted) {
        const { line, target } = item

        // 1. file:/// 绝对路径残留检测
        if (target.toLowerCase().startsWith('file:///')) {
          const { href } = splitTarget(target)
          const targetAbs = fileUrlToAbsPath(href)
          absLinks.push({ rel, line, target: href })
          if (!this.inRepo(targetAbs) || !(await this.fs.pathExists(targetAbs))) {
            staleSnapshots.push({
              rel,
              line,
              target: href,
              reason: 'file:// 目标不存在（历史快照引用已失效源码）',
            })
          }
          continue
        }

        // 2. 外链跳过
        if (isExternal(target)) continue

        // 3. 纯页内锚点
        if (target.startsWith('#')) {
          const anchor = target.slice(1)
          if (anchor && !isLineAnchor(anchor)) {
            const anchors = await this.getAnchors(abs)
            if (!anchors.has(anchor) && !anchors.has(slugify(anchor))) {
              missingAnchor(rel, line, rel, anchor)
            }
          }
          continue
        }

        const { href, anchor } = splitTarget(target)
        if (!href) continue

        const decodedHref = safeDecodeURI(href)
        const targetAbs = path.resolve(path.dirname(abs), decodedHref)
        const inSkill = rel.startsWith(SKILL_ROOT + '/')
        if (inSkill && !this.relOf(targetAbs).startsWith(SKILL_ROOT + '/')) {
          dead.push({ rel, line, target, reason: '技能包内的相对链接应指向包内文件' })
          continue
        }
        const caseCheck = await this.verifyCase(targetAbs)

        // 4. 大小写假阳性检测
        if (caseCheck.exists && !caseCheck.exactCase) {
          caseErrors.push({
            rel,
            line,
            target: href,
            realTarget: toPosix(path.relative(path.dirname(abs), caseCheck.correctedPath)),
          })
        }

        // 5. 存在性与生命周期判定
        if (!caseCheck.exists) {
          const isDocTarget = href.toLowerCase().endsWith('.md')
          if (isDocTarget || inSkill) {
            // 文档互链失效
            const heuristicFix = this.heuristicResolve(abs, href)
            dead.push({
              rel,
              line,
              target: href,
              reason: '目标文档不存在',
              heuristicFix,
            })
          } else {
            // 源码 / 配置引用失效：依据生命周期分级
            if (tier === 'tier1') {
              staleSnapshots.push({
                rel,
                line,
                target: href,
                reason: '源码引用目标不存在',
              })
            } else {
              // Tier 2: 历史快照静默聚合
              staleSnapshots.push({
                rel,
                line,
                target: href,
                reason: '历史快照引用已失效源码（静默）',
                isSnapshot: true,
              })
            }
          }
          continue
        }

        // 6. 跨文档锚点匹配核验
        if (anchor && !isLineAnchor(anchor) && targetAbs.toLowerCase().endsWith('.md')) {
          const anchors = await this.getAnchors(targetAbs)
          if (!anchors.has(anchor) && !anchors.has(slugify(anchor))) {
            missingAnchor(rel, line, this.relOf(targetAbs), anchor)
          }
        }
      }
    }

    const failed = dead.length > 0 || absLinks.length > 0 || caseErrors.length > 0
    return {
      scannedCount: files.length,
      dead,
      absLinks,
      caseErrors,
      anchorWarn,
      staleSnapshots,
      failed,
    }
  }

  /**
   * 执行自愈修复（fix 模式，支持 dryRun）
   */
  async fix(dryRun = false) {
    await this.buildInvertIndex()
    const files = await this.getTargetFiles()

    let changedFiles = 0
    let changedLinks = 0
    const changeLog = []

    for (const abs of files) {
      const rel = this.relOf(abs)
      if (rel === SKILL_INDEX) continue
      let content = ''
      try {
        content = await this.fs.readFile(abs)
      } catch {
        continue
      }

      const extracted = extractMarkdownLinks(content)
      const replacements = []

      for (const item of extracted) {
        const { target, rawTargetWithAngle, targetOffsetStart, targetOffsetEnd } = item
        const { href, anchor } = splitTarget(target)

        // 场景 A: 修复 file:/// 绝对链接
        if (target.toLowerCase().startsWith('file:///')) {
          const targetAbs = fileUrlToAbsPath(href)
          if (this.inRepo(targetAbs)) {
            let newHref = toPosix(path.relative(path.dirname(abs), targetAbs))
            let newTarget = newHref + (anchor ? `#${anchor}` : '')
            if (rawTargetWithAngle.startsWith('<') && rawTargetWithAngle.endsWith('>')) {
              newTarget = `<${newTarget}>`
            }
            if (newTarget !== rawTargetWithAngle) {
              replacements.push({
                startOffset: targetOffsetStart,
                endOffset: targetOffsetEnd,
                replacement: newTarget,
              })
            }
          }
          continue
        }

        if (isExternal(target) || target.startsWith('#') || !href) {
          continue
        }

        const decodedHref = safeDecodeURI(href)
        const targetAbs = path.resolve(path.dirname(abs), decodedHref)
        const caseCheck = await this.verifyCase(targetAbs)

        // 场景 B: 修复大小写不匹配
        if (caseCheck.exists && !caseCheck.exactCase) {
          let newHref = toPosix(path.relative(path.dirname(abs), caseCheck.correctedPath))
          let newTarget = newHref + (anchor ? `#${anchor}` : '')
          if (rawTargetWithAngle.startsWith('<') && rawTargetWithAngle.endsWith('>')) {
            newTarget = `<${newTarget}>`
          }
          if (newTarget !== rawTargetWithAngle) {
            replacements.push({
              startOffset: targetOffsetStart,
              endOffset: targetOffsetEnd,
              replacement: newTarget,
            })
          }
          continue
        }

        // 用同名文件修复失效的相对路径。
        if (!caseCheck.exists) {
          const newRelTarget = this.heuristicResolve(abs, href)
          if (newRelTarget) {
            let newTarget = newRelTarget + (anchor ? `#${anchor}` : '')
            if (rawTargetWithAngle.startsWith('<') && rawTargetWithAngle.endsWith('>')) {
              newTarget = `<${newTarget}>`
            }
            if (newTarget !== rawTargetWithAngle) {
              replacements.push({
                startOffset: targetOffsetStart,
                endOffset: targetOffsetEnd,
                replacement: newTarget,
              })
            }
          }
        }
      }

      if (replacements.length === 0) continue

      const updatedContent = applySpanReplacements(content, replacements)
      if (updatedContent === content) continue

      changedFiles++
      changedLinks += replacements.length

      changeLog.push({
        rel,
        count: replacements.length,
      })

      if (!dryRun) {
        await this.fs.writeFile(abs, updatedContent)
      }
    }

    return {
      changedFiles,
      changedLinks,
      changeLog,
      dryRun,
    }
  }
}
