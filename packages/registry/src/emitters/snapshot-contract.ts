import {
    DEPENDENCY_GRAPH_JSON_FILENAME,
    INDEX_FILENAME,
    MANIFEST_FILENAME,
    SBOM_FILENAME,
    isRegistryItemFile,
    type RegistryIndex,
    type RegistryIndexItem,
    type RegistryItem,
} from 'brutx-shared-vue'
import type { RegistryBuildManifest } from '../compiler/types.js'
import { isRegistryBuildTimestamp } from './build-timestamp.js'
import type { FileEntry } from '../fs/file-system-adapter.js'

export const REGISTRY_MANIFEST_SCHEMA_URL = 'https://lidaixingchen.github.io/brutxui-vue3/registry-manifest.schema.json'

export const REGISTRY_INDEX_SCHEMA_URL = 'https://ui.shadcn.com/schema/registry.json'

export {
    INDEX_FILENAME,
    MANIFEST_FILENAME,
    SBOM_FILENAME,
    DEPENDENCY_GRAPH_JSON_FILENAME,
    DEPENDENCY_GRAPH_DOT_FILENAME,
} from 'brutx-shared-vue'
export { isRegistryItemFile }

const REGISTRY_METADATA_FILES = [INDEX_FILENAME, MANIFEST_FILENAME, SBOM_FILENAME, DEPENDENCY_GRAPH_JSON_FILENAME]

export function isRegistryItemEntry(entry: FileEntry, itemFiles: Iterable<string>): boolean {
    if (!isRegistryItemFile(entry.name) || !(entry.isFile() || entry.isSymbolicLink())) return false
    // 只识别产物名称的书写变体，实际路径能否共存由候选目录的文件系统判定。
    const foldedName = entry.name.toLowerCase()
    return ![...REGISTRY_METADATA_FILES, ...itemFiles].some(name => name !== entry.name && name.toLowerCase() === foldedName)
}

export type RegistryBuildManifestSnapshot = Omit<RegistryBuildManifest, 'integrity'>

export function projectRegistryIndexItem(item: RegistryItem): RegistryIndexItem {
    return {
        name: item.name,
        type: item.type,
        title: item.title,
        description: item.description,
        category: item.category,
        examples: item.examples,
        status: item.status,
        replacement: item.replacement,
        dependencies: item.dependencies,
        registryDependencies: item.registryDependencies,
        files: item.files.map(({ path, type }) => ({ path, type })),
        tailwind: item.tailwind,
        cssVars: item.cssVars,
        integrity: item.integrity,
    }
}

export function validateRegistryManifestConsistency(
    manifest: RegistryBuildManifestSnapshot,
    index: Pick<RegistryIndex, 'name' | 'schemaVersion' | 'registryVersion' | 'items'>
): string[] {
    const errors: string[] = []
    const indexItems = index.items
    const indexByName = new Map(indexItems.map(item => [item.name, item]))
    const manifestItemNames = Object.keys(manifest.items)
    const manifestNames = new Set(manifestItemNames)

    if (manifest.$schema !== REGISTRY_MANIFEST_SCHEMA_URL) {
        errors.push(`$schema "${manifest.$schema}" does not match expected "${REGISTRY_MANIFEST_SCHEMA_URL}"`)
    }

    if (manifest.name !== index.name) {
        errors.push(`name "${manifest.name}" does not match index name "${index.name}"`)
    }

    if (manifest.schemaVersion !== index.schemaVersion) {
        errors.push(`schemaVersion ${manifest.schemaVersion} does not match index schemaVersion ${index.schemaVersion}`)
    }

    if (manifest.registryVersion !== index.registryVersion) {
        errors.push(`registryVersion "${manifest.registryVersion}" does not match index registryVersion "${index.registryVersion}"`)
    }

    if (manifest.itemCount !== indexItems.length) {
        errors.push(`itemCount ${manifest.itemCount} does not match index item count ${indexItems.length}`)
    }

    if (manifest.buildTimestamp !== null && !isRegistryBuildTimestamp(manifest.buildTimestamp)) {
        errors.push(`buildTimestamp "${manifest.buildTimestamp}" is not a valid date-time`)
    }

    if (manifest.gitCommit !== null && manifest.gitCommit.length === 0) {
        errors.push('gitCommit must be null or a non-empty string')
    }

    if (manifestItemNames.join('\0') !== [...manifestItemNames].sort((a, b) => a.localeCompare(b)).join('\0')) {
        errors.push('manifest items must be sorted by name')
    }

    for (const item of indexItems) {
        const manifestItem = manifest.items[item.name]
        if (!manifestItem) {
            errors.push(`missing item "${item.name}"`)
            continue
        }

        if (manifestItem.integrity !== item.integrity) {
            errors.push(`item "${item.name}" integrity mismatch`)
        }

        if (manifestItem.fileCount !== item.files.length) {
            errors.push(`item "${item.name}" fileCount ${manifestItem.fileCount} does not match index file count ${item.files.length}`)
        }

        compareStringArrays(errors, item.name, 'dependencies', manifestItem.dependencies, item.dependencies)
        compareStringArrays(errors, item.name, 'registryDependencies', manifestItem.registryDependencies, item.registryDependencies)
        compareStringArrays(errors, item.name, 'examples', manifestItem.examples ?? [], item.examples ?? [])

        if (manifestItem.category !== item.category) {
            errors.push(`item "${item.name}" category mismatch`)
        }

        if (manifestItem.status !== item.status) {
            errors.push(`item "${item.name}" status mismatch`)
        }

        if (manifestItem.replacement !== item.replacement) {
            errors.push(`item "${item.name}" replacement mismatch`)
        }
    }

    for (const name of manifestNames) {
        if (!indexByName.has(name)) {
            errors.push(`extra item "${name}"`)
        }
    }

    return errors
}

export function compareStringArrays(
    errors: string[],
    itemName: string,
    fieldName: 'dependencies' | 'registryDependencies' | 'examples',
    manifestValues: readonly string[],
    indexValues: readonly string[]
): void {
    const sortedManifestValues = [...manifestValues].sort()
    const sortedIndexValues = [...indexValues].sort()

    if (sortedManifestValues.length !== sortedIndexValues.length) {
        errors.push(`item "${itemName}" ${fieldName} mismatch`)
        return
    }

    for (let index = 0; index < sortedIndexValues.length; index++) {
        if (sortedManifestValues[index] !== sortedIndexValues[index]) {
            errors.push(`item "${itemName}" ${fieldName} mismatch`)
            return
        }
    }
}
