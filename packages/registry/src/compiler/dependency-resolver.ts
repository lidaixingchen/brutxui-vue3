import { isUtf8 } from 'node:buffer';
import path from 'node:path';
import {
    COMPONENT_METADATA,
    DEFAULT_LIB_EXCLUDE,
    type MergedRegistryEntry,
    type RegistryFile,
} from 'brutx-shared-vue';
import {
    createComponentModuleResolver,
    isComponentSourceDirectory,
    relativeModulePath,
} from 'brutx-shared-vue/scan';
import { toPosixPath } from 'brutx-shared-vue/path';
import type { FileSystemAdapter } from '../fs/file-system-adapter.js';
import { DiskFileSystemAdapter } from '../fs/disk-fs.js';
import {
    encodeStyleAssetPath,
    getModuleFileExtension,
    getModuleSpecifierPath,
    isModuleDeclarationFile,
    isModuleExtensionSubstitution,
    type ModuleResolution,
    type ModuleResolver,
} from 'brutx-shared-vue/module-resolver';
import { isCssStylesheet, isStyleReference } from 'brutx-shared-vue/ast';
import type { AnalyzedModuleSource, RewrittenModuleSource } from './ast-rewriter.js';
import {
    analyzeModuleSource,
    assertKnownRegistryDeps,
    extractComponentFileDeps,
    extractDeps,
    extractRegistryDeps,
    getFileType,
    requiresRuntimeModule,
    rewriteAnalyzedImports,
    resolveRewrittenSpecifier,
} from './ast-rewriter.js';
import { buildRegistryComponentIndex } from './public-index.js';
import { isDeliverySource, MODULE_SOURCE_PATTERN } from './delivery-imports.js';
import { probeStylePackage } from './style-package-resolver.js';
import type {
    ComponentIndexBuilder,
    CompilerPaths,
    PublicComponentProjection,
    RewriteContext,
} from './types.js';

export interface ResolvedComponentClosure {
    files: RegistryFile[];
    registryDependencies: string[];
}

export async function readRegistryText(fs: FileSystemAdapter, filename: string, owner: string): Promise<string> {
    const source = await fs.readFile(filename, 'utf-8');
    let isRepresentable = Buffer.from(source, 'utf-8').toString('utf-8') === source;
    if (isRepresentable && source.includes('\uFFFD')) {
        const encoded = await fs.readFile(filename, 'base64');
        // 内存文件系统对字符串直接返回原文，对字节文件应用指定编码。
        isRepresentable = encoded === source || isUtf8(Buffer.from(encoded, 'base64'));
    }
    if (!isRepresentable) {
        throw new Error(`Registry item "${owner}" cannot deliver "${filename}" as lossless UTF-8 text`);
    }
    return source;
}

interface SourceGroup {
    context: RewriteContext;
    directory: string;
    deliveryPath: string;
    files: RegistryFile[];
}

interface DeliveryTarget {
    path: string;
    group?: SourceGroup;
    componentIndex?: boolean;
}

const JS_MODULE_EXTENSION = /\.(?:[cm]?js|jsx)$/u;
const COMPONENT_DELIVERY_PREFIX = 'components/ui/';

export class DependencyAnalysisSession {
    private readonly analyses = new Map<string, Map<string, AnalyzedModuleSource>>();
    private readonly sourceTexts?: Map<string, string>;
    private resolverPromise?: Promise<ModuleResolver>;

    constructor(
        private readonly fs: FileSystemAdapter,
        private readonly moduleResolver?: ModuleResolver,
        private readonly createResolver?: () => Promise<ModuleResolver>,
        private readonly buildInputs?: Set<string>,
        reuseSourceText = false,
    ) {
        if (reuseSourceText) this.sourceTexts = new Map();
    }

    public async readSourceText(filename: string, owner: string): Promise<string> {
        if (!this.sourceTexts) return readRegistryText(this.fs, filename, owner);

        const absolutePath = path.resolve(filename);
        const cached = this.sourceTexts.get(absolutePath);
        if (cached !== undefined) return cached;

        const source = await readRegistryText(this.fs, filename, owner);
        this.sourceTexts.set(absolutePath, source);
        return source;
    }

    public addBuildInputs(paths: readonly string[]): void {
        if (!this.buildInputs) return;
        for (const filename of paths) this.buildInputs.add(filename);
    }

    public recordResolution(resolution: ModuleResolution | undefined): void {
        if (resolution) this.addBuildInputs(resolution.lookupPaths ?? resolution.candidates);
    }

    public async getModuleResolver(): Promise<ModuleResolver | undefined> {
        if (this.moduleResolver) return this.moduleResolver;
        this.resolverPromise ??= this.createResolver?.();
        return this.resolverPromise;
    }

    public analyze(source: string, filename: string): AnalyzedModuleSource {
        let bySource: Map<string, AnalyzedModuleSource> | undefined = this.analyses.get(filename);
        if (!bySource) {
            bySource = new Map<string, AnalyzedModuleSource>();
            this.analyses.set(filename, bySource);
        }

        const cached: AnalyzedModuleSource | undefined = bySource.get(source);
        if (cached) return cached;

        const analyzed: AnalyzedModuleSource = this.moduleResolver
            ? {
                source,
                filename,
                analysis: this.moduleResolver.analyze(source, filename).analysis,
            }
            : analyzeModuleSource(source, filename);
        bySource.set(source, analyzed);
        return analyzed;
    }
}

export class DependencyResolver {
    constructor(
        private fs: FileSystemAdapter,
        private paths: CompilerPaths,
        private libExclude: ReadonlySet<string> = DEFAULT_LIB_EXCLUDE,
        private componentIndexBuilder?: ComponentIndexBuilder,
        private moduleResolver?: ModuleResolver,
        private getPublicProjection?: (name: string) => PublicComponentProjection | undefined,
    ) {}

    public createAnalysisSession(buildInputs?: Set<string>, reuseSourceText = false): DependencyAnalysisSession {
        // 调用方可以重写读取方法并观察同一路径的每次读取。
        const canReuseSourceText = reuseSourceText && this.fs instanceof DiskFileSystemAdapter
            && this.fs.readFile === DiskFileSystemAdapter.prototype.readFile;
        return new DependencyAnalysisSession(this.fs, this.moduleResolver, async () => {
            if (this.fs instanceof DiskFileSystemAdapter) {
                return createComponentModuleResolver(this.paths, undefined, buildInputs && (filename => buildInputs.add(filename)), probeStylePackage);
            }

            const files = new Set<string>();
            const scan = async (directory: string): Promise<void> => {
                if (!(await this.fs.pathExists(directory))) return;
                for (const entry of await this.fs.readdir(directory, { withFileTypes: true })) {
                    const filename = path.resolve(directory, entry.name);
                    if (entry.isDirectory() && isComponentSourceDirectory(entry.name)) {
                        await scan(filename);
                    } else if (entry.isFile()) {
                        files.add(toPosixPath(filename));
                    }
                }
            };
            const { componentsDir, composablesDir, directivesDir, libDir, localesDir, typesDir } = this.paths;
            const sourceRoot = path.dirname(path.resolve(componentsDir));
            await Promise.all([componentsDir, composablesDir, directivesDir, libDir, localesDir, typesDir,
                path.join(sourceRoot, 'assets'), path.join(sourceRoot, '../public')]
                .filter((directory): directory is string => Boolean(directory))
                .map(scan));
            return createComponentModuleResolver(this.paths, filename => files.has(filename));
        }, buildInputs, canReuseSourceText);
    }

    private resolveSourcePath(
        directory: string,
        name: string,
        moduleResolver: ModuleResolver | undefined,
        session: DependencyAnalysisSession,
    ): string {
        const resolution = moduleResolver?.resolve(path.resolve(directory, 'index.ts'), `./${name}`);
        session.recordResolution(resolution);
        const filename = resolution?.resolvedPath ?? path.resolve(directory, name);
        session.addBuildInputs([filename]);
        return filename;
    }

    private async assertPublicProjectionSources(
        componentName: string,
        projection: PublicComponentProjection,
        moduleResolver: ModuleResolver | undefined,
        session: DependencyAnalysisSession,
    ): Promise<void> {
        const componentDir = path.join(this.paths.componentsDir, componentName);
        for (const item of projection.exports) {
            const source = item.source.split(/[?#]/)[0];
            let baseDir: string;
            let relativeSource: string;
            if (source.startsWith('./')) {
                baseDir = componentDir;
                relativeSource = source.slice(2);
            } else if (/^(?:\.\.\/)+types\//u.test(source)) {
                if (!this.paths.typesDir) {
                    throw new Error(`Types directory is required for public projection of "${componentName}"`);
                }
                baseDir = this.paths.typesDir;
                relativeSource = source.replace(/^(?:\.\.\/)+types\//u, '');
            } else if (/^(?:\.\.\/)+directives\//u.test(source)) {
                baseDir = this.paths.directivesDir;
                relativeSource = source.replace(/^(?:\.\.\/)+directives\//u, '');
            } else if (/^@\/types\//u.test(source)) {
                if (!this.paths.typesDir) {
                    throw new Error(`Types directory is required for public projection of "${componentName}"`);
                }
                baseDir = this.paths.typesDir;
                relativeSource = source.replace(/^@\/types\//u, '');
            } else if (/^@\/directives\//u.test(source)) {
                baseDir = this.paths.directivesDir;
                relativeSource = source.replace(/^@\/directives\//u, '');
            } else {
                throw new Error(
                    `Unsupported public projection source "${item.source}" for Registry component "${componentName}"`,
                );
            }

            const resolvedPath = this.resolveSourcePath(baseDir, relativeSource, moduleResolver, session);
            if (!relativeModulePath(baseDir, resolvedPath)) {
                throw new Error(
                    `Public projection source escapes its source directory: "${item.source}" for Registry component "${componentName}"`,
                );
            }
            let isFile: boolean;
            try {
                isFile = (await this.fs.stat(resolvedPath)).isFile();
            } catch {
                isFile = false;
            }
            if (!isFile) {
                throw new Error(
                    `Public projection source not found at ${resolvedPath} for Registry component "${componentName}"`,
                );
            }
        }
    }

    private getGroups(componentName: string): SourceGroup[] {
        const paths = this.paths;
        const groups: SourceGroup[] = [
            { context: 'component', directory: path.join(paths.componentsDir, componentName), deliveryPath: COMPONENT_DELIVERY_PREFIX + componentName, files: [] },
            { context: 'composable', directory: paths.composablesDir, deliveryPath: 'composables', files: [] },
        ];
        if (paths.typesDir) {
            groups.push({ context: 'types', directory: paths.typesDir, deliveryPath: 'types', files: [] });
        }
        groups.push(
            { context: 'directive', directory: paths.directivesDir, deliveryPath: 'directives', files: [] },
            { context: 'locale', directory: paths.localesDir, deliveryPath: 'locales', files: [] },
            { context: 'lib', directory: paths.libDir, deliveryPath: 'lib', files: [] },
        );
        return groups;
    }

    private toDeliverySpecifier(
        specifier: string,
        target: DeliveryTarget,
        isTemplateAsset?: true,
    ): string {
        const sourcePath = getModuleSpecifierPath(specifier);
        const suffix = specifier.slice(sourcePath.length);
        if (isTemplateAsset) return `@/${target.path}${suffix}`;
        const sourceExtension = getModuleFileExtension(sourcePath);
        const resolvedExtension = getModuleFileExtension(target.path);
        if (target.componentIndex && path.basename(sourcePath, sourceExtension) !== 'index') {
            return `@/${path.posix.dirname(target.path)}${suffix}`;
        }

        const stem = resolvedExtension ? target.path.slice(0, -resolvedExtension.length) : target.path;
        const omitTypeScriptExtension = /^\.(?:d\.ts|tsx?)$/u.test(resolvedExtension)
            && (path.basename(sourcePath) === path.posix.basename(stem) || (!sourceExtension && !path.posix.extname(stem)));
        if (omitTypeScriptExtension) return `@/${stem}${suffix}`;
        if (isModuleExtensionSubstitution(sourceExtension, resolvedExtension)) {
            return `@/${stem}${sourceExtension}${suffix}`;
        }
        return `@/${target.path}${suffix}`;
    }

    private getDeliveryTarget(
        resolvedPath: string,
        groups: readonly SourceGroup[],
        knownComponents?: ReadonlySet<string>,
    ): DeliveryTarget | undefined {
        const group = groups.find(candidate => relativeModulePath(candidate.directory, resolvedPath));
        const componentPath = relativeModulePath(this.paths.componentsDir, resolvedPath);
        const componentName = componentPath?.split('/')[0];
        const isKnown = componentName && (knownComponents?.has(componentName) ?? Boolean(COMPONENT_METADATA[componentName]));
        if (componentPath?.includes('/') && (!group || group.context === 'component' || isKnown)) {
            return {
                path: COMPONENT_DELIVERY_PREFIX + componentPath,
                group: group?.context === 'component' ? group : undefined,
                componentIndex: /^[^/]+\/index\.ts$/u.test(componentPath),
            };
        }
        if (!group) return undefined;
        return { path: `${group.deliveryPath}/${relativeModulePath(group.directory, resolvedPath)}`, group };
    }

    private getGeneratedIndexPath(
        resolution: ModuleResolution | undefined,
        owner: string,
        knownComponents?: ReadonlySet<string>,
    ): string | undefined {
        if (resolution?.kind !== 'unresolved') return undefined;
        const missing = resolution.diagnostics.find(diagnostic => diagnostic.code === 'MODULE_NOT_FOUND');
        return missing?.candidates?.find(filename => {
            const target = relativeModulePath(this.paths.componentsDir, filename);
            const componentName = target && /^([^/]+)\/index\.ts$/u.exec(target)?.[1];
            if (!componentName) return false;
            return componentName === owner || (
                (knownComponents?.has(componentName) ?? true) && Boolean(this.getPublicProjection?.(componentName))
            );
        });
    }

    private getAssetDeliveryTarget(
        filename: string,
        groups: readonly SourceGroup[],
        knownComponents: Set<string> | undefined,
    ): DeliveryTarget | undefined {
        const target = this.getDeliveryTarget(filename, groups, knownComponents);
        if (target) return target;
        const assetsDir = path.join(path.dirname(path.resolve(this.paths.componentsDir)), 'assets');
        const assetPath = relativeModulePath(assetsDir, filename);
        return assetPath ? { path: `assets/${assetPath}` } : undefined;
    }

    private async rewriteSource(
        source: string,
        filename: string,
        group: SourceGroup | undefined,
        componentName: string,
        groups: readonly SourceGroup[],
        knownComponents: Set<string> | undefined,
        session: DependencyAnalysisSession,
    ): Promise<RewrittenModuleSource> {
        if (!isDeliverySource(filename)) {
            return { code: source, filename, dependencies: [] };
        }
        const analyzed = session.analyze(source, filename);
        const moduleResolver = await session.getModuleResolver();
        const strictResolution = Boolean(this.moduleResolver) || this.fs instanceof DiskFileSystemAdapter;
        if (strictResolution && analyzed.analysis.completeness === 'invalid') {
            const details = analyzed.analysis.diagnostics.map(diagnostic => diagnostic.message).join('; ');
            throw new Error(`Failed to parse module references in "${filename}": ${details}`);
        }

        const rewrittenSpecifiers = new Map<string, string>();
        const rewrittenStyles = new Map<string, string>();
        const resolvedReferences: NonNullable<RewrittenModuleSource['resolvedReferences']>[number][] = [];
        const importerPath = this.getDeliveryTarget(filename, groups, knownComponents)?.path;
        for (const { kind, specifier } of analyzed.analysis.references) {
            if (!isStyleReference(kind)) continue;
            const key = `${kind}:${specifier}`;
            if (rewrittenStyles.has(key)) continue;
            const resolution = moduleResolver?.resolve(filename, specifier, kind);
            session.recordResolution(resolution);
            if (!resolution || resolution.kind === 'external') continue;
            const resolvedPath = resolution.resolvedPath;
            if (resolution.kind !== 'internal' || !resolvedPath) {
                const details = resolution.diagnostics.map(diagnostic => diagnostic.message).join('; ');
                throw new Error(`Unable to resolve style reference "${specifier}" from "${filename}": ${details}`);
            }
            const target = this.getAssetDeliveryTarget(resolvedPath, groups, knownComponents);
            if (!target) {
                throw new Error(`Unable to deliver style reference "${specifier}" from "${filename}": source "${resolvedPath}" is outside the Registry component, shared and assets directories.`);
            }
            const suffix = specifier.slice(getModuleSpecifierPath(specifier).length);
            let deliveryPrefix = '@/';
            let deliveredPath = target.path;
            if (importerPath?.startsWith(COMPONENT_DELIVERY_PREFIX) && target.path.startsWith(COMPONENT_DELIVERY_PREFIX)) {
                // 两端共用组件安装根，项目的组件别名不影响相对位置。
                deliveredPath = path.posix.relative(path.posix.dirname(importerPath), target.path);
                deliveryPrefix = deliveredPath.startsWith('../') ? '' : './';
            }
            const rewrittenSpecifier = deliveryPrefix
                + (kind === 'style-asset' ? encodeStyleAssetPath(deliveredPath) : deliveredPath) + suffix;
            const assetDeliveryPath = !target.group || target.group.context === 'locale' ? target.path : undefined;
            rewrittenStyles.set(key, rewrittenSpecifier);
            resolvedReferences.push({ specifier: rewrittenSpecifier, resolvedPath, assetDeliveryPath });
        }
        for (const dependency of analyzed.analysis.dependencies) {
            const { specifier, isTemplateAsset } = dependency;
            const needsRuntime = requiresRuntimeModule(dependency);
            const resolution = moduleResolver?.resolve(filename, specifier, isTemplateAsset ? 'asset' : needsRuntime ? 'runtime' : 'type');
            session.recordResolution(resolution);
            const resolvedPath = resolution?.kind === 'internal'
                ? resolution.resolvedPath
                : isTemplateAsset ? undefined : this.getGeneratedIndexPath(resolution, componentName, knownComponents);
            const runtimeExtension = resolvedPath ? getModuleFileExtension(resolvedPath) : '';
            const typeResolution = !isTemplateAsset && needsRuntime && (resolution?.kind === 'unresolved' || JS_MODULE_EXTENSION.test(runtimeExtension))
                ? moduleResolver?.resolve(filename, specifier, 'type')
                : undefined;
            session.recordResolution(typeResolution);
            const declarationPath = typeResolution?.resolvedPath;
            const declaration = declarationPath && isModuleDeclarationFile(declarationPath) ? declarationPath : undefined;
            if (resolvedPath) {
                const target = isTemplateAsset
                    ? this.getAssetDeliveryTarget(resolvedPath, groups, knownComponents)
                    : this.getDeliveryTarget(resolvedPath, groups, knownComponents);
                if (isTemplateAsset && !target) {
                    throw new Error(`Unable to deliver template asset "${specifier}" from "${filename}": source "${resolvedPath}" is outside the Registry component, shared and assets directories.`);
                }
                const retainRelative = isTemplateAsset && target?.group === group && /^\.{1,2}\//u.test(specifier);
                const rewrittenSpecifier = target && !retainRelative
                    ? this.toDeliverySpecifier(specifier, target, isTemplateAsset)
                    : specifier;
                rewrittenSpecifiers.set(specifier, rewrittenSpecifier);
                const assetDeliveryPath = isTemplateAsset && target && (!target.group || target.group.context === 'locale')
                    ? target.path
                    : undefined;
                resolvedReferences.push({ specifier: rewrittenSpecifier, resolvedPath, assetDeliveryPath });
                if (declaration) {
                    const declarationExtension = getModuleFileExtension(declaration);
                    const runtimeStem = resolvedPath.slice(0, -runtimeExtension.length);
                    const declarationStem = declaration.slice(0, -declarationExtension.length);
                    if (runtimeStem === declarationStem && isModuleExtensionSubstitution(runtimeExtension, declarationExtension)) {
                        resolvedReferences.push({ specifier: rewrittenSpecifier, resolvedPath: declaration });
                    }
                }
                continue;
            }
            if (isTemplateAsset && resolution?.kind === 'external' && !specifier.startsWith('/')) {
                throw new Error(`Unable to resolve template asset "${specifier}" from "${filename}": configure its local alias in tsconfig paths.`);
            }
            if (declaration) {
                throw new Error(`Unable to resolve runtime module "${specifier}" from "${filename}". Found only the TypeScript declaration "${declaration}".`);
            }
            if (dependency.hasVerbatimSideEffect && resolution && resolution.kind !== 'external') {
                throw new Error(`Unable to resolve runtime module "${specifier}" from "${filename}". Inline type bindings retain module side effects with verbatimModuleSyntax.`);
            }
            if (strictResolution && resolution && resolution.kind !== 'external') {
                const details = resolution.diagnostics.map(diagnostic => diagnostic.message).join('; ');
                throw new Error(`Unable to resolve module "${specifier}" from "${filename}": ${details}`);
            }
            const rewrittenSpecifier = resolveRewrittenSpecifier(specifier, componentName, group?.context, knownComponents);
            rewrittenSpecifiers.set(specifier, rewrittenSpecifier);
            resolvedReferences.push({ specifier: rewrittenSpecifier });
        }

        return {
            ...rewriteAnalyzedImports(analyzed, componentName, group?.context, knownComponents, rewrittenSpecifiers, rewrittenStyles),
            resolvedReferences,
        };
    }

    public async resolveComponentClosure(
        name: string,
        componentInfo: MergedRegistryEntry,
        knownComponents?: Set<string>,
        publicProjection?: PublicComponentProjection,
        session: DependencyAnalysisSession = this.createAnalysisSession(),
    ): Promise<ResolvedComponentClosure> {
        if (!publicProjection) {
            throw new Error(`Public component projection is required for Registry component "${name}"`);
        }

        const moduleResolver = await session.getModuleResolver();
        await this.assertPublicProjectionSources(name, publicProjection, moduleResolver, session);
        const groups = this.getGroups(name);
        const componentGroup = groups[0];
        const registryDependencies = new Set<string>();
        const referencedAssets = new Map<string, string>();
        const rewrittenAssets = new Map<string, string>();
        const queuedFiles = new Set<string>();
        const pending: ({ group: SourceGroup; filename: string } | { assetPath: string; filename: string })[] = [];

        const enqueue = (group: SourceGroup, filename: string): void => {
            if (queuedFiles.has(filename)) return;
            queuedFiles.add(filename);
            session.addBuildInputs([filename]);
            pending.push({ group, filename });
        };

        const addDependencies = (rewritten: RewrittenModuleSource): void => {
            assertKnownRegistryDeps(rewritten, name, path.basename(rewritten.filename), knownComponents);
            const templateAssetPaths = new Set(rewritten.resolvedReferences
                ?.filter(reference => reference.assetDeliveryPath)
                .map(reference => reference.specifier));
            for (const dependency of extractRegistryDeps({
                ...rewritten,
                dependencies: rewritten.dependencies.filter(entry => !entry.isTemplateAsset || !templateAssetPaths.has(entry.specifier)),
            }, name, knownComponents)) {
                registryDependencies.add(dependency);
            }

            for (const reference of rewritten.resolvedReferences ?? []) {
                const filename = reference.resolvedPath;
                if (!filename) continue;
                if (reference.assetDeliveryPath) {
                    if (!referencedAssets.has(reference.assetDeliveryPath) && isCssStylesheet(filename)) {
                        pending.push({ assetPath: reference.assetDeliveryPath, filename });
                    }
                    referencedAssets.set(reference.assetDeliveryPath, filename);
                    continue;
                }
                const sourceGroup = this.getDeliveryTarget(filename, groups, knownComponents)?.group;
                if (sourceGroup) enqueue(sourceGroup, filename);
            }

            const unresolved = {
                ...rewritten,
                dependencies: rewritten.dependencies.filter(dependency =>
                    rewritten.resolvedReferences?.some(reference =>
                        reference.specifier === dependency.specifier && !reference.resolvedPath,
                    ),
                ),
            };
            for (const group of groups) {
                const names = group.context === 'component'
                    ? extractComponentFileDeps(unresolved, name)
                    : extractDeps(unresolved, group.deliveryPath);
                for (const filename of names) {
                    enqueue(group, this.resolveSourcePath(group.directory, filename, moduleResolver, session));
                }
            }
        };

        const seededFiles = {
            component: componentInfo.files,
            composable: componentInfo.composables,
            directive: componentInfo.directives,
            lib: componentInfo.lib?.filter(filename => !this.libExclude.has(filename)),
            locale: [],
            types: [],
        };
        const indexFilename = path.resolve(componentGroup.directory, 'index.ts');
        queuedFiles.add(toPosixPath(indexFilename));
        for (const group of groups) {
            for (const file of seededFiles[group.context] ?? []) {
                const filename = this.resolveSourcePath(group.directory, file, moduleResolver, session);
                const target = this.getDeliveryTarget(filename, groups, knownComponents);
                if (target?.group || !target) enqueue(target?.group ?? group, filename);
            }
        }

        const index = await this.rewriteSource(
            buildRegistryComponentIndex(publicProjection, this.componentIndexBuilder),
            indexFilename,
            componentGroup,
            name,
            groups,
            knownComponents,
            session,
        );
        addDependencies(index);

        for (const entry of pending) {
            const { filename } = entry;
            if ('assetPath' in entry) {
                const source = await session.readSourceText(filename, name);
                const rewritten = await this.rewriteSource(source, filename, undefined, name, groups, knownComponents, session);
                addDependencies(rewritten);
                rewrittenAssets.set(entry.assetPath, rewritten.code);
                continue;
            }
            const { group } = entry;
            const relativePath = relativeModulePath(group.directory, filename);
            if (!relativePath) throw new Error(`Source file is outside of its directory: ${filename}`);
            if (group.context === 'locale') registryDependencies.add('locale-zh-cn');

            const exists = await this.fs.pathExists(filename);
            if (!exists) {
                if (group.context === 'locale') continue;
                const label = {
                    component: 'Source',
                    composable: 'Composable',
                    directive: 'Directive',
                    lib: 'Lib',
                    types: 'Type',
                }[group.context];
                throw new Error(`${label} file not found at ${filename}`);
            }

            const raw = await session.readSourceText(filename, name);
            const source = MODULE_SOURCE_PATTERN.test(filename) ? raw.replace(/\r\n/g, '\n') : raw;
            const rewritten = await this.rewriteSource(source, filename, group, name, groups, knownComponents, session);
            addDependencies(rewritten);

            if (group.context === 'locale' || (group.context === 'lib' && this.libExclude.has(relativePath))) continue;
            const deliveryPath = `${group.deliveryPath}/${relativePath}`;
            group.files.push({ path: deliveryPath, content: rewritten.code, type: getFileType(deliveryPath) });
        }

        const indexPath = `${componentGroup.deliveryPath}/index.ts`;
        componentGroup.files.push({ path: indexPath, content: index.code, type: getFileType(indexPath) });
        const files = new Map(groups.flatMap(group => group.files).map(file => [file.path, file]));
        for (const [assetPath, filename] of referencedAssets) {
            if (files.has(assetPath)) continue;
            files.set(assetPath, {
                path: assetPath,
                content: rewrittenAssets.get(assetPath) ?? await session.readSourceText(filename, name),
                type: getFileType(assetPath),
            });
        }
        return {
            files: [...files.values()],
            registryDependencies: Array.from(registryDependencies).sort(),
        };
    }
}
