import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { getRepoRoot, toPosixPath } from './path.mjs'

/**
 * 使用 pnpm 的项目清单发现工作区子包，并读取完整包配置。
 * @param {string} [root]
 * @returns {Array<{ name: string, dir: string, relDir: string, packageJsonPath: string, manifest: Record<string, any> }>}
 */
export function discoverWorkspacePackages(root = getRepoRoot()) {
  if (!fs.existsSync(path.join(root, 'pnpm-workspace.yaml'))) return []

  const workspaceRoot = fs.realpathSync(root)
  const projects = JSON.parse(execSync('pnpm list --recursive --depth -1 --json', {
    cwd: workspaceRoot,
    encoding: 'utf-8',
  }))

  const packages = []
  for (const { path: dir } of projects) {
    const relDir = toPosixPath(path.relative(workspaceRoot, dir))
    if (!relDir) continue

    const packageJsonPath = path.join(dir, 'package.json')
    const manifest = JSON.parse(fs.readFileSync(packageJsonPath, 'utf-8'))
    packages.push({ name: manifest.name, dir, relDir, packageJsonPath, manifest })
  }
  return packages
}
