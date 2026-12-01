import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, rmdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const CODE_PATHS = [
    'packages/ui/src/',
    'packages/cli/src/',
    'packages/ui/package.json',
    'packages/cli/package.json',
]
const CHANGESET_PATH = /^\.changeset\/((?:pre\/)?[^/.][^/]*)\.md$/u
const CHANGESET_README = /^README\.md$/iu
const CHANGESET_AGENT_FILES = new Set(['AGENTS.md', 'CLAUDE.md', 'GEMINI.md'])

function git(args) {
    return execFileSync('git', args, { encoding: 'utf8', stdio: 'pipe' })
}

function resolveCommit(ref) {
    return git(['rev-parse', '--verify', '--end-of-options', `${ref}^{commit}`]).trim()
}

function changesetId(file) {
    const id = CHANGESET_PATH.exec(file)?.[1]
    const basename = file.split('/').at(-1)
    if (CHANGESET_README.test(basename) || CHANGESET_AGENT_FILES.has(basename)) return undefined
    return id
}

function addedChangesets(base, head) {
    const diff = git(['diff', '--name-status', '-z', '--find-renames', '--diff-filter=AR', base, head, '--'])
    const entries = diff.split('\0')
    const added = new Set()
    for (let index = 0; index < entries.length - 1;) {
        const status = entries[index++]
        const source = entries[index++]
        const renamed = status.startsWith('R')
        const destination = renamed ? entries[index++] : source
        const id = changesetId(destination)
        if (id && (!renamed || !changesetId(source))) added.add(id)
    }
    return added
}

function readChangesetPlan(base, merged) {
    const temporary = mkdtempSync(join(tmpdir(), 'brutx-changeset-'))
    const snapshot = join(temporary, 'merged')
    const output = join(temporary, 'status.json')
    try {
        git(['-c', `core.hooksPath=${temporary}`, 'worktree', 'add', '--quiet', '--detach', snapshot, merged])
        try {
            const cli = fileURLToPath(import.meta.resolve('@changesets/cli/bin.js'))
            // Changesets 通过 Git 的逐行输出读取文件名，Unicode 文件名须保留原文。
            const gitConfigIndex = Number(process.env.GIT_CONFIG_COUNT ?? 0)
            const env = {
                ...process.env,
                GIT_CONFIG_COUNT: String(gitConfigIndex + 1),
                [`GIT_CONFIG_KEY_${gitConfigIndex}`]: 'core.quotePath',
                [`GIT_CONFIG_VALUE_${gitConfigIndex}`]: 'false',
            }
            const { error, status, stdout, stderr } = spawnSync(
                process.execPath, [cli, 'status', '--since', base, '--output', output],
                { cwd: snapshot, encoding: 'utf8', env },
            )
            if (error) throw error
            if (status !== 0) {
                const details = [stderr.trim(), stdout.trim()].filter(Boolean).join('\n')
                throw new Error(details || 'Changesets 无法生成发布计划。')
            }
            return JSON.parse(readFileSync(output, 'utf8'))
        } finally {
            git(['worktree', 'remove', '--force', snapshot])
        }
    } finally {
        rmSync(output, { force: true })
        rmdirSync(temporary)
    }
}

function checkChangeset(baseRef, headRef, mergeRef) {
    if (!baseRef || !headRef || !mergeRef) throw new Error('请传入 PR 的目标、分支和合并提交。')
    const base = resolveCommit(baseRef)
    const head = resolveCommit(headRef)
    const merged = resolveCommit(mergeRef)
    if (git(['show', '-s', '--format=%P', merged]).trim() !== `${base} ${head}`) {
        throw new Error('PR 合并提交的父提交须依次为目标提交和分支提交。')
    }
    const ancestor = git(['merge-base', base, head]).trim()
    if (!git(['diff', '--name-only', '-z', ancestor, head, '--', ...CODE_PATHS])) return 0

    const added = addedChangesets(ancestor, head)
    if (added.size === 0) return undefined

    const { changesets, releases } = readChangesetPlan(base, merged)
    return changesets.filter(({ id, releases: declarations }) =>
        added.has(id) && declarations.some(({ name, type }) =>
            type !== 'none' && releases.some(release => release.name === name && release.type !== 'none' && release.changesets.includes(id)),
        ),
    ).length || undefined
}

try {
    const count = checkChangeset(...process.argv.slice(2))
    if (count === undefined) {
        throw new Error("代码变更须添加包含版本提升条目的 changeset。请运行 'pnpm changeset'，或在适用豁免时在 PR 标题加入 '[no-changeset]'。")
    }
    console.log(`✓ Changeset 检查通过（${count} 个新增发布声明）`)
} catch (error) {
    for (const line of error.message.split('\n')) console.error(`Changeset 检查失败：${line}`)
    process.exitCode = 1
}
