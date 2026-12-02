import path from 'node:path';
import { isComponentSourceDirectory } from 'brutx-shared-vue/scan';
import type { FileSystemAdapter } from '../fs/file-system-adapter.js';

export function isLocaleSourceFile(name: string): boolean {
    return name.endsWith('.ts') && !name.endsWith('.test.ts');
}

export async function listLocaleSourceFiles(fs: FileSystemAdapter, directory: string): Promise<string[]> {
    if (!(await fs.pathExists(directory))) return [];

    const files: string[] = [];
    const walk = async (current: string, parent = ''): Promise<void> => {
        for (const entry of await fs.readdir(current, { withFileTypes: true })) {
            const relative = parent ? `${parent}/${entry.name}` : entry.name;
            if (entry.isDirectory() && isComponentSourceDirectory(entry.name)) {
                await walk(path.join(current, entry.name), relative);
            } else if (entry.isFile() && isLocaleSourceFile(entry.name)) {
                files.push(relative);
            }
        }
    };
    await walk(directory);
    return files.sort();
}
