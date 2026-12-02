import path from 'node:path';
import ts from 'typescript';
import type { FileStat, FileSystemAdapter } from './fs/index.js';

export async function resolveConfigExtends(extend: string, baseDir: string, fs: FileSystemAdapter): Promise<string | null> {
    const stats = new Map<string, FileStat | undefined>();
    const manifests = new Map<string, string | undefined>();
    const realpaths = new Map<string, string | undefined>();
    const pending: Promise<void>[] = [];

    // TypeScript 的配置解析使用同步宿主。每轮补齐当轮请求的文件信息，再按完整候选顺序重试。
    function lookup<T>(cache: Map<string, T | undefined>, file: string, read: (file: string) => Promise<T>): T | undefined {
        if (!cache.has(file)) {
            cache.set(file, undefined);
            pending.push(read(file).then(value => { cache.set(file, value); }, () => {}));
        }
        return cache.get(file);
    }

    const stat = (file: string) => lookup(stats, file, candidate => fs.stat(candidate));
    const host: ts.ParseConfigHost = {
        useCaseSensitiveFileNames: true,
        fileExists: file => stat(file)?.isFile() ?? false,
        directoryExists: file => stat(file)?.isDirectory() ?? false,
        readDirectory: () => [],
        readFile: file => path.basename(file) === 'package.json'
            ? lookup(manifests, file, candidate => fs.readFile(candidate, 'utf-8'))
            : '{}',
        realpath: file => lookup(realpaths, file, candidate => fs.realpath(candidate)) ?? file,
    };
    const request = JSON.stringify({ extends: extend, files: [] });
    while (true) {
        // 这里仅解析单条 extends。继承内容由调用者读取和合并。
        const source = ts.readJsonConfigFile('', () => request);
        ts.parseJsonSourceFileConfigFileContent(source, host, baseDir);
        const resolved = source.extendedSourceFiles?.[0];
        const configFile = resolved && host.fileExists(resolved) ? path.normalize(resolved) : null;
        if (!pending.length) return configFile;
        await Promise.all(pending.splice(0));
    }
}
