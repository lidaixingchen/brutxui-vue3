import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { BROWSER_PROFILES, COST_SCENARIOS, selectCostScenarios } from './cost-profile.ts'

const buttonScenarios = ['empty', 'button-root', 'button-subpath', 'button-root-dynamic']

test('Button cost profile contains the four consumer builds', () => {
    assert.deepEqual(COST_SCENARIOS.map(scenario => scenario.id), buttonScenarios)
    assert.deepEqual(selectCostScenarios(buttonScenarios, true).map(scenario => scenario.id), buttonScenarios)
})

test('resource assertions retain all Button browser profiles with only their required bundles', () => {
    assert.deepEqual(BROWSER_PROFILES.map(profile => profile.id), [
        'button-effect-none',
        'button-effect-none-autoplay',
        'button-effect-glitch-autoplay',
        'button-effect-glitch-reduced-motion',
        'button-effect-glitch-keep-alive',
    ])
    assert.throws(
        () => selectCostScenarios(['empty', 'button-subpath', 'button-root-dynamic'], true),
        /缺少必需场景：button-root/,
    )
    assert.throws(
        () => selectCostScenarios(['button-root'], false),
        /缺少必需场景：empty/,
    )
})

test('the cost runner removes its temporary consumer when the candidate lock is stale', (t) => {
    const root = mkdtempSync(join(tmpdir(), 'brutx-cost-cleanup-test-'))
    t.after(() => rmSync(root, { recursive: true, force: true }))
    const fixtureDirectory = join(root, 'fixtures')
    const packageDirectory = join(root, 'package')
    const tarball = join(root, 'candidate.tgz')
    mkdirSync(fixtureDirectory)
    mkdirSync(packageDirectory)
    writeFileSync(join(packageDirectory, 'package.json'), JSON.stringify({ name: 'brutx-ui-vue' }))
    execFileSync('tar', ['-czf', tarball, '-C', root, 'package'], { stdio: 'pipe' })

    const script = fileURLToPath(new URL('./cost-runner.ts', import.meta.url))
    const result = spawnSync(process.execPath, [
        '--import', 'tsx', script,
        '--artifact', tarball,
        '--output', join(root, 'output'),
        '--skip-browser',
        '--scenario', 'empty',
    ], {
        cwd: fileURLToPath(new URL('../../..', import.meta.url)),
        encoding: 'utf8',
        env: {
            ...process.env,
            BRUTX_UPDATE_CONSUMER_LOCKS: '0',
            TMPDIR: fixtureDirectory,
            TEMP: fixtureDirectory,
            TMP: fixtureDirectory,
        },
    })
    assert.equal(result.status, 1, result.stderr)
    assert.match(result.stderr, /UI 成本场景 锁文件中的 brutx-ui-vue 依赖声明已过期/)
    assert.deepEqual(readdirSync(fixtureDirectory).filter(name => name.startsWith('brutx-ui-button-cost-consumer-')), [])
})
