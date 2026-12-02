import path from 'node:path';

export function workspaceMemberName(pkg: { name?: unknown }, directory: string): string {
    return typeof pkg.name === 'string' ? pkg.name : path.basename(directory);
}
