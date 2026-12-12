import { appendFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { isDocsApiGeneratorHelperFile } from '../generation/watch-docs-api.mjs'
import { SKILL_ROOT } from '../docs/lib/skill-paths.mjs'
import { selectCiChecks } from './evaluate-gate.mjs'

export const CHANGE_SCOPE_FIELDS = Object.freeze([
    'full',
    'ui',
    'cli',
    'registry',
    'docs',
    'site',
    'generated',
    'tooling',
    'release',
    'browser',
    'consumers',
    'cost',
])

const GITHUB_OUTPUT_FLAGS = ['ui', 'cli', 'registry', 'docs', 'generated', 'tooling', 'release', 'browser', 'cost']

const ROOT_FULL_PATHS = new Set([
    '.browserslistrc',
    '.gitattributes',
    '.gitignore',
    'package.json',
    'pnpm-lock.yaml',
    'pnpm-workspace.yaml',
    'turbo.json',
    '.github/workflows/ci.yml',
])

const ROOT_DOCUMENT_PATHS = new Set([
    'AGENTS.md',
    'CONTRIBUTING.md',
    'LICENSE',
    'README.md',
])

const BUTTON_COST_PATHS = new Set([
    'packages/shared/src/api-contract.ts',
    'packages/shared/src/design-tokens.ts',
    'packages/ui/api-contract.ts',
    'packages/ui/exports-manifest.json',
    'packages/ui/package.json',
    'packages/ui/perf/cost-profile.ts',
    'packages/ui/perf/cost-runner.ts',
    'packages/ui/perf/fixtures/consumer-lock.yaml',
    'packages/ui/src/components/button/index.ts',
    'packages/ui/src/composables/useGlitchEffect.ts',
    'packages/ui/src/composables/useLocale.ts',
    'packages/ui/src/composables/useReducedMotion.ts',
    'packages/ui/src/index.ts',
    'packages/ui/src/lib/brutal-interaction-variants.ts',
    'packages/ui/src/lib/defaults.ts',
    'packages/ui/src/lib/env.ts',
    'packages/ui/src/lib/icon-size-variants.ts',
    'packages/ui/src/lib/utils.ts',
    'packages/ui/src/locales/en.ts',
    'packages/ui/src/locales/index.ts',
    'packages/ui/src/locales/types.ts',
    'packages/ui/src/locales/zh-CN.ts',
    'packages/ui/src/preflight.css',
    'packages/ui/src/styles.css',
    'packages/ui/vite.config.ts',
    'packages/ui/scripts/generate-component-index.ts',
    'packages/ui/scripts/generate-api-contract.ts',
    'packages/ui/scripts/generate-exports.ts',
    'packages/ui/scripts/generate-styles-tokens.ts',
    'packages/ui/scripts/generate.ts',
])

const GENERATED_OUTPUT_PATHS = new Set([
    'packages/cli/src/lib/constants.ts',
    'packages/cli/src/styles/brutalist.css',
    'packages/ui/exports-manifest.json',
    'packages/ui/registry-manifest.json',
    'packages/ui/src/index.ts',
    'packages/ui/src/lib/utils.ts',
    'packages/ui/src/preflight.css',
    'packages/ui/src/styles.css',
])

const GENERATED_ENTRY_PATTERN = /^packages\/ui\/src\/components\/[^/]+\/index\.ts$/u
const UI_API_GENERATOR_DIRECTORY = 'packages/ui/scripts/api-docs'
const UI_API_GENERATOR_ENTRY_PATTERN = /^packages\/ui\/scripts\/generate-(?:api-catalog|component-api)\.ts$/u

const SITE_COMPONENT_SECTION_PATTERN = /^apps\/docs\/(?:en\/)?(?:components|blocks)(?:\/|$)/u
const SITE_REGISTRY_PAGE_PATTERN = /^apps\/docs\/(?:en\/)?(?:components|blocks)\/[^/]+\.md$/u
const SITE_REGISTRY_DEMO_PATTERN = /^apps\/docs\/\.vitepress\/theme\/components\/demos\/[^/]+\.vue$/u
const SITE_BROWSER_COMPONENT_PATTERN = /^apps\/docs\/\.vitepress\/theme\/components\/(?:InstallationTabs|CopyButton|ComponentApi[^/]*)\.vue$/u

const SITE_API_DATA_DIR = 'apps/docs/.vitepress/api-generated'
const SITE_API_TYPES_PATH = 'apps/docs/.vitepress/api-types.ts'
const SITE_PACKAGE_PATH = 'apps/docs/package.json'
const SITE_BROWSER_PATHS = new Set([
    SITE_API_TYPES_PATH,
    SITE_PACKAGE_PATH,
    'apps/docs/.vitepress/api-description.ts',
    'apps/docs/.vitepress/api-member-search.ts',
    'apps/docs/.vitepress/theme/components/component-api-view.ts',
    'apps/docs/.vitepress/theme/lib/api-anchor-navigation.ts',
    'apps/docs/.vitepress/theme/lib/i18n.ts',
    'apps/docs/.vitepress/theme/lib/utils.ts',
    'apps/docs/.vitepress/theme/style.css',
])

const UI_BROWSER_CONFIG_PATHS = new Set([
    'packages/ui/playwright.config.ts',
    'packages/ui/vitest.browser.config.ts',
    'packages/ui/vitest.config.ts',
])

const GITHUB_WORKFLOW_SCOPES = new Map([
    ['.github/workflows/bench.yml', ['tooling']],
    ['.github/workflows/deploy-docs.yml', ['docs', 'site', 'tooling']],
    ['.github/workflows/publish.yml', ['release', 'tooling']],
])

const CLI_CONSUMER_SCRIPT_PATHS = new Set([
    'packages/cli/scripts/test-consumers.mjs',
    'packages/cli/scripts/fixtures/consumer-project-projection.ts',
    'packages/cli/scripts/fixtures/consumer-registry.ts',
])

const RELEASE_VERIFICATION_PATHS = new Set([
    'commitlint.config.mjs',
    'scripts/shared/path.mjs',
    'scripts/testing/consumer-artifacts.mjs',
    'scripts/testing/consumer-registry.mjs',
    'packages/cli/scripts/fixtures/consumer-registry.ts',
    'packages/cli/scripts/fixtures/verify-release-registry.mjs',
    'packages/cli/scripts/test-consumers.mjs',
    'packages/cli/src/api.ts',
    'packages/cli/src/lib/constants.ts',
    'packages/cli/src/lib/registry-client.ts',
    'packages/cli/src/lib/registry-source.ts',
    'packages/cli/src/lib/signature.ts',
    'packages/registry/src/compiler/registry-compiler.ts',
    'packages/registry/src/emitters/build-timestamp.ts',
    'packages/registry/src/emitters/disk-emitter.ts',
    'packages/registry/src/emitters/manifest-signer.ts',
    'packages/registry/src/emitters/read-registry-snapshot.ts',
    'packages/registry/src/emitters/sbom-generator.ts',
    'packages/registry/src/emitters/snapshot-contract.ts',
    'packages/registry/src/runner/build-runner.ts',
    'packages/shared/src/registry.ts',
])

function emptyFlags() {
    return Object.fromEntries(CHANGE_SCOPE_FIELDS.map(field => [field, false]))
}

function mark(flags, ...fields) {
    for (const field of fields) flags[field] = true
}

function markFull(flags) {
    for (const field of CHANGE_SCOPE_FIELDS) flags[field] = true
}

function isWithin(file, directory) {
    return file === directory || file.startsWith(`${directory}/`)
}

function isTestPath(file) {
    return /(?:^|\/)(?:tests?|__tests__)\//u.test(file)
        || /\.(?:test|spec)\.[cm]?[jt]sx?$/u.test(file)
}

function isSourcePath(file) {
    return /\.(?:[cm]?[jt]sx?|vue|css)$/u.test(file)
}

function normalizePath(file) {
    if (typeof file !== 'string') throw new TypeError('变更路径必须是字符串')
    const path = file.replaceAll('\\', '/')
    return path.startsWith('./') ? path.replace(/^(?:\.\/)+/u, '') : path
}

export function normalizeGitChangePaths(paths) {
    if (!Array.isArray(paths)) throw new TypeError('变更路径必须是数组')
    return [...new Set(paths.map(normalizePath).filter(path => path !== '' && path !== '.'))].sort()
}

function markSharedClosure(flags) {
    mark(flags, 'ui', 'cli', 'registry', 'docs', 'site', 'generated', 'browser', 'consumers')
}

function classifyUiPath(file, flags) {
    if (file.endsWith('.md') || file.endsWith('.mdx')) {
        mark(flags, 'docs')
        return
    }
    mark(flags, 'ui')

    if (isWithin(file, 'packages/ui/docs')) {
        mark(flags, 'docs')
        return
    }

    if (file === 'packages/ui/api-contract.ts') {
        mark(flags, 'browser', 'generated', 'consumers', 'registry', 'docs', 'site', 'cost')
        return
    }

    if (file === 'packages/ui/package.json') {
        mark(flags, 'browser', 'generated', 'consumers', 'cost', 'docs', 'site', 'registry')
        return
    }

    if (file === 'packages/ui/registry-manifest.json') {
        mark(flags, 'registry', 'generated', 'consumers')
        return
    }

    if (file === 'packages/ui/exports-manifest.json' || file === 'packages/ui/src/index.ts' || GENERATED_ENTRY_PATTERN.test(file)) {
        mark(flags, 'generated', 'consumers', 'browser', 'cost', 'docs', 'site', 'registry')
        return
    }

    if (isWithin(file, 'packages/ui/src')) {
        if (isTestPath(file)) {
            if (
                /\.browser\.(?:test|spec)\.[cm]?[jt]sx?$/u.test(file)
                || (isWithin(file, 'packages/ui/src/test') && file !== 'packages/ui/src/test/ssr-render.ts')
            ) mark(flags, 'browser')
            return
        }

        mark(flags, 'browser', 'generated', 'consumers', 'registry', 'docs', 'site')
        if (isButtonCostSource(file)) mark(flags, 'cost')
        return
    }

    if (isWithin(file, 'packages/ui/scripts')) {
        mark(flags, 'tooling')
        if (GENERATED_OUTPUT_PATHS.has(file) || /\/generate-[^/]+\.[cm]?[jt]sx?$/u.test(file) || file.endsWith('/generate.ts')) {
            mark(flags, 'generated')
        }
        if (
            file.includes('/api-contract')
            || file.includes('/api-module-coverage')
        ) {
            mark(flags, 'generated', 'consumers')
        }
        if ([
            'packages/ui/scripts/generate-api-contract.ts',
            'packages/ui/scripts/generate-component-index.ts',
            'packages/ui/scripts/generate-exports.ts',
            'packages/ui/scripts/generate-styles-tokens.ts',
            'packages/ui/scripts/generate.ts',
            'packages/ui/scripts/prebuild-scan.ts',
        ].includes(file)) {
            mark(flags, 'browser', 'consumers')
        }
        if (isWithin(file, UI_API_GENERATOR_DIRECTORY) || UI_API_GENERATOR_ENTRY_PATTERN.test(file)) {
            mark(flags, 'docs', 'site')
            if (!isTestPath(file)) mark(flags, 'generated')
        }
        if (
            file === 'packages/ui/scripts/api-manifest.test.ts'
            || file === 'packages/ui/scripts/api-page.test.ts'
        ) {
            mark(flags, 'docs', 'site')
        }
        if (BUTTON_COST_PATHS.has(file)) mark(flags, 'cost')
        return
    }

    if (isWithin(file, 'packages/ui/perf')) {
        mark(flags, 'tooling')
        if (BUTTON_COST_PATHS.has(file) || isWithin(file, 'packages/ui/perf/fixtures')) mark(flags, 'cost')
        return
    }

    if (UI_BROWSER_CONFIG_PATHS.has(file)) {
        mark(flags, 'tooling', 'browser')
        return
    }

    if (/^packages\/ui\/tsconfig[^/]*\.json$/u.test(file)) {
        mark(flags, 'generated', 'consumers', 'browser', 'cost', 'docs', 'site', 'registry')
        return
    }

    if (file === 'packages/ui/vite.config.ts') {
        mark(flags, 'generated', 'consumers', 'browser', 'cost', 'docs', 'site', 'registry')
        return
    }

    if (isWithin(file, 'packages/ui')) {
        mark(flags, 'tooling')
        return
    }
}

function isButtonCostSource(file) {
    if (!isSourcePath(file) || isTestPath(file)) return false
    return isWithin(file, 'packages/ui/src/components/button') || BUTTON_COST_PATHS.has(file)
}

function classifyCliPath(file, flags) {
    if (file.endsWith('.md') || file.endsWith('.mdx')) {
        mark(flags, 'docs')
        return
    }
    mark(flags, 'cli')
    if (file === 'packages/cli/package.json' || /^packages\/cli\/(?:tsconfig[^/]*|tsup\.config)\.[cm]?[jt]s(?:on)?$/u.test(file)) mark(flags, 'consumers')
    if (isTestPath(file) || isWithin(file, 'packages/cli/scripts')) mark(flags, 'tooling')
    if (CLI_CONSUMER_SCRIPT_PATHS.has(file) || isWithin(file, 'packages/cli/scripts/fixtures/consumers')) mark(flags, 'consumers')
    if (isWithin(file, 'packages/cli/src') && !isTestPath(file)) mark(flags, 'consumers')
    if (GENERATED_OUTPUT_PATHS.has(file) || file === 'packages/cli/scripts/generate-tokens.ts') {
        mark(flags, 'generated', 'consumers')
    }
    if (file === 'packages/cli/src/styles/brutalist.css') mark(flags, 'browser')
}

function classifyRegistryPath(file, flags) {
    if (file.endsWith('.md') || file.endsWith('.mdx')) {
        mark(flags, 'docs')
        return
    }
    mark(flags, 'registry')
    if (isTestPath(file)) {
        mark(flags, 'tooling')
        return
    }
    mark(flags, 'cli', 'consumers', 'generated')
    if (isWithin(file, 'packages/registry/src') || file === 'packages/registry/package.json') mark(flags, 'site')
    if (isWithin(file, 'packages/registry/scripts')) mark(flags, 'tooling')
}

function classifySharedPath(file, flags) {
    if (isWithin(file, 'packages/shared/docs') || file.endsWith('.md') || file.endsWith('.mdx')) {
        mark(flags, 'docs')
        return
    }
    if (isTestPath(file)) {
        mark(flags, 'tooling')
        return
    }

    markSharedClosure(flags)
    if (BUTTON_COST_PATHS.has(file)) mark(flags, 'cost')
}

function classifyScriptPath(file, flags) {
    if (file === 'scripts/docs/site-languages.test.mjs' || file === 'scripts/docs/doc-examples.test.mjs') {
        mark(flags, 'docs', 'site')
        return
    }

    mark(flags, 'tooling')

    if (isDocsApiGeneratorHelperFile(file)) {
        mark(flags, 'docs', 'site', 'generated')
        return
    }

    if (isWithin(file, 'scripts/release')) {
        mark(flags, 'release')
        return
    }

    if (file === 'scripts/docs/lib/doc-examples.mjs' || file === 'scripts/docs/skill-index.ts' || file === 'scripts/docs/lib/skill-paths.mjs') {
        mark(flags, 'docs', 'site')
        return
    }

    if (isWithin(file, 'scripts/docs') || /^scripts\/(?:check-doc|check-i18n)/u.test(file)) {
        mark(flags, 'docs')
        return
    }

    if (isWithin(file, 'scripts/generation')) {
        mark(flags, 'generated')
        if (file.endsWith('/watch-docs-api.mjs') || file.endsWith('/watch-docs-api.test.mjs')) {
            mark(flags, 'docs', 'site')
        }
        if (file.endsWith('/check-staged-snapshot.mjs') || file.endsWith('/check-staged-snapshot.test.mjs')) {
            mark(flags, 'ui', 'cli', 'docs', 'generated')
        }
        return
    }

    if (file === 'scripts/check-contracts-all.mjs') {
        mark(flags, 'ui', 'cli', 'registry', 'generated', 'consumers')
        return
    }

    if (isWithin(file, 'scripts/testing')) {
        mark(flags, 'consumers')
        if (file === 'scripts/testing/consumer-lock.mjs') mark(flags, 'cost')
        return
    }
}

function classifySitePath(file, flags) {
    mark(flags, 'docs', 'site')

    const isApiData = isWithin(file, SITE_API_DATA_DIR)
    if (
        isApiData
        || isWithin(file, 'apps/docs/.vitepress/api-content')
        || SITE_COMPONENT_SECTION_PATTERN.test(file)
        || [SITE_API_TYPES_PATH, SITE_PACKAGE_PATH, 'apps/docs/.vitepress/config.ts', 'apps/docs/tsconfig.json'].includes(file)
    ) mark(flags, 'generated')

    if (isApiData || SITE_BROWSER_PATHS.has(file) || SITE_BROWSER_COMPONENT_PATTERN.test(file)) mark(flags, 'browser')

    const isRegistryPage = SITE_REGISTRY_PAGE_PATTERN.test(file) && !file.endsWith('/index.md')
    if (isRegistryPage || SITE_REGISTRY_DEMO_PATTERN.test(file)) mark(flags, 'registry')
}

function classifyPath(file, flags) {
    if (ROOT_FULL_PATHS.has(file)) {
        markFull(flags)
        return true
    }

    if (isWithin(file, '.github/workflows')) {
        if (GITHUB_WORKFLOW_SCOPES.has(file)) {
            mark(flags, ...GITHUB_WORKFLOW_SCOPES.get(file))
            return true
        }
        markFull(flags)
        return true
    }

    if (isWithin(file, 'scripts/ci')) {
        mark(flags, 'tooling')
        markFull(flags)
        return true
    }

    if (file === '.github/dependabot.yml' || isWithin(file, '.husky') || file === 'commitlint.config.mjs') {
        mark(flags, 'tooling')
        return true
    }

    if (file === '.github/PULL_REQUEST_TEMPLATE.md' || file === '.github/copilot-instructions.md') {
        mark(flags, 'docs')
        return true
    }

    if (isWithin(file, '.github')) {
        markFull(flags)
        return true
    }

    if (isWithin(file, '.changeset')) {
        mark(flags, 'release')
        return true
    }

    if (file === 'CHANGELOG.md') {
        mark(flags, 'docs', 'release')
        return true
    }

    if (ROOT_DOCUMENT_PATHS.has(file)) {
        mark(flags, 'docs')
        return true
    }

    if (file === 'vercel.json') {
        mark(flags, 'docs', 'site', 'tooling')
        return true
    }

    if ((isWithin(file, SKILL_ROOT) && file.endsWith('.md')) || file === 'docs/guides/API_MIGRATION.md') {
        mark(flags, 'docs', 'site')
        return true
    }

    if (isWithin(file, 'docs') || isWithin(file, 'skills')) {
        mark(flags, 'docs')
        return true
    }

    if (isWithin(file, 'apps/docs')) {
        classifySitePath(file, flags)
        return true
    }

    if (isWithin(file, 'packages/shared')) {
        classifySharedPath(file, flags)
        return true
    }

    if (isWithin(file, 'packages/ui')) {
        classifyUiPath(file, flags)
        return true
    }

    if (isWithin(file, 'packages/cli')) {
        classifyCliPath(file, flags)
        return true
    }

    if (isWithin(file, 'packages/registry')) {
        classifyRegistryPath(file, flags)
        return true
    }

    if (isWithin(file, 'packages')) {
        markFull(flags)
        return true
    }

    if (isWithin(file, 'apps')) {
        markFull(flags)
        return true
    }

    if (isWithin(file, 'scripts')) {
        classifyScriptPath(file, flags)
        return true
    }

    markFull(flags)
    return true
}

export function classifyGitChangePaths(paths) {
    const normalizedPaths = normalizeGitChangePaths(paths)
    const flags = emptyFlags()

    if (normalizedPaths.length === 0) markFull(flags)
    for (const file of normalizedPaths) {
        classifyPath(file, flags)
        if (RELEASE_VERIFICATION_PATHS.has(file)) mark(flags, 'release')
    }
    if (flags.full) markFull(flags)

    return flags
}

export function classifyCiChangeScope({ eventName, base = '', head, cwd = process.cwd() }) {
    if (!['push', 'pull_request', 'workflow_dispatch'].includes(eventName)) {
        throw new Error('--event 只能是 push、pull_request 或 workflow_dispatch')
    }
    if (eventName === 'push' || (eventName === 'workflow_dispatch' && (!base || /^0+$/u.test(base)))) {
        return classifyGitChangePaths([])
    }

    const diffMode = eventName === 'pull_request' ? 'merge-base' : 'direct'
    return classifyGitChangePaths(readGitChangePaths({ base, head, diffMode, cwd }))
}

function runGit(args, cwd) {
    return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}

function resolveCommit(ref, cwd) {
    if (!ref || ref.startsWith('-')) throw new Error('必须为 --base 和 --head 提供有效的 Git 提交或引用')
    return runGit(['rev-parse', '--verify', `${ref}^{commit}`], cwd)
}

export function readGitChangePaths({ base, head, diffMode = 'merge-base', cwd = process.cwd() }) {
    if (!['merge-base', 'direct'].includes(diffMode)) {
        throw new Error('--diff-mode 只能是 merge-base 或 direct')
    }
    const baseCommit = resolveCommit(base, cwd)
    const headCommit = resolveCommit(head, cwd)
    const comparisonBase = diffMode === 'merge-base'
        ? runGit(['merge-base', baseCommit, headCommit], cwd)
        : baseCommit
    const output = execFileSync('git', [
        'diff',
        '--name-only',
        '--no-renames',
        '-z',
        comparisonBase,
        headCommit,
        '--',
    ], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
    return normalizeGitChangePaths(output.split('\0'))
}

function parseArguments(argv) {
    const options = { base: '', head: '', diffMode: 'merge-base', eventName: '' }
    for (let index = 0; index < argv.length; index += 1) {
        const argument = argv[index]
        if (argument === '--base') options.base = argv[++index] ?? ''
        else if (argument === '--head') options.head = argv[++index] ?? ''
        else if (argument === '--diff-mode') options.diffMode = argv[++index] ?? ''
        else if (argument === '--event') options.eventName = argv[++index] ?? ''
        else if (argument === '--help') return { help: true }
        else throw new Error(`未知参数：${argument}`)
    }
    if (options.eventName) {
        if (!['push', 'pull_request', 'workflow_dispatch'].includes(options.eventName)) {
            throw new Error('--event 只能是 push、pull_request 或 workflow_dispatch')
        }
        if (!options.head) throw new Error('使用 --event 时必须明确传入 --head')
    } else if (!options.base || !options.head) {
        throw new Error('必须明确传入 --base 和 --head')
    }
    return options
}

function writeGitHubOutputs(flags) {
    const outputFile = process.env.GITHUB_OUTPUT
    if (!outputFile) return
    const lines = GITHUB_OUTPUT_FLAGS.map(field => `${field}=${String(flags[field])}`)
    lines.push(`selected=${JSON.stringify(selectCiChecks(flags))}`)
    appendFileSync(outputFile, `${lines.join('\n')}\n`)
}

function printUsage() {
    console.log('用法：node scripts/ci/change-scope.mjs --base <ref> --head <ref> [--diff-mode merge-base|direct] | --event push|pull_request|workflow_dispatch --base <ref> --head <ref>')
}

function main(argv) {
    const options = parseArguments(argv)
    if (options.help) {
        printUsage()
        return
    }
    const flags = options.eventName
        ? classifyCiChangeScope(options)
        : classifyGitChangePaths(readGitChangePaths(options))
    writeGitHubOutputs(flags)
    console.log(JSON.stringify(flags, null, 2))
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
    try {
        main(process.argv.slice(2))
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        console.error(message)
        process.exitCode = 1
    }
}
