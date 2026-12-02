import { CURRENT_CONFIG_VERSION, SCHEMA_URL } from '../../src/lib/constants.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'fs-extra';
import os from 'node:os';
import path from 'node:path';
import { computeRegistryIntegrity } from 'brutx-shared-vue';
import type { BrutxManifest, RegistryItem } from '../../src/lib/types.js';
import { removeTestProject, runCli, type TestProject } from './helpers.js';

describe('CLI component update plans', { timeout: 30000 }, () => {
    let project: TestProject;
    let registry: string;
    let manifestPath: string;

    const installedFile = (name: string, file: string) =>
        path.join(project.root, 'src', 'components', 'ui', name, file);
    const file = (name: string, fileName: string, content: string): RegistryItem['files'][number] =>
        ({ path: `components/ui/${name}/${fileName}`, type: 'registry:ui', content });
    const vue = (name: string, fileName: string, text: string) =>
        file(name, fileName, `<template><div>${text}</div></template>\n`);
    const readManifest = () => fs.readJson(manifestPath) as Promise<BrutxManifest>;

    async function writeItem(
        name: string,
        files: RegistryItem['files'],
        registryDependencies: string[] = [],
        { source = registry, dependencies = [] }: { source?: string; dependencies?: string[] } = {},
    ) {
        await fs.outputJson(path.join(source, `${name}.json`), {
            name,
            type: 'registry:ui',
            title: name,
            description: name,
            files,
            registryDependencies,
            dependencies,
            tailwind: {},
            cssVars: {},
            integrity: computeRegistryIntegrity(files),
        });
    }

    async function cli(...args: string[]) {
        const result = await runCli(project, args);
        expect(result.code, result.stderr || result.stdout).toBe(0);
        return [result.stdout, result.stderr].join('\n');
    }

    beforeEach(async () => {
        vi.stubEnv('BRUTX_NO_CACHE', '1');
        vi.stubEnv('BRUTX_OFFLINE', '1');
        const workspaceRoot = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'brutx-cli-update-')));
        const root = path.join(workspaceRoot, 'project');
        project = {
            root,
            workspaceRoot,
            cleanupRoot: workspaceRoot,
            fakeBin: path.join(workspaceRoot, '.fake-bin'),
            installLog: path.join(workspaceRoot, 'install-log.jsonl'),
            template: 'vite-vue',
        };
        registry = path.join(workspaceRoot, 'registry');
        manifestPath = path.join(root, '.brutx', 'manifest.json');
        await fs.outputJson(path.join(root, 'package.json'), { dependencies: { vue: '^3.5.0' } });
        await fs.outputJson(path.join(root, 'tsconfig.json'), { compilerOptions: { paths: { '@/*': ['./src/*'] } } });
        await fs.outputJson(path.join(root, 'components.json'), {
            $schema: SCHEMA_URL,
            $version: CURRENT_CONFIG_VERSION,
            style: 'brutalism',
            tailwind: { config: '', css: 'src/main.css' },
            aliases: { components: '@/components', utils: '@/lib/utils', composables: '@/composables' },
            registries: [registry],
        });
        await fs.outputFile(path.join(root, 'src/lib/utils.ts'), 'export const cn = (...values) => values.join(" ");\n');
    });

    afterEach(async () => {
        vi.unstubAllEnvs();
        await removeTestProject(project);
    });

    it.for(['constructor', 'toString', '__proto__', 'hasOwnProperty', 'valueOf'])(
        'installs, updates, and repairs %s from a private registry in an empty project',
        { timeout: 45000 },
        async name => {
            const source = 'Main.vue';
            const first = vue(name, source, 'initial');
            const updated = vue(name, source, 'updated');
            const relative = `src/components/ui/${name}/${source}`;
            const filePath = installedFile(name, source);
            await writeItem(name, [first]);

            await cli('add', name, '--yes');
            let manifest = await readManifest();
            expect(Object.keys(manifest.components)).toEqual([name]);
            expect(Object.hasOwn(manifest.components, name)).toBe(true);
            expect(manifest.components[name].installedFiles).toEqual({ [relative]: 'baseline' });

            await writeItem(name, [updated]);
            await cli('update', name, '--yes');
            manifest = await readManifest();
            expect(manifest.components[name].installedFiles).toEqual({ [relative]: 'baseline' });
            await fs.remove(filePath);
            await cli('doctor', '--rule', 'integrity.manifest-files', '--fix', '--yes');
            expect(await fs.readFile(filePath, 'utf-8')).toBe(updated.content);
        },
    );

    it.for(['missing map', 'missing path', 'unavailable'])(
        'preserves unproven installed files with a %s record until explicit reinstall',
        { timeout: 45000 },
        async scenario => {
            const name = 'legacy-probe';
            const fileName = 'Main.vue';
            const relative = `src/components/ui/${name}/${fileName}`;
            const filePath = installedFile(name, fileName);
            const upstream = vue(name, fileName, 'upstream update');
            const localContent = '<template><div>local changes</div></template>\n';
            await writeItem(name, [vue(name, fileName, 'initial')]);
            await cli('add', name, '--yes');

            const manifest = await readManifest();
            const entry = manifest.components[name];
            await fs.remove(path.join(project.root, entry.baselines![relative]));
            delete entry.baselineProjections;
            if (scenario === 'missing map') delete entry.installedFiles;
            else if (scenario === 'missing path') delete entry.installedFiles![relative];
            else entry.installedFiles![relative] = 'unavailable';
            await fs.writeJson(manifestPath, manifest);
            await fs.writeFile(filePath, localContent);
            await writeItem(name, [upstream]);

            await cli('list');
            const rejected = await runCli(project, ['update', name, '--yes']);
            expect(rejected.code).toBe(1);
            expect(`${rejected.stdout}\n${rejected.stderr}`).toContain(`Installed contents for "${relative}" are unavailable`);
            expect(await fs.readFile(filePath, 'utf-8')).toBe(localContent);
            expect(await readManifest()).toEqual(manifest);

            await cli('add', name, '--overwrite', '--yes');
            expect(await fs.readFile(filePath, 'utf-8')).toBe(upstream.content);
            expect((await readManifest()).components[name].installedFiles).toEqual({ [relative]: 'baseline' });
        },
    );

    it('installs and records transitive dependencies, then converges', async () => {
        await writeItem('card', [vue('card', 'Card.vue', 'old')]);
        await cli('add', 'card', '--registry', registry, '--yes');

        const changedCard = file('card', 'Card.vue',
            "<script setup>import Button from '../button/Button.vue'</script>\n<template><Button /></template>\n");
        const button = file('button', 'Button.vue',
            "<script setup>import Badge from '../badge/Badge.vue'</script>\n<template><Badge /></template>\n");
        const badge = vue('badge', 'Badge.vue', 'badge');
        await writeItem('card', [changedCard], ['button']);
        await writeItem('button', [button], ['badge']);
        await writeItem('badge', [badge]);

        const before = await fs.readFile(manifestPath, 'utf-8');
        const preview = await cli('update', 'card', '--dry-run', '--yes');
        expect(preview).toContain('Would update 3 component(s): badge, button, card');
        expect(await fs.readFile(manifestPath, 'utf-8')).toBe(before);
        expect(await fs.pathExists(installedFile('button', 'Button.vue'))).toBe(false);

        expect(await cli('update', 'card', '--yes')).toContain('Update completed for 3 component(s)');
        for (const [name, fileName, content] of [
            ['card', 'Card.vue', changedCard.content],
            ['button', 'Button.vue', button.content],
            ['badge', 'Badge.vue', badge.content],
        ]) {
            expect(await fs.readFile(installedFile(name, fileName), 'utf-8')).toBe(content);
        }
        expect((await readManifest()).components.button.registryDependencies).toEqual(['badge']);

        await fs.remove(installedFile('badge', 'Badge.vue'));
        expect(await cli('update', 'card', '--yes')).toContain('Update completed for 1 component(s)');
        expect(await fs.readFile(installedFile('badge', 'Badge.vue'), 'utf-8')).toBe(badge.content);
        expect(await cli('update', 'card', '--yes')).toContain('All components are up-to-date.');

        const installed = await readManifest();
        installed.components.card.registryDependencies = [];
        installed.components.button.registryDependencies = [];
        await fs.writeJson(manifestPath, installed);
        await fs.remove(registry);
        expect(await cli('remove', 'button', '--dry-run', '--yes')).toContain('card depends on button');

        Reflect.deleteProperty(installed.components.card, 'registryDependencies');
        await fs.writeJson(manifestPath, installed);
        const invalid = await runCli(project, ['remove', 'button', '--dry-run', '--yes']);
        expect(invalid.code).not.toBe(0);
        expect(invalid.stderr).toContain('card.registryDependencies');
    });

    it('preflights missing dependencies and applies declaration-only changes', async () => {
        const card = vue('card', 'Card.vue', 'card');
        const button = vue('button', 'Button.vue', 'button');
        await writeItem('card', [card]);
        await cli('add', 'card', '--registry', registry, '--yes');
        const before = await fs.readFile(manifestPath, 'utf-8');

        await writeItem('card', [card], ['button']);
        const failure = await runCli(project, ['update', 'card', '--yes']);
        expect(failure.code).not.toBe(0);
        expect(await fs.readFile(manifestPath, 'utf-8')).toBe(before);
        expect(await fs.readFile(installedFile('card', 'Card.vue'), 'utf-8')).toBe(card.content);

        await writeItem('button', [button]);
        expect(await cli('update', 'card', '--dry-run', '--yes')).toContain('Would update 2 component(s): button, card');
        expect(await fs.readFile(manifestPath, 'utf-8')).toBe(before);
        expect(await cli('update', 'card', '--yes')).toContain('Update completed for 2 component(s) (0 files merged, 1 added)');
        expect((await readManifest()).components.card.registryDependencies).toEqual(['button']);
    });

    it.each([{ extraFile: false }, { extraFile: true }])('blocks a transitive local-file collision ($extraFile)', async ({ extraFile }) => {
        const old = vue('card', 'Card.vue', 'old');
        await writeItem('card', [old]);
        await cli('add', 'card', '--yes');

        const next = file('card', 'Card.vue',
            "<script setup>import { ready } from '../button/ready'</script>\n<template>{{ ready }}</template>\n");
        const ready = file('button', 'ready.ts', 'export const ready = true;\n');
        const local = installedFile('button', 'ready.ts');
        const localContent = 'export const myLocalHelper = true;\n';
        await fs.outputFile(local, localContent);
        await writeItem('card', [next], ['badge']);
        await writeItem('badge', [vue('badge', 'Badge.vue', 'badge')], ['button']);
        await writeItem('button', [ready, ...(extraFile ? [vue('button', 'Button.vue', 'button')] : [])]);

        const before = await fs.readFile(manifestPath, 'utf-8');
        for (const flags of [['--dry-run'], [], ['--ours']]) {
            const blocked = await runCli(project, ['update', 'card', '--yes', ...flags]);
            expect(blocked.code).not.toBe(0);
            expect(blocked.stderr).toContain('Required component "button" has unresolved files');
            expect(await fs.readFile(manifestPath, 'utf-8')).toBe(before);
            expect(await fs.readFile(installedFile('card', 'Card.vue'), 'utf-8')).toBe(old.content);
            expect(await fs.readFile(local, 'utf-8')).toBe(localContent);
            expect(await fs.pathExists(installedFile('badge', 'Badge.vue'))).toBe(false);
            expect(await fs.pathExists(installedFile('button', 'Button.vue'))).toBe(false);
        }

        expect(await cli('update', 'card', '--yes', '--force', '--dry-run')).toContain('Would update 3 component(s): button, badge, card');
        expect(await cli('update', 'card', '--yes', '--force')).toContain('Update completed for 3 component(s)');
        expect(await fs.readFile(local, 'utf-8')).toBe(ready.content);
        expect((await readManifest()).components.button.registrySource).toBe(registry);
        expect(await cli('update', 'card', '--yes')).toContain('All components are up-to-date.');
    });

    it('uses the same registry conflict check for an explicit root and a batch', async () => {
        const otherSource = path.join(project.workspaceRoot, 'other-registry');
        const oldCard = vue('card', 'Card.vue', 'old');
        const oldButton = vue('button', 'Button.vue', 'other');
        const nextButton = vue('button', 'Button.vue', 'target');
        await writeItem('card', [oldCard]);
        await writeItem('button', [oldButton], [], { source: otherSource });
        await cli('add', 'card', '--yes');
        await cli('add', 'button', '--registry', otherSource, '--yes');
        await writeItem('button', [nextButton]);
        await writeItem('card', [vue('card', 'Card.vue', 'next')], ['button']);

        const before = await fs.readFile(manifestPath, 'utf-8');
        for (const components of [['card'], ['card', 'button'], []]) {
            const blocked = await runCli(project, ['update', ...components, '--yes']);
            expect(blocked.code).not.toBe(0);
            expect(blocked.stderr).toContain('resolved from conflicting registries');
            expect(await fs.readFile(manifestPath, 'utf-8')).toBe(before);
            expect(await fs.readFile(installedFile('button', 'Button.vue'), 'utf-8')).toBe(oldButton.content);
        }

        expect(await cli('update', 'card', '--registry', registry, '--yes')).toContain('Update completed for 2 component(s)');
        expect((await readManifest()).components.button.registrySource).toBe(registry);
        expect(await fs.readFile(installedFile('button', 'Button.vue'), 'utf-8')).toBe(nextButton.content);
        expect(await cli('update', 'card', '--yes')).toContain('All components are up-to-date.');
    });

    it.each([
        { policy: 'targetPackage', callerDirectory: 'caller', selection: ['project'] },
        { policy: 'caller', callerDirectory: 'caller', selection: ['caller'] },
        { policy: 'both', callerDirectory: 'caller', selection: ['project', 'caller'] },
        { policy: 'both', callerDirectory: 'project', selection: ['project'] },
        { policy: 'caller', callerDirectory: '.', selection: ['.'], firstDependencyOnUpdate: true },
    ])('keeps the $policy dependency destinations on update from $callerDirectory', async ({
        policy, callerDirectory, selection, firstDependencyOnUpdate,
    }) => {
        const caller = path.join(project.workspaceRoot, callerDirectory);
        await fs.outputJson(path.join(project.workspaceRoot, 'package.json'), { name: 'workspace', private: true });
        await fs.outputFile(path.join(project.workspaceRoot, 'pnpm-workspace.yaml'), 'packages: [project, caller]\n');
        await fs.outputJson(path.join(project.root, 'package.json'), { name: '@fixture/ui', dependencies: { vue: '^3.5.0' } });
        if (callerDirectory === 'caller') await fs.outputJson(path.join(caller, 'package.json'), { name: '@fixture/web' });
        const targetConfig = await fs.readJson(path.join(project.root, 'components.json'));
        await fs.outputJson(path.join(caller, 'components.json'), { ...targetConfig, workspace: { installDependenciesTo: policy } });

        const shim = path.join(project.fakeBin, 'install.cjs');
        await fs.outputFile(shim, `require('node:fs').appendFileSync(process.env.BRUTX_FAKE_PM_LOG, JSON.stringify({ args: process.argv.slice(2), cwd: process.cwd(), workspaceRoot: process.env.NPM_CONFIG_WORKSPACE_DIR }) + '\\n');`);
        await fs.outputFile(path.join(project.fakeBin, 'pnpm'), `#!${process.execPath}\nrequire(${JSON.stringify(shim)});\n`, { mode: 0o755 });
        await fs.outputFile(path.join(project.fakeBin, 'pnpm.cmd'), `@echo off\r\n"${process.execPath}" "${shim}" %*\r\n`);
        await fs.outputFile(path.join(project.fakeBin, 'pnpm.ps1'), `& "${process.execPath}" "${shim}" $args\r\n`);
        const attempts = async () => await fs.pathExists(project.installLog)
            ? (await fs.readFile(project.installLog, 'utf-8')).trim().split('\n').map(line => JSON.parse(line))
            : [];
        const attemptFor = (member: string, dependency: string) => ({
            cwd: path.join(project.workspaceRoot, member),
            workspaceRoot: project.workspaceRoot,
            args: ['add', ...(member === '.' ? ['--workspace-root'] : []), '--', dependency],
        });

        const oldDependency = 'example-old';
        const newDependency = 'example-new';
        const card = vue('card', 'Card.vue', 'card');
        const initialDependencies = firstDependencyOnUpdate ? [] : [oldDependency];
        await writeItem('card', [card], [], { dependencies: initialDependencies });
        const added = await runCli(project, ['add', 'card', '--filter', '@fixture/ui', '--yes'], { cwd: caller });
        expect(added.code, added.stderr || added.stdout).toBe(0);
        const addAttempts = firstDependencyOnUpdate ? [] : selection.map(member => attemptFor(member, oldDependency));
        expect(await attempts()).toEqual(addAttempts);
        const installedEntry = (await readManifest()).components.card;
        expect(installedEntry.npmDependencyTargets).toEqual(selection.map(member => ({
            path: member,
            packageName: member === '.' ? 'workspace' : member === 'project' ? '@fixture/ui' : '@fixture/web',
        })));
        expect(installedEntry.pendingNpmDependencyTargets).toBeUndefined();

        await writeItem('card', [card], [], { dependencies: [...initialDependencies, newDependency] });
        const before = await fs.readFile(manifestPath, 'utf-8');
        const preview = await cli('update', 'card', '--dry-run', '--yes');
        const previewLines = preview.split('\n').filter(line => line.includes('pnpm --dir'));
        expect(previewLines).toHaveLength(selection.length);
        for (const member of selection) {
            const { cwd, args } = attemptFor(member, newDependency);
            expect(previewLines.some(line => line.includes(cwd) && line.includes(args.join(' ')))).toBe(true);
        }
        expect(await attempts()).toEqual(addAttempts);
        expect(await fs.readFile(manifestPath, 'utf-8')).toBe(before);

        await cli('update', 'card', '--yes');
        expect(await attempts()).toEqual([
            ...addAttempts,
            ...selection.map(member => attemptFor(member, newDependency)),
        ]);
        const updatedEntry = (await readManifest()).components.card;
        expect(updatedEntry.npmDependencyTargets).toEqual(installedEntry.npmDependencyTargets);
        expect(updatedEntry.pendingNpmDependencies).toBeUndefined();
        expect(updatedEntry.pendingNpmDependencyTargets).toBeUndefined();
    });

    it('persists a failed package-manager attempt and retries without rewriting component files', async () => {
        const card = vue('card', 'Card.vue', 'card');
        const dependency = 'example-package';
        const retryMarker = path.join(project.workspaceRoot, 'allow-install');
        const shim = path.join(project.fakeBin, 'install.cjs');
        const projectPackage = path.join(project.root, 'package.json');
        await fs.outputFile(path.join(project.root, 'pnpm-lock.yaml'), '');
        await fs.outputFile(shim, `
const fs = require('node:fs');
fs.appendFileSync(${JSON.stringify(project.installLog)}, JSON.stringify(process.argv.slice(2)) + '\\n');
if (!fs.existsSync(${JSON.stringify(retryMarker)})) process.exit(7);
const packagePath = ${JSON.stringify(projectPackage)};
const pkg = JSON.parse(fs.readFileSync(packagePath, 'utf-8'));
pkg.dependencies[${JSON.stringify(dependency)}] = '1.0.0';
fs.writeFileSync(packagePath, JSON.stringify(pkg));
`);
        await fs.outputFile(path.join(project.fakeBin, 'pnpm'), `#!${process.execPath}\nrequire(${JSON.stringify(shim)});\n`, { mode: 0o755 });
        await fs.outputFile(path.join(project.fakeBin, 'pnpm.cmd'), `@echo off\r\n"${process.execPath}" "${shim}" %*\r\n`);
        await fs.outputFile(path.join(project.fakeBin, 'pnpm.ps1'), `& "${process.execPath}" "${shim}" $args\r\n`);

        await writeItem('card', [card]);
        await cli('add', 'card', '--yes');
        await writeItem('card', [card], [], { dependencies: [dependency] });
        const first = await runCli(project, ['update', 'card', '--yes']);
        expect(first.code).not.toBe(0);
        expect(first.stderr).toContain(`npm dependencies are pending: ${dependency}`);
        expect((await readManifest()).components.card.pendingNpmDependencies).toEqual([dependency]);

        const beforeRetry = await fs.readFile(manifestPath, 'utf-8');
        const preview = await cli('update', 'card', '--dry-run', '--yes');
        const manualCommand = first.stderr.split('Run manually:\n')[1]?.trim();
        expect(manualCommand).toContain(`add -- ${dependency}`);
        expect(preview).toContain('Would update 1 component(s): card');
        expect(preview.split('\n').map(line => line.trim())).toContain(manualCommand);
        expect(await fs.readFile(manifestPath, 'utf-8')).toBe(beforeRetry);
        await fs.outputFile(retryMarker, '');
        expect(await cli('update', 'card', '--yes')).toContain('Update completed for 1 component(s) (0 files merged, 0 added)');
        expect((await readManifest()).components.card.pendingNpmDependencies).toBeUndefined();
        expect((await fs.readJson(projectPackage)).dependencies[dependency]).toBe('1.0.0');
        const attempts = (await fs.readFile(project.installLog, 'utf-8')).trim().split('\n');
        expect(attempts).toEqual([JSON.stringify(['add', '--', dependency]), JSON.stringify(['add', '--', dependency])]);
        expect(await cli('update', 'card', '--yes')).toContain('All components are up-to-date.');
    });

    it('keeps conflict markers across retries while applying independent upstream changes', async () => {
        const name = 'card';
        const source = (heading: string, detail = 'initial') => file(name, 'card.ts', [
            `export const heading = ${JSON.stringify(heading)};`,
            'export const firstSeparator = true;',
            `export const detail = ${JSON.stringify(detail)};`,
            'export const secondSeparator = true;',
            '',
        ].join('\n'));
        const helper = (value: string) => file(name, 'helper.ts', `export const helper = ${JSON.stringify(value)};\n`);
        const cardPath = installedFile(name, 'card.ts');
        const helperPath = installedFile(name, 'helper.ts');
        const args = ['update', name, '--yes', '--ci'];
        const conflict = async (...flags: string[]) => {
            const result = await runCli(project, [...args, ...flags]);
            expect(result.code).toBe(1);
            expect(result.stderr).toContain('Unresolved merge conflicts detected');
            expect(result.stderr).toContain(cardPath);
        };

        await writeItem(name, [source('original'), helper('initial')]);
        await cli('add', name, '--yes');
        const local = source('local').content;
        await fs.writeFile(cardPath, local);
        await writeItem(name, [source('upstream'), helper('initial')]);

        const initialManifest = await fs.readFile(manifestPath, 'utf-8');
        await conflict('--dry-run');
        expect(await fs.readFile(manifestPath, 'utf-8')).toBe(initialManifest);
        expect(await fs.readFile(cardPath, 'utf-8')).toBe(local);
        await conflict();
        const manifestWithConflict = await fs.readFile(manifestPath, 'utf-8');
        const markers = await fs.readFile(cardPath, 'utf-8');
        expect(markers).toContain('<<<<<<< LOCAL');
        await conflict();
        expect(await fs.readFile(manifestPath, 'utf-8')).toBe(manifestWithConflict);
        expect(await fs.readFile(cardPath, 'utf-8')).toBe(markers);

        const separateLocalEdit = 'export const localNote = true;\n';
        await fs.appendFile(cardPath, separateLocalEdit);
        const latest = source('new upstream', 'new detail');
        await writeItem(name, [latest, helper('latest')]);
        await conflict();
        expect(await fs.readFile(cardPath, 'utf-8')).toBe(markers + separateLocalEdit);
        expect(await fs.readFile(helperPath, 'utf-8')).toBe(helper('latest').content);

        const beforeResolution = await fs.readFile(manifestPath, 'utf-8');
        await cli(...args, '--theirs', '--dry-run');
        expect(await fs.readFile(manifestPath, 'utf-8')).toBe(beforeResolution);
        expect(await fs.readFile(cardPath, 'utf-8')).toBe(markers + separateLocalEdit);
        await cli(...args, '--theirs');
        expect(await fs.readFile(cardPath, 'utf-8')).toBe(latest.content + separateLocalEdit);
        expect((await readManifest()).components[name].pendingFiles).toBeUndefined();
        expect(await cli(...args)).toContain('All components are up-to-date.');
    });

    it.each(['--ours', '--theirs'])('resolves an upstream edit of a locally deleted file with %s', async strategy => {
        const name = 'card';
        const base = vue(name, 'Card.vue', 'original');
        await writeItem(name, [base]);
        await cli('add', name, '--yes');
        const cardPath = installedFile(name, 'Card.vue');
        await fs.remove(cardPath);
        const latest = vue(name, 'Card.vue', 'latest');
        await writeItem(name, [latest]);

        const args = ['update', name, '--yes', '--ci'];
        const originalManifest = await fs.readFile(manifestPath, 'utf-8');
        const preview = await runCli(project, [...args, '--dry-run']);
        expect(preview.code).toBe(1);
        expect(preview.stderr).toContain(cardPath);
        expect(await fs.readFile(manifestPath, 'utf-8')).toBe(originalManifest);
        const first = await runCli(project, args);
        expect(first.code).toBe(1);
        const pending = (await readManifest()).components[name];
        const relPath = 'src/components/ui/card/Card.vue';
        expect(pending.pendingFiles).toEqual([relPath]);
        expect(await fs.readFile(path.join(project.root, pending.baselines![relPath]), 'utf-8')).toBe(base.content);
        expect(await fs.pathExists(cardPath)).toBe(false);
        expect((await runCli(project, args)).code).toBe(1);

        await cli(...args, strategy);
        expect(await fs.pathExists(cardPath)).toBe(strategy === '--theirs');
        if (strategy === '--theirs') expect(await fs.readFile(cardPath, 'utf-8')).toBe(latest.content);
        expect((await readManifest()).components[name].pendingFiles).toBeUndefined();
        expect(await cli(...args)).toContain('All components are up-to-date.');
    });

    it.each(['baseline', 'snapshot', 'unavailable'] as const)(
        'updates unrelated files when the new shared path has %s installation evidence',
        async source => {
            const upstream = { path: 'lib/shared.ts', type: 'registry:ui' as const, content: 'export const shared = true;\n' };
            const relativePath = 'src/lib/shared.ts';
            const sharedPath = path.join(project.root, relativePath);
            const original = vue('card', 'Card.vue', 'original');
            const updated = vue('card', 'Card.vue', 'updated');
            const installed = source === 'snapshot' ? upstream.content.replace('true', 'false') : upstream.content;
            await writeItem('card', [original]);
            await writeItem('button', [vue('button', 'Button.vue', 'button'), upstream]);
            await cli('add', 'card', 'button', '--yes');
            if (source === 'snapshot') {
                await fs.writeFile(sharedPath, installed);
                await writeItem('button', [vue('button', 'Button.vue', 'updated button'), upstream]);
                await cli('update', 'button', '--yes', '--ci');
                expect((await readManifest()).components.button.installedFiles?.[relativePath]).toBe('snapshot');
            } else if (source === 'unavailable') {
                const manifest = await readManifest();
                await fs.remove(path.join(project.root, manifest.components.button.baselines![relativePath]));
                await fs.remove(path.join(registry, 'button.json'));
            }
            await fs.remove(sharedPath);
            await writeItem('card', [updated, upstream]);

            const args = ['update', 'card', '--yes', '--ci'];
            const before = await fs.readFile(manifestPath, 'utf-8');
            const preview = await cli(...args, '--dry-run');
            expect(preview).toContain('Would update 1 component(s): card');
            expect(await fs.readFile(manifestPath, 'utf-8')).toBe(before);
            expect(await fs.readFile(installedFile('card', 'Card.vue'), 'utf-8')).toBe(original.content);
            const output = await cli(...args);
            expect(await fs.readFile(installedFile('card', 'Card.vue'), 'utf-8')).toBe(updated.content);
            expect(await fs.pathExists(sharedPath)).toBe(false);
            const entry = (await readManifest()).components.card;
            if (source === 'unavailable') {
                const pending = `Pending files: ${relativePath}`;
                expect(preview).toContain(pending);
                expect(output).toContain(pending);
                expect(entry.pendingFiles).toEqual([relativePath]);
                expect(entry.files).not.toContain(relativePath);
            } else {
                expect(entry.mergeConflicts).toBeUndefined();
                expect(entry.pendingFiles).toBeUndefined();
                expect(entry.installedFiles?.[relativePath]).toBe(source);
                await cli('doctor', '--rule', 'integrity.manifest-files', '--fix', '--yes');
                expect(await fs.readFile(sharedPath, 'utf-8')).toBe(installed);
            }
        },
    );

    it('keeps local deletions and applies new files when the installed registry is unavailable', async () => {
        const name = 'card';
        const original = vue(name, 'Card.vue', 'original');
        const cardPath = installedFile(name, 'Card.vue');
        const relativePath = 'src/components/ui/card/Card.vue';
        await writeItem(name, [original]);
        await cli('add', name, '--yes');
        const entry = (await readManifest()).components[name];
        await fs.remove(cardPath);
        await fs.remove(path.join(project.root, entry.baselines![relativePath]));
        await fs.remove(path.join(registry, `${name}.json`));

        const newRegistry = path.join(project.workspaceRoot, 'new-registry');
        const latest = vue(name, 'Card.vue', 'changed');
        const added = vue(name, 'New.vue', 'added');
        await writeItem(name, [latest, added], [], { source: newRegistry });
        const args = ['update', name, '--registry', newRegistry, '--yes', '--ci'];
        await cli(...args, '--ours');

        expect(await fs.pathExists(cardPath)).toBe(false);
        expect(await fs.readFile(installedFile(name, 'New.vue'), 'utf-8')).toBe(added.content);
        const updated = (await readManifest()).components[name];
        expect(updated.files).toContain(relativePath);
        expect(updated.mergeConflicts).toBeUndefined();
        expect(updated.pendingFiles).toBeUndefined();
        expect(updated.baselineSources?.[relativePath]).toMatchObject({ registrySource: registry, integrity: entry.integrity });
        expect(await fs.pathExists(path.join(project.root, updated.baselines![relativePath]))).toBe(false);

        const accepted = await fs.readFile(manifestPath, 'utf-8');
        expect(await cli(...args, '--dry-run')).toContain('All components are up-to-date.');
        expect(await cli(...args)).toContain('All components are up-to-date.');
        expect(await fs.readFile(manifestPath, 'utf-8')).toBe(accepted);
        expect(await fs.pathExists(cardPath)).toBe(false);

        await writeItem(name, [vue(name, 'Card.vue', 'changed again'), added], [], { source: newRegistry });
        const conflict = await runCli(project, [...args, '--dry-run']);
        expect(conflict.code).toBe(1);
        expect(conflict.stderr).toContain(cardPath);
        expect(await fs.readFile(manifestPath, 'utf-8')).toBe(accepted);
        await writeItem(name, [latest, added], [], { source: newRegistry });

        await writeItem(name, [original]);
        await cli('doctor', '--rule', 'integrity.manifest-files', '--fix', '--yes');
        expect(await fs.readFile(cardPath, 'utf-8')).toBe(original.content);
        await fs.remove(cardPath);
        await cli(...args, '--theirs');
        expect(await fs.readFile(cardPath, 'utf-8')).toBe(latest.content);
        expect((await readManifest()).components[name].acceptedDeletions).toBeUndefined();
    });

    it.each([false, true])('merges a restored accepted deletion with recoverable history set to %s', async recoverable => {
        const name = 'card';
        const fileName = 'Card.vue';
        const relativePath = `src/components/ui/${name}/${fileName}`;
        const target = installedFile(name, fileName);
        const original = vue(name, fileName, 'original');
        const accepted = vue(name, fileName, 'accepted upstream');
        const next = vue(name, fileName, 'next upstream');
        const newRegistry = path.join(project.workspaceRoot, 'new-registry');
        const args = ['update', name, '--registry', newRegistry, '--yes', '--ci'];

        await writeItem(name, [original]);
        await cli('add', name, '--yes');
        const entry = (await readManifest()).components[name];
        await fs.remove(target);
        await fs.remove(path.join(project.root, entry.baselines![relativePath]));
        await fs.remove(path.join(registry, `${name}.json`));
        await writeItem(name, [accepted], [], { source: newRegistry });
        await cli(...args, '--ours');

        if (recoverable) await writeItem(name, [original]);
        await fs.writeFile(target, accepted.content);
        await writeItem(name, [next], [], { source: newRegistry });
        const before = await fs.readFile(manifestPath, 'utf-8');
        expect(await cli(...args, '--dry-run')).toContain('Would update 1 component(s): card');
        expect(await fs.readFile(target, 'utf-8')).toBe(accepted.content);
        expect(await fs.readFile(manifestPath, 'utf-8')).toBe(before);

        await cli(...args);
        expect(await fs.readFile(target, 'utf-8')).toBe(next.content);
        const applied = (await readManifest()).components[name];
        expect(applied.acceptedDeletions).toBeUndefined();
        expect(applied.pendingFiles).toBeUndefined();
        expect(applied.mergeConflicts).toBeUndefined();
        expect(applied.installedFiles?.[relativePath]).toBe('baseline');
        expect(await cli(...args)).toContain('All components are up-to-date.');
    });

    it('recognizes edited conflict markers and leaves ordinary marker text intact', async () => {
        const name = 'card';
        const upstream = file(name, 'card.ts', 'export const heading = "upstream";\n');
        const literal = "export const markerText = `\n<<<<<<< LOCAL\nexample\n=======\ndocumentation\n>>>>>>> REMOTE\n`;\n";
        const reference = file(name, 'reference.ts', upstream.content);
        await writeItem(name, [{ ...upstream, content: upstream.content.replace('upstream', 'original') }, reference]);
        await cli('add', name, '--yes');
        const cardPath = installedFile(name, 'card.ts');
        const local = 'export const heading = "local";\n';
        const referencePath = installedFile(name, 'reference.ts');
        const localReference = reference.content + literal.replace('documentation\n', upstream.content);
        await fs.writeFile(cardPath, local);
        await fs.writeFile(referencePath, localReference);
        await writeItem(name, [upstream, reference]);
        expect(await cli('update', name, '--yes')).toContain('unresolved merge conflicts');
        const recorded = (await fs.readFile(cardPath, 'utf-8')).replace(upstream.content, 'export const heading = "edited upstream side";\n');
        await fs.writeFile(cardPath, recorded);
        const args = ['update', name, '--yes', '--ci'];
        const dryRun = await runCli(project, [...args, '--dry-run']);
        expect(dryRun.code).toBe(1);
        expect(dryRun.stderr).toContain(cardPath);
        expect(dryRun.stderr).not.toContain('reference.ts');
        await cli(...args, '--ours');
        expect(await fs.readFile(cardPath, 'utf-8')).toBe(local);
        await cli(...args, '--theirs');
        expect(await fs.readFile(referencePath, 'utf-8')).toBe(localReference);
    });

    it.each([
        { extension: 'css', format: (value: string) => `.card {\n  color: ${value};\n}\n`, comment: ['/*', '*/'] },
        { extension: 'html', format: (value: string) => `<section>\n  <span>${value}</span>\n</section>\n`, comment: ['<!--', '-->'] },
        { extension: 'json', format: (value: string) => `{\n  "tone": "${value}"\n}\n` },
        { extension: 'jsonc', format: (value: string) => `{\n  "tone": "${value}"\n}\n`, comment: ['/*', '*/'] },
    ])('recognizes edited $extension conflict markers and preserves examples', async ({ extension, format, comment }) => {
        if (extension === 'html') vi.stubEnv('NODE_ENV', 'production');
        const name = 'card';
        const fileName = `card.${extension}`;
        const referenceName = `reference.${extension}`;
        const local = format('red');
        const upstream = format('blue');
        const [before, localLine, after] = local.trimEnd().split('\n');
        const upstreamLine = upstream.split('\n')[1];
        const block = (remoteLine: string, firstLine = localLine) => `<<<<<<< LOCAL\n${firstLine}\n=======\n${remoteLine}\n>>>>>>> REMOTE\n`;
        const upstreamExample = `${before}\n${block(upstreamLine)}${after}\n`;
        const quotedExample = block(upstreamLine, format('purple').split('\n')[1]);
        const referenceFile = file(name, referenceName, upstreamExample);
        await writeItem(name, [file(name, fileName, format('inherit')), referenceFile]);
        await cli('add', name, '--yes');
        const target = installedFile(name, fileName);
        const reference = installedFile(name, referenceName);
        const example = comment ? `${upstreamExample}\n${comment[0]}\n${quotedExample}${comment[1]}\n` : upstreamExample;
        if (extension === 'html') {
            await fs.writeFile(reference, `${example}<script>const example = \`\n${quotedExample}\`;</script>\n`);
        } else {
            await fs.writeFile(reference, example);
        }
        const originalReference = await fs.readFile(reference, 'utf-8');
        await fs.writeFile(target, local);
        await writeItem(name, [file(name, fileName, upstream), referenceFile]);
        expect(await cli('update', name, '--yes')).toContain('unresolved merge conflicts');
        const markers = (await fs.readFile(target, 'utf-8')).replace(upstreamLine, format('green').split('\n')[1]);
        await fs.writeFile(target, markers);

        const args = ['update', name, '--yes', '--ci'];
        const previousManifest = await fs.readFile(manifestPath, 'utf-8');
        const preview = await runCli(project, [...args, '--dry-run']);
        expect(preview.code).toBe(1);
        expect(preview.stderr).toContain(fileName);
        expect(preview.stderr).not.toContain(referenceName);
        expect(await fs.readFile(manifestPath, 'utf-8')).toBe(previousManifest);
        expect(await fs.readFile(target, 'utf-8')).toBe(markers);
        expect((await runCli(project, args)).code).toBe(1);
        expect((await readManifest()).components[name].pendingFiles).toEqual([`src/components/ui/${name}/${fileName}`]);
        expect(await fs.readFile(target, 'utf-8')).toBe(markers);

        await cli(...args, '--ours');
        expect(await fs.readFile(target, 'utf-8')).toBe(local);
        const latest = format('green');
        await writeItem(name, [file(name, fileName, latest), referenceFile]);
        expect(await cli('update', name, '--yes')).toContain('unresolved merge conflicts');
        await cli(...args, '--theirs');
        expect(await fs.readFile(target, 'utf-8')).toBe(latest);
        expect(await fs.readFile(reference, 'utf-8')).toBe(originalReference);
    });

    it.each([
        { fileName: 'Card.vue', format: (value: string) => `<template><div>${value}</div></template>\n` },
        { fileName: 'card.css', format: (value: string) => `.card { color: ${value}; }\n` },
    ])('retains incomplete $fileName conflict markers when the installed baseline cannot be recovered', async ({ fileName, format }) => {
        const name = 'card';
        const upstream = file(name, fileName, format('inherit'));
        await writeItem(name, [file(name, fileName, format('unset'))]);
        await cli('add', name, '--yes');
        const cardPath = installedFile(name, fileName);
        await fs.writeFile(cardPath, format('revert'));
        await writeItem(name, [upstream]);
        expect(await cli('update', name, '--yes')).toContain('unresolved merge conflicts');
        const marked = await fs.readFile(cardPath, 'utf-8');
        const incomplete = marked.replace('>>>>>>> REMOTE', '');
        await fs.writeFile(cardPath, incomplete);
        const entry = (await readManifest()).components[name];
        await fs.remove(path.join(project.root, entry.baselines![`src/components/ui/${name}/${fileName}`]));
        await writeItem(name, [file(name, fileName, format('initial'))]);

        const args = ['update', name, '--yes', '--ci'];
        for (const flags of [['--dry-run'], [], ['--theirs']]) {
            const result = await runCli(project, [...args, ...flags]);
            expect(result.code).toBe(1);
            expect(result.stderr).toContain('Unresolved merge conflicts detected');
            expect(await fs.readFile(cardPath, 'utf-8')).toBe(incomplete);
        }
    });

    it.each([false, true])('merges a manually restored deletion against the applied baseline (newer: %s)', async newer => {
        const name = 'card';
        const source = (heading: string, detail: string) => file(name, 'card.ts', [
            `export const heading = ${JSON.stringify(heading)};`,
            'export const separator = true;',
            `export const detail = ${JSON.stringify(detail)};`,
            '',
        ].join('\n'));
        await writeItem(name, [source('original', 'original')]);
        await cli('add', name, '--yes');
        const cardPath = installedFile(name, 'card.ts');
        await fs.remove(cardPath);
        await writeItem(name, [source('first upstream', 'original')]);
        const args = ['update', name, '--yes', '--ci'];
        expect((await runCli(project, args)).code).toBe(1);
        await fs.writeFile(cardPath, source('original', 'local edit').content);
        const latest = newer ? 'second upstream' : 'first upstream';
        if (newer) await writeItem(name, [source(latest, 'original')]);
        await cli(...args, '--dry-run');
        expect(await fs.readFile(cardPath, 'utf-8')).toBe(source('original', 'local edit').content);
        await cli(...args);
        expect(await fs.readFile(cardPath, 'utf-8')).toBe(source(latest, 'local edit').content);
        expect((await readManifest()).components[name].mergeConflicts).toBeUndefined();
    });

    it('plans and applies npm-only changes during an unresolved merge', async () => {
        const name = 'card';
        const dependency = 'example-package';
        await fs.outputFile(path.join(project.root, 'pnpm-lock.yaml'), '');
        const installer = `require('node:fs').writeFileSync(${JSON.stringify(project.installLog)}, JSON.stringify(process.argv.slice(2)));`;
        const shim = path.join(project.fakeBin, 'install.cjs');
        await fs.outputFile(shim, installer);
        await fs.outputFile(path.join(project.fakeBin, 'pnpm'), `#!${process.execPath}\nrequire(${JSON.stringify(shim)});\n`, { mode: 0o755 });
        await fs.outputFile(path.join(project.fakeBin, 'pnpm.cmd'), `@echo off\r\n"${process.execPath}" "${shim}" %*\r\n`);
        await fs.outputFile(path.join(project.fakeBin, 'pnpm.ps1'), `& "${process.execPath}" "${shim}" $args\r\n`);
        const cardPath = installedFile(name, 'Card.vue');
        await writeItem(name, [vue(name, 'Card.vue', 'original')]);
        await cli('add', name, '--yes');
        await fs.writeFile(cardPath, vue(name, 'Card.vue', 'local').content);
        const upstream = vue(name, 'Card.vue', 'upstream');
        await writeItem(name, [upstream]);
        const args = ['update', name, '--yes', '--ci'];
        expect((await runCli(project, args)).code).toBe(1);
        const markers = await fs.readFile(cardPath, 'utf-8');
        await writeItem(name, [upstream], [], { dependencies: [dependency] });

        const preview = await runCli(project, [...args, '--dry-run']);
        expect(preview.code).toBe(1);
        expect(preview.stdout).toContain(`Would install npm dependencies: ${dependency}`);
        expect(await fs.pathExists(project.installLog)).toBe(false);
        expect((await runCli(project, args)).code).toBe(1);
        expect(await fs.readJson(project.installLog)).toEqual(['add', '--', dependency]);
        expect((await readManifest()).components[name].dependencies).toEqual([dependency]);
        expect(await fs.readFile(cardPath, 'utf-8')).toBe(markers);
    });

    it('applies safe changes to an installed registry dependency with a pending deletion', async () => {
        const card = vue('card', 'Card.vue', 'original');
        const helper = (number: number) => file('card', 'helper.ts', `export const helper = ${number};\n`);
        await writeItem('card', [card, helper(1)]);
        await writeItem('panel', [vue('panel', 'Panel.vue', 'panel')], ['card']);
        await cli('add', 'panel', '--yes');
        const cardPath = installedFile('card', 'Card.vue');
        const helperPath = installedFile('card', 'helper.ts');
        await fs.remove(cardPath);
        await writeItem('card', [vue('card', 'Card.vue', 'upstream'), helper(2)]);
        const args = ['update', 'panel', 'card', '--yes', '--ci'];
        const preview = await runCli(project, [...args, '--dry-run']);
        expect(preview.stderr).toContain('Unresolved merge conflicts detected');
        expect(preview.code).toBe(1);
        expect(await fs.readFile(helperPath, 'utf-8')).toBe(helper(1).content);
        const result = await runCli(project, args);
        expect(result.stderr).toContain('Unresolved merge conflicts detected');
        expect(result.code).toBe(1);
        expect(await fs.readFile(helperPath, 'utf-8')).toBe(helper(2).content);
        expect(await fs.pathExists(cardPath)).toBe(false);
    });

    it('accepts a manual resolution and merges upstream changes made after the conflict', async () => {
        const name = 'card';
        const source = (selected: string, detail: string) => file(name, 'card.ts', [
            `export const selected = ${JSON.stringify(selected)};`,
            'export const separator = true;',
            `export const detail = ${JSON.stringify(detail)};`,
            '',
        ].join('\n'));
        const cardPath = installedFile(name, 'card.ts');
        const args = ['update', name, '--yes', '--ci'];
        await writeItem(name, [source('original', 'original')]);
        await cli('add', name, '--yes');
        await fs.writeFile(cardPath, source('local', 'original').content);
        await writeItem(name, [source('upstream', 'original')]);
        expect((await runCli(project, args)).code).toBe(1);

        await fs.writeFile(cardPath, source('hand-edited', 'original').content);
        await writeItem(name, [source('upstream', 'new')]);
        await cli(...args);
        expect(await fs.readFile(cardPath, 'utf-8')).toBe(source('hand-edited', 'new').content);
        expect((await readManifest()).components[name].mergeConflicts).toBeUndefined();
    });

    it.each(['remove', 'update'] as const)('keeps assets used by project styles during %s', async command => {
        const name = 'card';
        const svg = '<svg xmlns="http://www.w3.org/2000/svg"><path id="mark" d="M0 0h1v1z"/></svg>\n';
        const cssAsset = 'shared icon.svg';
        const badgeAsset = 'badge.svg';
        const unusedAsset = 'unused.svg';
        const assets = [cssAsset, badgeAsset, unusedAsset];
        const assetPath = (asset: string) => path.join(project.root, 'src', 'assets', asset);
        const cssPath = path.join(project.root, 'src', 'main.css');
        const css = ".project-icon { mask-image: url('./assets/shared%20icon.svg?url#mark'); }\n";
        const badge = vue('badge', 'Badge.vue', 'badge');
        const localBadge = [
            badge.content,
            '<style scoped>',
            `.badge { mask-image: url('../../../assets/${badgeAsset}?url#mark'); }`,
            '</style>',
            '',
        ].join('\n');
        const card = vue(name, 'Card.vue', 'card');
        const publishedCard = file(name, 'Card.vue', [
            card.content,
            '<style scoped>',
            `.card { background-image: ${assets.map(asset => `url('@/assets/${encodeURIComponent(asset)}?url#mark')`).join(', ')}; }`,
            '</style>',
            '',
        ].join('\n'));
        const publishedAssets = assets.map((asset): RegistryItem['files'][number] => ({
            path: `assets/${asset}`,
            type: 'registry:lib',
            content: svg,
        }));
        await writeItem(name, [publishedCard, ...publishedAssets]);
        await writeItem('badge', [badge]);
        await cli('add', name, 'badge', '--yes');
        await fs.writeFile(cssPath, css);
        await fs.writeFile(installedFile('badge', 'Badge.vue'), localBadge);

        if (command === 'update') await writeItem(name, [card]);
        const originalManifest = await fs.readFile(manifestPath, 'utf-8');
        const preview = await cli(command, name, '--yes', '--dry-run');
        if (command === 'remove') {
            expect(preview).toContain('Would remove:');
            expect(preview).toContain(assetPath(unusedAsset));
            expect.soft(preview).not.toContain(assetPath(cssAsset));
            expect.soft(preview).not.toContain(assetPath(badgeAsset));
        } else {
            expect(preview).toContain(`Would update 1 component(s): ${name}`);
        }
        expect(await fs.readFile(manifestPath, 'utf-8')).toBe(originalManifest);
        for (const asset of assets) expect(await fs.readFile(assetPath(asset), 'utf-8')).toBe(svg);

        const result = await cli(command, name, '--yes');
        if (command === 'remove') {
            expect.soft(result).toContain('Removed 1 file(s) and 1 orphaned file(s).');
            expect(await fs.pathExists(installedFile(name, 'Card.vue'))).toBe(false);
        } else {
            expect.soft(result).toContain('1 deleted');
            expect(await fs.readFile(installedFile(name, 'Card.vue'), 'utf-8')).toBe(card.content);
        }
        expect(await fs.pathExists(assetPath(unusedAsset))).toBe(false);
        for (const asset of [cssAsset, badgeAsset]) {
            await expect.soft(fs.readFile(assetPath(asset), 'utf-8')).resolves.toBe(svg);
        }
        expect(await fs.readFile(cssPath, 'utf-8')).toBe(css);
        expect(await fs.readFile(installedFile('badge', 'Badge.vue'), 'utf-8')).toBe(localBadge);
    });

    it.each([{ flags: [] }, { flags: ['--force'] }])('retires only unused registered files with options $flags', async ({ flags }) => {
        const card = vue('card', 'Card.vue', 'card');
        const unused = file('card', 'unused.ts', 'export const unused = true;\n');
        const used = file('card', 'used.ts', 'export const used = true;\n');
        await writeItem('card', [card, unused, used]);
        await cli('add', 'card', '--registry', registry, '--yes');
        const own = installedFile('card', 'project-helper.ts');
        const ownContent = "import './used';\n";
        await fs.writeFile(own, ownContent);
        const diff = await runCli(project, ['diff', 'card', '--json']);
        expect(diff.code, diff.stderr).toBe(0);
        const [record] = JSON.parse(diff.stdout);
        expect(record.status).toBe('up-to-date');
        expect(record.files.map((entry: { path: string }) => entry.path).sort()).toEqual(
            [card.path, unused.path, used.path].sort(),
        );
        expect(await cli('update', 'card', '--dry-run', '--yes', ...flags)).toContain('All components are up-to-date.');

        await writeItem('card', [card]);
        expect(await cli('update', 'card', '--dry-run', '--yes', ...flags)).toContain('Would update 1 component(s): card');
        expect(await fs.pathExists(installedFile('card', 'unused.ts'))).toBe(true);
        expect(await cli('update', 'card', '--yes', ...flags)).toContain('1 deleted');
        expect(await fs.pathExists(installedFile('card', 'unused.ts'))).toBe(false);
        expect(await fs.readFile(installedFile('card', 'used.ts'), 'utf-8')).toBe(used.content);
        expect(await fs.readFile(own, 'utf-8')).toBe(ownContent);
        expect(await cli('update', 'card', '--yes', ...flags)).toContain('All components are up-to-date.');
    });
});
