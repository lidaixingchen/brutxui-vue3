import { SHARED_DEPENDENCIES } from 'brutx-shared-vue'
import { compileRegistry } from '../../../packages/registry/src/runner/build-runner'

export type InstallationDependencies = Record<string, readonly string[]>

async function loadInstallationDependencies(): Promise<InstallationDependencies> {
    const { items } = await compileRegistry({ useLiveManifest: true, forceRebuild: true })
    const closures = new Map<string, readonly string[]>()

    function collectDependencies(name: string): readonly string[] {
        const existing = closures.get(name)
        if (existing) return existing

        const item = items.get(name)
        if (!item) throw new Error(`注册表缺少组件 ${name}`)

        const dependencies = new Set<string>([...SHARED_DEPENDENCIES, ...item.dependencies])
        for (const dependency of item.registryDependencies) {
            for (const packageName of collectDependencies(dependency)) dependencies.add(packageName)
        }
        const result = [...dependencies].sort()
        closures.set(name, result)
        return result
    }

    return Object.fromEntries([...items.keys()].map(name => [name, collectDependencies(name)]))
}

process.stdout.write(JSON.stringify(await loadInstallationDependencies()))
