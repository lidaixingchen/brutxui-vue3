import type { FileSystemAdapter as SharedFileSystemAdapter } from 'brutx-shared-vue/fs';

export type { BufferEncoding, FileEntry, FileStat, FsRemoveOptions } from 'brutx-shared-vue/fs';

export interface FileSystemAdapter extends Omit<SharedFileSystemAdapter, 'copy'> {
    copy(src: string, dest: string): Promise<void>;
}

