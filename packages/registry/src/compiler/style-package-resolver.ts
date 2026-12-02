import fs from 'node:fs';
import path from 'node:path';
import enhancedResolve from 'enhanced-resolve';
import type { ModuleResolverOptions } from 'brutx-shared-vue/module-resolver';

const { ResolverFactory } = enhancedResolve;

export const probeStylePackage: NonNullable<ModuleResolverOptions['probeStylePackage']> = (importer, specifier, packageName, kind) => {
    const startDir = path.dirname(importer);
    let directory = startDir;
    for (;;) {
        const modules = path.join(directory, 'node_modules');
        const packageDir = path.join(modules, packageName);
        const manifest = path.join(packageDir, 'package.json');
        if (fs.existsSync(manifest)) {
            const resolver = ResolverFactory.createResolver({
                fileSystem: fs,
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
            const lookupPaths = [manifest, ...[...missingDependencies].filter(filename => filename.startsWith(packageDir + path.sep))];
            if (resolved) lookupPaths.push(resolved);
            return { error, lookupPaths };
        }
        const parent = path.dirname(directory);
        if (parent === directory) return undefined;
        directory = parent;
    }
};
