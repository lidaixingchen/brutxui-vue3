import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'fs-extra';
import os from 'node:os';
import path from 'node:path';
import { computeRegistryIntegrity } from 'brutx-shared-vue';
import type { BrutxManifest, RegistryItem } from '../../src/lib/types.js';
import { runCli, type TestProject } from './helpers.js';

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
        const workspaceRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'brutx-cli-update-'));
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
            $version: 1,
            style: 'brutalism',
            tailwind: { css: 'src/main.css' },
            aliases: { components: '@/components', utils: '@/lib/utils', composables: '@/composables' },
            registries: [registry],
        });
        await fs.outputFile(path.join(root, 'src/lib/utils.ts'), 'export const cn = (...values) => values.join(" ");\n');
    });

    afterEach(async () => {
        vi.unstubAllEnvs();
        await fs.remove(project.cleanupRoot);
    });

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
        Reflect.deleteProperty(installed.components.card, 'registryDependencies');
        installed.components.button.registryDependencies = [];
        await fs.writeJson(manifestPath, installed);
        await fs.remove(registry);
        expect(await cli('remove', 'button', '--dry-run', '--yes')).toContain('card depends on button');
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
        await fs.outputFile(shim, `require('node:fs').appendFileSync(process.env.BRUTX_FAKE_PM_LOG, JSON.stringify(process.argv.slice(2)) + '\\n');`);
        await fs.outputFile(path.join(project.fakeBin, 'pnpm'), `#!${process.execPath}\nrequire(${JSON.stringify(shim)});\n`, { mode: 0o755 });
        await fs.outputFile(path.join(project.fakeBin, 'pnpm.cmd'), `@echo off\r\n"${process.execPath}" "${shim}" %*\r\n`);
        await fs.outputFile(path.join(project.fakeBin, 'pnpm.ps1'), `& "${process.execPath}" "${shim}" $args\r\n`);
        const attempts = async () => await fs.pathExists(project.installLog)
            ? (await fs.readFile(project.installLog, 'utf-8')).trim().split('\n').map(line => JSON.parse(line))
            : [];
        const argsFor = (member: string, dependency: string) => member === '.'
            ? ['add', '--workspace-root', dependency]
            : ['--filter', `./${member}`, 'add', dependency];

        const oldDependency = 'example-old';
        const newDependency = 'example-new';
        const card = vue('card', 'Card.vue', 'card');
        const initialDependencies = firstDependencyOnUpdate ? [] : [oldDependency];
        await writeItem('card', [card], [], { dependencies: initialDependencies });
        const added = await runCli(project, ['add', 'card', '--filter', '@fixture/ui', '--yes'], { cwd: caller });
        expect(added.code, added.stderr || added.stdout).toBe(0);
        const addAttempts = firstDependencyOnUpdate ? [] : selection.map(member => argsFor(member, oldDependency));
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
        for (const member of ['project', 'caller', '.']) {
            const command = `pnpm ${argsFor(member, newDependency).join(' ')}`;
            if (selection.includes(member)) expect(preview).toContain(command);
            else expect(preview).not.toContain(command);
        }
        expect(await attempts()).toEqual(addAttempts);
        expect(await fs.readFile(manifestPath, 'utf-8')).toBe(before);

        await cli('update', 'card', '--yes');
        expect(await attempts()).toEqual([
            ...addAttempts,
            ...selection.map(member => argsFor(member, newDependency)),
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
        expect(await cli('update', 'card', '--dry-run', '--yes')).toContain('Would update 1 component(s): card');
        expect(await fs.readFile(manifestPath, 'utf-8')).toBe(beforeRetry);
        await fs.outputFile(retryMarker, '');
        expect(await cli('update', 'card', '--yes')).toContain('Update completed for 1 component(s) (0 files merged, 0 added)');
        expect((await readManifest()).components.card.pendingNpmDependencies).toBeUndefined();
        expect((await fs.readJson(projectPackage)).dependencies[dependency]).toBe('1.0.0');
        const attempts = (await fs.readFile(project.installLog, 'utf-8')).trim().split('\n');
        expect(attempts).toEqual([JSON.stringify(['add', dependency]), JSON.stringify(['add', dependency])]);
        expect(await cli('update', 'card', '--yes')).toContain('All components are up-to-date.');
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
        expect(await cli('diff', 'card', '--json')).toContain('project-helper.ts');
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
