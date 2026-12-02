import { isCssStylesheet } from 'brutx-shared-vue/ast'
import { analyzeRegistryDeliveryImports, findUndeliveredRegistryImports, type DeliveryItem } from './delivery-imports.js'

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

    return errors
}

export function validateRegistryItemInternalImports(
    item: DeliveryItem,
    items?: ReadonlyMap<string, DeliveryItem>,
): string[] {
    return findUndeliveredRegistryImports(item, items)
}
