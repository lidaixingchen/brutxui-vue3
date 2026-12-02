import type {
    ComponentMetadataEntry,
    MergedRegistryEntry,
    RegistryIndex,
    RegistryIndexItem,
    RegistryItem,
    RegistryManifest,
} from 'brutx-shared-vue';
import type { ComponentExportProjection } from 'brutx-shared-vue/api-contract';
import type { ModuleResolver } from 'brutx-shared-vue/module-resolver';
import type { FileSystemAdapter } from '../fs/file-system-adapter.js';

export type RewriteContext = 'component' | 'composable' | 'lib' | 'directive' | 'locale' | 'types';

export interface CompilerPaths {
    componentsDir: string;
    composablesDir: string;
    localesDir: string;
    libDir: string;
    directivesDir: string;
    typesDir?: string;
    manifestPath: string;
    outputDir: string;
    apiContractPath?: string;
}

export type PublicComponentProjection = ComponentExportProjection;

export type PublicComponentProjectionSet =
    | PublicComponentProjection
    | Readonly<Record<string, PublicComponentProjection>>;

export type ComponentIndexBuilder = (
    projection: PublicComponentProjection,
) => string;

export interface RegistryBuildManifestItem {
    integrity: string;
    fileCount: number;
    dependencies: string[];
    registryDependencies: string[];
    category?: RegistryIndexItem['category'];
    examples?: string[];
    status?: RegistryIndexItem['status'];
    replacement?: string;
}

export interface RegistryBuildManifest {
    $schema: string;
    name: string;
    schemaVersion: number;
    registryVersion: string;
    releaseTag?: string;
    buildTimestamp: string | null;
    gitCommit: string | null;
    integrity: string;
    digest?: string;
    itemCount: number;
    items: Record<string, RegistryBuildManifestItem>;
    signature?: string;
    keyId?: string;
}

export interface RegistryBuildManifestOptions {
    registryVersion: string;
    schemaVersion?: number;
    releaseTag?: string;
    buildTimestamp?: string | null;
    gitCommit?: string | null;
}

export interface SbomComponent {
    'bom-ref': string;
    type: 'application' | 'library';
    name: string;
    version?: string;
    description?: string;
    hashes?: Array<{ alg: 'SHA-256'; content: string }>;
    properties?: SbomProperty[];
}

export interface SbomProperty {
    name: string;
    value: string;
}

export interface SbomDependency {
    ref: string;
    dependsOn: string[];
}

export interface RegistrySbom {
    $schema: string;
    bomFormat: string;
    specVersion: string;
    version: number;
    serialNumber: string;
    metadata: {
        timestamp?: string;
        tools: {
            components: Array<{ type: 'application'; name: string; version: string; supplier: { name: string } }>;
        };
        component: { 'bom-ref': string; type: 'application'; name: string; version: string };
    };
    components: SbomComponent[];
    dependencies: SbomDependency[];
    properties: SbomProperty[];
}

export interface CompilerOptions {
    fs?: FileSystemAdapter;
    paths?: Partial<CompilerPaths>;
    tailwindConfig?: Record<string, unknown>;
    cssVars?: Record<string, string>;
    libExclude?: ReadonlySet<string>;
    manifestOverrides?: Record<string, Partial<Pick<MergedRegistryEntry, 'directives' | 'composables' | 'lib'>>>;
    metadata?: Record<string, ComponentMetadataEntry>;
    manifest?: RegistryManifest;
    registryVersion?: string;
    releaseTag?: string;
    gitCommit?: string | null;
    buildTimestamp?: string | null;
    publicProjection?: PublicComponentProjectionSet;
    publicProjectionDigest?: string;
    componentIndexBuilder?: ComponentIndexBuilder;
    moduleResolver?: ModuleResolver;
    validateManifestFreshness?: boolean;
}

export interface CompiledItemResult {
    name: string;
    item: RegistryItem;
    sourceHash: string;
    inputUnchanged: boolean;
    durationMs: number;
}

export interface CompiledRegistryResult {
    index: RegistryIndex;
    manifest: RegistryBuildManifest;
    sbom: RegistrySbom;
    items: Map<string, RegistryItem>;
    itemResults: CompiledItemResult[];
    cacheRecord: Record<string, string>;
    totalDurationMs: number;
}

export interface AstReplacementSpan {
    start: number;
    end: number;
    replacement: string;
}
