import { createHash } from 'node:crypto';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { MemoryFileSystemAdapter } from '../src/lib/fs/memory-fs.js';
import { generateProjectSbom } from '../src/lib/services/sbom-service.js';
import { CliError } from '../src/lib/error.js';
import { MANIFEST_VERSION } from '../src/lib/types.js';
import { validateCycloneDx15 } from './fixtures/cyclonedx.js';

const digest = createHash('sha256').update('registry contents').digest();
const digestHex = digest.toString('hex');

function installed(name: string) {
    return {
        name,
        registrySource: 'official',
        integrity: `sha256-${digestHex}`,
        installedAt: new Date().toISOString(),
        files: [`src/components/ui/${name}/index.ts`],
        dependencies: [],
        registryDependencies: [],
    };
}

function fixture(files: Record<string, unknown>) {
    return new MemoryFileSystemAdapter(Object.fromEntries(Object.entries(files).map(([file, contents]) => [
        path.resolve('/app', file), JSON.stringify(contents),
    ])));
}

describe('Project SBOM Service', () => {
    it('throws CONFIG_NOT_FOUND when the installation manifest is missing, even with components on disk', async () => {
        const fs = fixture({ 'src/components/ui/button/index.ts': 'export {}' });
        await expect(generateProjectSbom({ cwd: '/app', fs })).rejects.toThrow(CliError);
    });

    it('emits registered components and references only to observed package and registry identities', async () => {
        const fs = fixture({
            'package.json': { name: '@acme/dashboard', version: '2.0.0' },
            'node_modules/clsx/package.json': { name: 'clsx', version: '2.1.1' },
            'node_modules/@radix/colors/package.json': { name: '@radix/colors', version: '3.0.0' },
            'node_modules/pending/package.json': { name: 'pending', version: '1.0.0' },
            'node_modules/unlisted/package.json': { name: 'unlisted', version: '1.0.0' },
            'src/components/ui/unlisted/index.ts': 'export {}',
            '.brutx/manifest.json': {
                version: MANIFEST_VERSION,
                components: {
                    button: {
                        ...installed('button'),
                        version: '0.1.0',
                        dependencies: ['clsx', 'clsx@^2.0.0', '@radix/colors@^3.0.0', 'missing', 'pending'],
                        pendingNpmDependencies: ['pending'],
                    },
                    dialog: {
                        ...installed('dialog'),
                        integrity: `sha256-${digest.toString('base64')}`,
                        registryDependencies: ['button@0.1.0', 'unlisted'],
                    },
                    incomplete: {
                        ...installed('incomplete'),
                        pendingFiles: ['src/components/ui/incomplete/index.ts'],
                    },
                    invalidDigest: { ...installed('invalidDigest'), integrity: 'sha256-short' },
                },
            },
        });
        const result = await generateProjectSbom({ cwd: '/app', outputPath: 'reports/sbom.json', fs });
        expect(result.targetPath).toBe(path.resolve('/app/reports/sbom.json'));
        expect(result.componentCount).toBe(result.sbom.components.length);
        expect(await fs.readJson(result.targetPath)).toEqual(result.sbom);
        expect(await validateCycloneDx15(result.sbom)).toBeNull();

        const { metadata, components, dependencies } = result.sbom;
        const rootRef = 'project:@acme/dashboard@2.0.0';
        expect(metadata.component).toEqual({
            'bom-ref': rootRef, type: 'application', group: '@acme', name: 'dashboard', version: '2.0.0',
        });
        expect(metadata.tools.components).toMatchObject([{ type: 'application', name: 'brutx-vue' }]);
        expect(components).toEqual([
            { 'bom-ref': 'brutx:button', type: 'application', name: 'button', version: '0.1.0', hashes: [{ alg: 'SHA-256', content: digestHex }] },
            { 'bom-ref': 'brutx:dialog', type: 'application', name: 'dialog', hashes: [{ alg: 'SHA-256', content: digestHex }] },
            { 'bom-ref': 'brutx:incomplete', type: 'application', name: 'incomplete' },
            { 'bom-ref': 'brutx:invalidDigest', type: 'application', name: 'invalidDigest' },
            { 'bom-ref': 'npm:@radix/colors@3.0.0', type: 'library', name: 'colors', group: '@radix', version: '3.0.0' },
            { 'bom-ref': 'npm:clsx@2.1.1', type: 'library', name: 'clsx', version: '2.1.1' },
        ]);
        expect(dependencies).toEqual([
            { ref: 'brutx:button', dependsOn: ['npm:@radix/colors@3.0.0', 'npm:clsx@2.1.1'] },
            { ref: 'brutx:dialog', dependsOn: ['brutx:button'] },
            { ref: 'brutx:incomplete', dependsOn: [] },
            { ref: 'brutx:invalidDigest', dependsOn: [] },
            { ref: rootRef, dependsOn: ['brutx:button', 'brutx:dialog', 'brutx:incomplete', 'brutx:invalidDigest'] },
        ]);
    });

    it('includes installed workspace versions and skips recorded targets that are still pending', async () => {
        const dependency = '@acme/icons@^1.0.0';
        const fs = fixture({
            'package.json': { name: 'workspace' },
            'packages/one/package.json': { name: 'one' },
            'packages/two/package.json': { name: 'two' },
            'packages/three/package.json': { name: 'three' },
            'packages/one/node_modules/@acme/icons/package.json': { name: '@acme/icons', version: '1.0.0' },
            'packages/two/node_modules/@acme/icons/package.json': { name: '@acme/icons', version: '1.1.0' },
            'packages/three/node_modules/@acme/icons/package.json': { name: '@acme/icons', version: '1.2.0' },
            '.brutx/manifest.json': {
                version: MANIFEST_VERSION,
                components: {
                    button: {
                        ...installed('button'),
                        dependencies: [dependency],
                        npmDependencyWorkspace: { path: '.', packageName: 'workspace' },
                        npmDependencyTargets: ['one', 'two', 'three'].map(name => ({ path: `packages/${name}`, packageName: name })),
                        pendingNpmDependencies: [dependency],
                        pendingNpmDependencyTargets: { [dependency]: ['packages/three'] },
                    },
                },
            },
        });

        const result = await generateProjectSbom({ cwd: '/app', dryRun: true, fs });
        expect(await fs.pathExists(result.targetPath)).toBe(false);
        expect(await validateCycloneDx15(result.sbom)).toBeNull();
        expect(result.sbom.dependencies).toContainEqual({ ref: 'brutx:button', dependsOn: ['npm:@acme/icons@1.0.0', 'npm:@acme/icons@1.1.0'] });
    });

    it('uses the directory identity of an unnamed member and skips a replacement member', async () => {
        const fs = fixture({
            'package.json': { name: 'workspace' },
            'packages/app/package.json': { private: true },
            'packages/app/node_modules/icons/package.json': { name: 'icons', version: '1.0.0' },
            'packages/replaced/package.json': { name: 'replaced-with-a-different-package' },
            'packages/replaced/node_modules/icons/package.json': { name: 'icons', version: '2.0.0' },
            '.brutx/manifest.json': {
                version: MANIFEST_VERSION,
                components: {
                    button: {
                        ...installed('button'), dependencies: ['icons'],
                        npmDependencyWorkspace: { path: '.', packageName: 'workspace' },
                        npmDependencyTargets: [
                            { path: 'packages/app', packageName: 'app' },
                            { path: 'packages/replaced', packageName: 'replaced' },
                        ],
                    },
                },
            },
        });

        const { sbom } = await generateProjectSbom({ cwd: '/app', dryRun: true, fs });
        expect(await validateCycloneDx15(sbom)).toBeNull();
        expect(sbom.dependencies).toContainEqual({ ref: 'brutx:button', dependsOn: ['npm:icons@1.0.0'] });
    });

    it('skips the previously unnamed workspace when the root gains a name', async () => {
        const fs = fixture({
            'package.json': { private: true },
            'packages/app/package.json': { name: 'app' },
            'packages/app/node_modules/icons/package.json': { name: 'icons', version: '1.0.0' },
            '.brutx/manifest.json': {
                version: MANIFEST_VERSION,
                components: {
                    button: {
                        ...installed('button'), dependencies: ['icons'],
                        npmDependencyWorkspace: { path: '.' },
                        npmDependencyTargets: [{ path: 'packages/app', packageName: 'app' }],
                    },
                },
            },
        });
        const options = { cwd: '/app', dryRun: true, fs };
        expect((await generateProjectSbom(options)).sbom.dependencies).toContainEqual({
            ref: 'brutx:button', dependsOn: ['npm:icons@1.0.0'],
        });

        await fs.writeJson('/app/package.json', { private: true, name: 'replacement-root' });
        const { sbom } = await generateProjectSbom(options);
        expect(sbom.dependencies).toContainEqual({ ref: 'brutx:button', dependsOn: [] });
        expect(sbom.components.map(item => item['bom-ref'])).toEqual(['brutx:button']);
    });

    it.each([
        ['file:../local-icons', 'file:.././local-icons'],
        ['link:../local-icons', 'link:../local-icons'],
        ['../local-icons', 'link:../local-icons'],
    ])('maps %s through each target declaration to the observed package identity', async (dependency, installedSpec) => {
        const fs = fixture({
            'packages/app/package.json': { name: 'app', dependencies: {
                alias: installedSpec, 'source-only': 'file:../local-icons', unrelated: 'file:../other',
            } },
            'packages/app/node_modules/alias/package.json': { name: '@acme/icons', version: '1.0.0' },
            'packages/app/node_modules/unrelated/package.json': { name: 'unrelated', version: '4.0.0' },
            'packages/local-icons/package.json': { name: '@acme/icons', version: '2.0.0' },
            'packages/pending/package.json': { name: 'pending', dependencies: { alias: dependency } },
            'packages/pending/node_modules/alias/package.json': { name: '@acme/icons', version: '3.0.0' },
            '.brutx/manifest.json': {
                version: MANIFEST_VERSION,
                components: {
                    button: {
                        ...installed('button'), dependencies: [dependency],
                        npmDependencyWorkspace: { path: '.' },
                        npmDependencyTargets: [
                            { path: 'packages/app', packageName: 'app' },
                            { path: 'packages/pending', packageName: 'pending' },
                        ],
                        pendingNpmDependencies: [dependency],
                        pendingNpmDependencyTargets: { [dependency]: ['packages/pending'] },
                    },
                },
            },
        });

        const { sbom } = await generateProjectSbom({ cwd: '/app', dryRun: true, fs });
        expect(await validateCycloneDx15(sbom)).toBeNull();
        expect(sbom.dependencies).toContainEqual({ ref: 'brutx:button', dependsOn: ['npm:@acme/icons@1.0.0'] });
    });

    it.each([
        ['pnpm registry', `const registry = ${JSON.stringify({ packages: {
            'packages/app': { url: '../packages/app', dependencies: { 'icons-alias': 'packages/local-icons', removed: 'packages/removed' } },
            'packages/local-icons': { url: '../packages/local-icons', dependencies: {} },
            'packages/removed': { url: '../packages/removed', dependencies: {} },
        } })}.packages;`],
        ['PnP runtime state', `const RAW_RUNTIME_STATE = ${JSON.stringify(JSON.stringify({ packageRegistryData: [
            ['app', [['packages/app', { packageLocation: './packages/app/', packageDependencies: [
                ['icons-alias', ['@acme/icons', 'packages/local-icons']], ['removed', 'packages/removed'],
            ] }]]],
            ['@acme/icons', [['packages/local-icons', { packageLocation: './packages/local-icons/', packageDependencies: [] }]]],
            ['removed', [['packages/removed', { packageLocation: './packages/removed', packageDependencies: [] }]]],
        ] }))};`],
    ])('uses the issuer and dependency identities from the %s', async (_format, loader) => {
        const dependency = 'file:../local-icons';
        const fs = fixture({
            'packages/app/package.json': { name: 'app', dependencies: { 'icons-alias': dependency } },
            'packages/local-icons/package.json': { name: '@acme/icons', version: '1.0.0', exports: './index.js' },
            'packages/app/node_modules/undeclared/package.json': { name: 'undeclared', version: '1.0.0' },
            '.brutx/manifest.json': {
                version: MANIFEST_VERSION,
                components: {
                    button: {
                        ...installed('button'), dependencies: ['icons-alias@npm:@acme/icons@^1', 'removed', 'undeclared'],
                        npmDependencyWorkspace: { path: '.' },
                        npmDependencyTargets: [{ path: 'packages/app', packageName: 'app' }],
                    },
                    dialog: {
                        ...installed('dialog'), dependencies: [dependency],
                        npmDependencyWorkspace: { path: '.' },
                        npmDependencyTargets: [{ path: 'packages/app', packageName: 'app' }],
                    },
                },
            },
        });
        await fs.writeFile('/app/.pnp.cjs', `${loader}\nthrow new Error('loader must stay unevaluated');`);
        await fs.writeFile('/app/packages/local-icons/index.js', 'throw new Error("package must stay unevaluated");');

        const { sbom } = await generateProjectSbom({ cwd: '/app', dryRun: true, fs });
        expect(await validateCycloneDx15(sbom)).toBeNull();
        expect(sbom.dependencies).toContainEqual({ ref: 'brutx:button', dependsOn: ['npm:@acme/icons@1.0.0'] });
        expect(sbom.dependencies).toContainEqual({ ref: 'brutx:dialog', dependsOn: ['npm:@acme/icons@1.0.0'] });
    });

    it.each([
        ['cannot locate the issuer', './packages/app', ['npm:native@2.0.0']],
        ['can locate the issuer but cannot locate the dependency', './packages/app/', []],
    ])('respects the runtime when the embedded PnP map %s', async (_reason, packageLocation, expected) => {
        const fs = fixture({
            'packages/app/package.json': { name: 'app' },
            'packages/icons/package.json': { name: 'icons', version: '1.0.0' },
            'node_modules/native/package.json': { name: 'native', version: '2.0.0' },
            '.brutx/manifest.json': {
                version: MANIFEST_VERSION,
                components: {
                    button: {
                        ...installed('button'), dependencies: ['icons', 'native'],
                        npmDependencyWorkspace: { path: '.' },
                        npmDependencyTargets: [{ path: 'packages/app', packageName: 'app' }],
                    },
                },
            },
        });
        const runtime = { packageRegistryData: [
            ['app', [['packages/app', { packageLocation, packageDependencies: [['icons', 'packages/icons']] }]]],
            ['icons', [['packages/icons', { packageLocation: './packages/icons', packageDependencies: [] }]]],
        ] };
        await fs.writeFile('/app/.pnp.cjs', `const RAW_RUNTIME_STATE = ${JSON.stringify(JSON.stringify(runtime))};`);

        const { sbom } = await generateProjectSbom({ cwd: '/app', dryRun: true, fs });
        expect(await validateCycloneDx15(sbom)).toBeNull();
        expect(sbom.dependencies).toContainEqual({ ref: 'brutx:button', dependsOn: expected });
    });

    it('reads installed node_modules after switching the pnpm linker', async () => {
        const fs = fixture({
            'package.json': { name: 'app' },
            'node_modules/icons/package.json': { name: 'icons', version: '2.0.0' },
            'node_modules/.modules.yaml': { nodeLinker: 'hoisted' },
            '.brutx/manifest.json': {
                version: MANIFEST_VERSION,
                components: { button: { ...installed('button'), dependencies: ['icons'] } },
            },
        });
        await fs.writeFile('/app/.pnp.cjs', 'const registry = {"packages":{".":{"url":"..","dependencies":{}}}}.packages;');

        const { sbom } = await generateProjectSbom({ cwd: '/app', dryRun: true, fs });
        expect(sbom.dependencies).toContainEqual({ ref: 'brutx:button', dependsOn: ['npm:icons@2.0.0'] });
    });
});
