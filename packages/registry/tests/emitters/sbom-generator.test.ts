import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RegistryIndex, RegistryIndexItem } from 'brutx-shared-vue';
import registryPackage from '../../package.json' with { type: 'json' };
import {
    buildRegistrySbom,
    computeSbomIntegrity,
    computeSbomSerialNumber,
    SBOM_CONTENT_INTEGRITY_PROPERTY,
    SBOM_MANIFEST_INTEGRITY_PROPERTY,
} from '../../src/emitters/sbom-generator.js';

const MANIFEST_INTEGRITY = 'a'.repeat(64);
const COMPONENT_INTEGRITY = 'b'.repeat(64);

function makeItem(name: string, dependencies: string[], registryDependencies: string[]): RegistryIndexItem {
    return {
        name,
        type: 'registry:ui',
        title: name,
        description: 'Fixture component',
        dependencies,
        registryDependencies,
        files: [],
        tailwind: {},
        cssVars: {},
        integrity: `sha256-${COMPONENT_INTEGRITY}`,
    };
}

const index: RegistryIndex = {
    name: 'button',
    schemaVersion: 1,
    registryVersion: '0.1.0',
    homepage: 'https://github.com/lidaixingchen/brutxui-vue3',
    items: [
        makeItem('dialog', ['button', '@example/button', '@example/button@^1.0.0'], ['button']),
        makeItem('button', ['button'], []),
    ],
};

describe('Registry CycloneDX SBOM', () => {
    afterEach(() => vi.unstubAllEnvs());

    it('projects unique refs for the Registry, items and npm declarations into a standard dependency graph', () => {
        const sbom = buildRegistrySbom(index, MANIFEST_INTEGRITY);
        expect(sbom).toMatchObject({ bomFormat: 'CycloneDX', specVersion: '1.5', version: 1 });
        expect(sbom.metadata.component['bom-ref']).toBe('brutx:registry:button');
        expect(sbom.components.map(component => component['bom-ref'])).toEqual([
            'brutx:item:button',
            'brutx:item:dialog',
            'npm:@example/button',
            'npm:@example/button@^1.0.0',
            'npm:button',
        ]);
        expect(sbom.components[0].hashes).toEqual([{ alg: 'SHA-256', content: COMPONENT_INTEGRITY }]);
        expect(sbom.components[0]).not.toHaveProperty('dependencies');
        expect(sbom.components[3]).toMatchObject({
            type: 'library',
            name: '@example/button',
            properties: [{ name: 'brutx:registry:npmSpecifier', value: '@example/button@^1.0.0' }],
        });
        expect(sbom.dependencies).toEqual([
            { ref: 'brutx:item:button', dependsOn: ['npm:button'] },
            {
                ref: 'brutx:item:dialog',
                dependsOn: ['brutx:item:button', 'npm:@example/button', 'npm:@example/button@^1.0.0', 'npm:button'],
            },
            { ref: 'brutx:registry:button', dependsOn: ['brutx:item:button', 'brutx:item:dialog'] },
        ]);
    });

    it('stores both digests as properties and derives a stable UUIDv5 from them', () => {
        const sbom = buildRegistrySbom(index, MANIFEST_INTEGRITY, { timestamp: null });
        const reordered = buildRegistrySbom({
            ...index,
            items: [...index.items].reverse().map(item => ({ ...item, dependencies: [...item.dependencies].reverse() })),
        }, MANIFEST_INTEGRITY, { timestamp: null });

        expect(sbom).toEqual(reordered);
        expect(sbom).not.toHaveProperty('manifestIntegrity');
        expect(sbom).not.toHaveProperty('integrity');
        expect(sbom.properties).toEqual([
            { name: SBOM_MANIFEST_INTEGRITY_PROPERTY, value: MANIFEST_INTEGRITY },
            { name: SBOM_CONTENT_INTEGRITY_PROPERTY, value: computeSbomIntegrity(sbom) },
        ]);
        expect(sbom.serialNumber).toMatch(/^urn:uuid:[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u);
        expect(computeSbomSerialNumber(sbom)).toBe(sbom.serialNumber);

        const rebound = buildRegistrySbom(index, 'c'.repeat(64));
        const changed = buildRegistrySbom({
            ...index,
            items: [makeItem('dialog', index.items[0].dependencies, []), index.items[1]],
        }, MANIFEST_INTEGRITY);
        expect(computeSbomIntegrity(rebound)).toBe(computeSbomIntegrity(sbom));
        expect(rebound.serialNumber).not.toBe(sbom.serialNumber);
        expect(changed.components).toEqual(sbom.components);
        expect(computeSbomIntegrity(changed)).not.toBe(computeSbomIntegrity(sbom));
        expect(changed.serialNumber).not.toBe(sbom.serialNumber);
        expect(changed.dependencies).toContainEqual({ ref: 'brutx:item:dialog', dependsOn: [
            'npm:@example/button', 'npm:@example/button@^1.0.0', 'npm:button',
        ] });
    });

    it('preserves explicit timestamps and omits disabled timestamps without changing the serial number', () => {
        const explicitTime = '2024-02-29T12:34:56.123456+08:00';
        const environmentTime = '2001-02-03T04:05:06Z';
        vi.stubEnv('BRUTX_REGISTRY_BUILD_TIMESTAMP', undefined);
        expect(buildRegistrySbom(index, MANIFEST_INTEGRITY).metadata).not.toHaveProperty('timestamp');

        vi.stubEnv('BRUTX_REGISTRY_BUILD_TIMESTAMP', environmentTime);
        const defaults = buildRegistrySbom(index, MANIFEST_INTEGRITY);
        expect(defaults.metadata.timestamp).toBe(environmentTime);
        expect(defaults.metadata.tools).toEqual({
            components: [{
                type: 'application',
                name: 'brutx-registry-compiler',
                version: registryPackage.version,
                supplier: { name: 'BrutxUI' },
            }],
        });

        const explicit = buildRegistrySbom(index, MANIFEST_INTEGRITY, { timestamp: explicitTime });
        const disabled = buildRegistrySbom(index, MANIFEST_INTEGRITY, { timestamp: null });
        expect(explicit.metadata.timestamp).toBe(explicitTime);
        expect(disabled.metadata).not.toHaveProperty('timestamp');
        expect(explicit.serialNumber).toBe(defaults.serialNumber);
        expect(explicit.properties).toEqual(defaults.properties);
    });

    it.each(['2026-12-01', '2026-12-01 00:00:00Z', '2026-12-01T00:00:00', '2026-02-29T00:00:00Z',
        '2026-12-01T24:00:00Z', '2026-12-01T00:00:00+01:60', '2026-12-01T00:00:60Z', '2026-12-01T00:00:00Z\n'])(
        'rejects an invalid build timestamp %s',
        timestamp => {
            expect(() => buildRegistrySbom(index, MANIFEST_INTEGRITY, { timestamp }))
                .toThrow('must be an RFC 3339 date-time');
        },
    );

    it('preserves an RFC 3339 leap second with a numeric offset', () => {
        const timestamp = '1990-12-31T15:59:60-08:00';
        expect(buildRegistrySbom(index, MANIFEST_INTEGRITY, { timestamp }).metadata.timestamp).toBe(timestamp);
    });

    it('rejects a Registry dependency without a corresponding component', () => {
        expect(() => buildRegistrySbom({ ...index, items: [index.items[0]] }, MANIFEST_INTEGRITY))
            .toThrow('references unknown Registry dependency "button"');
    });
});
