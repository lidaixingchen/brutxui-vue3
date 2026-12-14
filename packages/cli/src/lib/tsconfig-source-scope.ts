import path from 'node:path';
import { toPosixPath, isInsideDir } from 'brutx-shared-vue/path';
import { Minimatch } from 'minimatch';
import type { FileSystemAdapter } from './fs/index.js';

export interface TsConfigSourceScope {
    files?: string[];
    include?: string[];
    exclude?: string[];
}

const APPLICATION_SOURCE_ROOTS = new Set(['src', 'app', 'pages', 'components']);
const IGNORED_DIRECTORIES = new Set(['node_modules', 'bower_components', 'jspm_packages', '.git', '.brutx']);
const AUXILIARY_ROLES = /(?:^|[._/\\-])(?:node|tools?|tooling|scripts?|tests?|specs?|vitest|jest|e2e|cypress|playwright|__tests__|__mocks__)(?=[._/\\-]|$)/i;
const TEST_FILE = /\.(?:test|spec)\.[cm]?[jt]sx?$/i;
const NON_RUNTIME_FILE = /\.(?:config\.[cm]?[jt]s|d\.[cm]?ts)$/i;
const TYPESCRIPT_FILE = /\.(?:[cm]?ts|tsx|vue)$/i;
const JAVASCRIPT_FILE = /\.(?:[cm]?js|jsx)$/i;
const APP_ENTRY = /^(?:main|app)\.(?:[cm]?[jt]s|[jt]sx)$/i;

export function isAuxiliaryProjectPath(relativePath: string): boolean {
    return AUXILIARY_ROLES.test(relativePath);
}

function scopeMatchers(cwd: string, patterns: readonly string[], include: boolean): Minimatch[] {
    return patterns.filter(pattern => isInsideDir(cwd, pattern)).map(pattern => {
        const relative = toPosixPath(path.relative(cwd, pattern));
        const isDirectory = !/[.*?]/.test(path.basename(pattern));
        // TypeScript treats a plain directory in include as a recursive glob.
        const glob = include && isDirectory ? [relative, '**/*'].filter(Boolean).join('/') : relative;
        return new Minimatch(glob.replace(/[\\[\]]/gu, '\\$&'), { nonegate: true, nobrace: true, noext: true });
    });
}

export async function hasApplicationSources(
    cwd: string,
    configDirectory: string,
    scope: TsConfigSourceScope,
    allowJs: boolean,
    fs: FileSystemAdapter,
): Promise<boolean> {
    const defaultInclude = scope.files === undefined ? [path.join(configDirectory, '**/*')] : [];
    const includes = scopeMatchers(cwd, scope.include ?? defaultInclude, true);
    const excludes = scopeMatchers(cwd, scope.exclude ?? [], false);
    const sources = new Set<string>();

    function addSource(relative: string): void {
        if (TYPESCRIPT_FILE.test(relative) || (allowJs && JAVASCRIPT_FILE.test(relative))) sources.add(relative);
    }

    async function visit(directory: string, relativeDirectory: string): Promise<void> {
        if (excludes.some(pattern => pattern.match(relativeDirectory))) return;
        const entries = await fs.readdir(directory, { withFileTypes: true }).catch(() => []);
        for (const entry of entries) {
            const relative = relativeDirectory ? `${relativeDirectory}/${entry.name}` : entry.name;
            if (entry.isDirectory() && !IGNORED_DIRECTORIES.has(entry.name) && includes.some(pattern => pattern.match(relative, true))) {
                await visit(path.join(directory, entry.name), relative);
            } else if (entry.isFile() && includes.some(pattern => pattern.match(relative)) && !excludes.some(pattern => pattern.match(relative))) {
                addSource(relative);
            }
        }
    }

    if (includes.length) await visit(cwd, '');
    for (const file of scope.files ?? []) {
        if (!isInsideDir(cwd, file)) continue;
        const relative = toPosixPath(path.relative(cwd, file));
        if (relative.split('/').some(segment => IGNORED_DIRECTORIES.has(segment))) continue;
        if ((await fs.stat(file).catch(() => undefined))?.isFile()) addSource(relative);
    }

    // Helpers in a directory owned by a test suite do not establish a separate application.
    const testDirectories = new Set([...sources].filter(file => TEST_FILE.test(file)).map(file => path.posix.dirname(file)));
    return [...sources].some(file => {
        if (isAuxiliaryProjectPath(file) || NON_RUNTIME_FILE.test(file)) return false;
        if (file.endsWith('.vue') || APP_ENTRY.test(path.posix.basename(file))) return true;
        return APPLICATION_SOURCE_ROOTS.has(file.split('/')[0] ?? '') && !testDirectories.has(path.posix.dirname(file));
    });
}
