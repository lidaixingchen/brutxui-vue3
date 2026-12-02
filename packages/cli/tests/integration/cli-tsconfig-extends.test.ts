import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'fs-extra';
import { expect, it } from 'vitest';
import { localRegistry, runCli, runTestProcess, useTestProject } from './helpers.js';

it.for([
    { name: 'relative paths', consumer: 'tsconfig.json', template: false },
    { name: 'configDir paths in a referenced app', consumer: 'client/tsconfig.json', template: true },
])('installs through an ancestor config package with $name and compiles the installed imports', { timeout: 20000 }, async ({ consumer, template }, test) => {
    const project = await useTestProject(test, { template: 'monorepo-subpackage' });
    const { root, workspaceRoot } = project;
    const configDir = path.join(workspaceRoot, 'node_modules/@workspace/config');
    const sourceDir = path.join(root, 'client/src');
    const preset = 'config/base.json';
    const presetPath = path.join(configDir, preset);
    const relativeSource = path.relative(path.dirname(presetPath), sourceDir).split(path.sep).join('/');
    const alias = '@web';
    const paths = { [`${alias}/*`]: [template ? '${configDir}/src/*' : `${relativeSource}/*`] };
    const variantsModule = 'components/ui/button/button-variants';
    const tsc = createRequire(import.meta.url).resolve('typescript/lib/tsc.js');
    await fs.outputJson(path.join(configDir, 'package.json'), { name: '@workspace/config', tsconfig: preset });
    await fs.outputJson(presetPath, template ? { extends: './runtime.json' } : {
        compilerOptions: { module: 'ESNext', moduleResolution: 'Bundler', paths, types: [] },
    });
    if (template) {
        await fs.outputJson(path.join(configDir, 'config/runtime.json'), {
            compilerOptions: { module: 'ESNext', moduleResolution: 'Bundler', paths, types: [] },
            files: ['${configDir}/src/main.ts'],
        });
        await fs.writeJson(path.join(root, 'tsconfig.json'), { files: [], references: [{ path: './client' }] });
    }
    await fs.outputJson(path.join(root, consumer), {
        extends: '@workspace/config',
        files: template ? undefined : ['client/src/main.ts'],
    });
    await fs.outputFile(path.join(sourceDir, 'main.ts'), `import { buttonVariants } from '${alias}/${variantsModule}';\nbuttonVariants();\n`);
    for (const dependency of ['class-variance-authority', 'clsx', 'tailwind-merge']) {
        const installed = fileURLToPath(new URL(`../../../ui/node_modules/${dependency}`, import.meta.url));
        await fs.ensureSymlink(await fs.realpath(installed), path.join(root, 'node_modules', dependency), 'junction');
    }

    const showConfig = await runTestProcess(project, process.execPath, [tsc, '-p', consumer, '--showConfig']);
    expect(showConfig.code, showConfig.stderr || showConfig.stdout).toBe(0);
    const expectedTarget = template ? `${sourceDir.split(path.sep).join('/')}/*` : `${relativeSource}/*`;
    expect(JSON.parse(showConfig.stdout).compilerOptions.paths).toEqual({ [`${alias}/*`]: [expectedTarget] });

    const settings = { env: { BRUTX_OFFLINE: '1' } };
    const init = await runCli(project, ['init', '--yes'], settings);
    expect(init.code, init.stderr || init.stdout).toBe(0);
    const add = await runCli(project, ['add', 'button', '--registry', localRegistry, '--overwrite'], settings);
    expect(add.code, add.stderr || add.stdout).toBe(0);
    const config = await fs.readJson(path.join(root, 'components.json'));
    expect(config.aliases.components).toBe(`${alias}/components`);
    expect(await fs.pathExists(path.join(root, 'src', `${variantsModule}.ts`))).toBe(false);
    expect(await fs.readFile(path.join(sourceDir, `${variantsModule}.ts`), 'utf8'))
        .toContain(`from '${alias}/components/ui/button/shared-button-variants'`);

    const typecheck = await runTestProcess(project, process.execPath, [tsc, '-p', consumer, '--noEmit']);
    expect(typecheck.code, typecheck.stderr || typecheck.stdout).toBe(0);
});
