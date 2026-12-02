import path from 'node:path';
import fs from 'fs-extra';
import { describe, expect, it } from 'vitest';
import cliPackage from '../../package.json' with { type: 'json' };
import { validateCycloneDx15 } from '../fixtures/cyclonedx.js';
import { initializeViteFixture, installFixtureComponent } from './configured-project.js';
import { localRegistry, runCli, useTestProject } from './helpers.js';

const projectTimeoutMs = 20_000;

describe('CycloneDX 1.5 artifacts', () => {
    it('validates the published Registry build output against the official schema', async () => {
        const sbom = await fs.readJson(path.join(localRegistry, 'registry-sbom.json'));
        expect(await validateCycloneDx15(sbom)).toBeNull();
        expect(sbom.components.length).toBeGreaterThan(0);
        expect(sbom.properties).toEqual(expect.arrayContaining([
            { name: 'brutx:registry:manifestIntegrity', value: expect.any(String) },
            { name: 'brutx:registry:sbomIntegrity', value: expect.any(String) },
        ]));
    });

    it('validates the installed project exported by doctor --sbom and keeps dry run read-only', async (test) => {
        const project = await useTestProject(test);
        await initializeViteFixture(project);
        await installFixtureComponent(project, 'button');
        const output = 'reports/brutx-sbom.json';
        const command = ['doctor', '--sbom', '--sbom-output', output];
        const dryRun = await runCli(project, [...command, '--dry-run']);
        expect(dryRun.code, dryRun.stderr || dryRun.stdout).toBe(0);
        expect(await fs.pathExists(path.join(project.root, 'reports'))).toBe(false);

        const generated = await runCli(project, command);
        expect(generated.code, generated.stderr || generated.stdout).toBe(0);
        const sbom = await fs.readJson(path.join(project.root, output));
        expect(await validateCycloneDx15(sbom)).toBeNull();
        expect(sbom.metadata.tools.components).toContainEqual({
            'bom-ref': 'tool:brutx-vue', type: 'application', name: 'brutx-vue', version: cliPackage.version,
        });
        expect(sbom.dependencies).toContainEqual(expect.objectContaining({ ref: 'brutx:button' }));
        expect(sbom.dependencies).toContainEqual(expect.objectContaining({
            ref: sbom.metadata.component['bom-ref'], dependsOn: expect.arrayContaining(['brutx:button']),
        }));
    }, projectTimeoutMs);

    it.each([
        { components: [{ name: 'button', type: 'application', dependencies: ['npm:vue'] }] },
        { components: [{ name: 'button', type: 'application', hashes: [{ alg: 'SHA-256', content: 'short' }] }] },
        { metadata: { timestamp: null } },
        { manifestIntegrity: 'sha256-original' },
    ])('rejects legacy or invalid fields %j', async (invalidFields) => {
        expect(await validateCycloneDx15({
            bomFormat: 'CycloneDX', specVersion: '1.5', version: 1, ...invalidFields,
        })).not.toBeNull();
    });
});
