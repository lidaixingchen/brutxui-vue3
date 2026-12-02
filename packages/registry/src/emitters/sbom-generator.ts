import crypto from 'node:crypto';
import type { RegistryIndex } from 'brutx-shared-vue';
import registryPackage from '../../package.json' with { type: 'json' };
import { getDeclaredPackageName } from '../compiler/delivery-imports.js';
import type { RegistrySbom, SbomComponent, SbomDependency } from '../compiler/types.js';
import { resolveRegistryBuildTimestamp } from './build-timestamp.js';

export const SBOM_SCHEMA_URL = 'http://cyclonedx.org/schema/bom-1.5.schema.json';
export const SBOM_SPEC_VERSION = '1.5';
export const SBOM_FORMAT = 'CycloneDX';
export const SBOM_MANIFEST_INTEGRITY_PROPERTY = 'brutx:registry:manifestIntegrity';
export const SBOM_CONTENT_INTEGRITY_PROPERTY = 'brutx:registry:sbomIntegrity';
const NPM_SPECIFIER_PROPERTY = 'brutx:registry:npmSpecifier';
const SBOM_VERSION = 1;
const SHA256_PREFIX = 'sha256-';

// RFC 4122 的 URL 命名空间与 UUIDv5 版本、变体位。
const UUID_URL_NAMESPACE = Buffer.from('6ba7b8119dad11d180b400c04fd430c8', 'hex');
const UUID_VERSION_BYTE = 6;
const UUID_VARIANT_BYTE = 8;
const UUID_V5_BITS = 0x50;
const UUID_RFC_4122_VARIANT_BITS = 0x80;
const UUID_VERSION_MASK = 0x0f;
const UUID_VARIANT_MASK = 0x3f;

export interface SbomGeneratorOptions {
    timestamp?: string | null;
}

type SbomCore = Pick<RegistrySbom, 'bomFormat' | 'specVersion' | 'components' | 'dependencies'> & {
    metadata: Omit<RegistrySbom['metadata'], 'timestamp'>;
};

export function computeSbomIntegrity(sbom: SbomCore): string {
    const { bomFormat, specVersion, components, dependencies, metadata } = sbom;
    const canonical = JSON.stringify({
        bomFormat,
        specVersion,
        components,
        dependencies,
        metadata: { component: metadata.component, tools: metadata.tools },
    }, (_key, value: unknown) =>
        typeof value === 'object' && value !== null && !Array.isArray(value)
            ? Object.fromEntries(Object.keys(value).sort().map(key => [key, (value as Record<string, unknown>)[key]]))
            : value);
    return SHA256_PREFIX + crypto.createHash('sha256').update(canonical).digest('hex');
}

function computeManifestBoundSerialNumber(manifestIntegrity: string, sbomIntegrity: string): string {
    const uuidName = `${SBOM_SCHEMA_URL}#${manifestIntegrity}:${sbomIntegrity}`;
    const bytes = crypto.createHash('sha1').update(UUID_URL_NAMESPACE).update(uuidName).digest();
    bytes[UUID_VERSION_BYTE] = (bytes[UUID_VERSION_BYTE] & UUID_VERSION_MASK) | UUID_V5_BITS;
    bytes[UUID_VARIANT_BYTE] = (bytes[UUID_VARIANT_BYTE] & UUID_VARIANT_MASK) | UUID_RFC_4122_VARIANT_BITS;
    const hex = bytes.toString('hex');
    return `urn:uuid:${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

/** 由清单摘要和 SBOM 内容摘要派生序列号。 */
export function computeSbomSerialNumber(sbom: SbomCore & Pick<RegistrySbom, 'properties'>): string {
    const binding = sbom.properties.find(property => property.name === SBOM_MANIFEST_INTEGRITY_PROPERTY);
    if (!binding) throw new Error(`Missing SBOM property "${SBOM_MANIFEST_INTEGRITY_PROPERTY}".`);
    return computeManifestBoundSerialNumber(binding.value, computeSbomIntegrity(sbom));
}

function projectSbom(index: RegistryIndex, rootRef: string): Pick<RegistrySbom, 'components' | 'dependencies'> {
    const components: SbomComponent[] = [];
    const itemNames = new Set(index.items.map(item => item.name));
    if (itemNames.size !== index.items.length) throw new Error('SBOM requires unique Registry item names.');

    const dependencies: SbomDependency[] = [{ ref: rootRef, dependsOn: [...itemNames].sort().map(itemRef) }];
    const npmDeps = new Set<string>();

    for (const item of index.items) {
        const ref = itemRef(item.name);
        const refs = new Set<string>();
        for (const specifier of item.dependencies) {
            npmDeps.add(specifier);
            refs.add(`npm:${specifier}`);
        }
        for (const name of item.registryDependencies) {
            if (!itemNames.has(name)) throw new Error(`SBOM item "${item.name}" references unknown Registry dependency "${name}".`);
            refs.add(itemRef(name));
        }

        components.push({
            'bom-ref': ref,
            type: 'application',
            name: item.name,
            version: index.registryVersion,
            description: item.description,
            hashes: [{ alg: 'SHA-256', content: item.integrity.slice(SHA256_PREFIX.length) }],
        });
        dependencies.push({ ref, dependsOn: [...refs].sort() });
    }

    // npm 包的依赖由安装项目解析，图中只记录 Registry 已声明的边。
    for (const specifier of npmDeps) {
        const name = getDeclaredPackageName(specifier);
        components.push({
            'bom-ref': `npm:${specifier}`,
            type: 'library',
            name,
            ...(name === specifier ? {} : { properties: [{ name: NPM_SPECIFIER_PROPERTY, value: specifier }] }),
        });
    }

    return {
        components: components.sort((a, b) => a['bom-ref'].localeCompare(b['bom-ref'], 'en')),
        dependencies: dependencies.sort((a, b) => a.ref.localeCompare(b.ref, 'en')),
    };
}

function itemRef(name: string): string {
    return `brutx:item:${name}`;
}

export function buildRegistrySbom(
    index: RegistryIndex,
    manifestIntegrity: string,
    options: SbomGeneratorOptions = {},
): RegistrySbom {
    const timestamp = resolveRegistryBuildTimestamp(options.timestamp);
    const component = {
        'bom-ref': `brutx:registry:${index.name}`,
        type: 'application' as const,
        name: index.name,
        version: index.registryVersion,
    };
    const core: SbomCore = {
        bomFormat: SBOM_FORMAT,
        specVersion: SBOM_SPEC_VERSION,
        metadata: {
            component,
            tools: {
                components: [{
                    type: 'application',
                    supplier: { name: 'BrutxUI' },
                    name: 'brutx-registry-compiler',
                    version: registryPackage.version,
                }],
            },
        },
        ...projectSbom(index, component['bom-ref']),
    };
    const integrity = computeSbomIntegrity(core);

    return {
        $schema: SBOM_SCHEMA_URL,
        bomFormat: core.bomFormat,
        specVersion: core.specVersion,
        version: SBOM_VERSION,
        serialNumber: computeManifestBoundSerialNumber(manifestIntegrity, integrity),
        metadata: { ...(timestamp === null ? {} : { timestamp }), ...core.metadata },
        components: core.components,
        dependencies: core.dependencies,
        properties: [
            { name: SBOM_MANIFEST_INTEGRITY_PROPERTY, value: manifestIntegrity },
            { name: SBOM_CONTENT_INTEGRITY_PROPERTY, value: integrity },
        ],
    };
}
