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

function readFileVersion(filename: string): string | undefined {
    try {
        const stats = fs.statSync(filename, { bigint: true, throwIfNoEntry: false });
        if (stats?.isDirectory()) return 'directory';
        return stats?.isFile() ? `${stats.dev}:${stats.ino}:${stats.mtimeNs}:${stats.ctimeNs}:${stats.size}` : undefined;
    } catch {
        return undefined;
    }
}

export class RegistryBuildInputs extends Set<string> {
    readonly packageLinks = new Map<string, PackageLinkTarget | undefined>();
    readonly observedFiles = new Map<string, string | undefined>();

    observePackageLink(directory: string): void {
        if (!this.packageLinks.has(directory)) this.packageLinks.set(directory, readPackageLinkTarget(directory));
    }

    observeFile(filename: string): void {
        if (!this.observedFiles.has(filename)) this.observedFiles.set(filename, readFileVersion(filename));
    }

    hasFileChanges(isInput: (filename: string) => boolean): boolean {
        return [...this.observedFiles].some(([filename, version]) => isInput(filename) && readFileVersion(filename) !== version);
    }
}

export function trackFileInput(inputs: Set<string> | undefined): ((filename: string) => void) | undefined {
    if (!inputs) return undefined;
    return filename => {
        const absolute = path.resolve(filename);
        inputs.add(absolute);
        // 在读取前记录文件状态，覆盖新发现的输入在订阅建立前发生的改动。
        if (inputs instanceof RegistryBuildInputs) inputs.observeFile(absolute);
    };
}
