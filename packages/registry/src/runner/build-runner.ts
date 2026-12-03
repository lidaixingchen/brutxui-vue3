import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { scanComponentFiles } from 'brutx-shared-vue/scan';
import { DiskFileSystemAdapter } from '../fs/disk-fs.js';
import { RegistryCompiler } from '../compiler/registry-compiler.js';
import { trackFileInput } from '../compiler/build-inputs.js';
import { computeInputDigest } from '../compiler/cache-manager.js';
import { DiskEmitter } from '../emitters/disk-emitter.js';
import { signManifestFromEnv } from '../emitters/manifest-signer.js';
import { BenchmarkTracker } from './benchmark-tracker.js';
import { getDefaultPaths } from './build-paths.js';
import type { ApiContract, ComponentExportProjection } from 'brutx-shared-vue/api-contract';
import type {
    CompiledRegistryResult,
    CompilerOptions,
    CompilerPaths,
    PublicComponentProjectionSet,
} from '../compiler/types.js';

export { getDefaultPaths } from './build-paths.js';
export { runWatch } from './watch-runner.js';

export interface RunnerOptions extends CompilerOptions {
    verbose?: boolean;
    bench?: boolean;
    forceRebuild?: boolean;
    useLiveManifest?: boolean;
}

interface UiApiContractModule {
    API_CONTRACT?: ApiContract;
    projectComponentExports?: (componentId: string) => ComponentExportProjection;
}

export async function loadPublicProjection(
    fs: CompilerOptions['fs'],
    paths: CompilerPaths,
): Promise<PublicComponentProjectionSet> {
    const apiContractPath = paths.apiContractPath;
    if (!apiContractPath) {
        throw new Error('API contract path is required to build the Registry component index');
    }
    return (await loadDiskPublicProjection(fs ?? new DiskFileSystemAdapter(), apiContractPath)).projection;
}

async function loadDiskPublicProjection(
    fs: NonNullable<CompilerOptions['fs']>,
    apiContractPath: string,
): Promise<{ projection: PublicComponentProjectionSet; digest: string }> {
    if (!(fs instanceof DiskFileSystemAdapter)) {
        throw new Error(`API contract at ${apiContractPath} requires a disk filesystem. Pass publicProjection for a custom filesystem.`);
    }
    if (!(await fs.pathExists(apiContractPath))) {
        throw new Error(`API contract not found at ${apiContractPath}`);
    }

    const source = await fs.readFile(apiContractPath, 'utf-8');
    const digest = computeInputDigest(source);
    const moduleUrl = `${pathToFileURL(apiContractPath).href}?digest=${digest}`;
    let loaded: UiApiContractModule;
    try {
        loaded = await import(moduleUrl) as UiApiContractModule;
    } catch (error) {
        const cause = error instanceof Error ? error.message : String(error);
        throw new Error(`Failed to load API contract at ${apiContractPath}: ${cause}`, { cause: error });
    }

    if (!loaded.API_CONTRACT || !loaded.projectComponentExports) {
        throw new Error(`API contract at ${apiContractPath} must export API_CONTRACT and projectComponentExports`);
    }

    const projectComponentExports = loaded.projectComponentExports;
    const componentNames = loaded.API_CONTRACT.entries
        .filter(entry => entry.kind === 'component')
        .map(entry => entry.id.replace(/^component:/, ''))
        .sort();
    const projection: Record<string, ComponentExportProjection> = {};
    for (const name of componentNames) {
        projection[name] = projectComponentExports(name);
    }
    return { projection, digest };
}

export interface CreatedRegistryCompiler {
    fs: NonNullable<CompilerOptions['fs']>;
    paths: CompilerPaths;
    compiler: RegistryCompiler;
}

export async function createRegistryCompiler(
    options: RunnerOptions = {},
    buildInputs?: Set<string>,
): Promise<CreatedRegistryCompiler> {
    const fs = options.fs ?? new DiskFileSystemAdapter();
    const paths = { ...getDefaultPaths(), ...(options.paths ?? {}) };
    const contract = options.publicProjection === undefined && paths.apiContractPath
        ? await loadDiskPublicProjection(fs, paths.apiContractPath)
        : undefined;
    const manifest = options.useLiveManifest && !options.moduleResolver && fs instanceof DiskFileSystemAdapter
        ? options.manifest ?? scanComponentFiles({
            ...paths,
            onInput: trackFileInput(buildInputs),
        })
        : options.manifest;
    const compiler = new RegistryCompiler({
        ...options,
        fs,
        paths,
        manifest,
        publicProjection: options.publicProjection ?? contract?.projection,
        publicProjectionDigest: options.publicProjectionDigest ?? contract?.digest,
    });
    return { fs, paths, compiler };
}

export async function compileRegistry(options: RunnerOptions = {}): Promise<CompiledRegistryResult> {
    const { compiler } = await createRegistryCompiler(options);
    return compiler.compileAll({ forceRebuild: options.forceRebuild });
}

export async function runBuild(options: RunnerOptions = {}, buildInputs?: Set<string>): Promise<void> {
    const verbose = options.verbose ?? process.argv.includes('--verbose') ?? false;
    const isBench = options.bench ?? process.argv.includes('--bench') ?? false;

    if (verbose) {
        console.log('🚀 Starting registry build...');
    }

    try {
        const fs = options.fs ?? new DiskFileSystemAdapter();
        const paths = { ...getDefaultPaths(), ...(options.paths ?? {}) };
        const emitter = new DiskEmitter(fs);
        const { result, emitted } = await emitter.build(paths.outputDir, async outputDir => {
            const { compiler } = await createRegistryCompiler(
                { ...options, fs, paths: { ...paths, outputDir } },
                buildInputs,
            );
            const compiled = await compiler.compileAll({ forceRebuild: options.forceRebuild, buildInputs });
            compiled.manifest = signManifestFromEnv(compiled.manifest, { verbose });
            return compiled;
        }, {
            onPublished: async (compiled, output, outputDir) => {
                const cacheFilePath = path.join(path.dirname(outputDir), '.registry-cache.json');
                try {
                    await fs.writeJson(cacheFilePath, compiled.cacheRecord, { spaces: 2 });
                } catch (error) {
                    console.warn('Registry published, but its input cache could not be saved:', error);
                }

                if (isBench) {
                    const benchFilePath = path.join(path.dirname(outputDir), 'bench.json');
                    const tracker = new BenchmarkTracker(fs, benchFilePath);
                    try {
                        await tracker.saveMetrics(tracker.createMetrics(compiled, output));
                        console.log(`📊 Benchmark saved to ${path.relative(process.cwd(), benchFilePath)}`);
                    } catch (error) {
                        console.warn('Registry published, but its benchmark could not be saved:', error);
                    }
                }
            },
        });

        console.log(
            `✓ Compiled ${result.itemResults.length} registry items in ${result.totalDurationMs}ms, wrote ${emitted.writtenCount} files (${emitted.cleanedCount} stale items removed)`
        );
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.error(`❌ Registry build failed: ${message}`);
        throw error;
    }
}
