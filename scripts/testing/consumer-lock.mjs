import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

const ARTIFACT_PLACEHOLDERS = {
    integrity: '__BRUTX_ARTIFACT_INTEGRITY__',
    version: '__BRUTX_ARTIFACT_VERSION__',
}
// pnpm 的包快照保存解析结果，候选包依赖声明保留原始范围。
const DECLARATIONS_PREFIX = '# 候选包依赖声明 '
const ARTIFACT_DIRECTORY = 'artifacts'
const DEPENDENCY_FIELDS = ['dependencies', 'optionalDependencies', 'peerDependencies']
const REFRESH_HINT = '使用 BRUTX_UPDATE_CONSUMER_LOCKS=1 刷新对应场景并审查锁文件'
const CONSUMER_LOCK_SETTING_ENV = /^(?:pnpm|npm)_config_(?:auto[-_]install[-_]peers|exclude[-_]links[-_]from[-_]lockfile|strict[-_]store[-_]pkg[-_]content[-_]check)$/i
export const FROZEN_CONSUMER_INSTALL_ARGS = Object.freeze(['install', '--frozen-lockfile', '--ignore-scripts'])

export function consumerLockEnv(env) {
    return {
        ...Object.fromEntries(Object.entries(env).filter(([key]) => !CONSUMER_LOCK_SETTING_ENV.test(key))),
        pnpm_config_auto_install_peers: 'true',
        pnpm_config_exclude_links_from_lockfile: 'false',
        pnpm_config_strict_store_pkg_content_check: 'true',
    }
}

function sortedEntries(entries) {
    return Object.fromEntries(Object.keys(entries).sort().map(name => [name, entries[name]]))
}

function readCandidateManifest(tarballPath, env) {
    const manifest = JSON.parse(execFileSync('tar', ['-xOf', tarballPath, 'package/package.json'], {
        env,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
    }))
    const declarations = Object.fromEntries(
        DEPENDENCY_FIELDS.map(field => [field, sortedEntries(manifest[field] ?? {})])
    )
    declarations.peerDependenciesMeta = sortedEntries(
        Object.fromEntries(Object.entries(manifest.peerDependenciesMeta ?? {})
            .filter(([name, meta]) => Object.hasOwn(declarations.peerDependencies, name) && meta.optional === true)
            .map(([name]) => [name, { optional: true }]))
    )
    const bundled = manifest.bundleDependencies ?? manifest.bundledDependencies ?? []
    declarations.bundleDependencies = Array.isArray(bundled) ? [...new Set(bundled)].sort() : bundled
    return { name: manifest.name, version: manifest.version, declarations }
}

function assertCandidateDeclarations(template, { name, declarations }, id, expectedName) {
    if (name !== expectedName) throw new Error(`${id} 期望候选包 ${expectedName}，实际为 ${name}`)
    if (template === undefined) throw new Error(`${id} 缺少消费者锁文件；${REFRESH_HINT}`)
    const header = template.split('\n', 1)[0]
    if (!header.startsWith(DECLARATIONS_PREFIX)) {
        throw new Error(`${id} 锁文件缺少 ${name} 的候选包依赖声明；${REFRESH_HINT}`)
    }
    const locked = JSON.parse(header.slice(DECLARATIONS_PREFIX.length))
    const changes = Object.entries(declarations).flatMap(([field, value]) => {
        if (JSON.stringify(value) === JSON.stringify(locked[field])) return []
        if (field === 'bundleDependencies') return [field]
        const previous = locked[field] ?? {}
        const names = new Set([...Object.keys(previous), ...Object.keys(value)])
        return [...names].filter(key => JSON.stringify(previous[key]) !== JSON.stringify(value[key]))
            .map(key => `${field}.${key}（${JSON.stringify(previous[key]) ?? '未声明'} → ${JSON.stringify(value[key]) ?? '未声明'}）`)
    })
    if (changes.length > 0) {
        throw new Error(`${id} 锁文件中的 ${name} 依赖声明已过期：${changes.join('、')}；${REFRESH_HINT}`)
    }
}

function consumerTemplatePath(lockDirectory, id) {
    return path.join(lockDirectory, `${id.toLowerCase()}-lock.yaml`)
}

function readTemplate(templatePath) {
    return fs.existsSync(templatePath) ? fs.readFileSync(templatePath, 'utf8') : undefined
}

export function assertConsumerLocks(scenarios, lockDirectory, env = process.env) {
    if (env.BRUTX_UPDATE_CONSUMER_LOCKS === '1') return

    const candidates = new Map()
    const errors = []
    for (const { id, artifact } of scenarios) {
        try {
            if (!candidates.has(artifact.tarballPath)) {
                candidates.set(artifact.tarballPath, readCandidateManifest(artifact.tarballPath, env))
            }
            assertCandidateDeclarations(
                readTemplate(consumerTemplatePath(lockDirectory, id)),
                candidates.get(artifact.tarballPath),
                id,
                artifact.name,
            )
        } catch (error) {
            errors.push(error.message)
        }
    }
    if (errors.length > 0) throw new Error(errors.join('\n'))
}

function replaceArtifactMetadata(lock, artifactRelativePath, from, to, id) {
    const metadata = ({ integrity, version }) =>
        `\n    resolution: {integrity: ${integrity}, tarball: file:${artifactRelativePath}}\n    version: ${version}\n`
    const sections = lock.split(metadata(from))
    if (sections.length !== 2) throw new Error(`${id} 锁文件必须包含唯一的候选产物摘要及版本`)
    return sections.join(metadata(to))
}

function refreshTemplate({ template, lockPath, artifactTarget, artifactRelativePath, setArtifactSpecifier, run, metadata, declarations, id }) {
    const header = `${DECLARATIONS_PREFIX}${JSON.stringify(declarations)}\n`
    const declarationsChanged = template !== undefined && !template.startsWith(header)
    const refreshPath = declarationsChanged ? artifactRelativePath.replace(/\.tgz$/, '.refresh.tgz') : artifactRelativePath
    const refreshTarget = path.join(path.dirname(artifactTarget), path.basename(refreshPath))
    if (template !== undefined) {
        fs.writeFileSync(lockPath, replaceArtifactMetadata(template, artifactRelativePath, ARTIFACT_PLACEHOLDERS, metadata, id))
    }
    // 依赖声明变化时使用新的文件引用，原锁继续提供其他依赖的解析结果。
    if (declarationsChanged) fs.copyFileSync(artifactTarget, refreshTarget)
    try {
        setArtifactSpecifier(refreshPath)
        run(['install', '--lockfile-only', '--no-frozen-lockfile', '--ignore-scripts'])
        const resolvedLock = fs.readFileSync(lockPath, 'utf8')
        const templateLock = replaceArtifactMetadata(resolvedLock, refreshPath, metadata, ARTIFACT_PLACEHOLDERS, id)
        return header + templateLock.replaceAll(refreshPath, artifactRelativePath)
    } finally {
        if (declarationsChanged) {
            fs.unlinkSync(refreshTarget)
            setArtifactSpecifier(artifactRelativePath)
        }
    }
}

export function installLockedConsumer({
    directory,
    id,
    artifact,
    lockDirectory,
    templatePath = consumerTemplatePath(lockDirectory, id),
    evidenceDirectory,
    env = process.env,
    run = args => execFileSync('pnpm', args, {
        cwd: directory, env: consumerLockEnv(env), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
    }),
}) {
    const update = env.BRUTX_UPDATE_CONSUMER_LOCKS === '1'
    let template = readTemplate(templatePath)

    const artifactName = `${artifact.name.replace(/^@/, '').replace('/', '-')}.tgz`
    const artifactRelativePath = `${ARTIFACT_DIRECTORY}/${artifactName}`
    const artifactTarget = path.join(directory, artifactRelativePath)
    fs.mkdirSync(path.dirname(artifactTarget), { recursive: true })
    fs.copyFileSync(artifact.tarballPath, artifactTarget)

    const candidate = readCandidateManifest(artifactTarget, env)
    const { name, version, declarations } = candidate
    if (!update) assertCandidateDeclarations(template, candidate, id, artifact.name)
    else if (name !== artifact.name) throw new Error(`${id} 期望候选包 ${artifact.name}，实际为 ${name}`)

    const packagePath = path.join(directory, 'package.json')
    const packageJson = JSON.parse(fs.readFileSync(packagePath, 'utf8'))
    const setArtifactSpecifier = (relativePath) => {
        packageJson.dependencies ??= {}
        packageJson.dependencies[name] = `file:${relativePath}`
        fs.writeFileSync(packagePath, `${JSON.stringify(packageJson, null, 2)}\n`)
    }
    const integrity = `sha512-${createHash('sha512').update(fs.readFileSync(artifactTarget)).digest('base64')}`
    const metadata = { integrity, version }
    const lockPath = path.join(directory, 'pnpm-lock.yaml')
    if (update) {
        template = refreshTemplate({
            template, lockPath, artifactTarget, artifactRelativePath, setArtifactSpecifier, run, metadata, declarations, id,
        })
    } else {
        setArtifactSpecifier(artifactRelativePath)
    }

    fs.writeFileSync(lockPath, replaceArtifactMetadata(template, artifactRelativePath, ARTIFACT_PLACEHOLDERS, metadata, id))
    const installOutput = run(FROZEN_CONSUMER_INSTALL_ARGS)
    if (update) {
        fs.mkdirSync(path.dirname(templatePath), { recursive: true })
        fs.writeFileSync(templatePath, template)
    }
    if (evidenceDirectory !== undefined) {
        const evidence = path.join(evidenceDirectory, id)
        fs.mkdirSync(evidence, { recursive: true })
        fs.copyFileSync(lockPath, path.join(evidence, 'pnpm-lock.yaml'))
        fs.copyFileSync(packagePath, path.join(evidence, 'package.json'))
        fs.writeFileSync(path.join(evidence, 'install.log'), installOutput)
    }
    return lockPath
}
