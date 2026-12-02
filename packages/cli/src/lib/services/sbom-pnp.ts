import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { toPosixPath } from 'brutx-shared-vue/path';
import ts from 'typescript';
import { parse as parseYaml } from 'yaml';
import type { FileSystemAdapter } from '../fs/file-system-adapter.js';

interface PnpPackage {
    directory: string;
    dependencies: ReadonlyMap<string, string>;
}

// undefined 表示由 Node 解析，null 表示 PnP 已接管但依赖不可用。
export type PnpResolver = (issuer: string, dependency: string) => string | null | undefined;

function* directoryKeys(directory: string): Iterable<string> {
    for (let current = directory; ; current = path.dirname(current)) {
        yield current;
        if (path.dirname(current) === current) return;
    }
}

function resolver(
    packages: ReadonlyMap<string, PnpPackage>,
    issuers: ReadonlyMap<string, PnpPackage>,
    issuerKeys: (directory: string) => Iterable<string> = directoryKeys,
): PnpResolver {
    return (issuer, dependency) => {
        for (const key of issuerKeys(issuer)) {
            const pkg = issuers.get(key);
            if (pkg) {
                const id = pkg.dependencies.get(dependency);
                return id === undefined ? null : packages.get(id)?.directory ?? null;
            }
        }
        return undefined;
    };
}

function pnpmRegistry(root: string, json: string): PnpResolver | undefined {
    const data = JSON.parse(json) as { packages?: Record<string, {
        url: string;
        dependencies: Record<string, string>;
    }> };
    if (!data?.packages) return undefined;

    const packages = new Map<string, PnpPackage>();
    const issuers = new Map<string, PnpPackage>();
    for (const [id, pkg] of Object.entries(data.packages)) {
        if (typeof pkg?.url !== 'string' || !pkg.dependencies) continue;
        const directory = pkg.url.startsWith('file:')
            ? fileURLToPath(pkg.url)
            : path.resolve(root, 'node_modules', pkg.url);
        const entry = { directory, dependencies: new Map(Object.entries(pkg.dependencies)) };
        packages.set(id, entry);
        if (!issuers.has(directory)) issuers.set(directory, entry);
    }
    return resolver(packages, issuers);
}

type Locator = [name: string | null, reference: string | null];
type SerializedDependency = string | Locator | null;
type SerializedPackage = [reference: string | null, {
    packageLocation: string | null;
    packageDependencies: Array<[string, SerializedDependency]>;
    discardFromLookup?: boolean;
}];

function* runtimeIssuerKeys(root: string, directory: string): Iterable<string> {
    const relative = toPosixPath(path.relative(root, directory));
    let location = /^(?:\/|\.{1,2}(?:\/|$))/.test(relative) ? relative : `./${relative}`;
    if (!location.endsWith('/')) location += '/';
    while (location) {
        yield location;
        if (location === '/') return;
        location = location.slice(0, location.lastIndexOf('/', location.length - 2) + 1);
    }
}

function runtimeState(root: string, json: string): PnpResolver | undefined {
    const data = JSON.parse(json) as { packageRegistryData?: Array<[string | null, SerializedPackage[]]> };
    if (!Array.isArray(data?.packageRegistryData)) return undefined;

    const packages = new Map<string, PnpPackage>();
    const issuers = new Map<string, PnpPackage>();
    const locations = new Set<string>();
    for (const [name, entries] of data.packageRegistryData) {
        for (const [reference, pkg] of entries) {
            if (typeof pkg.packageLocation !== 'string') continue;
            const dependencies = new Map<string, string>();
            for (const [alias, target] of pkg.packageDependencies) {
                if (target === null) continue;
                dependencies.set(alias, JSON.stringify(Array.isArray(target) ? target : [alias, target]));
            }
            const entry = { directory: path.resolve(root, pkg.packageLocation), dependencies };
            packages.set(JSON.stringify([name, reference]), entry);
            // 加载器用原始位置键匹配以斜杠结尾的 issuer 前缀。
            locations.add(pkg.packageLocation);
            if (!pkg.discardFromLookup) issuers.set(pkg.packageLocation, entry);
        }
    }
    const resolve = resolver(packages, issuers, directory => runtimeIssuerKeys(root, directory));
    return (issuer, dependency) => {
        const directory = resolve(issuer, dependency);
        if (typeof directory !== 'string') return directory;
        // 解析包导出时，加载器也要求目标目录能匹配一个定位器。
        for (const key of runtimeIssuerKeys(root, directory)) {
            if (locations.has(key)) return directory;
        }
        return null;
    };
}

export async function readPnpResolver(fs: FileSystemAdapter, root: string): Promise<PnpResolver | undefined> {
    const file = path.join(root, '.pnp.cjs');
    if (!await fs.pathExists(file)) return undefined;

    // 切换链接模式后，pnpm 可以保留旧的加载器文件。
    const modulesFile = path.join(root, 'node_modules', '.modules.yaml');
    if (await fs.pathExists(modulesFile)) {
        const modules = parseYaml(await fs.readFile(modulesFile, 'utf-8')) as { nodeLinker?: string } | null;
        if (modules?.nodeLinker && modules.nodeLinker !== 'pnp') return undefined;
    }

    const content = await fs.readFile(file, 'utf-8');
    // 只读取加载器中的静态包映射，避免执行加载器或包入口。
    const source = ts.createSourceFile(file, content, ts.ScriptTarget.Latest);
    try {
        for (const statement of source.statements) {
            if (!ts.isVariableStatement(statement)) continue;
            for (const { name, initializer } of statement.declarationList.declarations) {
                if (!ts.isIdentifier(name) || !initializer) continue;
                if (name.text === 'RAW_RUNTIME_STATE' && ts.isStringLiteral(initializer)) {
                    return runtimeState(root, initializer.text);
                }
                if (name.text === 'registry' && ts.isPropertyAccessExpression(initializer)
                    && initializer.name.text === 'packages' && ts.isObjectLiteralExpression(initializer.expression)) {
                    return pnpmRegistry(root, initializer.expression.getText(source));
                }
            }
        }
    } catch (error) {
        if (!(error instanceof SyntaxError) && !(error instanceof TypeError)) throw error;
    }
    return undefined;
}
