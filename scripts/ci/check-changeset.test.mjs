import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const SCRIPT = fileURLToPath(new URL('./check-changeset.mjs', import.meta.url))
const CODE = 'packages/ui/src/button.ts'
const OLD = '.changeset/old.md'
const MOVED = '.changeset/moved.md'
const NEW = '.changeset/new.md'
const DRAFT = 'draft.md'
const VALID = '---\n"brutx-ui-vue": patch\n---\n\nUpdate Button.\n'

test('checks PR additions against the merged release plan', async t => {
    const cwd = mkdtempSync(join(tmpdir(), 'brutx-changeset-test-'))
    t.after(() => rmSync(cwd, { recursive: true, force: true }))
    const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim()
    const write = (file, content) => {
        const destination = join(cwd, file)
        mkdirSync(dirname(destination), { recursive: true })
        writeFileSync(destination, content)
    }
    const commit = () => {
        git('add', '-A')
        git('commit', '--quiet', '-m', 'fixture')
        return git('rev-parse', 'HEAD')
    }
    const merge = (base, head) => {
        git('checkout', '--quiet', '--detach', base)
        git('merge', '--quiet', '--no-ff', '--no-edit', head)
        return git('rev-parse', 'HEAD')
    }
    const check = (base, head, merged) => spawnSync(process.execPath, [SCRIPT, base, head, merged], { cwd, encoding: 'utf8' })

    git('init', '--quiet')
    git('config', 'core.quotePath', 'true')
    git('config', 'user.name', 'Changeset Test')
    git('config', 'user.email', 'changeset@example.test')
    write('package.json', '{"name":"workspace","private":true}')
    write('pnpm-workspace.yaml', "packages: ['packages/*']\n")
    write('packages/ui/package.json', '{"name":"brutx-ui-vue","version":"1.0.0"}')
    write('packages/docs/package.json', '{"name":"docs","version":"1.0.0","private":true}')
    write('.changeset/config.json', '{"ignore":["docs"]}')
    write(OLD, VALID.replace('Update Button.', 'Describe an earlier update.'))
    write(DRAFT, VALID.replace('Update Button.', 'Describe the new draft.'))
    write(CODE, 'export const value = 1\n')
    const ancestor = commit()

    write('.changeset/on-target.md', VALID)
    const base = commit()

    for (const [label, edit, expected] of [
        ['missing declaration', () => {}, null],
        ['declaration already on target', () => write('.changeset/on-target.md', VALID), null],
        ['deleted declaration', () => git('rm', '--quiet', OLD), null],
        ['edited old description', () => write(OLD, VALID), null],
        ['empty file', () => write(NEW, ''), null],
        ['empty release map', () => write(NEW, '---\n---\n\nDescription.\n'), null],
        ['only none release type', () => write(NEW, VALID.replace('patch', 'none')), null],
        ['invalid YAML', () => write(NEW, VALID.replace('patch', '[')), null],
        ['invalid release type', () => write(NEW, VALID.replace('patch', 'feature')), null],
        ['unknown package', () => write(NEW, VALID.replace('brutx-ui-vue', 'other')), null],
        ['ignored package', () => write(NEW, VALID.replace('brutx-ui-vue', 'docs')), null],
        ['guide file', () => write('.changeset/README.md', VALID), null],
        ['renamed old declaration', () => git('mv', OLD, MOVED), null],
        ['declaration moved out', () => git('mv', OLD, 'archive.md'), null],
        ['declaration moved in', () => git('mv', DRAFT, MOVED), 1],
        ['one valid declaration', () => write(NEW, VALID), 1],
        ['Unicode declaration name', () => write('.changeset/中文声明.md', VALID), 1],
        ['several new declarations', () => {
            write(NEW, VALID)
            write('.changeset/pre/second.md', VALID.replace('patch', 'minor'))
            write('.changeset/empty.md', '---\n---\n\nDescription.\n')
        }, 2],
    ]) {
        await t.test(label, () => {
            git('checkout', '--quiet', '--detach', ancestor)
            write(CODE, 'export const value = 2\n')
            edit()
            const head = commit()
            const result = check(base, head, merge(base, head))
            if (expected === null) {
                assert.equal(result.status, 1, result.stdout + result.stderr)
                assert.match(result.stderr, /Changeset 检查失败/)
            } else {
                assert.equal(result.status, 0, result.stdout + result.stderr)
                assert.match(result.stdout, new RegExp(`（${expected} 个新增发布声明）`))
            }
            assert.equal(git('worktree', 'list', '--porcelain').split('\n').filter(line => line.startsWith('worktree ')).length, 1)
        })
    }

    await t.test('uses committed files even when the checkout has different contents', () => {
        const merged = git('rev-parse', 'HEAD')
        const head = git('rev-parse', 'HEAD^2')
        git('checkout', '--quiet', '--detach', base)
        write(NEW, 'invalid working tree content')
        const result = check(base, head, merged)
        assert.equal(result.status, 0, result.stdout + result.stderr)
        assert.match(result.stdout, /（2 个新增发布声明）/)
    })

    await t.test('allows documentation-only changes', () => {
        write(NEW, 'malformed changeset')
        write('README.md', 'Documentation.')
        const head = commit()
        const result = check(base, head, merge(base, head))
        assert.equal(result.status, 0, result.stdout + result.stderr)
        assert.match(result.stdout, /（0 个新增发布声明）/)
    })

    await t.test('applies the package rename from the target branch to PR declarations', () => {
        git('checkout', '--quiet', '--detach', ancestor)
        const packageName = 'renamed-brutx-ui'
        write('packages/ui/package.json', JSON.stringify({ name: packageName, version: '1.0.0' }))
        write(OLD, VALID.replace('brutx-ui-vue', packageName))
        write('.changeset/on-target.md', VALID.replace('brutx-ui-vue', packageName))
        const target = commit()

        git('checkout', '--quiet', '--detach', ancestor)
        write(CODE, 'export const value = 3\n')
        write(NEW, VALID)
        const stale = commit()
        const rejected = check(target, stale, merge(target, stale))
        assert.equal(rejected.status, 1, rejected.stdout + rejected.stderr)
        assert.match(rejected.stderr, /package brutx-ui-vue which is not in the workspace/)

        git('checkout', '--quiet', '--detach', stale)
        write(NEW, VALID.replace('brutx-ui-vue', packageName))
        const corrected = commit()
        const accepted = check(target, corrected, merge(target, corrected))
        assert.equal(accepted.status, 0, accepted.stdout + accepted.stderr)
        assert.match(accepted.stdout, /（1 个新增发布声明）/)
    })
})
