import type { ComponentMetadataEntry, MergedRegistryEntry, RegistryItem } from 'brutx-shared-vue'
import { projectPublicIndexExports } from '../../shared/src/ast/public-index-projection.js'
import type { RegistryReferenceItem } from '../src/compiler/dependency-graph.js'
import { compareStringArrays } from '../src/emitters/snapshot-contract.js'

export { validateRegistryItemDelivery, validateRegistryItemInternalImports } from '../src/compiler/delivery-validation.js'
export { findRegistryDependencyCycles, type RegistryReferenceItem } from '../src/compiler/dependency-graph.js'

export {
    REGISTRY_MANIFEST_SCHEMA_URL,
    validateRegistryManifestConsistency,
    type RegistryBuildManifestSnapshot,
} from '../src/emitters/snapshot-contract.js'

export interface UnknownRegistryReference {
    component: string
    dependency: string
}

export interface ComponentSourceFileInventory {
    componentFiles: Set<string>
    composables: Set<string>
    directives: Set<string>
}

export interface DocsComponentPageCoverageOptions {
    locale: string
    componentNames: Iterable<string>
    pageSlugs: Set<string>
    aliases?: Record<string, string>
    exemptions?: Set<string>
    checkMissingPages?: boolean
}

export function validateRegistryItemNames(expected: Iterable<string>, actual: Iterable<string>): string[] {
    const expectedNames = new Set(expected)
    const actualNames = new Set(actual)
    const missing = [...expectedNames].filter(name => !actualNames.has(name)).sort()
    const unexpected = [...actualNames].filter(name => !expectedNames.has(name)).sort()
    const errors: string[] = []

    if (missing.length > 0) errors.push(`Missing registry items: ${missing.join(', ')}`)
    if (unexpected.length > 0) errors.push(`Unexpected registry items: ${unexpected.join(', ')}`)

    return errors
}

export function findUnknownRegistryReferences(items: RegistryReferenceItem[]): UnknownRegistryReference[] {
    const knownNames = new Set(items.map(item => item.name))
    const unknown: UnknownRegistryReference[] = []

    for (const item of items) {
        for (const dependency of item.registryDependencies) {
            if (!knownNames.has(dependency)) {
                unknown.push({ component: item.name, dependency })
            }
        }
    }

    return unknown
}

export function formatRegistryDependencyGraph(items: RegistryReferenceItem[]): string[] {
    return [...items]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((item) => {
            const dependencies = [...item.registryDependencies].sort()
            return dependencies.length > 0
                ? `${item.name} -> ${dependencies.join(', ')}`
                : `${item.name} -> (none)`
        })
}

/**
 * Dependency graph node metadata.
 */
export interface DependencyGraphNode {
    name: string
    /** Number of outgoing registry-component edges. */
    outDegree: number
    /** Number of incoming registry-component edges. */
    inDegree: number
}

/**
 * Dependency graph edge.
 */
export interface DependencyGraphEdge {
    from: string
    to: string
}

/**
 * Serializable dependency graph for tools / docs consumption.
 *
 * Nodes are derived from `items` (every item is a node, even if it has no
 * edges). Edges come from `registryDependencies` (registry-component deps).
 * `locale-zh-cn` and similar standalone entries are filtered out — they
 * are not registry components and would clutter the visualization.
 */
export interface DependencyGraph {
    nodes: DependencyGraphNode[]
    edges: DependencyGraphEdge[]
}

const STANDALONE_DEP_NAMES = new Set<string>([
    'locale-zh-cn',
])

export function buildDependencyGraph(items: RegistryReferenceItem[]): DependencyGraph {
    const knownNames = new Set(items.map(item => item.name))
    const edges: DependencyGraphEdge[] = []
    const outDegrees = new Map<string, number>()
    const inDegrees = new Map<string, number>()

    for (const item of items) {
        outDegrees.set(item.name, 0)
        if (!inDegrees.has(item.name)) inDegrees.set(item.name, 0)
    }

    for (const item of items) {
        for (const dep of new Set(item.registryDependencies)) {
            if (STANDALONE_DEP_NAMES.has(dep)) continue
            if (!knownNames.has(dep)) continue
            if (dep === item.name) continue
            edges.push({ from: item.name, to: dep })
            outDegrees.set(item.name, (outDegrees.get(item.name) ?? 0) + 1)
            inDegrees.set(dep, (inDegrees.get(dep) ?? 0) + 1)
        }
    }

    edges.sort((a, b) => {
        if (a.from !== b.from) return a.from.localeCompare(b.from)
        return a.to.localeCompare(b.to)
    })

    const nodes: DependencyGraphNode[] = items
        .map(item => item.name)
        .sort((a, b) => a.localeCompare(b))
        .map(name => ({
            name,
            outDegree: outDegrees.get(name) ?? 0,
            inDegree: inDegrees.get(name) ?? 0,
        }))

    return { nodes, edges }
}

/**
 * Render the dependency graph as a Graphviz DOT document.
 *
 * Output is deterministic — nodes are emitted in alphabetical order, edges
 * are emitted in (from, to) alphabetical order. Cycles are preserved (DOT
 * renders them as loops in the visualization).
 */
export function formatDependencyGraphDot(items: RegistryReferenceItem[]): string {
    const graph = buildDependencyGraph(items)
    const lines: string[] = []
    lines.push('digraph registry {')
    lines.push('  rankdir=LR;')
    lines.push('  node [shape=box, fontname="Helvetica"];')
    for (const node of graph.nodes) {
        lines.push(`  "${node.name}";`)
    }
    for (const edge of graph.edges) {
        lines.push(`  "${edge.from}" -> "${edge.to}";`)
    }
    lines.push('}')
    return lines.join('\n')
}

/**
 * Serialize the dependency graph to a JSON-compatible object.
 *
 * The returned object is stable (sorted by node name and edge endpoint),
 * making it suitable for committing to the registry alongside the manifest.
 */
export function formatDependencyGraphJson(items: RegistryReferenceItem[]): DependencyGraph {
    return buildDependencyGraph(items)
}

export function validateComponentSourceFiles(
    name: string,
    entry: MergedRegistryEntry,
    inventory: ComponentSourceFileInventory
): string[] {
    const errors: string[] = []

    if (entry.name !== name) {
        errors.push(`[${name}] registry metadata entry name "${entry.name}" does not match its key`)
    }

    if (entry.files.length === 0) {
        errors.push(`[${name}] registry metadata entry must list at least one component file`)
    }

    validateDeclaredFiles(errors, name, 'component file', entry.files, inventory.componentFiles)
    validateDeclaredFiles(errors, name, 'composable', entry.composables ?? [], inventory.composables)
    validateDeclaredFiles(errors, name, 'directive', entry.directives ?? [], inventory.directives)

    return errors
}

export function validateDocsComponentPageCoverage(options: DocsComponentPageCoverageOptions): string[] {
    const errors: string[] = []
    const aliases = options.aliases ?? {}
    const exemptions = options.exemptions ?? new Set<string>()
    const expectedSlugs = new Map<string, string>()

    for (const name of options.componentNames) {
        if (exemptions.has(name)) {
            continue
        }
        expectedSlugs.set(aliases[name] ?? name, name)
    }

    for (const [slug, name] of expectedSlugs) {
        if (options.checkMissingPages !== false && !options.pageSlugs.has(slug)) {
            errors.push(`[docs:${options.locale}] Missing docs page for "${name}" at "${slug}.md"`)
        }
    }

    for (const slug of options.pageSlugs) {
        if (!expectedSlugs.has(slug)) {
            errors.push(`[docs:${options.locale}] Docs page "${slug}.md" does not map to registry metadata`)
        }
    }

    return errors
}

export interface DocsDemoCoverageOptions {
    componentNames: string[]
    demoFiles: Set<string>
    aliases?: Record<string, string>
    exemptions?: Set<string>
}

export function toPascalCase(str: string): string {
    return str
        .split('-')
        .map(part => part.charAt(0).toUpperCase() + part.slice(1))
        .join('')
}

export function validateDocsDemoCoverage(options: DocsDemoCoverageOptions): string[] {
    const errors: string[] = []
    const aliases = options.aliases ?? {}
    const exemptions = options.exemptions ?? new Set<string>()

    for (const name of options.componentNames) {
        if (exemptions.has(name)) {
            continue
        }
        const effectiveName = aliases[name] ?? name
        let pascalName = toPascalCase(effectiveName)
        if (pascalName.endsWith('3d')) {
            pascalName = pascalName.slice(0, -2) + '3D'
        }
        const expectedDemoFile = `${pascalName}Demo.vue`

        if (!options.demoFiles.has(expectedDemoFile)) {
            errors.push(`[demo] Missing demo component for "${name}" (expected "${expectedDemoFile}")`)
        }
    }

    return errors
}

export function validateGeneratedItemMatchesMetadata(
    item: Pick<RegistryItem, 'name' | 'title' | 'description' | 'dependencies' | 'category' | 'examples' | 'status' | 'replacement' | 'files'>,
    entry: MergedRegistryEntry
): string[] {
    const errors: string[] = []

    if (item.title !== entry.title) {
        errors.push('title does not match registry metadata')
    }

    if (item.description !== entry.description) {
        errors.push('description does not match registry metadata')
    }

    compareStringArrays(errors, item.name, 'dependencies', item.dependencies, entry.dependencies)
    compareStringArrays(errors, item.name, 'examples', item.examples ?? [], entry.examples ?? [])

    if (item.category !== entry.category) {
        errors.push('category does not match registry metadata')
    }

    if (item.status !== entry.status) {
        errors.push('status does not match registry metadata')
    }

    if (item.replacement !== entry.replacement) {
        errors.push('replacement does not match registry metadata')
    }

    const generatedFiles = new Set(item.files.map(file => file.path))
    const declaredFiles = [
        ...entry.files.map(file => `components/ui/${entry.name}/${file}`),
        ...(entry.composables ?? []).map(file => `composables/${file}`),
        ...(entry.directives ?? []).map(file => `directives/${file}`),
    ]

    for (const file of declaredFiles) {
        if (!generatedFiles.has(file)) {
            errors.push(`declared file "${file}" is missing from generated registry item`)
        }
    }

    return errors
}

export function validateRegistryPublicIndexProjection(
    item: Pick<RegistryItem, 'name' | 'files'>,
    currentIndexSource: string,
): string[] {
    const indexPath = `components/ui/${item.name}/index.ts`
    const indexFile = item.files.find(file => file.path === indexPath)
    if (!indexFile) {
        return [`public index "${indexPath}" is missing from generated registry item`]
    }

    const expected = projectPublicIndexExports(currentIndexSource)
    const actual = projectPublicIndexExports(indexFile.content)
    if (JSON.stringify(actual) === JSON.stringify(expected)) {
        return []
    }

    return [`public index export projection does not match current UI index (expected [${expected.join(', ')}], received [${actual.join(', ')}])`]
}

interface SidebarItemLike {
    text: string
    link?: string
    items?: SidebarItemLike[]
}

export interface SidebarCoverageOptions {
    locale: 'zh' | 'en'
    section: 'components' | 'blocks'
    sidebarItems: SidebarItemLike[]
    entries: ComponentMetadataEntry[]
}

export function validateSidebarCoverage(options: SidebarCoverageOptions): string[] {
    const errors: string[] = []
    const { locale, section, sidebarItems, entries } = options

    const localePrefix = locale === 'en' ? '/en' : ''
    const linkPrefix = `${localePrefix}/${section}/`

    const sidebarSlugs = new Set<string>()
    for (const group of sidebarItems) {
        if (!group.items) continue
        for (const item of group.items) {
            if (!item.link) continue
            const slug = extractSidebarSlug(item.link, linkPrefix)
            if (slug !== null) sidebarSlugs.add(slug)
        }
    }

    const expectedSlugs = new Map<string, string>()
    for (const entry of entries) {
        if (entry.docsHidden === true) continue
        const expectedSection = entry.kind === 'block' ? 'blocks' : 'components'
        if (expectedSection !== section) continue
        const slug = entry.docsSlug ?? entry.name
        expectedSlugs.set(slug, entry.name)
    }

    for (const [slug, name] of expectedSlugs) {
        if (!sidebarSlugs.has(slug)) {
            errors.push(`[sidebar:${locale}:${section}] Entry "${name}" (slug "${slug}") is missing from generated sidebar`)
        }
    }

    for (const slug of sidebarSlugs) {
        if (!expectedSlugs.has(slug)) {
            errors.push(`[sidebar:${locale}:${section}] Sidebar entry "${slug}" does not map to any registry metadata entry`)
        }
    }

    return errors
}

function extractSidebarSlug(link: string, linkPrefix: string): string | null {
    if (!link.startsWith(linkPrefix)) return null
    return link.slice(linkPrefix.length).replace(/\.html$/, '')
}

/**
 * Classify a module specifier into one of four registry-relevant categories.
 *
 * - `registry-component`: cross-component import (`@/components/ui/{other}/...`)
 * - `registry-shared`: composables / lib / directives / locales / internal files
 * - `npm`: bare specifier (`vue`, `reka-ui`, `@vueuse/core`, ...)
 * - `style-asset`: CSS / SCSS / Less imports
 * - `other`: anything that doesn't match the patterns above (rare)
 */
export type RegistryImportKind = 'registry-component' | 'registry-shared' | 'npm' | 'style-asset' | 'other'

export interface ClassifiedRegistryImport {
    specifier: string
    kind: RegistryImportKind
    /** Component name when kind === 'registry-component'; undefined otherwise. */
    componentName?: string
    isTypeOnly: boolean
    isDynamic: boolean
}

export function classifyRegistryImport(
    specifier: string,
    ownerComponentName: string,
    isTypeOnly: boolean,
    isDynamic: boolean,
): ClassifiedRegistryImport {
    if (isStyleAssetSpecifier(specifier)) {
        return { specifier, kind: 'style-asset', isTypeOnly, isDynamic }
    }

    const aliasComponentPrefix = '@/components/ui/'
    if (specifier.startsWith(aliasComponentPrefix)) {
        const rest = specifier.slice(aliasComponentPrefix.length)
        const depName = rest.split('/')[0]
        if (depName === ownerComponentName) {
            // Internal file of the owner component — shared asset, not a dep.
            return { specifier, kind: 'registry-shared', isTypeOnly, isDynamic }
        }
        return { specifier, kind: 'registry-component', componentName: depName, isTypeOnly, isDynamic }
    }

    if (
        specifier.startsWith('@/composables/') ||
        specifier.startsWith('@/lib/') ||
        specifier.startsWith('@/directives/') ||
        specifier.startsWith('@/types/') ||
        specifier.startsWith('@/locales/')
    ) {
        return { specifier, kind: 'registry-shared', isTypeOnly, isDynamic }
    }

    // Relative specifiers in source (before rewrite). These only appear in
    // source-tree scans, not in generated registry JSON, but we handle them
    // for completeness so the classifier is reusable.
    if (specifier.startsWith('./')) {
        return { specifier, kind: 'registry-shared', isTypeOnly, isDynamic }
    }
    if (
        specifier.startsWith('../composables/') ||
        specifier.startsWith('../lib/') ||
        specifier.startsWith('../directives/') ||
        specifier.startsWith('../types/') ||
        specifier.startsWith('../locales/')
    ) {
        return { specifier, kind: 'registry-shared', isTypeOnly, isDynamic }
    }
    const crossCompRelative = specifier.match(/^\.\.\/([a-zA-Z0-9-]+)\//)
    if (crossCompRelative && crossCompRelative[1] !== ownerComponentName) {
        return {
            specifier,
            kind: 'registry-component',
            componentName: crossCompRelative[1],
            isTypeOnly,
            isDynamic,
        }
    }

    if (specifier.startsWith('@/') || specifier.startsWith('~/')) {
        // Unrecognized alias — treat as shared to surface in audits.
        return { specifier, kind: 'registry-shared', isTypeOnly, isDynamic }
    }

    if (specifier.startsWith('.') || specifier.startsWith('/')) {
        return { specifier, kind: 'registry-shared', isTypeOnly, isDynamic }
    }

    return { specifier, kind: 'npm', isTypeOnly, isDynamic }
}

function isStyleAssetSpecifier(specifier: string): boolean {
    return /\.(?:css|scss|sass|less|styl|pcss|postcss)$/.test(specifier)
}

function validateDeclaredFiles(
    errors: string[],
    componentName: string,
    label: string,
    files: string[],
    sourceFiles: Set<string>
): void {
    const seen = new Set<string>()

    for (const file of files) {
        if (!isSafeRelativeFile(file)) {
            errors.push(`[${componentName}] ${label} "${file}" must be a portable relative file path`)
            continue
        }

        if (seen.has(file)) {
            errors.push(`[${componentName}] duplicate ${label} "${file}"`)
        }
        seen.add(file)

        if (!sourceFiles.has(file)) {
            errors.push(`[${componentName}] declared ${label} "${file}" does not exist in source`)
        }
    }
}

function isSafeRelativeFile(file: string): boolean {
    if (file.length === 0 || file.startsWith('/') || file.startsWith('\\') || file.includes('\\')) {
        return false
    }

    return file.split('/').every(segment => segment.length > 0 && segment !== '.' && segment !== '..')
}
