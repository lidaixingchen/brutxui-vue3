import path from 'path';
import { resolveInstalledFile } from '../component-files.js';
import { getInstalledComponentIdentity, getInstalledSnapshotPath, hashInstalledContents } from '../manifest.js';
import { BaselineProvider } from '../merge/baseline-provider.js';
import { withRegistryOperationCache } from '../storage/cache-storage.js';
import type { BrutxManifest, InstalledComponentManifest } from '../types.js';
import type { DiagnosticContext } from './types.js';

export function getInstalledFileOwnerState(manifest: BrutxManifest | null, cwd: string, filePath: string) {
    const relativePath = path.relative(cwd, filePath).split(path.sep).join('/');
    return Object.values(manifest?.components ?? {}).filter(entry =>
        entry.files.some(file => resolveInstalledFile({ cwd }, file) === filePath)
        || Object.keys(entry.mergeConflicts ?? {}).some(file => resolveInstalledFile({ cwd }, file) === filePath),
    ).map(entry => ({
        name: entry.name,
        identity: getInstalledComponentIdentity(entry),
        source: entry.installedFiles?.[relativePath],
        baseline: entry.baselines?.[relativePath],
        registryBaseline: entry.baselineSources?.[relativePath],
        projection: entry.baselineProjections?.[relativePath],
        installedContentHash: entry.installedFiles?.[relativePath] ? undefined : entry.installedContentHash,
    })).sort((left, right) => left.name.localeCompare(right.name));
}

export class InstalledFileRecovery {
    private readonly baselines = new BaselineProvider();
    private readonly owners = new Map<string, InstalledComponentManifest[]>();
    private readonly observations = new Map<string, Promise<string | undefined>>();
    private readonly baselineReads = new Map<string, Promise<Awaited<ReturnType<BaselineProvider['getComponentBaseline']>>>>();
    private readonly legacyReads = new Map<string, Promise<Map<string, string>>>();

    constructor(private readonly ctx: Pick<DiagnosticContext, 'cwd' | 'fs' | 'projectContext' | 'manifest' | 'offline'>) {
        for (const entry of Object.values(ctx.manifest?.components ?? {})) {
            for (const file of new Set([...entry.files, ...Object.keys(entry.mergeConflicts ?? {})].map(file => this.relative(file)))) {
                const owners = this.owners.get(file) ?? [];
                owners.push(entry);
                this.owners.set(file, owners);
            }
        }
    }

    relative(filePath: string): string {
        return this.ctx.projectContext.toRelativePosixPath(resolveInstalledFile(this.ctx, filePath));
    }

    private async readFile(filePath: string): Promise<string | undefined> {
        await this.ctx.projectContext.assertSafePath(filePath);
        if (await this.ctx.fs.pathExists(filePath)) return await this.ctx.fs.readFile(filePath, 'utf-8');
    }

    observe(file: string): Promise<string | undefined> {
        const cached = this.observations.get(file);
        if (cached) return cached;
        const observation = this.readFile(resolveInstalledFile(this.ctx, file));
        this.observations.set(file, observation);
        return observation;
    }

    private getBaseline(entry: InstalledComponentManifest) {
        const cached = this.baselineReads.get(entry.name);
        if (cached) return cached;
        const paths = entry.files.map(file => this.relative(file));
        const baseline = withRegistryOperationCache(true, () => this.baselines.getComponentBaseline(this.ctx.projectContext, entry.name, {
            installedManifest: this.ctx.manifest,
            offline: this.ctx.offline,
            repairPaths: new Set(paths.filter(file => entry.installedFiles?.[file] !== 'snapshot')),
        }));
        this.baselineReads.set(entry.name, baseline);
        return baseline;
    }

    private readLegacy(entry: InstalledComponentManifest): Promise<Map<string, string>> {
        const cached = this.legacyReads.get(entry.name);
        if (cached) return cached;
        const read = this.proveLegacyContents(entry);
        this.legacyReads.set(entry.name, read);
        return read;
    }

    private async proveLegacyContents(entry: InstalledComponentManifest): Promise<Map<string, string>> {
        const files = new Map<string, string>();
        if (!entry.installedContentHash || entry.pendingFiles?.length || entry.mergeConflicts) return files;
        const paths = entry.files.map(file => this.relative(file));
        const baseline = await this.getBaseline(entry);
        const observed = await Promise.all(paths.map(file => this.observe(file).catch(() => undefined)));
        const stored = await Promise.all(paths.map(file => entry.installedFiles?.[file] === 'snapshot'
            ? this.readFile(getInstalledSnapshotPath(this.ctx.cwd, file)).catch(() => undefined)
            : baseline.files.get(file)));
        const baselineFirst = stored.map((content, index) => content ?? observed[index]);
        const diskFirst = observed.map((content, index) => content ?? stored[index]);
        for (const candidate of [baselineFirst, diskFirst]) {
            if (candidate.every(content => content !== undefined) && hashInstalledContents(candidate) === entry.installedContentHash) {
                return new Map(paths.map((file, index) => [file, candidate[index]]));
            }
        }
        return files;
    }

    async expected(file: string): Promise<{ content?: string; reason?: string }> {
        if (this.owners.get(file)?.some(entry => Object.keys(entry.mergeConflicts ?? {}).some(path => this.relative(path) === file))) {
            return { reason: 'Resolve the pending merge conflict before restoring this file.' };
        }
        return await this.readRecordedContents(file);
    }

    async readRecordedContents(file: string): Promise<{ content?: string; reason?: string }> {
        const owners = this.owners.get(file) ?? [];
        const sources = owners.filter(entry => entry.installedFiles?.[file] !== undefined);
        const candidates = new Set<string>();
        let detail: string | undefined;
        for (const entry of sources.length ? sources : owners) {
            try {
                if (!sources.length) {
                    const content = (await this.readLegacy(entry)).get(file);
                    if (content !== undefined) candidates.add(content);
                } else if (entry.installedFiles?.[file] === 'snapshot') {
                    const content = await this.readFile(getInstalledSnapshotPath(this.ctx.cwd, file));
                    if (content !== undefined) candidates.add(content);
                } else {
                    const baseline = await this.getBaseline(entry);
                    const content = baseline.files.get(file);
                    if (content !== undefined) candidates.add(content);
                    else detail ??= baseline.fileErrors?.get(file) ?? baseline.message;
                }
            } catch (error) {
                detail ??= error instanceof Error ? error.message : String(error);
            }
        }
        if (candidates.size === 1) return { content: [...candidates][0] };
        return { reason: candidates.size > 1 ? 'Installed file owners record different contents.' : detail ?? 'The original installed contents are unavailable.' };
    }
}
