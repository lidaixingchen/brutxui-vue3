import fs from 'node:fs';
import path from 'node:path';

export interface PackageLinkTarget {
    directory: string;
    device?: bigint;
    inode?: bigint;
}

export function readPackageLinkTarget(directory: string): PackageLinkTarget | undefined {
    let link: string;
    try {
        link = fs.readlinkSync(directory);
    } catch {
        return undefined;
    }
    try {
        const target = fs.realpathSync.native(directory);
        const { dev, ino } = fs.statSync(target, { bigint: true });
        return { directory: target, device: dev, inode: ino };
    } catch {
        const parent = path.dirname(directory);
        try {
            return { directory: path.resolve(fs.realpathSync.native(parent), link) };
        } catch {
            return { directory: path.resolve(parent, link) };
        }
    }
}

export function samePackageLinkTarget(left: PackageLinkTarget | undefined, right: PackageLinkTarget | undefined): boolean {
    return left?.directory === right?.directory && left?.device === right?.device && left?.inode === right?.inode;
}

function readPackageFileVersion(filename: string): string | undefined {
    try {
        const stats = fs.statSync(filename, { bigint: true, throwIfNoEntry: false });
        return stats?.isFile() ? `${stats.dev}:${stats.ino}:${stats.mtimeNs}:${stats.ctimeNs}:${stats.size}` : undefined;
    } catch {
        return undefined;
    }
}

export class RegistryBuildInputs extends Set<string> {
    readonly packageLinks = new Map<string, PackageLinkTarget | undefined>();
    readonly packageFiles = new Map<string, string | undefined>();

    observePackageLink(directory: string): void {
        if (!this.packageLinks.has(directory)) this.packageLinks.set(directory, readPackageLinkTarget(directory));
    }

    observePackageFile(filename: string): void {
        if (!this.packageFiles.has(filename)) this.packageFiles.set(filename, readPackageFileVersion(filename));
    }

    hasPackageFileChanges(): boolean {
        return [...this.packageFiles].some(([filename, version]) => readPackageFileVersion(filename) !== version);
    }
}
