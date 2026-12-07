import path from 'path';
import { isDeepStrictEqual } from 'node:util';
import { DiskFileSystemAdapter, type FileSystemAdapter } from './fs/index.js';
import { MANIFEST_VERSION } from './types.js';
import type { BaselineRegistrySelection, BrutxManifest, InstalledComponentManifest, InstalledFileSource, NpmDependencyTarget, NpmDependencyWorkspace, RegistryItem } from './types.js';
import { FileTransaction } from './file-transaction.js';
import { resolveInstalledFile } from './component-files.js';

const defaultDiskFs = new DiskFileSystemAdapter();

export const MANIFEST_RELATIVE_PATH = '.brutx/manifest.json';
export const BASELINES_DIR_RELATIVE_PATH = '.brutx/baselines';
const INSTALLED_FILES_DIR_RELATIVE_PATH = '.brutx/installed';
export const GITATTRIBUTES_RELATIVE_PATH = '.brutx/.gitattributes';

const COMPONENT_CATEGORIES: Array<NonNullable<RegistryItem['category']>> = [
    'action',
    'data-display',
    'feedback',
    'form',
    'layout',
    'marketing',
    'navigation',
    'overlay',
    'utility',
    'visual-effect',
    'marketing',
];

export interface InstalledManifestEntryInput {
    item: RegistryItem;
    registrySource: string;
    registryBaseSource?: string;
    files: string[];
    version?: string;
    baselines?: Record<string, string>;
    pendingFiles?: string[];
    mergeConflicts?: InstalledComponentManifest['mergeConflicts'];
    acceptedDeletions?: InstalledComponentManifest['acceptedDeletions'];
    pendingNpmDependencies?: string[];
    baselineSources?: Record<string, BaselineRegistrySelection>;
    baselineProjections?: InstalledComponentManifest['baselineProjections'];
    refreshedBaselinePaths?: ReadonlySet<string>;
}

type InstalledRegistrySelection = Pick<InstalledManifestEntryInput, 'item' | 'registrySource' | 'registryBaseSource' | 'version'>;
export type RegistrySelectionUpdate = InstalledRegistrySelection & Pick<InstalledComponentManifest, 'installedAt' | 'pendingNpmDependencies'>;
export interface NpmDependencyRegistration {
    targets: NpmDependencyTarget[];
    workspace: NpmDependencyWorkspace;
}

export type PendingNpmInstallState = Pick<InstalledComponentManifest, 'pendingNpmDependencies' | 'pendingNpmDependencyTargets'>;

export type InstalledComponentIdentity = Pick<
    InstalledComponentManifest, 'installedAt' | 'version' | 'registrySource' | 'registryBaseSource' | 'mergeConflicts' | 'acceptedDeletions' | 'npmDependencyTargets' | 'npmDependencyWorkspace'
> & PendingNpmInstallState;

export function getInstalledComponentIdentity(entry?: InstalledComponentManifest): InstalledComponentIdentity | null {
    if (!entry) return null;
    const { installedAt, version, registrySource, registryBaseSource, mergeConflicts, acceptedDeletions, npmDependencyTargets, npmDependencyWorkspace, pendingNpmDependencies, pendingNpmDependencyTargets } = entry;
    return {
        installedAt, version, registrySource, registryBaseSource,
        ...(mergeConflicts ? { mergeConflicts } : {}),
        ...(acceptedDeletions ? { acceptedDeletions } : {}),
        ...(npmDependencyTargets ? { npmDependencyTargets } : {}),
        ...(npmDependencyWorkspace ? { npmDependencyWorkspace } : {}),
        ...(pendingNpmDependencies ? { pendingNpmDependencies } : {}),
        ...(pendingNpmDependencyTargets ? { pendingNpmDependencyTargets } : {}),
    };
}

export function assertInstalledComponentIdentity(
    manifest: BrutxManifest | null,
    componentName: string,
    expected: InstalledComponentIdentity | null,
): void {
    const current = manifest?.components[componentName];
    const matches = expected
        ? current?.installedAt === expected.installedAt
            && current.version === expected.version
            && current.registrySource === expected.registrySource
            && current.registryBaseSource === expected.registryBaseSource
            && isDeepStrictEqual(current.mergeConflicts, expected.mergeConflicts)
            && isDeepStrictEqual(current.acceptedDeletions, expected.acceptedDeletions)
            && isDeepStrictEqual(current.npmDependencyTargets, expected.npmDependencyTargets)
            && isDeepStrictEqual(current.npmDependencyWorkspace, expected.npmDependencyWorkspace)
            && isDeepStrictEqual(current.pendingNpmDependencies, expected.pendingNpmDependencies)
            && isDeepStrictEqual(current.pendingNpmDependencyTargets, expected.pendingNpmDependencyTargets)
        : current === undefined;
    if (!matches) {
        throw new Error(`Installed component "${componentName}" changed during merge planning. Run the merge again.`);
    }
}

export interface BaselineRecovery {
    componentName: string;
    installedAt: string;
    identity?: InstalledComponentIdentity;
    files: readonly { relativePath: string; content: string }[];
}

interface ManifestWriteOptions {
    transaction?: FileTransaction;
    registrySelections?: readonly RegistrySelectionUpdate[];
    baselineRecoveries?: readonly BaselineRecovery[];
    npmInstallStates?: ReadonlyMap<string, PendingNpmInstallState>;
    npmDependencyRegistrations?: ReadonlyMap<string, NpmDependencyRegistration>;
    installedFileContents?: ReadonlyMap<string, string>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeFileKeys<T>(record: Readonly<Record<string, T>>): Record<string, T> {
    const normalized: Record<string, T> = Object.create(null);
    for (const [file, value] of Object.entries(record)) normalized[file.replace(/\\/g, '/')] = value;
    return normalized;
}

function assertStringArray(value: unknown, field: string): asserts value is string[] {
    if (!Array.isArray(value) || value.some(entry => typeof entry !== 'string')) {
        throw new Error(`Invalid manifest: "${field}" must be an array of strings.`);
    }
}

function assertCategory(value: unknown, componentName: string): asserts value is RegistryItem['category'] {
    if (value !== undefined && (typeof value !== 'string' || !COMPONENT_CATEGORIES.includes(value as NonNullable<RegistryItem['category']>))) {
        throw new Error(`Invalid manifest entry for "${componentName}": "category" must be one of: ${COMPONENT_CATEGORIES.join(', ')}.`);
    }
}

function validateManifestEntry(value: unknown, componentName: string): InstalledComponentManifest {
    if (!isRecord(value)) {
        throw new Error(`Invalid manifest entry for "${componentName}": expected an object.`);
    }

    if (value.name !== componentName) {
        throw new Error(`Invalid manifest entry for "${componentName}": name mismatch.`);
    }

    const registrySource = value.registrySource;
    if (typeof registrySource !== 'string' || registrySource.length === 0) {
        throw new Error(`Invalid manifest entry for "${componentName}": "registrySource" must be a non-empty string.`);
    }

    const registryBaseSource = value.registryBaseSource;
    if (registryBaseSource !== undefined && (typeof registryBaseSource !== 'string' || registryBaseSource.length === 0)) {
        throw new Error(`Invalid manifest entry for "${componentName}": "registryBaseSource" must be a non-empty string when provided.`);
    }

    const integrity = value.integrity;
    if (typeof integrity !== 'string' || integrity.length === 0) {
        throw new Error(`Invalid manifest entry for "${componentName}": "integrity" must be a non-empty string.`);
    }

    const installedAt = value.installedAt;
    if (typeof installedAt !== 'string' || installedAt.length === 0) {
        throw new Error(`Invalid manifest entry for "${componentName}": "installedAt" must be a non-empty string.`);
    }

    assertStringArray(value.files, `${componentName}.files`);
    assertStringArray(value.dependencies, `${componentName}.dependencies`);
    const registryDependencies = value.registryDependencies;
    assertStringArray(registryDependencies, `${componentName}.registryDependencies`);
    assertCategory(value.category, componentName);
    const examples = value.examples ?? [];
    assertStringArray(examples, `${componentName}.examples`);

    const status = value.status;
    if (status !== undefined && status !== 'stable' && status !== 'legacy' && status !== 'deprecated') {
        throw new Error(`Invalid manifest entry for "${componentName}": "status" must be one of: stable, legacy, deprecated.`);
    }

    const replacement = value.replacement;
    if (replacement !== undefined && (typeof replacement !== 'string' || replacement.length === 0)) {
        throw new Error(`Invalid manifest entry for "${componentName}": "replacement" must be a non-empty string when provided.`);
    }

    const installedFileSources = value.installedFiles;
    if (installedFileSources !== undefined && (!isRecord(installedFileSources) || Object.values(installedFileSources).some(source =>
        source !== 'baseline' && source !== 'snapshot' && source !== 'unavailable',
    ))) {
        throw new Error(`Invalid manifest entry for "${componentName}": "installedFiles" must record an installed content source for each path.`);
    }

    let installedFiles: InstalledComponentManifest['installedFiles'];
    if (installedFileSources) {
        const recorded = normalizeFileKeys(installedFileSources as Record<string, InstalledFileSource>);
        installedFiles = Object.create(null) as Record<string, InstalledFileSource>;
        for (const file of value.files) {
            const key = file.replace(/\\/g, '/');
            installedFiles[key] = recorded[key] ?? 'unavailable';
        }
    }

    const version = value.version;
    if (version !== undefined && (typeof version !== 'string' || version.length === 0)) {
        throw new Error(`Invalid manifest entry for "${componentName}": "version" must be a non-empty string when provided.`);
    }

    const baselines = value.baselines;
    if (baselines !== undefined && (!isRecord(baselines) || Object.values(baselines).some(v => typeof v !== 'string'))) {
        throw new Error(`Invalid manifest entry for "${componentName}": "baselines" must be an object with string values.`);
    }

    const pendingFiles = value.pendingFiles;
    if (pendingFiles !== undefined) assertStringArray(pendingFiles, `${componentName}.pendingFiles`);
    const acceptedDeletions = value.acceptedDeletions;
    if (acceptedDeletions !== undefined && (!isRecord(acceptedDeletions)
        || Object.values(acceptedDeletions).some(content => typeof content !== 'string'))) {
        throw new Error(`Invalid manifest entry for "${componentName}": "acceptedDeletions" must record upstream contents for each path.`);
    }
    const mergeConflicts = value.mergeConflicts;
    if (mergeConflicts !== undefined && (!isRecord(mergeConflicts) || Object.values(mergeConflicts).some(conflict =>
        !isRecord(conflict) || (conflict.kind !== 'markers' && conflict.kind !== 'deleted')
            || (conflict.upstream !== undefined && typeof conflict.upstream !== 'string'),
    ))) {
        throw new Error(`Invalid manifest entry for "${componentName}": "mergeConflicts" must record a conflict kind for each path.`);
    }
    const npmDependencyTargets = value.npmDependencyTargets;
    if (npmDependencyTargets !== undefined && (!Array.isArray(npmDependencyTargets) || !npmDependencyTargets.length
        || npmDependencyTargets.some(target => !isRecord(target) || typeof target.path !== 'string' || !target.path
            || (target.packageName !== undefined && (typeof target.packageName !== 'string' || !target.packageName))))) {
        throw new Error(`Invalid manifest entry for "${componentName}": "npmDependencyTargets" must record workspace package paths.`);
    }
    let npmDependencyWorkspace: NpmDependencyWorkspace | undefined;
    const workspace = value.npmDependencyWorkspace;
    if (npmDependencyTargets && workspace === undefined) {
        throw new Error(`Invalid manifest entry for "${componentName}": restore "npmDependencyWorkspace" with the original workspace root path relative to the project and its package name, if named, before retrying the registered dependency targets.`);
    }
    if (workspace !== undefined) {
        if (!npmDependencyTargets || !isRecord(workspace) || typeof workspace.path !== 'string'
            || !/^(?:\.|\.\.(?:\/\.\.)*)$/.test(workspace.path)
            || (workspace.packageName !== undefined && (typeof workspace.packageName !== 'string' || !workspace.packageName))) {
            throw new Error(`Invalid manifest entry for "${componentName}": "npmDependencyWorkspace" must identify the workspace root relative to the project.`);
        }
        if (npmDependencyTargets.some(target => target.path === '.' && target.packageName !== workspace.packageName)) {
            throw new Error(`Invalid manifest entry for "${componentName}": set the root target's "packageName" in "npmDependencyTargets" to match "npmDependencyWorkspace" before retrying.`);
        }
        if (workspace.pendingOnly !== undefined && workspace.pendingOnly !== true) {
            throw new Error(`Invalid manifest entry for "${componentName}": "npmDependencyWorkspace.pendingOnly" must be true when provided.`);
        }
        npmDependencyWorkspace = {
            path: workspace.path,
            ...(workspace.packageName ? { packageName: workspace.packageName } : {}),
            ...(workspace.pendingOnly ? { pendingOnly: true } : {}),
        };
    }
    const pendingNpmDependencies = value.pendingNpmDependencies;
    if (pendingNpmDependencies !== undefined) assertStringArray(pendingNpmDependencies, `${componentName}.pendingNpmDependencies`);
    const pendingNpmDependencyTargets = value.pendingNpmDependencyTargets;
    if (pendingNpmDependencyTargets !== undefined) {
        if (!isRecord(pendingNpmDependencyTargets)) {
            throw new Error(`Invalid manifest entry for "${componentName}": "pendingNpmDependencyTargets" must be an object.`);
        }
        for (const targets of Object.values(pendingNpmDependencyTargets)) {
            assertStringArray(targets, `${componentName}.pendingNpmDependencyTargets`);
        }
    }
    const baselineSources = value.baselineSources;
    if (baselineSources !== undefined && (!isRecord(baselineSources) || Object.values(baselineSources).some(source =>
        !isRecord(source) || typeof source.registrySource !== 'string' || typeof source.integrity !== 'string'
        || (source.version !== undefined && typeof source.version !== 'string')
        || (source.registryBaseSource !== undefined && typeof source.registryBaseSource !== 'string')
    ))) {
        throw new Error(`Invalid manifest entry for "${componentName}": "baselineSources" must record a registry selection for each path.`);
    }
    const baselineProjections = value.baselineProjections;
    if (baselineProjections !== undefined && (!isRecord(baselineProjections) || Object.values(baselineProjections).some(projection =>
        !isRecord(projection) || typeof projection.registryPath !== 'string'
        || (projection.imports !== undefined && (!isRecord(projection.imports)
            || Object.values(projection.imports).some(specifier => typeof specifier !== 'string'))),
    ))) {
        throw new Error(`Invalid manifest entry for "${componentName}": "baselineProjections" must record registry paths and import mappings.`);
    }

    return {
        name: value.name,
        registrySource,
        registryBaseSource,
        integrity,
        ...(installedFiles ? { installedFiles } : {}),
        version,
        installedAt,
        files: value.files,
        dependencies: value.dependencies,
        registryDependencies,
        category: value.category,
        examples,
        status,
        replacement,
        baselines: baselines ? normalizeFileKeys(baselines as Record<string, string>) : undefined,
        ...(pendingFiles?.length ? { pendingFiles } : {}),
        ...(mergeConflicts ? { mergeConflicts: mergeConflicts as InstalledComponentManifest['mergeConflicts'] } : {}),
        ...(acceptedDeletions ? { acceptedDeletions: normalizeFileKeys(acceptedDeletions as Record<string, string>) } : {}),
        ...(npmDependencyTargets ? { npmDependencyTargets: npmDependencyTargets as InstalledComponentManifest['npmDependencyTargets'] } : {}),
        ...(npmDependencyWorkspace ? { npmDependencyWorkspace } : {}),
        ...(pendingNpmDependencies?.length ? { pendingNpmDependencies } : {}),
        ...(pendingNpmDependencyTargets ? { pendingNpmDependencyTargets: pendingNpmDependencyTargets as Record<string, string[]> } : {}),
        ...(baselineSources ? { baselineSources: normalizeFileKeys(baselineSources as Record<string, BaselineRegistrySelection>) } : {}),
        ...(baselineProjections ? { baselineProjections: normalizeFileKeys(baselineProjections as NonNullable<InstalledComponentManifest['baselineProjections']>) } : {}),
    };
}

function validateManifest(value: unknown): BrutxManifest {
    if (!isRecord(value)) {
        throw new Error('Invalid manifest: expected an object.');
    }

    if (value.version !== MANIFEST_VERSION) {
        throw new Error('Invalid manifest: unsupported version.');
    }

    if (!isRecord(value.components)) {
        throw new Error('Invalid manifest: "components" must be an object.');
    }

    const manifest = createEmptyManifest();
    for (const [componentName, entry] of Object.entries(value.components)) {
        manifest.components[componentName] = validateManifestEntry(entry, componentName);
    }
    return manifest;
}

function createEmptyManifest(): BrutxManifest {
    return {
        version: MANIFEST_VERSION,
        components: Object.create(null),
    };
}

function toPortableRelativePath(cwd: string, filePath: string): string {
    // 防御性校验：相对路径会基于 process.cwd() 解析，写入 manifest 后 doctor 重算路径
    // 会定位错误文件或误报漂移，故在此直接拦截
    if (!path.isAbsolute(filePath)) {
        throw new Error(`Expected an absolute file path, got: ${filePath}`);
    }
    return path.relative(cwd, filePath).split(path.sep).join('/');
}

export function getManifestPath(cwd: string): string {
    return path.join(cwd, MANIFEST_RELATIVE_PATH);
}

export async function readManifest(cwd: string, fsAdapter: FileSystemAdapter = defaultDiskFs): Promise<BrutxManifest | null> {
    const manifestPath = getManifestPath(cwd);
    const exists = await fsAdapter.pathExists(manifestPath);

    if (!exists) {
        return null;
    }

    try {
        const data = await fsAdapter.readJson(manifestPath);
        return validateManifest(data);
    } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        const wrapped = new Error(`Failed to read manifest at ${manifestPath}: ${detail}`);
        if (error instanceof Error && 'code' in error) {
            (wrapped as Error & { code?: unknown }).code = (error as Error & { code?: unknown }).code;
        }
        (wrapped as Error & { cause?: unknown }).cause = error;
        throw wrapped;
    }
}

async function writeManifest(
    cwd: string,
    manifest: BrutxManifest,
    transaction: FileTransaction,
): Promise<void> {
    await transaction.writeJsonAtomically(getManifestPath(cwd), manifest, { spaces: 4 });
}

function registryManifestFields({ item, registrySource, registryBaseSource, version }: InstalledRegistrySelection) {
    return {
        registrySource,
        registryBaseSource,
        version,
        dependencies: [...item.dependencies].sort(),
        registryDependencies: [...item.registryDependencies].sort(),
        category: item.category,
        examples: [...(item.examples ?? [])].sort(),
        status: item.status,
        replacement: item.replacement,
    };
}

export async function updateInstalledComponents(
    cwd: string,
    entries: InstalledManifestEntryInput[],
    options: ManifestWriteOptions = {},
    fsAdapter: FileSystemAdapter = defaultDiskFs
): Promise<void> {
    if (entries.length === 0 && !options.registrySelections?.length && !options.baselineRecoveries?.length
        && !options.npmInstallStates?.size && !options.npmDependencyRegistrations?.size) {
        return;
    }

    await withManifestTransaction(cwd, options, fsAdapter, transaction =>
        applyInstalledComponents(cwd, entries, options, fsAdapter, transaction)
    );
}

async function applyInstalledComponents(
    cwd: string,
    entries: InstalledManifestEntryInput[],
    options: ManifestWriteOptions,
    fsAdapter: FileSystemAdapter,
    transaction: FileTransaction,
): Promise<void> {
    const manifest = await readManifest(cwd, fsAdapter) ?? createEmptyManifest();
    const previousSnapshots = collectInstalledSnapshots(manifest);
    for (const recovery of options.baselineRecoveries ?? []) {
        if (recovery.identity) assertInstalledComponentIdentity(manifest, recovery.componentName, recovery.identity);
        const entry = manifest.components[recovery.componentName];
        if (entry?.installedAt !== recovery.installedAt) {
            throw new Error(`Installed component "${recovery.componentName}" changed during merge planning. Run the merge again.`);
        }
        const baselines = normalizeFileKeys(entry.baselines ?? {});
        for (const { relativePath, content } of recovery.files) {
            const baselinePath = getBaselineRelativePath(recovery.componentName, relativePath);
            await transaction.writeFile(path.resolve(cwd, baselinePath), content);
            baselines[relativePath] = baselinePath;
        }
        entry.baselines = baselines;
    }
    for (const selection of options.registrySelections ?? []) {
        const entry = manifest.components[selection.item.name];
        if (entry?.installedAt !== selection.installedAt) {
            throw new Error(`Installed component "${selection.item.name}" changed during update planning. Run the update again.`);
        }
        Object.assign(entry, registryManifestFields(selection));
        if (selection.pendingNpmDependencies !== undefined) {
            entry.pendingNpmDependencies = selection.pendingNpmDependencies.length ? selection.pendingNpmDependencies : undefined;
        }
    }
    const appliedPathsByComponent = new Map<string, string[]>();
    // 同一事务共享安装时间，后续事务用它确定共享文件的安装顺序。
    let installationTime = Date.now();
    for (const installed of Object.values(manifest.components)) {
        const previousTime = Date.parse(installed.installedAt);
        if (previousTime >= installationTime) installationTime = previousTime + 1;
    }
    const installedAt = new Date(installationTime).toISOString();
    for (const entry of entries) {
        const files = entry.files.map(file => toPortableRelativePath(cwd, file));
        const previous = manifest.components[entry.item.name];
        const previousPaths = new Set(previous?.files.map(file =>
            toPortableRelativePath(cwd, resolveInstalledFile({ cwd }, file)),
        ));
        const installedFiles: Record<string, InstalledFileSource> = Object.create(null);
        if (options.installedFileContents) {
            const applied = files.filter(file => !previousPaths.has(file) || entry.refreshedBaselinePaths?.has(file));
            if (applied.length) appliedPathsByComponent.set(entry.item.name, applied);
        }
        for (const file of files) {
            if (options.installedFileContents?.has(file)) continue;
            const previousSource = previousPaths.has(file) ? previous?.installedFiles?.[file] : undefined;
            installedFiles[file] = previousSource === 'baseline' && entry.refreshedBaselinePaths?.has(file)
                ? 'unavailable'
                : previousSource ?? 'unavailable';
        }
        manifest.components[entry.item.name] = {
            name: entry.item.name,
            ...registryManifestFields(entry),
            integrity: entry.item.integrity,
            installedAt,
            files,
            ...(files.length ? { installedFiles } : {}),
            baselines: entry.baselines,
            pendingFiles: entry.pendingFiles,
            mergeConflicts: entry.mergeConflicts,
            acceptedDeletions: entry.acceptedDeletions,
            npmDependencyTargets: manifest.components[entry.item.name]?.npmDependencyTargets,
            npmDependencyWorkspace: manifest.components[entry.item.name]?.npmDependencyWorkspace,
            pendingNpmDependencies: entry.pendingNpmDependencies?.length ? entry.pendingNpmDependencies : undefined,
            baselineSources: entry.baselineSources,
            baselineProjections: entry.baselineProjections,
        };
    }

    if (entries.length > 0) {
        await recordInstalledFiles(cwd, manifest, options.installedFileContents ?? new Map(), fsAdapter, transaction);
        for (const [name, files] of appliedPathsByComponent) {
            const sources = manifest.components[name].installedFiles;
            for (const file of files) {
                if (sources?.[file] !== 'baseline' && sources?.[file] !== 'snapshot') {
                    throw new Error(`No installed contents recorded for ${file}.`);
                }
            }
        }
        await pruneInstalledSnapshots(cwd, previousSnapshots, manifest, transaction);
    }

    let dependenciesChanged = false;
    for (const [name, { targets, workspace }] of options.npmDependencyRegistrations ?? []) {
        const entry = manifest.components[name];
        if (!entry || (isDeepStrictEqual(entry.npmDependencyTargets, targets)
            && isDeepStrictEqual(entry.npmDependencyWorkspace, workspace))) continue;
        entry.npmDependencyTargets = targets;
        entry.npmDependencyWorkspace = workspace;
        dependenciesChanged = true;
    }
    for (const [name, state] of options.npmInstallStates ?? []) {
        const entry = manifest.components[name];
        if (!entry) continue;
        if (!isDeepStrictEqual(entry.pendingNpmDependencies, state.pendingNpmDependencies)
            || !isDeepStrictEqual(entry.pendingNpmDependencyTargets, state.pendingNpmDependencyTargets)) {
            entry.pendingNpmDependencies = state.pendingNpmDependencies;
            entry.pendingNpmDependencyTargets = state.pendingNpmDependencyTargets;
            dependenciesChanged = true;
        }
        if (entry.npmDependencyWorkspace?.pendingOnly && !state.pendingNpmDependencies?.length) {
            delete entry.npmDependencyTargets;
            delete entry.npmDependencyWorkspace;
            dependenciesChanged = true;
        }
    }
    if (entries.length > 0 || options.registrySelections?.length || options.baselineRecoveries?.length || dependenciesChanged) {
        await writeManifest(cwd, manifest, transaction);
    }
}

export function getInstalledSnapshotPath(cwd: string, relativePath: string): string {
    const installedDir = path.join(cwd, INSTALLED_FILES_DIR_RELATIVE_PATH);
    const target = path.resolve(installedDir, relativePath);
    const relative = path.relative(installedDir, target);
    if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
        throw new Error(`Invalid installed snapshot path: ${relativePath}`);
    }
    return target;
}

function collectInstalledSnapshots(manifest: BrutxManifest): Set<string> {
    return new Set(Object.values(manifest.components).flatMap(entry =>
        Object.entries(entry.installedFiles ?? {}).filter(([, source]) => source === 'snapshot').map(([file]) => file),
    ));
}

async function pruneInstalledSnapshots(
    cwd: string,
    previous: ReadonlySet<string>,
    manifest: BrutxManifest,
    transaction: FileTransaction,
): Promise<void> {
    const current = collectInstalledSnapshots(manifest);
    for (const file of previous) {
        if (!current.has(file)) await transaction.remove(getInstalledSnapshotPath(cwd, file));
    }
}

async function recordInstalledFiles(
    cwd: string,
    manifest: BrutxManifest,
    contents: ReadonlyMap<string, string>,
    fs: FileSystemAdapter,
    transaction: FileTransaction,
): Promise<void> {
    if (!contents.size) return;
    const snapshots = new Set<string>();
    for (const entry of Object.values(manifest.components)) {
        for (const file of entry.files) {
            const relativePath = toPortableRelativePath(cwd, resolveInstalledFile({ cwd }, file));
            const content = contents.get(relativePath);
            if (content === undefined) continue;
            const baselinePath = entry.baselines?.[relativePath];
            const baseline = baselinePath && resolveInstalledFile({ cwd }, baselinePath);
            const matchesBaseline = baseline && await fs.pathExists(baseline) && await fs.readFile(baseline, 'utf-8') === content;
            entry.installedFiles ??= Object.create(null);
            entry.installedFiles![relativePath] = matchesBaseline ? 'baseline' : 'snapshot';
            if (!matchesBaseline) snapshots.add(relativePath);
        }
    }
    for (const relativePath of snapshots) {
        const absolutePath = getInstalledSnapshotPath(cwd, relativePath);
        const content = contents.get(relativePath)!;
        if (!await fs.pathExists(absolutePath) || await fs.readFile(absolutePath, 'utf-8') !== content) {
            await transaction.writeFile(absolutePath, content);
        }
    }
}

export function getBaselinesDir(cwd: string): string {
    return path.join(cwd, BASELINES_DIR_RELATIVE_PATH);
}

export function getBaselineRelativePath(componentName: string, relativePath: string): string {
    return path.posix.join(BASELINES_DIR_RELATIVE_PATH, componentName, relativePath);
}
export function getGitattributesPath(cwd: string): string {
    return path.join(cwd, GITATTRIBUTES_RELATIVE_PATH);
}

export async function ensureGitattributes(
    cwd: string,
    fsAdapter: FileSystemAdapter = defaultDiskFs,
    transaction?: FileTransaction,
): Promise<void> {
    const gitattributesPath = getGitattributesPath(cwd);
    const current = await fsAdapter.pathExists(gitattributesPath) ? await fsAdapter.readFile(gitattributesPath, 'utf-8') : '';
    const rules = ['baselines/** -text', 'installed/** -text'];
    const missing = rules.filter(rule => !current.split(/\r?\n/).includes(rule));
    if (!missing.length) return;
    const next = current + (current && !current.endsWith('\n') ? '\n' : '') + missing.join('\n') + '\n';
    if (transaction) {
        await transaction.writeFile(gitattributesPath, next);
    } else {
        await fsAdapter.ensureDir(path.dirname(gitattributesPath));
        await fsAdapter.writeFile(gitattributesPath, next);
    }
}

export async function removeInstalledComponents(
    cwd: string,
    componentNames: string[],
    options: ManifestWriteOptions = {},
    fsAdapter: FileSystemAdapter = defaultDiskFs
): Promise<void> {
    if (componentNames.length === 0) {
        return;
    }

    await withManifestTransaction(cwd, options, fsAdapter, async transaction => {
        const manifest = await readManifest(cwd, fsAdapter);
        if (!manifest) return;

        const previousSnapshots = collectInstalledSnapshots(manifest);
        let changed = false;
        for (const componentName of componentNames) {
            if (manifest.components[componentName]) {
                delete manifest.components[componentName];
                changed = true;
            }
        }
        if (changed) {
            await pruneInstalledSnapshots(cwd, previousSnapshots, manifest, transaction);
            await writeManifest(cwd, manifest, transaction);
        }
    });
}

async function withManifestTransaction(
    cwd: string,
    options: ManifestWriteOptions,
    fsAdapter: FileSystemAdapter,
    write: (transaction: FileTransaction) => Promise<void>,
): Promise<void> {
    const transaction = options.transaction ?? new FileTransaction(fsAdapter, cwd);
    await transaction.lockProjectWrites();
    try {
        await write(transaction);
    } catch (error) {
        if (options.transaction) throw error;
        const failures = await transaction.rollback();
        if (!failures.length) throw error;
        throw new Error(`Manifest rollback failed for: ${failures.join(', ')}`, { cause: error });
    }
    if (!options.transaction) await transaction.commit();
}
