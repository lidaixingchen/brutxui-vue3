export type BufferEncoding =
    | 'ascii'
    | 'utf8'
    | 'utf-8'
    | 'utf16le'
    | 'utf-16le'
    | 'ucs2'
    | 'ucs-2'
    | 'base64'
    | 'base64url'
    | 'latin1'
    | 'binary'
    | 'hex';

export interface FileEntry {
    name: string;
    isDirectory(): boolean;
    isFile(): boolean;
    isSymbolicLink(): boolean;
}

export interface FileStat {
    isDirectory(): boolean;
    isFile(): boolean;
    isSymbolicLink(): boolean;
    mtimeMs: number;
    size: number;
}

export interface FsRemoveOptions {
    recursive?: boolean;
    force?: boolean;
}

export interface FsCopyOptions {
    /** 保留符号链接及其原始目标路径文本。 */
    verbatimSymlinks?: boolean;
}

export interface FileSystemAdapter {
    readFile(filePath: string, encoding?: BufferEncoding): Promise<string>;
    writeFile(filePath: string, content: string | Uint8Array, encoding?: BufferEncoding): Promise<void>;
    /** 并发调用各自追加完整的 UTF-8 记录，父目录须已存在。 */
    appendFile?(filePath: string, content: string): Promise<void>;
    /** 在已存在的父目录中独占发布文件，目标已存在时返回 false。 */
    createFileIfMissing?(filePath: string, content: string): Promise<boolean>;
    readJson<T = unknown>(filePath: string): Promise<T>;
    writeJson(filePath: string, data: unknown, options?: { spaces?: number }): Promise<void>;
    pathExists(filePath: string): Promise<boolean>;
    ensureDir(dirPath: string): Promise<void>;
    remove(targetPath: string, options?: FsRemoveOptions): Promise<void>;
    copy(src: string, dest: string, options?: FsCopyOptions): Promise<void>;
    stat(filePath: string): Promise<FileStat>;
    lstat(filePath: string): Promise<FileStat>;

    readdir(dirPath: string, options: { withFileTypes: true }): Promise<FileEntry[]>;
    readdir(dirPath: string, options?: { withFileTypes?: false }): Promise<string[]>;
    readdir(dirPath: string, options?: { withFileTypes?: boolean }): Promise<FileEntry[] | string[]>;

    realpath(filePath: string): Promise<string>;
    mkdtemp(prefix: string): Promise<string>;
    rename(oldPath: string, newPath: string): Promise<void>;
}
