import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { validateRegistryIndex, validateRegistryItem, type RegistryItem } from 'brutx-shared-vue';
import { assertRegistryDependencyGraph } from '../compiler/dependency-graph.js';
import { validateRegistryItemDelivery } from '../compiler/delivery-validation.js';
import type { RegistryBuildManifest, RegistrySbom } from '../compiler/types.js';
import type { FileSystemAdapter } from '../fs/file-system-adapter.js';
import { projectSbomComponents, SBOM_FORMAT, SBOM_SPEC_VERSION } from './sbom-generator.js';
import {
    INDEX_FILENAME,
    MANIFEST_FILENAME,
    REGISTRY_INDEX_SCHEMA_URL,
    SBOM_FILENAME,
    isRegistryItemFile,
    projectRegistryIndexItem,
    validateRegistryManifestConsistency,
} from './snapshot-contract.js';

function isReactDependency(dep: string): boolean {
    if (dep === 'react' || dep === 'react-dom' || dep === 'cmdk') return true;
    if (dep.startsWith('react-')) return true;
    if (dep.startsWith('next/')) return true;
    if (dep.includes('@radix-ui')) return true;
    if (dep.includes('lucide-react')) return true;
    if (dep.includes('/react')) return true;
    return false;
}

export async function readRegistrySnapshot(
    fs: FileSystemAdapter,
    directory: string,
    { requireExactFileSet = false } = {},
) {
    async function readJson<T>(name: string): Promise<T> {
        try {
            return await fs.readJson<T>(path.join(directory, name));
        } catch (error) {
            throw new Error(`[${name}] ${error instanceof Error ? error.message : String(error)}`, { cause: error });
        }
    }

    const index = await readJson<unknown>(INDEX_FILENAME);
    validateRegistryIndex(index);
    if (index.$schema !== REGISTRY_INDEX_SCHEMA_URL) {
        throw new Error(`[${INDEX_FILENAME}] Expected $schema "${REGISTRY_INDEX_SCHEMA_URL}".`);
    }
    assertRegistryDependencyGraph(index.items);

    const manifest = await readJson<RegistryBuildManifest>(MANIFEST_FILENAME);
    const manifestErrors = validateRegistryManifestConsistency(manifest, index);
    if (typeof manifest.integrity !== 'string' || !manifest.integrity) {
        manifestErrors.push('integrity is required');
    }
    if (manifest.digest !== undefined && manifest.digest !== manifest.integrity) {
        manifestErrors.push('digest does not match integrity');
    }
    if (manifestErrors.length > 0) {
        throw new Error(manifestErrors.map(error => `[${MANIFEST_FILENAME}] ${error}`).join('\n'));
    }

    const sbom = await readJson<RegistrySbom>(SBOM_FILENAME);
    if (sbom.manifestIntegrity !== manifest.integrity) {
        throw new Error(`[${SBOM_FILENAME}] manifestIntegrity does not match ${MANIFEST_FILENAME}.`);
    }
    if (sbom.bomFormat !== SBOM_FORMAT || sbom.specVersion !== SBOM_SPEC_VERSION
        || sbom.metadata.timestamp !== manifest.buildTimestamp
        || sbom.metadata.component.name !== index.name
        || sbom.metadata.component.version !== index.registryVersion
        || !isDeepStrictEqual(sbom.components, projectSbomComponents(index))) {
        throw new Error(`[${SBOM_FILENAME}] SBOM metadata or components do not match the Registry snapshot.`);
    }

    const items = new Map<string, RegistryItem>();
    for (const entry of index.items) {
        const name = `${entry.name}.json`;
        const item = await readJson<unknown>(name);
        validateRegistryItem(item, { name: entry.name, requireSchema: true });
        const projection = projectRegistryIndexItem(item);
        for (const key of Object.keys(projection) as Array<keyof typeof projection>) {
            if (!isDeepStrictEqual(projection[key], entry[key])) {
                throw new Error(`[${name}] ${key} does not match ${INDEX_FILENAME}.`);
            }
        }
        for (const dependency of item.registryDependencies) {
            if (!Object.hasOwn(manifest.items, dependency)) {
                throw new Error(`[${name}] Unknown registry dependency "${dependency}".`);
            }
        }
        if (item.replacement && !Object.hasOwn(manifest.items, item.replacement)) {
            throw new Error(`[${name}] Unknown replacement "${item.replacement}".`);
        }
        items.set(entry.name, item);
    }
    if (requireExactFileSet) {
        const extraFiles = (await fs.readdir(directory, { withFileTypes: true }))
            .filter(entry => entry.isFile() && isRegistryItemFile(entry.name) && !items.has(path.basename(entry.name, '.json')));
        if (extraFiles.length > 0) {
            throw new Error(`[${INDEX_FILENAME}] Missing entries for ${extraFiles.map(entry => entry.name).join(', ')}.`);
        }
    }

    for (const [name, item] of items) {
        const errors = validateRegistryItemDelivery(item, items);
        const seenDependencies = new Set<string>();
        for (const dependency of item.dependencies) {
            if (seenDependencies.has(dependency)) errors.push(`Duplicate dependency "${dependency}".`);
            seenDependencies.add(dependency);
            if (isReactDependency(dependency)) errors.push(`Found React dependency "${dependency}" — should be Vue equivalent.`);
        }
        if (errors.length > 0) {
            throw new Error(errors.map(error => `[${name}.json] ${error}`).join('\n'));
        }
    }

    return { items };
}
