import { isBuiltin } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { SfcAstEngine } from './ast/sfc-ast-engine.js';
import { toPosixPath } from './path.js';
import type {
    ModuleAnalysisResult,
    SourceLanguage,
} from './ast/types.js';

export type { ModuleReference, SourceRange } from './ast/types.js';

export const DEFAULT_MODULE_EXTENSIONS = Object.freeze([
    '.mjs',
    '.js',
    '.ts',
    '.d.ts',
    '.tsx',
    '.jsx',
    '.json',
    '.vue',
] as const);

const TS_EXTENSION_SUBSTITUTIONS: Readonly<Partial<Record<string, readonly string[]>>> = Object.freeze({
    '.js': ['.ts', '.tsx', '.d.ts'],
    '.jsx': ['.tsx', '.ts', '.d.ts'],
    '.mjs': ['.mts', '.d.mts'],
    '.cjs': ['.cts', '.d.cts'],
} as const);

const DECLARATION_EXTENSION_PATTERN = /\.d\.[cm]?ts$/u;
const TSCONFIG_NO_INPUTS_DIAGNOSTIC = 18003;
const PACKAGE_RESOLUTION_OPTIONS: ts.CompilerOptions = {
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
};

export function getModuleSpecifierPath(specifier: string): string {
    const suffixOffset = specifier.slice(1).search(/[?#]/u);
    return suffixOffset < 0 ? specifier : specifier.slice(0, suffixOffset + 1);
}

export function decodeStyleAssetPath(filename: string): string {
    try {
        return decodeURIComponent(filename);
    } catch {
        return filename;
    }
}

export function encodeStyleAssetPath(filename: string): string {
    return filename.split('/').map(segment => encodeURIComponent(segment)
        .replace(/[!'()*]/gu, character => `%${character.charCodeAt(0).toString(16).toUpperCase()}`)).join('/');
}

export function isModuleExtensionSubstitution(requested: string, resolved: string): boolean {
    return TS_EXTENSION_SUBSTITUTIONS[requested]?.includes(resolved) ?? false;
}

export function getModuleFileExtension(filename: string): string {
    return DECLARATION_EXTENSION_PATTERN.exec(filename)?.[0] ?? path.extname(filename);
}

export function isModuleDeclarationFile(filename: string): boolean {
    return DECLARATION_EXTENSION_PATTERN.test(filename);
}

export interface ModuleAlias {
    readonly find: string;
    readonly replacement: string | readonly string[];
    readonly baseDir?: string;
}

export interface ModuleResolverOptions {
    readonly rootDir: string;
    readonly tsconfigPath?: string;
    readonly assetSourceRoot?: string;
    readonly onConfigInput?: (filename: string) => void;
    readonly aliases?: readonly ModuleAlias[];
    readonly viteAliases?: readonly ModuleAlias[];
    readonly extensions?: readonly string[];
    readonly enforceCaseSensitive?: boolean;
    readonly fileExists?: (absolutePath: string) => boolean;
    readonly configHost?: ts.ModuleResolutionHost & { readonly useCaseSensitiveFileNames: boolean };
    readonly probeStylePackage?: (
        importer: string,
        specifier: string,
        packageName: string,
        kind: StyleModuleResolutionMode,
    ) => { readonly error?: string; readonly lookupPaths: readonly string[] } | undefined;
}

export type ModuleResolutionKind = 'internal' | 'external' | 'unresolved' | 'ambiguous';

export interface ModuleResolutionDiagnostic {
    readonly code:
        | 'MODULE_CONFIG_ERROR'
        | 'MODULE_ALIAS_AMBIGUOUS'
        | 'MODULE_NOT_FOUND'
        | 'MODULE_PATH_CASE_MISMATCH'
        | 'MODULE_PATH_AMBIGUOUS'
        | 'MODULE_OUTSIDE_ROOT';
    readonly severity: 'error' | 'warning';
    readonly importer: string;
    readonly specifier: string;
    readonly message: string;
    readonly candidates?: readonly string[];
}

export interface ModuleResolution {
    readonly importer: string;
    readonly specifier: string;
    readonly kind: ModuleResolutionKind;
    readonly resolvedPath?: string;
    readonly normalizedPath?: string;
    readonly packageName?: string;
    readonly packageSubpath?: string;
    readonly isNodeBuiltin?: boolean;
    readonly candidates: readonly string[];
    readonly lookupPaths?: readonly string[];
    readonly diagnostics: readonly ModuleResolutionDiagnostic[];
}

export interface ModuleSourceAnalysis {
    readonly importer: string;
    readonly analysis: ModuleAnalysisResult;
}

type StyleModuleResolutionMode = 'style-asset' | 'style-src';
type ModuleResolutionMode = 'source' | 'type' | 'runtime' | 'asset' | StyleModuleResolutionMode;

function isAssetMode(mode: ModuleResolutionMode): boolean {
    return mode === 'asset' || mode === 'style-asset' || mode === 'style-src';
}

export interface ModuleResolver {
    readonly rootDir: string;
    readonly extensions: readonly string[];
    readonly aliases: readonly ModuleAlias[];
    resolve(importer: string, specifier: string, mode?: ModuleResolutionMode): ModuleResolution;
    analyze(source: string, importer: string, language?: SourceLanguage): ModuleSourceAnalysis;
}

interface ResolverAlias extends ModuleAlias {
    readonly fromTsconfig?: true;
}

interface AliasMatch {
    readonly alias: ResolverAlias;
    readonly suffix: string;
    readonly score: number;
}

interface PathCandidate {
    readonly absolutePath: string;
}

interface ExactPathResult {
    readonly status: 'file' | 'missing' | 'case-mismatch' | 'ambiguous';
    readonly actualPath?: string;
    readonly candidates?: readonly string[];
}

const PACKAGE_SCOPE_SEPARATOR = '/';
const CURRENT_DIRECTORY = '.';
const PARENT_DIRECTORY = '..';
const WILDCARD = '*';

function toPosix(value: string): string {
    return toPosixPath(value);
}

function normalizeAbsolute(value: string): string {
    return toPosix(path.resolve(value));
}

function isPathInside(rootDir: string, targetPath: string): boolean {
    const root = path.resolve(rootDir);
    const target = path.resolve(targetPath);
    const relative = path.relative(root, target);
    return relative === '' || (relative !== PARENT_DIRECTORY && !relative.startsWith(`${PARENT_DIRECTORY}${path.sep}`) && !relative.startsWith(`${PARENT_DIRECTORY}/`) && !path.isAbsolute(relative));
}

function normalizeRelative(rootDir: string, targetPath: string): string {
    const relative = path.relative(path.resolve(rootDir), path.resolve(targetPath));
    return toPosix(relative || CURRENT_DIRECTORY);
}

function isKnownExtension(value: string, extensions: readonly string[]): boolean {
    return extensions.includes(value.toLowerCase());
}

interface ResolverCache {
    readonly directoryEntries: Map<string, readonly string[]>;
    readonly exactPaths: Map<string, ExactPathResult>;
    readonly resolutions: Map<string, ModuleResolution>;
}

function createResolverCache(): ResolverCache {
    return {
        directoryEntries: new Map<string, readonly string[]>(),
        exactPaths: new Map<string, ExactPathResult>(),
        resolutions: new Map<string, ModuleResolution>(),
    };
}

function readDirectoryEntries(directoryPath: string, cache?: ResolverCache): readonly string[] {
    const cached = cache?.directoryEntries.get(directoryPath);
    if (cached) return cached;
    try {
        const entries = fs.readdirSync(directoryPath);
        cache?.directoryEntries.set(directoryPath, entries);
        return entries;
    } catch {
        const empty: readonly string[] = [];
        cache?.directoryEntries.set(directoryPath, empty);
        return empty;
    }
}

function inspectExactPath(
    targetPath: string,
    enforceCaseSensitive: boolean,
    rootDir?: string,
    cache?: ResolverCache,
): ExactPathResult {
    const absolutePath = path.resolve(targetPath);
    const cacheKey = `${absolutePath}:${enforceCaseSensitive ? '1' : '0'}:${rootDir ?? ''}`;
    const cached = cache?.exactPaths.get(cacheKey);
    if (cached) return cached;

    const result = inspectExactPathUncached(absolutePath, enforceCaseSensitive, rootDir, cache);
    cache?.exactPaths.set(cacheKey, result);
    return result;
}

function inspectExactPathUncached(
    absolutePath: string,
    enforceCaseSensitive: boolean,
    rootDir?: string,
    cache?: ResolverCache,
): ExactPathResult {
    if (!enforceCaseSensitive) {
        try {
            return fs.statSync(absolutePath).isFile() ? { status: 'file', actualPath: absolutePath } : { status: 'missing' };
        } catch {
            return { status: 'missing' };
        }
    }

    if (process.platform === 'win32' || process.platform === 'darwin') {
        try {
            if (!fs.existsSync(absolutePath)) return { status: 'missing' };
        } catch {
            return { status: 'missing' };
        }
    }

    const anchor = rootDir && isPathInside(rootDir, absolutePath)
        ? path.resolve(rootDir)
        : null;

    if (!anchor) {
        try {
            return fs.statSync(absolutePath).isFile() ? { status: 'file', actualPath: absolutePath } : { status: 'missing' };
        } catch {
            return { status: 'missing' };
        }
    }

    let current = anchor;
    const relativePath = path.relative(anchor, absolutePath);
    const segments = relativePath.split(path.sep).filter(Boolean);
    let hasCaseMismatch = false;

    for (const segment of segments) {
        const matches = readDirectoryEntries(current, cache).filter((entry) => entry.toLowerCase() === segment.toLowerCase());
        if (matches.length === 0) return { status: 'missing' };
        if (matches.length > 1) {
            return {
                status: 'ambiguous',
                candidates: matches.map((entry) => path.join(current, entry)),
            };
        }
        if (matches[0] !== segment) {
            hasCaseMismatch = true;
        }
        current = path.join(current, matches[0]);
    }

    try {
        if (!fs.statSync(current).isFile()) return { status: 'missing' };
    } catch {
        return { status: 'missing' };
    }

    if (hasCaseMismatch) {
        return {
            status: 'case-mismatch',
            candidates: [current],
        };
    }

    return { status: 'file', actualPath: current };
}

function collectCandidates(
    basePath: string,
    extensions: readonly string[],
    mode: ModuleResolutionMode,
): PathCandidate[] {
    if (isAssetMode(mode)) return [{ absolutePath: path.resolve(basePath) }];
    const candidates: PathCandidate[] = [];
    const addCandidate = (candidatePath: string): void => {
        if (mode === 'runtime' && isModuleDeclarationFile(candidatePath)) return;
        const absolutePath = path.resolve(candidatePath);
        if (candidates.some((item) => item.absolutePath === absolutePath)) return;
        candidates.push({ absolutePath });
    };

    const extension = getModuleFileExtension(basePath).toLowerCase();
    const substitutions = TS_EXTENSION_SUBSTITUTIONS[extension];
    if (extension && (substitutions || isKnownExtension(extension, extensions))) {
        if (mode !== 'type') addCandidate(basePath);
        substitutions?.forEach(replacement => addCandidate(basePath.slice(0, -extension.length) + replacement));
        if (mode === 'type') addCandidate(basePath);
    } else if (extension) {
        addCandidate(basePath);
        extensions.forEach((item) => addCandidate(`${basePath}${item}`));
    } else {
        extensions.forEach((item) => addCandidate(`${basePath}${item}`));
        addCandidate(basePath);
    }

    extensions.forEach((item) => addCandidate(path.join(basePath, `index${item}`)));
    return candidates;
}

function packageIdentity(specifier: string): { packageName: string; packageSubpath?: string } {
    const segments = specifier.split(PACKAGE_SCOPE_SEPARATOR).filter(Boolean);
    if (segments[0]?.startsWith('@') && segments.length >= 2) {
        return {
            packageName: segments.slice(0, 2).join(PACKAGE_SCOPE_SEPARATOR),
            packageSubpath: segments.length > 2 ? segments.slice(2).join(PACKAGE_SCOPE_SEPARATOR) : undefined,
        };
    }
    return {
        packageName: segments[0] ?? specifier,
        packageSubpath: segments.length > 1 ? segments.slice(1).join(PACKAGE_SCOPE_SEPARATOR) : undefined,
    };
}

function aliasMatches(specifier: string, alias: ResolverAlias): AliasMatch | undefined {
    const wildcardIndex = alias.find.indexOf(WILDCARD);
    if (wildcardIndex >= 0) {
        const prefix = alias.find.slice(0, wildcardIndex);
        const suffix = alias.find.slice(wildcardIndex + WILDCARD.length);
        if (!specifier.startsWith(prefix) || !specifier.endsWith(suffix)) return undefined;
        const middleEnd = specifier.length - suffix.length;
        if (middleEnd < prefix.length) return undefined;
        return {
            alias,
            suffix: specifier.slice(prefix.length, middleEnd),
            score: alias.fromTsconfig ? prefix.length : prefix.length + suffix.length + WILDCARD.length,
        };
    }
    if (specifier === alias.find) return { alias, suffix: '', score: Number.POSITIVE_INFINITY };
    if (alias.fromTsconfig || !specifier.startsWith(`${alias.find}/`)) return undefined;
    return {
        alias,
        suffix: specifier.slice(alias.find.length).replace(/^\//, ''),
        score: alias.find.length,
    };
}

function applyAlias(alias: ResolverAlias, suffix: string): string[] {
    const replacements = typeof alias.replacement === 'string' ? [alias.replacement] : [...alias.replacement];
    return replacements.map((replacement) => {
        if (replacement.includes(WILDCARD)) return replacement.replace(WILDCARD, suffix);
        if (!suffix || alias.fromTsconfig) return replacement;
        return path.join(replacement, suffix);
    });
}

function getAliasBaseDir(alias: ModuleAlias, rootDir: string): string {
    return alias.baseDir ? path.resolve(alias.baseDir) : path.resolve(rootDir);
}

function parseTsconfigAliases(
    tsconfigPath: string,
    onConfigInput?: ModuleResolverOptions['onConfigInput'],
    fs: NonNullable<ModuleResolverOptions['configHost']> = ts.sys,
): ResolverAlias[] {
    const host: ts.ParseConfigHost = {
        ...fs,
        // 别名解析只读取配置及其继承链，源码由调用方扫描。
        readDirectory: () => [],
        readFile(filename: string) {
            onConfigInput?.(filename);
            return fs.readFile(filename);
        },
        fileExists(filename: string) {
            onConfigInput?.(filename);
            return fs.fileExists(filename);
        },
    };
    const configFile = ts.readConfigFile(tsconfigPath, host.readFile);
    if (configFile.error) {
        const message = ts.flattenDiagnosticMessageText(configFile.error.messageText, '\n');
        throw new Error(`无法读取 tsconfig：${tsconfigPath}：${message}`);
    }
    const parsed = ts.parseJsonConfigFileContent(configFile.config, host, path.dirname(tsconfigPath));
    const errors = parsed.errors.filter(error => error.code !== TSCONFIG_NO_INPUTS_DIAGNOSTIC);
    if (errors.length > 0) {
        const message = errors
            .map((error) => ts.flattenDiagnosticMessageText(error.messageText, '\n'))
            .join('\n');
        throw new Error(`tsconfig 解析失败：${tsconfigPath}：${message}`);
    }
    const paths = parsed.options.paths ?? {};
    const { baseUrl, pathsBasePath } = parsed.options;
    const baseDir = baseUrl ?? (typeof pathsBasePath === 'string' ? pathsBasePath : path.dirname(tsconfigPath));
    return Object.entries(paths).flatMap(([find, replacements]) => {
        if (!Array.isArray(replacements) || replacements.length === 0) return [];
        return [{ find, replacement: replacements, baseDir, fromTsconfig: true }];
    });
}

function mergeAliases(options: ModuleResolverOptions): ResolverAlias[] {
    const aliases = [
        ...(options.aliases ?? []),
        ...(options.viteAliases ?? []),
        ...(options.tsconfigPath ? parseTsconfigAliases(options.tsconfigPath, options.onConfigInput, options.configHost) : []),
    ];
    const seen = new Set<string>();
    return aliases.filter((alias) => {
        const replacements = typeof alias.replacement === 'string' ? [alias.replacement] : alias.replacement;
        if (!alias.find || replacements.length === 0 || replacements.some((replacement) => !replacement)) {
            throw new Error('模块别名必须包含非空 find 和 replacement。');
        }
        const key = `${alias.find}\u0000${alias.baseDir ?? ''}\u0000${replacements.join('\u0001')}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
}

function createDiagnostic(
    code: ModuleResolutionDiagnostic['code'],
    importer: string,
    specifier: string,
    message: string,
    candidates?: readonly string[],
): ModuleResolutionDiagnostic {
    return { code, severity: 'error', importer, specifier, message, candidates };
}

function resolveInternal(
    rootDir: string,
    importer: string,
    specifier: string,
    candidates: readonly string[],
    inspect: (candidate: string) => ExactPathResult,
    stopAtFirstMatch: boolean,
): ModuleResolution {
    const diagnostics: ModuleResolutionDiagnostic[] = [];
    const caseMismatchCandidates: string[] = [];
    const ambiguousCandidates: string[] = [];
    const resolvedCandidates: string[] = [];

    for (const candidate of candidates) {
        const exact = inspect(candidate);
        if (exact.status === 'file' && exact.actualPath) {
            if (!isPathInside(rootDir, exact.actualPath)) {
                diagnostics.push(createDiagnostic(
                    'MODULE_OUTSIDE_ROOT',
                    importer,
                    specifier,
                    `模块引用越过项目根目录：${specifier}`,
                    [exact.actualPath],
                ));
                return {
                    importer,
                    specifier,
                    kind: 'unresolved',
                    candidates: [normalizeAbsolute(exact.actualPath)],
                    diagnostics,
                };
            }
            resolvedCandidates.push(exact.actualPath);
            if (stopAtFirstMatch) break;
            continue;
        }
        if (exact.status === 'case-mismatch') caseMismatchCandidates.push(...(exact.candidates ?? []));
        if (exact.status === 'ambiguous') ambiguousCandidates.push(...(exact.candidates ?? []));
    }

    const uniqueResolved = [...new Set(resolvedCandidates)];
    if (uniqueResolved.length > 0) {
        const selected = uniqueResolved[0];
        return {
            importer,
            specifier,
            kind: 'internal',
            resolvedPath: normalizeAbsolute(selected),
            normalizedPath: normalizeRelative(rootDir, selected),
            candidates: uniqueResolved.map(normalizeAbsolute),
            diagnostics,
        };
    }
    if (ambiguousCandidates.length > 0) {
        const unique = [...new Set(ambiguousCandidates)].map(normalizeAbsolute);
        diagnostics.push(createDiagnostic(
            'MODULE_PATH_AMBIGUOUS',
            importer,
            specifier,
            `模块路径存在多个大小写匹配项：${specifier}`,
            unique,
        ));
        return { importer, specifier, kind: 'ambiguous', candidates: unique, diagnostics };
    }
    if (caseMismatchCandidates.length > 0) {
        const unique = [...new Set(caseMismatchCandidates)].map(normalizeAbsolute);
        diagnostics.push(createDiagnostic(
            'MODULE_PATH_CASE_MISMATCH',
            importer,
            specifier,
            `模块路径大小写与磁盘文件不一致：${specifier}`,
            unique,
        ));
        return { importer, specifier, kind: 'unresolved', candidates: unique, diagnostics };
    }
    diagnostics.push(createDiagnostic(
        'MODULE_NOT_FOUND',
        importer,
        specifier,
        `无法解析模块引用：${specifier}`,
        candidates.map((item) => normalizeAbsolute(item)),
    ));
    return { importer, specifier, kind: 'unresolved', candidates: candidates.map(normalizeAbsolute), diagnostics };
}

export function normalizeModulePath(rootDir: string, targetPath: string): string {
    return normalizeRelative(rootDir, targetPath);
}

export function loadModuleAliases(tsconfigPath: string): readonly ModuleAlias[] {
    return parseTsconfigAliases(path.resolve(tsconfigPath));
}

export function createModuleResolver(options: ModuleResolverOptions): ModuleResolver {
    const rootDir = normalizeAbsolute(options.rootDir);
    const extensions = Object.freeze([...(options.extensions ?? DEFAULT_MODULE_EXTENSIONS)]);
    const typeExtensions = [...new Set([
        ...(TS_EXTENSION_SUBSTITUTIONS['.js'] ?? []).filter(extension => extensions.includes(extension)),
        ...extensions,
    ])];
    const enforceCaseSensitive = options.enforceCaseSensitive ?? true;
    const aliases = Object.freeze(mergeAliases({ ...options, rootDir }));
    const cache = createResolverCache();
    const packageHost = options.configHost ?? ts.sys;
    const packageCache = ts.createModuleResolutionCache(rootDir, packageHost.useCaseSensitiveFileNames ? value => value : value => value.toLowerCase());
    const fileExists = options.fileExists;
    const inspect = fileExists
        ? (candidate: string): ExactPathResult => fileExists(normalizeAbsolute(candidate))
            ? { status: 'file', actualPath: candidate }
            : { status: 'missing' }
        : (candidate: string): ExactPathResult => inspectExactPath(candidate, enforceCaseSensitive, rootDir, cache);

    const resolver: ModuleResolver = {
        rootDir,
        extensions,
        aliases,
        resolve(importer: string, specifier: string, mode: ModuleResolutionMode = 'source'): ModuleResolution {
            const normalizedImporter: string = normalizeAbsolute(importer);
            const cacheKey: string = `${normalizedImporter}\0${specifier}\0${mode}`;
            const cached: ModuleResolution | undefined = cache.resolutions.get(cacheKey);
            if (cached) return cached;

            const specifierPath = getModuleSpecifierPath(specifier);
            const modulePath = mode === 'style-asset' ? decodeStyleAssetPath(specifierPath) : specifierPath;
            const isAsset = isAssetMode(mode);
            const isRelative: boolean = /^(?:\.{1,2})(?:[\\/]|$)/u.test(modulePath);
            const isWinDrive: boolean = /^[a-zA-Z]:[/\\]/.test(modulePath);
            const isPosixAbs: boolean = modulePath.startsWith('/');
            const isAbsolute: boolean = isWinDrive || isPosixAbs || path.isAbsolute(modulePath);
            const moduleExtensions = mode === 'type' ? typeExtensions : extensions;
            const external = (lookupPaths?: readonly string[]): ModuleResolution => {
                const identity = packageIdentity(modulePath);
                return {
                    importer: normalizedImporter,
                    specifier,
                    kind: 'external',
                    ...identity,
                    isNodeBuiltin: isBuiltin(modulePath),
                    candidates: [],
                    lookupPaths,
                    diagnostics: [],
                };
            };
            const resolveFrom = (basePaths: readonly string[], stopAtFirstMatch = false): ModuleResolution => {
                const candidates = basePaths.flatMap(basePath =>
                    collectCandidates(basePath, moduleExtensions, mode).map(item => item.absolutePath));
                const resolution = resolveInternal(rootDir, normalizedImporter, specifier, candidates, inspect, stopAtFirstMatch);
                const selected = resolution.resolvedPath && candidates.findIndex(candidate =>
                    normalizeAbsolute(candidate) === resolution.resolvedPath);
                const lookupPaths = typeof selected === 'number' && selected >= 0
                    ? candidates.slice(0, selected + 1)
                    : candidates;
                return { ...resolution, lookupPaths: lookupPaths.map(normalizeAbsolute) };
            };
            const resolveStylePackage = (kind: StyleModuleResolutionMode, localLookupPaths: readonly string[] = []): ModuleResolution => {
                const { packageName } = packageIdentity(modulePath);
                const probe = options.probeStylePackage?.(normalizedImporter, modulePath, packageName, kind);
                const lookupPaths = [...localLookupPaths, ...(probe?.lookupPaths.map(normalizeAbsolute) ?? [])];
                if (!probe?.error) return external(lookupPaths);
                return {
                    importer: normalizedImporter,
                    specifier,
                    kind: 'unresolved',
                    lookupPaths,
                    candidates: lookupPaths,
                    diagnostics: [createDiagnostic('MODULE_NOT_FOUND', normalizedImporter, specifier, probe.error, lookupPaths)],
                };
            };

            let result: ModuleResolution;

            if (isAsset && isPosixAbs) {
                const sourceRoot = options.assetSourceRoot;
                const projectRoot = sourceRoot && path.dirname(sourceRoot);
                const projectPath = projectRoot && path.resolve(projectRoot, modulePath.slice(1));
                const publicPath = projectRoot && path.resolve(projectRoot, 'public', modulePath.slice(1));
                const localPath = projectPath && sourceRoot && isPathInside(sourceRoot, projectPath) ? projectPath : undefined;
                if (localPath && (!publicPath || inspect(publicPath).status !== 'file')) {
                    const resolved = resolveFrom([localPath]);
                    result = { ...resolved, lookupPaths: [...(publicPath ? [publicPath] : []), ...(resolved.lookupPaths ?? [])] };
                } else {
                    result = {
                        importer: normalizedImporter,
                        specifier,
                        kind: 'external',
                        candidates: [],
                        lookupPaths: localPath && publicPath ? [publicPath, localPath] : [],
                        diagnostics: [],
                    };
                }
            } else if (isWinDrive && process.platform !== 'win32') {
                result = {
                    importer: normalizedImporter,
                    specifier,
                    kind: 'unresolved',
                    candidates: [],
                    diagnostics: [createDiagnostic(
                        'MODULE_NOT_FOUND',
                        normalizedImporter,
                        specifier,
                        `当前操作系统环境不支持解析 Windows 驱动器绝对路径：${specifier}`,
                    )],
                };
            } else if (!isRelative && !isAbsolute) {
                const matches = aliases
                    .map((alias) => aliasMatches(modulePath, alias))
                    .filter((match): match is AliasMatch => match !== undefined);
                if (matches.length > 0) {
                    const bestScore = Math.max(...matches.map((match) => match.score));
                    const topMatches = matches.filter((match) => match.score === bestScore);
                    // TypeScript 按声明顺序选择前缀等长的 paths 模式。
                    const firstTsconfigMatch = topMatches.find(match => match.alias.fromTsconfig);
                    const bestMatches = topMatches.filter(match => !match.alias.fromTsconfig || match === firstTsconfigMatch);
                    const aliasCandidates = bestMatches.flatMap((match) => applyAlias(match.alias, match.suffix).map((item) => path.resolve(getAliasBaseDir(match.alias, rootDir), item)));
                    const uniqueAliasCandidates = [...new Set(aliasCandidates)];
                    if (bestMatches.length > 1 && uniqueAliasCandidates.length > 1) {
                        const diagnostics = [createDiagnostic(
                            'MODULE_ALIAS_AMBIGUOUS',
                            normalizedImporter,
                            specifier,
                            `模块别名存在多个同优先级解析结果：${specifier}`,
                            uniqueAliasCandidates,
                        )];
                        result = {
                            importer: normalizedImporter,
                            specifier,
                            kind: 'ambiguous',
                            candidates: uniqueAliasCandidates.map(normalizeAbsolute),
                            diagnostics,
                        };
                    } else {
                        result = resolveFrom(uniqueAliasCandidates, uniqueAliasCandidates.length > 1);
                        if (firstTsconfigMatch && !isAsset && result.diagnostics.some(({ code }) => code === 'MODULE_NOT_FOUND')
                            && (isBuiltin(modulePath) || ts.resolveModuleName(modulePath, normalizedImporter, PACKAGE_RESOLUTION_OPTIONS, packageHost,
                                packageCache).resolvedModule?.isExternalLibraryImport)) {
                            result = external(result.lookupPaths);
                        }
                    }
                } else if (mode === 'style-src') {
                    result = resolveStylePackage(mode);
                } else if (mode === 'style-asset') {
                    result = resolveFrom([path.resolve(path.dirname(normalizedImporter), modulePath)]);
                    if (result.diagnostics.some(({ code }) => code === 'MODULE_NOT_FOUND')) {
                        // 裸路径的 npm 声明由交付闭包校验，保留本地候选用于监听。
                        result = resolveStylePackage(mode, result.lookupPaths);
                    }
                } else {
                    result = external();
                }
            } else {
                const normalizedSpec: string = isRelative ? toPosixPath(modulePath) : modulePath;
                const basePath: string = isAbsolute ? path.resolve(normalizedSpec) : path.resolve(path.dirname(normalizedImporter), normalizedSpec);
                result = resolveFrom([basePath]);
            }

            cache.resolutions.set(cacheKey, result);
            return result;
        },
        analyze(source, importer, language): ModuleSourceAnalysis {
            const normalizedImporter = normalizeAbsolute(importer);
            return {
                importer: normalizedImporter,
                analysis: SfcAstEngine.analyzeModules(source, normalizedImporter, language),
            };
        },
    };
    return resolver;
}

export function resolveModuleSpecifier(
    importer: string,
    specifier: string,
    options: ModuleResolverOptions,
): ModuleResolution {
    return createModuleResolver(options).resolve(importer, specifier);
}

export function analyzeModuleSource(
    source: string,
    importer: string,
    language?: SourceLanguage,
): ModuleSourceAnalysis {
    const normalizedImporter = normalizeAbsolute(importer);
    return {
        importer: normalizedImporter,
        analysis: SfcAstEngine.analyzeModules(source, normalizedImporter, language),
    };
}
