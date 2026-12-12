import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { DiagnosticEngine, ensureUtilsFile, FileTransactionError, initializeProjectFiles, ProjectContext } from '../src/api.js';
import { CURRENT_CONFIG_VERSION, SCHEMA_URL } from '../src/lib/constants.js';
import { MemoryFileSystemAdapter } from '../src/lib/fs/memory-fs.js';
import { getManifestPath, updateInstalledComponents } from '../src/lib/manifest.js';
import { MergeExecutor } from '../src/lib/merge/merge-executor.js';
import type { BrutalistConfig, RegistryItem } from '../src/lib/types.js';

const cwd = path.resolve('/workspace');
const config: BrutalistConfig = {
    $schema: SCHEMA_URL, $version: CURRENT_CONFIG_VERSION, style: 'brutalism',
    tailwind: { config: '', css: 'src/index.css' },
    aliases: { components: '@/components', utils: '@/lib/utils', composables: '@/composables' },
};
const item: RegistryItem = {
    name: 'button', title: 'Button', description: 'Button', type: 'registry:ui',
    files: [{ path: 'components/ui/button/index.ts', type: 'registry:ui', content: 'export const button = true;' }],
    dependencies: [], registryDependencies: [], examples: [], tailwind: {}, cssVars: {}, integrity: 'button',
};

class InterruptedRelease extends MemoryFileSystemAdapter {
    readonly failure = Object.freeze(new Error('lock release failed'));
    private interrupted = false;

    override async remove(file: string, options = {}): Promise<void> {
        if (!this.interrupted && path.basename(path.dirname(file)) === '.brutx-write.lock') {
            this.interrupted = true;
            throw this.failure;
        }
        return super.remove(file, options);
    }
}

describe('File transaction failure propagation', () => {
    let fs: InterruptedRelease;
    let context: ProjectContext;

    beforeEach(async () => {
        fs = new InterruptedRelease();
        await fs.writeJson(path.join(cwd, 'tsconfig.json'), { compilerOptions: { paths: { '@/*': ['./src/*'] } } });
        context = await ProjectContext.loadUninitialized(cwd, { fs, configOverride: config });
    });

    it.each(['init', 'utils', 'manifest', 'merge', 'doctor'] as const)('exposes the committed %s transaction until cleanup finishes', async operation => {
        const component = await context.resolveTargetPath(item.files[0].path);
        const utility = await context.resolveUtilsFilePath();
        const configuration = path.join(cwd, 'components.json');
        const repaired = path.join(cwd, 'repaired.ts');
        const run = async () => {
            switch (operation) {
                case 'init':
                    context = await ProjectContext.loadUninitialized(cwd, { fs, configOverride: null });
                    return initializeProjectFiles({ cwd, context, projectType: 'vite-vue-src', settings: config });
                case 'utils':
                    return ensureUtilsFile(context);
                case 'manifest':
                    return updateInstalledComponents(cwd, [{ item, files: [component], registrySource: 'local' }], {}, fs);
                case 'merge':
                    return new MergeExecutor({ fs }).planAndExecute(context, item.name, item);
                case 'doctor': {
                    await fs.writeJson(configuration, config);
                    const id = 'custom.write';
                    const engine = new DiagnosticEngine([{
                        id, name: id, category: 'custom',
                        check: async () => ({ ruleId: id, name: id, status: 'error', message: id, fixId: id }),
                        planFix: async () => ({
                            status: 'planned',
                            plan: { ruleId: id, fixId: id, description: id, actions: [{ type: 'write-file', filePath: repaired, content: 'repaired' }] },
                        }),
                    }]);
                    return engine.repair({ context });
                }
            }
        };
        const target = { init: configuration, utils: utility, manifest: getManifestPath(cwd), merge: component, doctor: repaired }[operation];
        const failure = await run().catch(error => error);
        expect(failure).toBeInstanceOf(FileTransactionError);
        expect(failure).toMatchObject({ committed: true, cause: fs.failure, transaction: expect.anything() });
        expect(failure.message).toMatch(/committed.*cleanup/i);
        expect(failure.rollbackFailures).toBeUndefined();
        expect(await fs.pathExists(target)).toBe(true);
        expect(await context.createTransaction().hasProjectWriteLock()).toBe(true);
        await failure.transaction.commit();
        expect(await context.createTransaction().hasProjectWriteLock()).toBe(false);
        expect(await fs.pathExists(target)).toBe(true);
        if (operation === 'init') expect(context.isConfigured).toBe(true);
    });

    it.each([
        { name: 'frozen error', cause: Object.freeze(new Error('callback interrupted')), message: 'callback interrupted' },
        { name: 'frozen object with no prototype', cause: Object.freeze(Object.create(null) as object), message: 'Unknown transaction error' },
    ])('retains the original $name and a retry handle when releasing a reverted initialization fails', async ({ cause, message }) => {
        const failure = await initializeProjectFiles({
            cwd, projectType: 'vite-vue-src', settings: config, fs,
            callbacks: { onUtilityHelper: () => { throw cause; } },
        }).catch(error => error);
        expect(failure).toMatchObject({
            committed: false, cause, rollbackError: fs.failure, rollbackFailures: [], transaction: expect.anything(),
        });
        expect(failure.cause).toBe(cause);
        expect(failure.message).toContain(message);
        expect(await fs.pathExists(path.join(cwd, 'components.json'))).toBe(false);
        await expect(failure.transaction.rollback()).resolves.toEqual([]);
        expect(await context.createTransaction().hasProjectWriteLock()).toBe(false);
    });
});
