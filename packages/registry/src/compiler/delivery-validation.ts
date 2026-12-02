import path from 'node:path'
import { COMPONENT_METADATA } from 'brutx-shared-vue'
import { extractClassifiedModuleSpecifiers, isCssStylesheet } from 'brutx-shared-vue/ast'
import { createModuleResolver, getModuleSpecifierPath } from 'brutx-shared-vue/module-resolver'
import { toPosixPath } from 'brutx-shared-vue/path'
import { requiresRuntimeModule } from './ast-rewriter.js'
import { analyzeRegistryDeliveryImports, findUndeliveredRegistryImports, MODULE_SOURCE_PATTERN, type DeliveryItem } from './delivery-imports.js'

const REGISTRY_ITEM_IGNORED_IMPORTS = new Set([
    'lib/utils.ts',
])

const SHARED_DELIVERY_PREFIXES = ['composables/', 'locales/', 'lib/', 'directives/', 'types/']
const ASSET_DELIVERY_PATTERN = /^(?:assets\/|components\/ui\/[^/]+\/).+/u

export function validateRegistryItemDelivery(
    item: DeliveryItem,
    items?: ReadonlyMap<string, DeliveryItem>,
): string[] {
    const { errors, assets } = analyzeRegistryDeliveryImports(item, items)
    const directPrefixes = [`components/ui/${item.name}/`, ...SHARED_DELIVERY_PREFIXES]
    const hasDirectOwnership = (file: string) => directPrefixes.some(prefix => file.startsWith(prefix))
    const targetsByImporter = new Map<string, string[]>()
    for (const { importer, target } of assets) {
        const targets = targetsByImporter.get(importer) ?? []
        targets.push(target)
        targetsByImporter.set(importer, targets)
    }
    const ownedFiles = new Set(item.files.map(file => file.path).filter(hasDirectOwnership))
    for (const importer of ownedFiles) {
        if (!hasDirectOwnership(importer) && !isCssStylesheet(importer)) continue
        for (const target of targetsByImporter.get(importer) ?? []) {
            if (ASSET_DELIVERY_PATTERN.test(target)) ownedFiles.add(target)
        }
    }

    for (const { path: file } of item.files) {
        if (ownedFiles.has(file)) continue
        errors.push(`File path "${file}" must be within ${directPrefixes.map(prefix => `"${prefix}"`).join(', ')} or be a referenced asset under "assets/" or "components/ui/".`)
    }

    return [...errors, ...validateRegistryRuntimeImports(item)]
}

export function validateRegistryItemInternalImports(
    item: DeliveryItem,
    items?: ReadonlyMap<string, DeliveryItem>,
): string[] {
    return [...findUndeliveredRegistryImports(item, items), ...validateRegistryRuntimeImports(item)]
}

function validateRegistryRuntimeImports(item: DeliveryItem): string[] {
    const errors: string[] = []
    const registryDependencies = new Set(item.registryDependencies)
    const rootDir = path.resolve('registry-item')
    const files = new Set(
        [...item.files.map(file => file.path), ...REGISTRY_ITEM_IGNORED_IMPORTS]
            .map(file => toPosixPath(path.resolve(rootDir, file))),
    )
    const moduleResolver = createModuleResolver({
        rootDir,
        aliases: [{ find: '@', replacement: rootDir }],
        fileExists: filename => files.has(filename),
    })

    for (const file of item.files) {
        if (!MODULE_SOURCE_PATTERN.test(file.path)) continue
        const classifiedSpecifiers = extractClassifiedModuleSpecifiers(file.content, file.path)
        const filename = path.resolve(rootDir, file.path)
        for (const classified of classifiedSpecifiers) {
            if (classified.isTypeOnly || classified.isTemplateAsset) continue
            const modulePath = getModuleSpecifierPath(classified.specifier)
            const directComponentAlias = /^@\/components\/([a-zA-Z0-9-]+)(?:\/|$)/.exec(
                modulePath,
            )
            const directComponentName = directComponentAlias?.[1]
            if (directComponentName && COMPONENT_METADATA[directComponentName]) {
                errors.push(
                    `file "${file.path}" imports "${classified.specifier}", but known component aliases must use "@/components/ui/${directComponentName}" in registry items`,
                )
            }

            const expectedPath = /^(?:\.{1,2})(?:\/|$)/u.test(modulePath)
                ? normalizeRegistryImportPath('', toPosixPath(path.relative(rootDir, path.resolve(path.dirname(filename), modulePath))))
                : resolveRegistryAliasImport(item.name, modulePath)

            if (!expectedPath) continue

            if (moduleResolver.resolve(filename, classified.specifier, 'runtime').kind !== 'internal') {
                if (expectedPath.startsWith('locales/') && registryDependencies.has('locale-zh-cn')) {
                    continue
                }

                errors.push(`file "${file.path}" imports "${classified.specifier}", but generated registry item is missing "${expectedPath}"`)
            }
        }

        for (const depName of extractCrossComponentImports(item.name, classifiedSpecifiers)) {
            if (!registryDependencies.has(depName)) {
                errors.push(`file "${file.path}" imports "@/components/ui/${depName}/...", but "${depName}" is not declared in registryDependencies`)
            }
        }
    }

    return errors
}

function extractCrossComponentImports(
    itemName: string,
    specifiers: ReturnType<typeof extractClassifiedModuleSpecifiers>,
): string[] {
    const deps = new Set<string>()

    for (const classified of specifiers) {
        if (!requiresRuntimeModule(classified) || classified.isTemplateAsset) continue

        const cleanSpecifier = classified.specifier.split(/[?#]/)[0]
        const match = /^@\/components\/ui\/([a-zA-Z0-9-]+)(?:\/|$)/.exec(cleanSpecifier)
        if (!match) continue
        const depName = match[1]
        if (depName !== itemName) {
            deps.add(depName)
        }
    }

    return Array.from(deps)
}

function resolveRegistryAliasImport(itemName: string, cleanSpecifier: string): string | null {
    if (cleanSpecifier.startsWith('@/types/')) {
        return normalizeRegistryImportPath('types/', cleanSpecifier.slice('@/types/'.length))
    }

    if (cleanSpecifier.startsWith('@/lib/')) {
        return normalizeRegistryImportPath('lib/', cleanSpecifier.slice('@/lib/'.length))
    }

    if (cleanSpecifier.startsWith('@/composables/')) {
        return normalizeRegistryImportPath('composables/', cleanSpecifier.slice('@/composables/'.length))
    }

    if (cleanSpecifier.startsWith('@/directives/')) {
        return normalizeRegistryImportPath('directives/', cleanSpecifier.slice('@/directives/'.length))
    }

    if (cleanSpecifier.startsWith('@/locales/')) {
        return normalizeRegistryImportPath('locales/', cleanSpecifier.slice('@/locales/'.length))
    }

    const componentPrefix = `@/components/ui/${itemName}/`
    if (cleanSpecifier === componentPrefix.slice(0, -1)) {
        return `components/ui/${itemName}/index.ts`
    }
    if (cleanSpecifier.startsWith(componentPrefix)) {
        return normalizeRegistryImportPath(`components/ui/${itemName}/`, cleanSpecifier.slice(componentPrefix.length))
    }

    return null
}

function normalizeRegistryImportPath(prefix: string, relativePath: string): string {
    return prefix + (hasFileExtension(relativePath) ? relativePath : `${relativePath}.ts`)
}

function hasFileExtension(filePath: string): boolean {
    const fileName = filePath.split('/').pop() ?? ''
    return /\.[a-zA-Z0-9]+$/.test(fileName)
}
