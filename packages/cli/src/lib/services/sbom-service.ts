import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolvePortablePath, toPosixPath } from 'brutx-shared-vue/path';
import type { FileSystemAdapter } from '../fs/file-system-adapter.js';
import { ProjectContext } from '../project-context.js';
import { readManifest } from '../manifest.js';
import { CliError } from '../error.js';
import type { InstalledComponentManifest } from '../types.js';
import { workspaceMemberName } from '../workspace/member-name.js';
import { readPnpResolver, type PnpResolver } from './sbom-pnp.js';

const CYCLONEDX_SCHEMA = 'http://cyclonedx.org/schema/bom-1.5.schema.json';
const CYCLONEDX_VERSION = '1.5';
const SHA256_HEX = /^[a-f\d]{64}$/i;
const SHA256_BASE64 = /^[a-z\d+/]{43}=?$/i;
const NPM_PACKAGE_NAME = /^(?:@[a-z\d_-][a-z\d._-]*\/)?[a-z\d_-][a-z\d._-]*$/i;
const LOCAL_PROTOCOL = /^(?:file|link):/;
const RELATIVE_LOCAL_PATH = /^\.{1,2}(?:[/\\]|$)/;

interface PackageManifest {
    name?: unknown;
    version?: unknown;
    dependencies?: Record<string, unknown>;
    devDependencies?: Record<string, unknown>;
    optionalDependencies?: Record<string, unknown>;
    peerDependencies?: Record<string, unknown>;
}

export interface ProjectSbomOptions {
    cwd?: string;
    outputPath?: string;
    dryRun?: boolean;
    context?: ProjectContext;
    fs?: FileSystemAdapter;
}

export interface ProjectSbomComponent {
    'bom-ref': string;
    type: 'application' | 'library';
    name: string;
    group?: string;
    version?: string;
    hashes?: Array<{ alg: 'SHA-256'; content: string }>;
}

interface ProjectSbom {
    $schema: typeof CYCLONEDX_SCHEMA;
    bomFormat: 'CycloneDX';
    specVersion: typeof CYCLONEDX_VERSION;
    version: number;
    metadata: {
        timestamp: string;
        tools: { components: ProjectSbomComponent[] };
        component: ProjectSbomComponent;
    };
    components: ProjectSbomComponent[];
    dependencies: Array<{ ref: string; dependsOn: string[] }>;
}

export interface ProjectSbomResult {
    targetPath: string;
    componentCount: number;
    specVersion: ProjectSbom['specVersion'];
    sbom: ProjectSbom;
}

function getCliVersion(): string {
    const require = createRequire(import.meta.url);
    try {
        return (require('../package.json') as { version: string }).version;
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'MODULE_NOT_FOUND') throw error;
        return (require('../../../package.json') as { version: string }).version;
    }
}

async function readPackage(fs: FileSystemAdapter, directory: string) {
    const file = path.join(directory, 'package.json');
    if (!await fs.pathExists(file)) return undefined;
    const pkg = await fs.readJson<PackageManifest | null>(file);
    return {
        manifest: pkg ?? {},
        name: typeof pkg?.name === 'string' && pkg.name.trim() ? pkg.name : undefined,
        version: typeof pkg?.version === 'string' && pkg.version.trim() ? pkg.version : undefined,
    };
}

function packageSpecifierName(specifier: string): string {
    const trimmed = specifier.trim();
    const separator = trimmed.indexOf('@', 1);
    return separator < 0 ? trimmed : trimmed.slice(0, separator);
}

function scopedName(packageName: string): { group?: string; name: string } {
    const [group, name] = packageName.split('/');
    return packageName.startsWith('@') && name ? { group, name } : { name: packageName };
}

function npmRef(packageName: string, version?: string): string {
    return version ? `npm:${packageName}@${version}` : `npm:${packageName}`;
}

function npmComponent(pkg: Awaited<ReturnType<typeof readPackage>>): ProjectSbomComponent | undefined {
    if (!pkg?.name || !NPM_PACKAGE_NAME.test(pkg.name)) return undefined;
    return {
        'bom-ref': npmRef(pkg.name, pkg.version),
        type: 'library',
        ...scopedName(pkg.name),
        ...(pkg.version ? { version: pkg.version } : {}),
    };
}

function localDependencyPath(directory: string, specifier: string): string | undefined {
    if (specifier.startsWith('file://')) {
        try {
            return fileURLToPath(specifier);
        } catch {
            return undefined;
        }
    }
    if (!LOCAL_PROTOCOL.test(specifier) && !RELATIVE_LOCAL_PATH.test(specifier) && !path.isAbsolute(specifier)) return undefined;
    const local = specifier.replace(LOCAL_PROTOCOL, '');
    return local ? path.resolve(directory, toPosixPath(local)) : undefined;
}

function dependencyNames(dependency: string, directory: string, pkg?: PackageManifest): string[] {
    const specifier = dependency.trim();
    const local = localDependencyPath(directory, specifier);
    if (local) {
        if (!pkg) return [];
        const declared = { ...pkg.peerDependencies, ...pkg.devDependencies, ...pkg.dependencies, ...pkg.optionalDependencies };
        return Object.entries(declared).flatMap(([name, value]) =>
            NPM_PACKAGE_NAME.test(name) && typeof value === 'string' && localDependencyPath(directory, value) === local ? [name] : []);
    }

    const name = packageSpecifierName(specifier);
    return NPM_PACKAGE_NAME.test(name) ? [name] : [];
}

interface InstallationTarget {
    directory: string;
    workspace?: { directory: string; packageName?: string };
    packageName?: string;
}

function installationTargets(
    cwd: string,
    entry: InstalledComponentManifest,
    dependency: string,
): InstallationTarget[] {
    const pending = entry.pendingNpmDependencyTargets?.[dependency] ?? [];
    if (!pending.length && entry.pendingNpmDependencies?.includes(dependency)) return [];
    if (!entry.npmDependencyWorkspace || !entry.npmDependencyTargets) return pending.length ? [] : [{ directory: cwd }];

    const workspace = {
        directory: path.resolve(cwd, entry.npmDependencyWorkspace.path),
        packageName: entry.npmDependencyWorkspace.packageName,
    };
    return entry.npmDependencyTargets.filter(target => !pending.includes(target.path)).map(target => ({
        directory: path.resolve(workspace.directory, target.path),
        workspace,
        packageName: target.packageName,
    }));
}

function projectPackages(fs: FileSystemAdapter) {
    const manifests = new Map<string, ReturnType<typeof readPackage>>();
    const resolvers = new Map<string, Promise<PnpResolver | undefined>>();
    const installed = new Map<string, Promise<ProjectSbomComponent | undefined>>();

    function manifest(directory: string): ReturnType<typeof readPackage> {
        const result = manifests.get(directory) ?? readPackage(fs, directory);
        manifests.set(directory, result);
        return result;
    }

    async function targetAvailable(target: InstallationTarget, pkg: PackageManifest | undefined): Promise<boolean> {
        if (!target.workspace) return true;
        if (!pkg) return false;
        const { directory, packageName } = target.workspace;
        const rootName = (await manifest(directory))?.manifest.name;
        const currentName = typeof rootName === 'string' && rootName ? rootName : undefined;
        if (currentName !== packageName) return false;
        if (!target.packageName) return true;
        const actualName = target.directory === directory ? pkg.name : workspaceMemberName(pkg, target.directory);
        return actualName === target.packageName;
    }

    async function pnpLocation(directory: string, name: string): Promise<string | null | undefined> {
        for (let current = directory; ; current = path.dirname(current)) {
            const resolver = resolvers.get(current) ?? readPnpResolver(fs, current);
            resolvers.set(current, resolver);
            const resolve = await resolver;
            if (resolve || path.dirname(current) === current) return resolve?.(directory, name);
        }
    }

    async function findInstalledPackage(directory: string, name: string): Promise<ProjectSbomComponent | undefined> {
        const location = await pnpLocation(directory, name);
        if (location !== undefined) return location === null ? undefined : npmComponent(await manifest(location));
        for (let current = directory; ; current = path.dirname(current)) {
            const pkg = await manifest(path.join(current, 'node_modules', name));
            if (pkg) return npmComponent(pkg);
            if (path.dirname(current) === current) return undefined;
        }
    }

    async function* forTarget(target: InstallationTarget, dependency: string) {
        const pkg = (await manifest(target.directory))?.manifest;
        if (!await targetAvailable(target, pkg)) return;
        for (const name of dependencyNames(dependency, target.directory, pkg)) {
            const key = JSON.stringify([target.directory, name]);
            const result = installed.get(key) ?? findInstalledPackage(target.directory, name);
            installed.set(key, result);
            const component = await result;
            if (component) yield component;
        }
    }

    return { manifest, forTarget };
}

function componentHashes(entry: InstalledComponentManifest): ProjectSbomComponent['hashes'] {
    const prefix = 'sha256-';
    if (!entry.integrity.startsWith(prefix) || entry.pendingFiles?.length || Object.keys(entry.mergeConflicts ?? {}).length) return undefined;

    const digest = entry.integrity.slice(prefix.length);
    if (SHA256_HEX.test(digest)) return [{ alg: 'SHA-256', content: digest.toLowerCase() }];
    if (SHA256_BASE64.test(digest)) return [{ alg: 'SHA-256', content: Buffer.from(digest, 'base64').toString('hex') }];
    return undefined;
}

/**
 * 生成用户项目 CycloneDX 1.5 SBOM 物料清单。
 * 全面依托 ProjectContext 与 FileSystemAdapter，支持磁盘与内存沙箱。
 */
export async function generateProjectSbom(options: ProjectSbomOptions = {}): Promise<ProjectSbomResult> {
    const cwd = path.resolve(options.cwd ?? options.context?.cwd ?? process.cwd());
    const projectContext = options.context ?? await ProjectContext.loadUninitialized(cwd, {
        fs: options.fs,
        optionalConfig: true,
    });

    const { fs } = projectContext;
    const manifest = await readManifest(cwd, fs);
    if (!manifest || Object.keys(manifest.components).length === 0) {
        throw new CliError(
            'No installed components found. Run `brutx-vue add <component>` first.',
            { code: 'CONFIG_NOT_FOUND' }
        );
    }

    const registryRefs = new Map(Object.keys(manifest.components).map(name => [name, `brutx:${name}`]));
    const components = new Map<string, ProjectSbomComponent>();
    const dependencies: ProjectSbom['dependencies'] = [];
    const packages = projectPackages(fs);
    const packageMetadata = await packages.manifest(cwd);
    const projectName = packageMetadata?.name ?? (path.basename(cwd) || 'project');
    const rootRef = `project:${projectName}${packageMetadata?.version ? `@${packageMetadata.version}` : ''}`;

    for (const [name, entry] of Object.entries(manifest.components)) {
        const ref = `brutx:${name}`;
        const hashes = componentHashes(entry);
        components.set(ref, {
            'bom-ref': ref,
            type: 'application',
            name,
            ...(entry.version ? { version: entry.version } : {}),
            ...(hashes ? { hashes } : {}),
        });

        const dependsOn = new Set<string>();
        for (const dependency of entry.registryDependencies) {
            const dependencyRef = registryRefs.get(packageSpecifierName(dependency));
            if (dependencyRef) dependsOn.add(dependencyRef);
        }
        for (const dependency of entry.dependencies) {
            for (const target of installationTargets(cwd, entry, dependency)) {
                for await (const component of packages.forTarget(target, dependency)) {
                    components.set(component['bom-ref'], component);
                    dependsOn.add(component['bom-ref']);
                }
            }
        }
        dependencies.push({ ref, dependsOn: [...dependsOn].sort() });
    }

    dependencies.push({ ref: rootRef, dependsOn: [...registryRefs.values()].sort() });
    dependencies.sort((a, b) => a.ref.localeCompare(b.ref));

    const sbom: ProjectSbom = {
        $schema: CYCLONEDX_SCHEMA,
        bomFormat: 'CycloneDX',
        specVersion: CYCLONEDX_VERSION,
        version: 1,
        metadata: {
            timestamp: new Date().toISOString(),
            tools: {
                components: [{
                    'bom-ref': 'tool:brutx-vue',
                    type: 'application',
                    name: 'brutx-vue',
                    version: getCliVersion(),
                }],
            },
            component: {
                'bom-ref': rootRef,
                type: 'application',
                ...scopedName(projectName),
                ...(packageMetadata?.version ? { version: packageMetadata.version } : {}),
            },
        },
        components: [...components.values()].sort((a, b) => a['bom-ref'].localeCompare(b['bom-ref'])),
        dependencies,
    };

    const targetPath: string = options.outputPath
        ? resolvePortablePath(cwd, options.outputPath, { allowAbsolute: true })
        : path.resolve(cwd, 'brutx-sbom.json');
    if (!options.dryRun) {
        await fs.ensureDir(path.dirname(targetPath));
        await fs.writeJson(targetPath, sbom, { spaces: 2 });
    }

    return {
        targetPath,
        componentCount: sbom.components.length,
        specVersion: sbom.specVersion,
        sbom,
    };
}
