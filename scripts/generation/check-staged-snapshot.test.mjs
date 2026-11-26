import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import {
    chmodSync,
    existsSync,
    lstatSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    readdirSync,
    realpathSync,
    rmdirSync,
    statSync,
    symlinkSync,
    unlinkSync,
    writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

import { checkStagedSnapshot, determineAffectedPackages, parseIndexEntries } from './check-staged-snapshot.mjs'

const UI_SOURCE = 'packages/ui/src/components/example/Example.vue'
const UI_GENERATOR = 'packages/ui/scripts/generate.ts'
const UI_MANIFEST = 'packages/ui/registry-manifest.json'
const UI_STYLES = 'packages/ui/src/styles.css'
const SHARED_TOKENS = 'packages/shared/src/design-tokens.ts'
const DOCS_API_OUTPUT = 'apps/docs/.vitepress/api-generated/button.en.json'
const DOCS_API_BASE = '{"description":"base"}\n'
const RUNNER_FILE =
    process.platform === 'win32'
        ? 'packages/ui/src/components/example/runner input.ts'
        : 'packages/ui/src/components/example/runner\tinput.ts'

function runGit(repoRoot, ...args) {
    return execFileSync('git', args, {
        cwd: repoRoot,
        encoding: 'utf8',
        env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' },
    }).trim()
}

function writeRepoFile(repoRoot, relativePath, content, mode = 0o644) {
    const filePath = join(repoRoot, relativePath)
    mkdirSync(join(filePath, '..'), { recursive: true })
    writeFileSync(filePath, content)
    chmodSync(filePath, mode)
}

function createRepo() {
    const rawRepoRoot = mkdtempSync(join(tmpdir(), 'brutx-snapshot-test-'))
    const repoRoot = realpathSync.native ? realpathSync.native(rawRepoRoot) : realpathSync(rawRepoRoot)
    runGit(repoRoot, 'init', '--quiet')
    runGit(repoRoot, 'config', 'user.email', 'snapshot@example.test')
    runGit(repoRoot, 'config', 'user.name', 'Snapshot Test')
    writeRepoFile(repoRoot, 'packages/ui/package.json', '{"name":"ui"}\n')
    writeRepoFile(repoRoot, 'packages/cli/package.json', '{"name":"cli"}\n')
    writeRepoFile(repoRoot, 'packages/shared/package.json', '{"name":"brutx-shared-vue"}\n')
    writeRepoFile(repoRoot, UI_GENERATOR, 'export const source = "base"\n')
    writeRepoFile(repoRoot, UI_SOURCE, '<template>base</template>\n')
    writeRepoFile(repoRoot, SHARED_TOKENS, 'export const TOKEN = "base"\n')
    writeRepoFile(repoRoot, UI_MANIFEST, '{"source":"base"}\n')
    writeRepoFile(repoRoot, UI_STYLES, '/* @brutx:theme-tokens:start */\nbase\n/* @brutx:theme-tokens:end */\nmanual\n')
    writeRepoFile(repoRoot, DOCS_API_OUTPUT, DOCS_API_BASE)
    writeRepoFile(repoRoot, RUNNER_FILE, 'export const value = "base"\n', 0o755)
    writeRepoFile(repoRoot, '.gitignore', 'packages/ui/src/components/*/index.ts\n')
    runGit(repoRoot, 'add', '.')
    runGit(repoRoot, 'commit', '--quiet', '-m', 'fixture')
    return repoRoot
}

function removeFixtureTree(targetPath) {
    const targetStat = lstatSync(targetPath)
    if (!targetStat.isDirectory()) {
        unlinkSync(targetPath)
        return
    }
    for (const entry of readdirSync(targetPath)) removeFixtureTree(join(targetPath, entry))
    rmdirSync(targetPath)
}

function disposeRepo(repoRoot) {
    if (existsSync(repoRoot)) removeFixtureTree(repoRoot)
}

function stageFile(repoRoot, relativePath, content, mode = 0o644) {
    writeRepoFile(repoRoot, relativePath, content)
    chmodSync(join(repoRoot, relativePath), mode)
    runGit(repoRoot, 'add', '--', relativePath)
}

function modifyWorktree(repoRoot, relativePath, content) {
    writeRepoFile(repoRoot, relativePath, content)
}

function createRunner(calls, implementation) {
    return async request => {
        calls.push(request)
        return implementation(request)
    }
}

function successfulRun(stdout = '') {
    return { exitCode: 0, stdout, stderr: '' }
}

function failedRun(stderr) {
    return { exitCode: 1, stdout: '', stderr }
}

test('只按 index 快照运行 UI 生成检查，并保持工作树和 index 不变', async t => {
    const repoRoot = createRepo()
    t.after(() => disposeRepo(repoRoot))
    const calls = []
    stageFile(repoRoot, UI_SOURCE, '<template>staged</template>\n')
    stageFile(repoRoot, UI_GENERATOR, 'export const source = "staged"\n')
    stageFile(repoRoot, UI_MANIFEST, '{"source":"staged"}\n')
    modifyWorktree(repoRoot, UI_SOURCE, '<template>unstaged</template>\n')
    modifyWorktree(repoRoot, UI_GENERATOR, 'export const source = "unstaged"\n')
    const indexBefore = readFileSync(join(repoRoot, runGit(repoRoot, 'rev-parse', '--git-path', 'index')))
    const statusBefore = runGit(repoRoot, 'status', '--porcelain=v1', '--untracked-files=all')
    const result = await checkStagedSnapshot({
        repoRoot,
        generatorRunner: createRunner(calls, ({ packageName, candidateRoot }) => {
            assert.ok(['ui', 'docs'].includes(packageName))
            assert.equal(readFileSync(join(candidateRoot, UI_SOURCE), 'utf8'), '<template>staged</template>\n')
            assert.equal(readFileSync(join(candidateRoot, UI_GENERATOR), 'utf8'), 'export const source = "staged"\n')
            assert.equal(readFileSync(join(candidateRoot, UI_MANIFEST), 'utf8'), '{"source":"staged"}\n')
            return successfulRun()
        }),
    })
    const indexAfter = readFileSync(join(repoRoot, runGit(repoRoot, 'rev-parse', '--git-path', 'index')))
    const statusAfter = runGit(repoRoot, 'status', '--porcelain=v1', '--untracked-files=all')

    assert.equal(result.checked, true)
    assert.deepEqual(calls.map(call => call.packageName), ['ui', 'docs'])
    assert.deepEqual(indexAfter, indexBefore)
    assert.equal(statusAfter, statusBefore)
    assert.equal(readFileSync(join(repoRoot, UI_SOURCE), 'utf8'), '<template>unstaged</template>\n')
    assert.equal(readFileSync(join(repoRoot, UI_GENERATOR), 'utf8'), 'export const source = "unstaged"\n')
})

test('根生成输入覆盖 UI、CLI 与 API 文档，快照检查代码仍不触发文档生成', () => {
    assert.deepEqual(
        determineAffectedPackages([
            'package.json',
            'pnpm-lock.yaml',
            'pnpm-workspace.yaml',
            'tsconfig.base.json',
            '.husky/pre-commit',
            'scripts/generation/check-staged-snapshot.mjs',
            'scripts/generation/check-staged-snapshot-support.mjs',
        ]),
        ['ui', 'cli', 'docs'],
    )
    assert.deepEqual(
        determineAffectedPackages([
            '.husky/pre-commit',
            'scripts/generation/check-staged-snapshot.mjs',
            'scripts/generation/check-staged-snapshot-support.mjs',
        ]),
        ['ui', 'cli'],
    )
    assert.deepEqual(determineAffectedPackages(['docs/notes.md']), [])
    assert.deepEqual(determineAffectedPackages(['scripts/generation/check-staged-snapshot.test.mjs']), [])
    assert.deepEqual(determineAffectedPackages(['apps/docs/components/button.md']), ['docs'])
    assert.deepEqual(determineAffectedPackages(['apps/docs/blog/announcement.md']), [])
    assert.deepEqual(determineAffectedPackages(['apps/docs/.vitepress/api-generated-backup/button.en.json']), [])
})

test('跨文件未暂存 Shared 输入不会污染候选快照', async t => {
    const repoRoot = createRepo()
    t.after(() => disposeRepo(repoRoot))
    stageFile(repoRoot, UI_SOURCE, '<template>staged</template>\n')
    stageFile(repoRoot, UI_MANIFEST, '{"source":"base","token":"base"}\n')
    modifyWorktree(repoRoot, SHARED_TOKENS, 'export const TOKEN = "unstaged"\n')
    const calls = []
    await checkStagedSnapshot({
        repoRoot,
        generatorRunner: createRunner(calls, ({ candidateRoot }) => {
            assert.equal(readFileSync(join(candidateRoot, SHARED_TOKENS), 'utf8'), 'export const TOKEN = "base"\n')
            return successfulRun()
        }),
    })
    assert.deepEqual(calls.map(call => call.packageName), ['ui', 'docs'])
})

test('同一快照中的 CLI 生成检查使用候选 Shared 输入', async t => {
    const repoRoot = createRepo()
    t.after(() => disposeRepo(repoRoot))
    stageFile(repoRoot, SHARED_TOKENS, 'export const TOKEN = "staged"\n')
    modifyWorktree(repoRoot, SHARED_TOKENS, 'export const TOKEN = "unstaged"\n')
    const calls = []
    await checkStagedSnapshot({
        repoRoot,
        generatorRunner: createRunner(calls, ({ candidateRoot }) => {
            assert.equal(readFileSync(join(candidateRoot, SHARED_TOKENS), 'utf8'), 'export const TOKEN = "staged"\n')
            return successfulRun()
        }),
    })
    assert.deepEqual(calls.map(call => call.packageName), ['ui', 'cli', 'docs'])
})

test('API 文档生成检查读取候选快照并保持工作树与 index 不变', async t => {
    const repoRoot = createRepo()
    t.after(() => disposeRepo(repoRoot))
    const contentPath = 'apps/docs/.vitepress/api-content/button.ts'
    stageFile(repoRoot, contentPath, 'export const content = "staged"\n')
    stageFile(repoRoot, DOCS_API_OUTPUT, '{"description":"staged"}\n')
    modifyWorktree(repoRoot, contentPath, 'export const content = "unstaged"\n')
    modifyWorktree(repoRoot, DOCS_API_OUTPUT, '{"description":"unstaged"}\n')
    const indexPath = join(repoRoot, runGit(repoRoot, 'rev-parse', '--git-path', 'index'))
    const indexBefore = readFileSync(indexPath)
    const statusBefore = runGit(repoRoot, 'status', '--porcelain=v1', '--untracked-files=all')
    const calls = []

    const result = await checkStagedSnapshot({
        repoRoot,
        generatorRunner: createRunner(calls, request => {
            assert.equal(request.packageName, 'docs')
            assert.equal(request.packageRoot, join(request.candidateRoot, 'packages/ui'))
            assert.deepEqual(request.command.slice(-2), ['scripts/generate-component-api.ts', '--check'])
            assert.equal(request.environment.BRUTX_CANDIDATE_ROOT, request.candidateRoot)
            assert.equal(readFileSync(join(request.candidateRoot, contentPath), 'utf8'), 'export const content = "staged"\n')
            assert.equal(readFileSync(join(request.candidateRoot, DOCS_API_OUTPUT), 'utf8'), '{"description":"staged"}\n')
            return successfulRun()
        }),
    })

    assert.equal(result.checked, true)
    assert.deepEqual(result.packages, ['docs'])
    assert.deepEqual(calls.map(call => call.packageName), ['docs'])
    assert.deepEqual(readFileSync(indexPath), indexBefore)
    assert.equal(runGit(repoRoot, 'status', '--porcelain=v1', '--untracked-files=all'), statusBefore)
    assert.equal(readFileSync(join(repoRoot, contentPath), 'utf8'), 'export const content = "unstaged"\n')
    assert.equal(readFileSync(join(repoRoot, DOCS_API_OUTPUT), 'utf8'), '{"description":"unstaged"}\n')
})

test('仅暂存 API 生成辅助脚本时检查文档候选快照', async t => {
    for (const inputPath of [
        'scripts/docs/component-doc-coverage.ts',
        'scripts/shared/fs-native.mjs',
        'scripts/shared/path.mjs',
    ]) {
        await t.test(inputPath, async subtest => {
            const repoRoot = createRepo()
            subtest.after(() => disposeRepo(repoRoot))
            stageFile(repoRoot, inputPath, 'export const staged = true\n')
            stageFile(repoRoot, 'scripts/docs/check-doc-links.mjs', 'export const unrelated = true\n')
            modifyWorktree(repoRoot, inputPath, 'export const staged = false\n')
            const calls = []
            const result = await checkStagedSnapshot({
                repoRoot,
                generatorRunner: createRunner(calls, ({ candidateRoot }) => {
                    assert.equal(readFileSync(join(candidateRoot, inputPath), 'utf8'), 'export const staged = true\n')
                    return successfulRun()
                }),
            })

            assert.deepEqual(result.packages, ['docs'])
            assert.deepEqual(calls.map(call => call.packageName), ['docs'])
        })
    }
})

test('API 文档生成失败指出只读检查命令', async t => {
    const repoRoot = createRepo()
    t.after(() => disposeRepo(repoRoot))
    stageFile(repoRoot, 'apps/docs/.vitepress/api-content/button.ts', 'export const content = "staged"\n')

    await assert.rejects(
        checkStagedSnapshot({
            repoRoot,
            generatorRunner: createRunner([], () => failedRun(`API_OUTPUT_STALE ${DOCS_API_OUTPUT}`)),
        }),
        error => /apps\/docs\/.vitepress\/api-generated/.test(error.message)
            && /pnpm --filter brutx-ui-vue docs:manifest`/.test(error.message)
            && /pnpm --filter brutx-ui-vue docs:manifest:check/.test(error.message),
    )
})

test('仅暂存过期的 API 文档生成物时检查候选内容', async t => {
    const repoRoot = createRepo()
    t.after(() => disposeRepo(repoRoot))
    const staleContent = '{"description":"stale"}\n'
    stageFile(repoRoot, DOCS_API_OUTPUT, staleContent)
    modifyWorktree(repoRoot, DOCS_API_OUTPUT, DOCS_API_BASE)
    const calls = []

    await assert.rejects(
        checkStagedSnapshot({
            repoRoot,
            generatorRunner: createRunner(calls, ({ candidateRoot }) => {
                assert.equal(readFileSync(join(candidateRoot, DOCS_API_OUTPUT), 'utf8'), staleContent)
                return failedRun(`API_OUTPUT_STALE ${DOCS_API_OUTPUT}`)
            }),
        }),
        /API_OUTPUT_STALE/,
    )
    assert.deepEqual(calls.map(call => call.packageName), ['docs'])
})

test('仅暂存删除或重命名 API 文档生成物时检查候选文件', async t => {
    for (const operation of ['rm', 'mv']) {
        await t.test(operation, async t => {
            const repoRoot = createRepo()
            t.after(() => disposeRepo(repoRoot))
            const renamedPath = 'apps/docs/.vitepress/renamed.en.json'
            const targets = operation === 'mv' ? [DOCS_API_OUTPUT, renamedPath] : [DOCS_API_OUTPUT]
            runGit(repoRoot, operation, '--', ...targets)
            modifyWorktree(repoRoot, DOCS_API_OUTPUT, DOCS_API_BASE)
            const calls = []

            await assert.rejects(
                checkStagedSnapshot({
                    repoRoot,
                    generatorRunner: createRunner(calls, ({ candidateRoot }) => {
                        assert.equal(existsSync(join(candidateRoot, DOCS_API_OUTPUT)), false)
                        assert.equal(existsSync(join(candidateRoot, renamedPath)), operation === 'mv')
                        return failedRun(`API_OUTPUT_MISSING ${DOCS_API_OUTPUT}`)
                    }),
                }),
                /API_OUTPUT_MISSING/,
            )
            assert.deepEqual(calls.map(call => call.packageName), ['docs'])
        })
    }
})

test('仅暂存新增的有效 API 文档生成物时检查通过', async t => {
    const repoRoot = createRepo()
    t.after(() => disposeRepo(repoRoot))
    const catalogPath = 'apps/docs/.vitepress/api-generated/catalog.json'
    const catalogContent = '{"groups":[]}\n'
    stageFile(repoRoot, catalogPath, catalogContent)

    const result = await checkStagedSnapshot({
        repoRoot,
        generatorRunner: ({ packageName, candidateRoot }) => {
            assert.equal(packageName, 'docs')
            assert.equal(readFileSync(join(candidateRoot, catalogPath), 'utf8'), catalogContent)
            return successfulRun()
        },
    })

    assert.deepEqual(result, { checked: true, packages: ['docs'], stagedPaths: [catalogPath] })
})

test('候选组件引用未跟踪手写依赖时明确失败', async t => {
    const repoRoot = createRepo()
    t.after(() => disposeRepo(repoRoot))
    stageFile(repoRoot, UI_SOURCE, '<script setup>import helper from "./helper"</script>\n')
    stageFile(repoRoot, UI_MANIFEST, '{"source":"staged"}\n')
    writeRepoFile(repoRoot, 'packages/ui/src/components/example/helper.ts', 'export default 1\n')
    await assert.rejects(
        checkStagedSnapshot({
            repoRoot,
            generatorRunner: createRunner([], ({ candidateRoot }) => {
                assert.equal(existsSync(join(candidateRoot, 'packages/ui/src/components/example/helper.ts')), false)
                return failedRun('Error [ERR_MODULE_NOT_FOUND]: ./helper.ts')
            }),
        }),
        /候选快照缺少手写依赖/,
    )
})

test('候选依赖不会通过外部 workspace 符号链接回指工作树源码', async t => {
    const repoRoot = createRepo()
    t.after(() => disposeRepo(repoRoot))
    mkdirSync(join(repoRoot, 'node_modules'), { recursive: true })
    mkdirSync(join(repoRoot, 'packages/ui/node_modules'), { recursive: true })
    symlinkSync(join(repoRoot, 'packages/shared'), join(repoRoot, 'node_modules/brutx-shared-vue'))
    symlinkSync(join(repoRoot, 'packages/shared'), join(repoRoot, 'node_modules/legacy-shared'))
    symlinkSync(join(repoRoot, 'packages/shared'), join(repoRoot, 'packages/ui/node_modules/brutx-shared-vue'))
    stageFile(repoRoot, UI_SOURCE, '<template>staged</template>\n')

    await checkStagedSnapshot({
        repoRoot,
        generatorRunner: createRunner([], ({ candidateRoot }) => {
            assert.equal(
                realpathSync(join(candidateRoot, 'node_modules/brutx-shared-vue')),
                realpathSync(join(candidateRoot, 'packages/shared')),
            )
            assert.equal(
                realpathSync(join(candidateRoot, 'packages/ui/node_modules/brutx-shared-vue')),
                realpathSync(join(candidateRoot, 'packages/shared')),
            )
            assert.equal(existsSync(join(candidateRoot, 'node_modules/legacy-shared')), false)
            return successfulRun()
        }),
    })
})

test('混合输出只校验暂存生成区域并保留暂存手写区域', async t => {
    const repoRoot = createRepo()
    t.after(() => disposeRepo(repoRoot))
    stageFile(
        repoRoot,
        UI_STYLES,
        '/* @brutx:theme-tokens:start */\nstaged-generated\n/* @brutx:theme-tokens:end */\nstaged-manual\n',
    )
    modifyWorktree(
        repoRoot,
        UI_STYLES,
        '/* @brutx:theme-tokens:start */\nstaged-generated\n/* @brutx:theme-tokens:end */\nunstaged-manual\n',
    )
    await checkStagedSnapshot({
        repoRoot,
        generatorRunner: createRunner([], ({ candidateRoot }) => {
            assert.equal(
                readFileSync(join(candidateRoot, UI_STYLES), 'utf8'),
                '/* @brutx:theme-tokens:start */\nstaged-generated\n/* @brutx:theme-tokens:end */\nstaged-manual\n',
            )
            return successfulRun()
        }),
    })
})

test('生成漂移失败并指出文件和显式生成命令', async t => {
    const repoRoot = createRepo()
    t.after(() => disposeRepo(repoRoot))
    stageFile(repoRoot, UI_SOURCE, '<template>staged</template>\n')
    stageFile(repoRoot, UI_MANIFEST, '{"source":"stale"}\n')
    await assert.rejects(
        checkStagedSnapshot({
            repoRoot,
            generatorRunner: createRunner([], ({ candidateRoot }) =>
                failedRun(`生成内容与 ${join(candidateRoot, UI_MANIFEST)} 不一致`),
            ),
        }),
        error => /registry-manifest\.json/.test(error.message) && /pnpm --filter brutx-ui-vue generate/.test(error.message),
    )
})

test('仅文档暂存时快速通过且不运行生成器', async t => {
    const repoRoot = createRepo()
    t.after(() => disposeRepo(repoRoot))
    stageFile(repoRoot, 'docs/notes.md', 'docs\n')
    let called = false
    const result = await checkStagedSnapshot({
        repoRoot,
        generatorRunner: async () => {
            called = true
            return successfulRun()
        },
    })
    assert.equal(result.checked, false)
    assert.equal(called, false)
})

test('物化 index 保留路径内容和可执行 mode', async t => {
    const repoRoot = createRepo()
    t.after(() => disposeRepo(repoRoot))
    stageFile(repoRoot, RUNNER_FILE, 'export const value = "staged"\n', 0o755)
    await checkStagedSnapshot({
        repoRoot,
        generatorRunner: createRunner([], ({ candidateRoot }) => {
            const filePath = join(candidateRoot, RUNNER_FILE)
            assert.equal(readFileSync(filePath, 'utf8'), 'export const value = "staged"\n')
            if (process.platform !== 'win32') {
                assert.equal(statSync(filePath).mode & 0o111, 0o111)
            }
            assert.equal(existsSync(join(candidateRoot, 'packages/ui/src/components/example/index.ts')), false)
            return successfulRun()
        }),
    })
})

test('parseIndexEntries 正确解析包含制表符的相对路径', () => {
    const rawIndex = Buffer.from(
        '100755 0123456789abcdef0123456789abcdef01234567 0\tpackages/ui/src/components/example/runner\tinput.ts\0',
    )
    const entries = parseIndexEntries(rawIndex)
    assert.equal(entries.length, 1)
    assert.equal(entries[0].mode, '100755')
    assert.equal(entries[0].relativePath, 'packages/ui/src/components/example/runner\tinput.ts')
})
