import fs from 'node:fs';
import path from 'node:path';
import enhancedResolve, { type FileSystem } from 'enhanced-resolve';
import type { ModuleResolverOptions } from 'brutx-shared-vue/module-resolver';
import { isInsideDir } from 'brutx-shared-vue/path';
import type { RegistryBuildInputs } from './build-inputs.js';
import type { CompilerPaths } from './types.js';

const { ResolverFactory } = enhancedResolve;

type StylePackageProbe = NonNullable<ModuleResolverOptions['probeStylePackage']>;
type StylePackageInputs = Pick<RegistryBuildInputs, 'observePackageLink' | 'observeFile'>;

export function createStylePackageProbe(
    paths: Pick<CompilerPaths, 'componentsDir'>,
    fileExists: (filename: string) => boolean,
    fileSystem: FileSystem,
    inputs?: StylePackageInputs,
): StylePackageProbe {
    const projectRoot = path.resolve(paths.componentsDir, '../..');
    return (importer, specifier, packageName, kind) => {
        const startDir = path.dirname(importer);
        const lookupPaths: string[] = [];
        let directory = startDir;
        for (;;) {
            const modules = path.join(directory, 'node_modules');
            const packageDir = path.join(modules, packageName);
            const manifest = path.join(packageDir, 'package.json');
            inputs?.observePackageLink(packageDir);
            if (fileExists(manifest)) {
                inputs?.observeFile(manifest);
                const resolver = ResolverFactory.createResolver({
                    fileSystem,
                    useSyncFileSystemCalls: true,
                    symlinks: false,
                    modules: [modules],
                    conditionNames: ['import', 'module', 'browser', 'production'],
                    mainFields: ['browser', 'module', 'jsnext:main', 'jsnext', 'main'],
                    aliasFields: ['browser'],
                    extensions: kind === 'style-src' ? ['.mjs', '.js', '.mts', '.ts', '.jsx', '.tsx', '.json'] : [],
                    mainFiles: kind === 'style-src' ? ['index'] : [],
                });
                const missingDependencies = new Set<string>();
                let resolved: string | false;
                let error: string | undefined;
                try {
                    resolved = resolver.resolveSync(startDir, specifier, { missingDependencies });
                    if (!resolved) error = `The browser entry for npm style "${specifier}" is disabled.`;
                } catch (cause) {
                    resolved = false;
                    error = cause instanceof Error ? cause.message : String(cause);
                }
                lookupPaths.push(manifest, ...[...missingDependencies].filter(filename => filename.startsWith(packageDir + path.sep)));
                if (resolved) {
                    lookupPaths.push(resolved);
                    inputs?.observeFile(resolved);
                }
                return { error, lookupPaths };
            }
            const parent = path.dirname(directory);
            if (parent === directory) return { lookupPaths };
            if (isInsideDir(projectRoot, directory) || fileExists(path.join(directory, 'pnpm-workspace.yaml'))) {
                lookupPaths.push(manifest);
            }
            directory = parent;
        }
    };
}

export function createDiskStylePackageProbe(
    paths: Pick<CompilerPaths, 'componentsDir'>,
    inputs?: StylePackageInputs,
): StylePackageProbe {
    const fileSystem = inputs ? {
        ...fs,
        statSync(filename: fs.PathLike, options?: fs.StatOptions) {
            // 覆盖解析器检查到资源缺失后、监听订阅建立前的保存。
            if (typeof filename === 'string') inputs.observeFile(filename);
            return fs.statSync(filename, options);
        },
    } : fs;

    return createStylePackageProbe(paths, filename => {
        inputs?.observeFile(filename);
        return fs.existsSync(filename) && fs.statSync(filename).isFile();
    }, fileSystem, inputs);
}
