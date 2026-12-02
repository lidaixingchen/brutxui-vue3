import path from 'node:path';
import type { FileSystem } from 'enhanced-resolve';
import type { ModuleResolution, ModuleResolver } from 'brutx-shared-vue/module-resolver';
import { isInsideDir, toPosixPath } from 'brutx-shared-vue/path';
import { createComponentModuleResolver } from 'brutx-shared-vue/scan';
import type { FileStat, FileSystemAdapter } from '../fs/file-system-adapter.js';
import { createStylePackageProbe } from './style-package-resolver.js';
import type { CompilerPaths } from './types.js';

export interface RegistryModuleResolver {
    resolve(...args: Parameters<ModuleResolver['resolve']>): ModuleResolution | Promise<ModuleResolution>;
}

class VirtualFileRequest extends Error {
    constructor(readonly load: () => Promise<void>) {
        super('Waiting for a virtual filesystem lookup');
    }
}

function isMissingPath(error: unknown): boolean {
    if (!(error instanceof Error)) return false;
    if ('code' in error) return error.code === 'ENOENT' || error.code === 'ENOTDIR';
    return /^(?:ENOENT|ENOTDIR):/u.test(error.message);
}

export async function createVirtualComponentModuleResolver(
    fs: FileSystemAdapter,
    paths: CompilerPaths,
    onConfigInput?: (filename: string) => void,
): Promise<RegistryModuleResolver> {
    const projectRoot = path.resolve(paths.componentsDir, '../..');
    const stats = new Map<string, FileStat | undefined>();
    const texts = new Map<string, string>();
    const realPaths = new Map<string, string>();
    const directoryLinks = new Map<string, ReadonlySet<string>>();
    let pending: VirtualFileRequest | undefined;

    function defer(load: () => Promise<void>): never {
        pending ??= new VirtualFileRequest(load);
        throw pending;
    }

    async function realpath(filename: string): Promise<string> {
        const cached = realPaths.get(filename);
        if (cached !== undefined) return cached;
        const actual = toPosixPath(await fs.realpath(filename));
        realPaths.set(filename, actual);
        return actual;
    }

    async function hasExactPath(filename: string, actual: string): Promise<boolean> {
        if (filename === actual || isInsideDir(filename, projectRoot)) return true;

        const parent = toPosixPath(path.dirname(filename));
        const actualParent = await realpath(parent);
        const targetParent = toPosixPath(path.dirname(actual));
        const basename = path.basename(filename);
        if (basename === path.basename(actual) && (targetParent === actualParent || (
            targetParent.toLowerCase() === actualParent.toLowerCase() && !(await fs.lstat(filename)).isSymbolicLink()
        ))) {
            return hasExactPath(parent, targetParent);
        }

        // 路径段与真实地址不同时，按链接自身的拼写匹配。
        let links = directoryLinks.get(parent);
        if (links === undefined) {
            const entries = await fs.readdir(parent, { withFileTypes: true });
            links = new Set(entries.filter(entry => entry.isSymbolicLink()).map(entry => entry.name));
            directoryLinks.set(parent, links);
        }
        return links.has(basename) && hasExactPath(parent, actualParent);
    }

    function stat(filename: string): FileStat | undefined {
        const key = toPosixPath(path.resolve(filename));
        if (!stats.has(key)) {
            defer(async () => {
                let entry: FileStat | undefined;
                try {
                    entry = await fs.stat(key);
                    if (!(await hasExactPath(key, await realpath(key)))) entry = undefined;
                } catch (error) {
                    if (!isMissingPath(error)) throw error;
                    entry = undefined;
                }
                stats.set(key, entry);
            });
        }
        return stats.get(key);
    }

    function readFile(filename: string): string | undefined {
        if (!fileExists(filename)) return undefined;
        const key = toPosixPath(path.resolve(filename));
        if (!texts.has(key)) defer(async () => { texts.set(key, await fs.readFile(key, 'utf-8')); });
        return texts.get(key);
    }

    function fileExists(filename: string): boolean {
        return stat(filename)?.isFile() ?? false;
    }

    // TypeScript 和 enhanced-resolve 都可能捕获同步读取异常。
    function checkLookup<T>(read: () => T): T {
        let result: T;
        try {
            result = read();
        } catch (error) {
            throw pending ?? error;
        }
        if (pending) throw pending;
        return result;
    }

    async function withFiles<T>(read: () => T): Promise<T> {
        for (;;) {
            pending = undefined;
            try {
                return checkLookup(read);
            } catch (error) {
                if (!(error instanceof VirtualFileRequest)) throw error;
                await error.load();
            }
        }
    }

    const missing = (filename: string): Error => Object.assign(new Error(`No such file or directory: ${filename}`), { code: 'ENOENT' });
    // useSyncFileSystemCalls 通过同步方法构造 enhanced-resolve 的文件系统。
    const packageFs = {
        statSync(filename: string) {
            const entry = stat(filename);
            if (!entry) throw missing(filename);
            return entry;
        },
        readFileSync(filename: string) {
            const source = readFile(filename);
            if (source === undefined) throw missing(filename);
            return Buffer.from(source);
        },
    } as unknown as FileSystem;
    const probe = createStylePackageProbe(paths, fileExists, packageFs);
    const resolver = await withFiles(() => createComponentModuleResolver(paths, {
        fileExists,
        configHost: {
            fileExists,
            readFile,
            directoryExists: filename => stat(filename)?.isDirectory() ?? false,
            useCaseSensitiveFileNames: true,
        },
        onConfigInput,
        // 查询暂停时，交由会话补齐输入后重试，避免缓存部分结果。
        probeStylePackage: (...args) => checkLookup(() => probe(...args)),
    }));
    return { resolve: (...args) => withFiles(() => resolver.resolve(...args)) };
}
