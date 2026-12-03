import { existsSync, renameSync } from 'node:fs';
import path from 'node:path';
import { isMainThread } from 'node:worker_threads';
import { DiskFileSystemAdapter } from '../fs/disk-fs.js';
import type { FileSystemAdapter } from '../fs/file-system-adapter.js';
import type { RegistryReferenceItem } from '../compiler/dependency-graph.js';
import type { CompiledRegistryResult } from '../compiler/types.js';
import { DEPENDENCY_GRAPH_FILES, isDependencyGraphArtifact, writeDependencyGraphArtifact } from './dependency-graph-artifacts.js';
import { readRegistrySnapshot } from './read-registry-snapshot.js';
import {
    INDEX_FILENAME,
    MANIFEST_FILENAME,
    SBOM_FILENAME,
    isRegistryItemEntry,
} from './snapshot-contract.js';
import { REGISTRY_PREVIOUS_DIRECTORY, isMissingPath, withRegistrySnapshot } from './snapshot-publication.js';

export { INDEX_FILENAME, MANIFEST_FILENAME, SBOM_FILENAME } from './snapshot-contract.js';

export interface EmitOptions {
    spaces?: number;
}

export interface EmitResult {
    writtenCount: number;
    cleanedCount: number;
}

export class DiskEmitter {
    constructor(private fs: FileSystemAdapter) {}

    public async emit(
        result: CompiledRegistryResult,
        outputDir: string,
        options: EmitOptions = {},
    ): Promise<EmitResult> {
        const { emitted } = await this.build(outputDir, async () => result, options);
        return emitted;
    }

    public async build(
        outputDir: string,
        compile: (directory: string) => Promise<CompiledRegistryResult>,
        options: EmitOptions & {
            onPublished?: (result: CompiledRegistryResult, emitted: EmitResult, directory: string) => Promise<void>;
        } = {},
    ): Promise<{ result: CompiledRegistryResult; emitted: EmitResult }> {
        return withRegistrySnapshot(this.fs, outputDir, async (transactionDir, outputDir) => {
            const { result, emitted } = await this.publishCandidate(transactionDir, outputDir, async (candidateDir, hadPrevious) => {
                const result = await compile(outputDir);
                const spaces = options.spaces ?? 2;
                const files = new Map<string, unknown>(
                    Array.from(result.items, ([name, item]) => [`${name}.json`, item]),
                );
                files.set(INDEX_FILENAME, result.index);
                files.set(MANIFEST_FILENAME, result.manifest);
                files.set(SBOM_FILENAME, result.sbom);

                for (const [name, data] of files) {
                    const filename = await this.unoccupiedCandidatePath(candidateDir, name);
                    await this.fs.writeJson(filename, data, { spaces });
                }
                await readRegistrySnapshot(this.fs, candidateDir);

                let cleanedCount = 0;
                let writtenCount = files.size;
                if (hadPrevious) {
                    const entries = await this.fs.readdir(outputDir, { withFileTypes: true });
                    for (const entry of entries) {
                        if (files.has(entry.name)) {
                            if (!entry.isFile()) {
                                throw new Error(`Registry output file conflicts with an existing entry: ${path.join(outputDir, entry.name)}`);
                            }
                            continue;
                        }
                        const candidatePath = await this.unoccupiedCandidatePath(candidateDir, entry.name);
                        if (isRegistryItemEntry(entry, files.keys())) {
                            cleanedCount++;
                            continue;
                        }
                        if (entry.isFile() && isDependencyGraphArtifact(entry.name)) {
                            await writeDependencyGraphArtifact(this.fs, candidateDir, entry.name, result.index.items);
                            writtenCount++;
                            continue;
                        }
                        await this.copyEntry(outputDir, entry.name, candidatePath);
                    }
                }
                return { result, emitted: { writtenCount, cleanedCount } };
            });
            await options.onPublished?.(result, emitted, outputDir);
            return { result, emitted };
        });
    }

    public async publishDependencyGraphs(
        outputDir: string,
        validate: (directory: string) => Promise<RegistryReferenceItem[] | undefined>,
    ): Promise<string | undefined> {
        return withRegistrySnapshot(this.fs, outputDir, async (transactionDir, directory) => {
            const items = await validate(directory);
            if (!items) return undefined;
            const entries = await this.fs.readdir(directory, { withFileTypes: true });
            for (const entry of entries) {
                if (isDependencyGraphArtifact(entry.name) && !entry.isFile()) {
                    throw new Error(`Dependency graph file conflicts with an existing entry: ${path.join(directory, entry.name)}`);
                }
            }

            return this.publishCandidate(transactionDir, directory, async candidateDir => {
                for (const entry of entries) {
                    if (!isDependencyGraphArtifact(entry.name)) {
                        const candidatePath = await this.unoccupiedCandidatePath(candidateDir, entry.name);
                        await this.copyEntry(directory, entry.name, candidatePath);
                    }
                }
                for (const name of DEPENDENCY_GRAPH_FILES) {
                    await this.unoccupiedCandidatePath(candidateDir, name);
                }
                for (const name of DEPENDENCY_GRAPH_FILES) {
                    await writeDependencyGraphArtifact(this.fs, candidateDir, name, items);
                }
                return directory;
            });
        });
    }

    private async unoccupiedCandidatePath(directory: string, name: string): Promise<string> {
        const filename = path.join(directory, name);
        try {
            await this.fs.lstat(filename);
        } catch (error) {
            if (isMissingPath(error)) return filename;
            throw error;
        }
        throw new Error(`Registry candidate path conflicts with an existing entry: ${filename}`);
    }

    private async copyEntry(sourceDir: string, name: string, target: string): Promise<void> {
        await this.fs.copy(path.join(sourceDir, name), target, { verbatimSymlinks: true });
    }

    private async publishCandidate<T>(
        transactionDir: string,
        outputDir: string,
        stage: (candidateDir: string, hadPrevious: boolean) => Promise<T>,
    ): Promise<T> {
        const candidateDir = path.join(transactionDir, 'candidate');
        const previousDir = path.join(transactionDir, REGISTRY_PREVIOUS_DIRECTORY);
        await this.fs.remove(candidateDir);
        await this.fs.remove(previousDir);

        try {
            const hadPrevious = await this.fs.pathExists(outputDir);
            const result = await stage(candidateDir, hadPrevious);
            const currentDir = this.currentWorkingDirectoryInside(outputDir);
            if (currentDir) {
                this.switchCurrentDirectory(outputDir, candidateDir, previousDir, currentDir);
            } else {
                await this.switchDirectories(outputDir, candidateDir, previousDir, hadPrevious);
            }
            await this.cleanPrivateDirectory(previousDir);
            return result;
        } finally {
            await this.cleanPrivateDirectory(candidateDir);
        }
    }

    private currentWorkingDirectoryInside(directory: string): string | undefined {
        if (!(this.fs instanceof DiskFileSystemAdapter)) return undefined;
        const current = process.cwd();
        const relative = path.relative(directory, current);
        if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) return undefined;
        if (!isMainThread) throw new Error(`Publishing a Registry in the working directory requires the main thread: ${directory}`);
        return current;
    }

    private async switchDirectories(
        output: string,
        candidate: string,
        previous: string,
        hadPrevious: boolean,
    ): Promise<void> {
        if (hadPrevious) await this.fs.rename(output, previous);
        try {
            await this.fs.rename(candidate, output);
        } catch (error) {
            if (hadPrevious) {
                try {
                    await this.fs.rename(previous, output);
                } catch (rollbackError) {
                    throw publicationRollbackError(output, error, rollbackError);
                }
            }
            throw error;
        }
    }

    private switchCurrentDirectory(output: string, candidate: string, previous: string, cwd: string): void {
        // Windows 锁定进程的当前工作目录。同步切换可在同一轮事件循环内恢复当前路径。
        process.chdir(path.dirname(output));
        try {
            renameSync(output, previous);
            try {
                renameSync(candidate, output);
            } catch (error) {
                try {
                    renameSync(previous, output);
                } catch (rollbackError) {
                    throw publicationRollbackError(output, error, rollbackError);
                }
                throw error;
            }
        } finally {
            if (existsSync(cwd)) process.chdir(cwd);
        }
    }

    private async cleanPrivateDirectory(directory: string): Promise<void> {
        try {
            await this.fs.remove(directory);
        } catch (error) {
            console.warn(`[DiskEmitter] Could not clean ${directory}:`, error);
        }
    }
}

function publicationRollbackError(output: string, error: unknown, rollbackError: unknown): AggregateError {
    return new AggregateError([error, rollbackError], `Registry publication and rollback failed: ${output}`, {
        cause: rollbackError,
    });
}
