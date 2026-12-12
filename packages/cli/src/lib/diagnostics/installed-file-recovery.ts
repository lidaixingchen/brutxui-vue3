import path from 'path';
import { resolveInstalledFile } from '../component-files.js';
import { getInstalledComponentIdentity, getInstalledSnapshotPath, type BaselineRecovery } from '../manifest.js';
import { BaselineProvider } from '../merge/baseline-provider.js';
import { withRegistryOperationCache } from '../storage/cache-storage.js';
import type { BrutxManifest, InstalledComponentManifest, RegistryItem } from '../types.js';
import type { DiagnosticContext } from './types.js';
import { readRepairTarget } from './repair-targets.js';

export interface InstalledLocalSource {
    readonly owner: string;
    readonly content: string | undefined;
}

const recoveries = new WeakMap<DiagnosticContext, InstalledFileRecovery>();

export function getInstalledFileRecovery(ctx: DiagnosticContext): InstalledFileRecovery {
    const cached = recoveries.get(ctx);
    if (cached) return cached;
    const recovery = new InstalledFileRecovery(ctx, new Map());
    recoveries.set(ctx, recovery);
    return recovery;
}

export function reuseInstalledRecoveryRegistry(previous: DiagnosticContext, current: DiagnosticContext): void {
    const recovery = recoveries.get(previous);
    if (recovery) recoveries.set(current, recovery.withContext(current));
}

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
    })).sort((left, right) => left.name.localeCompare(right.name));
}

export class InstalledFileRecovery {
    private readonly baselines: BaselineProvider;
    private readonly owners = new Map<string, InstalledComponentManifest[]>();
    private readonly observations = new Map<string, ReturnType<typeof readRepairTarget>>();
    private readonly baselineReads = new Map<string, Promise<Awaited<ReturnType<BaselineProvider['getComponentBaseline']>>>>();

    constructor(
        private readonly ctx: Pick<DiagnosticContext, 'cwd' | 'fs' | 'projectContext' | 'manifest' | 'offline'>,
        private readonly registryItems?: Map<string, Promise<RegistryItem>>,
    ) {
        this.baselines = new BaselineProvider(registryItems ? {
            itemFetcher: (name, source, useCache) => {
                const key = JSON.stringify([name, source, useCache]);
                const previous = registryItems.get(key);
                if (previous) return previous;
                const client = this.ctx.projectContext.getRegistryClient({ offline: this.ctx.offline });
                const item = client.fetchItem(name, { sourceOverride: source, useCache });
                registryItems.set(key, item);
                return item;
            },
        } : undefined);
        for (const entry of Object.values(ctx.manifest?.components ?? {})) {
            for (const file of new Set([...entry.files, ...Object.keys(entry.mergeConflicts ?? {})].map(file => this.relative(file)))) {
                const owners = this.owners.get(file) ?? [];
                owners.push(entry);
                this.owners.set(file, owners);
            }
        }
    }

    withContext(ctx: DiagnosticContext): InstalledFileRecovery {
        return new InstalledFileRecovery(ctx, this.registryItems);
    }

    relative(filePath: string): string {
        return this.ctx.projectContext.toRelativePosixPath(resolveInstalledFile(this.ctx, filePath));
    }

    private async readFile(filePath: string): Promise<string | undefined> {
        await this.ctx.projectContext.assertSafePath(filePath);
        if (await this.ctx.fs.pathExists(filePath)) return await this.ctx.fs.readFile(filePath, 'utf-8');
    }

    observeTarget(file: string): ReturnType<typeof readRepairTarget> {
        const cached = this.observations.get(file);
        if (cached) return cached;
        const filePath = resolveInstalledFile(this.ctx, file);
        const observation = this.ctx.projectContext.assertSafePath(filePath).then(() => readRepairTarget(filePath, this.ctx.fs));
        this.observations.set(file, observation);
        return observation;
    }

    async observe(file: string): Promise<string | undefined> {
        return (await this.observeTarget(file)).content;
    }

    private getBaseline(entry: InstalledComponentManifest) {
        const cached = this.baselineReads.get(entry.name);
        if (cached) return cached;
        const paths = entry.files.map(file => this.relative(file));
        const baseline = withRegistryOperationCache(true, () => this.baselines.getComponentBaseline(this.ctx.projectContext, entry.name, {
            installedManifest: this.ctx.manifest,
            offline: this.ctx.offline,
            repairPaths: new Set(paths.filter(file => entry.installedFiles?.[file] === 'baseline')),
        }));
        this.baselineReads.set(entry.name, baseline);
        return baseline;
    }

    async expected(file: string): Promise<{ content?: string; reason?: string; localSources: InstalledLocalSource[] }> {
        const localSources: InstalledLocalSource[] = [];
        if (this.owners.get(file)?.some(entry => Object.keys(entry.mergeConflicts ?? {}).some(path => this.relative(path) === file))) {
            return { reason: 'Resolve the pending merge conflict before restoring this file.', localSources };
        }
        return { ...await this.readRecordedContents(file, undefined, localSources), localSources };
    }

    async localSourceMatches(file: string, source: InstalledLocalSource): Promise<boolean> {
        const entry = this.owners.get(file)?.find(owner => owner.name === source.owner);
        if (!entry) return false;
        const format = entry.installedFiles?.[file];
        if (format === 'snapshot') {
            return await this.readFile(getInstalledSnapshotPath(this.ctx.cwd, file)) === source.content;
        }
        if (format === 'baseline') {
            const reader = this.baselines.localBaselines(this.ctx.projectContext, entry);
            return await reader.read(file) === source.content;
        }
        return false;
    }

    async readRecordedContents(
        file: string,
        plannedBaselines?: readonly BaselineRecovery[],
        localSources?: InstalledLocalSource[],
    ): Promise<{ content?: string; reason?: string }> {
        const owners = this.owners.get(file) ?? [];
        const candidates = new Set<string>();
        let detail: string | undefined;
        for (const entry of owners) {
            const source = entry.installedFiles?.[file];
            try {
                if (source === 'snapshot') {
                    const content = await this.readFile(getInstalledSnapshotPath(this.ctx.cwd, file));
                    localSources?.push({ owner: entry.name, content });
                    if (content !== undefined) candidates.add(content);
                } else if (source === 'baseline') {
                    const recovered = plannedBaselines?.find(baseline => baseline.componentName === entry.name)
                        ?.files.find(baseline => baseline.relativePath === file);
                    if (recovered) {
                        candidates.add(recovered.content);
                    } else {
                        const baseline = await this.getBaseline(entry);
                        const content = baseline.files.get(file);
                        const fromRegistry = baseline.recovery?.files.some(item => item.relativePath === file);
                        localSources?.push({ owner: entry.name, content: fromRegistry ? undefined : content });
                        if (content !== undefined) candidates.add(content);
                        else detail ??= baseline.fileErrors?.get(file) ?? baseline.message;
                    }
                }
            } catch (error) {
                if (source === 'snapshot' || source === 'baseline') {
                    localSources?.push({ owner: entry.name, content: undefined });
                }
                detail ??= error instanceof Error ? error.message : String(error);
            }
        }
        if (candidates.size === 1) return { content: [...candidates][0] };
        return { reason: candidates.size > 1 ? 'Installed file owners record different contents.' : detail ?? 'The original installed contents are unavailable.' };
    }
}
