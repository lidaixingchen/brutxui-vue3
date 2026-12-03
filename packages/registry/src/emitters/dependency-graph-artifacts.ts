import path from 'node:path'
import type { RegistryReferenceItem } from '../compiler/dependency-graph.js'
import type { FileSystemAdapter } from '../fs/file-system-adapter.js'
import { DEPENDENCY_GRAPH_DOT_FILENAME, DEPENDENCY_GRAPH_JSON_FILENAME } from './snapshot-contract.js'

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

export const DEPENDENCY_GRAPH_FILES = [DEPENDENCY_GRAPH_DOT_FILENAME, DEPENDENCY_GRAPH_JSON_FILENAME] as const

export function isDependencyGraphArtifact(name: string): name is (typeof DEPENDENCY_GRAPH_FILES)[number] {
    return DEPENDENCY_GRAPH_FILES.some(filename => filename === name)
}

export async function writeDependencyGraphArtifact(
    fs: FileSystemAdapter,
    directory: string,
    name: (typeof DEPENDENCY_GRAPH_FILES)[number],
    items: RegistryReferenceItem[],
): Promise<void> {
    const graph = name === DEPENDENCY_GRAPH_DOT_FILENAME
        ? formatDependencyGraphDot(items)
        : JSON.stringify(formatDependencyGraphJson(items), null, 2)
    await fs.writeFile(path.join(directory, name), graph + '\n', 'utf-8')
}
