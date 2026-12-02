export type {
    FileEntry,
    FileStat,
    FileSystemAdapter,
    FsRemoveOptions,
} from './fs/file-system-adapter.js';
export { DiskFileSystemAdapter } from './fs/disk-fs.js';
export { MemoryFileSystemAdapter } from './fs/memory-fs.js';

export type {
    RewriteContext,
    CompilerPaths,
    RegistryBuildManifestItem,
    RegistryBuildManifest,
    RegistryBuildManifestOptions,
    SbomComponent,
    SbomDependency,
    SbomProperty,
    RegistrySbom,
    CompilerOptions,
    CompiledItemResult,
    CompiledRegistryResult,
    AstReplacementSpan,
} from './compiler/types.js';

export {
    extractScriptBlocksWithOffsets,
    resolveRewrittenSpecifier,
    rewriteImports,
    extractDeps,
    extractRegistryDeps,
    extractComponentFileDeps,
    extractUnknownRegistryDeps,
    assertKnownRegistryDeps,
    getFileType,
    extractClassifiedModuleSpecifiers,
    extractModuleSpecifiers,
} from './compiler/ast-rewriter.js';

export { DependencyResolver, type ResolvedComponentClosure } from './compiler/dependency-resolver.js';
export { buildRegistryComponentIndex } from './compiler/public-index.js';
export {
    CacheManager,
    CACHE_VERSION,
    computeInputDigest,
    type SourceHashOptions,
} from './compiler/cache-manager.js';
export type {
    ComponentIndexBuilder,
    PublicComponentProjection,
    PublicComponentProjectionSet,
} from './compiler/types.js';
export { RegistryCompiler } from './compiler/registry-compiler.js';

export {
    SBOM_SPEC_VERSION,
    SBOM_FORMAT,
    SBOM_SCHEMA_URL,
    SBOM_MANIFEST_INTEGRITY_PROPERTY,
    SBOM_CONTENT_INTEGRITY_PROPERTY,
    type SbomGeneratorOptions,
    buildRegistrySbom,
    computeSbomIntegrity,
    computeSbomSerialNumber,
} from './emitters/sbom-generator.js';

export {
    PRIVATE_KEY_ENV,
    KEY_ID_ENV,
    createPrivateKeyFromInput,
    signManifest,
    signManifestFromEnv,
    verifyManifestSignature,
} from './emitters/manifest-signer.js';

export {
    DiskEmitter,
    type EmitOptions,
    type EmitResult,
} from './emitters/disk-emitter.js';

export {
    BenchmarkTracker,
    type BenchmarkMetrics,
} from './runner/benchmark-tracker.js';

export {
    WATCH_DEBOUNCE_MS,
    WATCHED_EXTENSIONS,
    RegistryWatcher,
    type WatcherOptions,
} from './runner/watcher.js';

export {
    runBuild,
    runWatch,
    compileRegistry,
    createRegistryCompiler,
    loadPublicProjection,
    getDefaultPaths,
    type CreatedRegistryCompiler,
    type RunnerOptions,
} from './runner/build-runner.js';
