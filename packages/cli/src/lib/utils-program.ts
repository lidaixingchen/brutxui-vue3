import path from 'node:path';
import ts from 'typescript';
import { DiskFileSystemAdapter } from './fs/index.js';
import type { ProjectContext } from './project-context.js';

function compilerOptions(context: ProjectContext): ts.CompilerOptions {
    const { compilerOptions, pathOrigins } = context.tsConfig ?? {};
    const baseUrl = compilerOptions?.baseUrl && path.resolve(pathOrigins?.baseUrl ?? context.cwd, compilerOptions.baseUrl);
    const pathsBase = baseUrl || pathOrigins?.paths || context.cwd;
    const paths = compilerOptions?.paths && Object.fromEntries(
        Object.entries(compilerOptions.paths).map(([alias, targets]) => [
            alias, targets.map(target => path.resolve(pathsBase, target)),
        ]),
    );
    const options = ts.convertCompilerOptionsFromJson({ ...compilerOptions, baseUrl, paths }, context.cwd).options;
    return {
        module: ts.ModuleKind.NodeNext,
        moduleResolution: ts.ModuleResolutionKind.NodeNext,
        ...options,
        allowJs: true,
        noLib: true,
        types: [],
    };
}

export async function createUtilityProgram(context: ProjectContext, filePath: string, content: string): Promise<ts.Program> {
    const options = compilerOptions(context);
    const host = ts.createCompilerHost(options);
    const sourcePath = path.normalize(filePath);
    const readFile = host.readFile;
    host.getCurrentDirectory = () => context.cwd;
    if (context.fs instanceof DiskFileSystemAdapter) {
        host.readFile = filename => path.normalize(filename) === sourcePath ? content : readFile(filename);
        return ts.createProgram([filePath], options, host);
    }

    // TypeScript resolves synchronously. Supply the virtual files requested on each pass through the adapter.
    const files = new Map<string, string | undefined>([[sourcePath, content]]);
    const pending = new Set<string>();
    host.readFile = filename => {
        const normalized = path.normalize(filename);
        if (!files.has(normalized)) pending.add(normalized);
        return files.get(normalized);
    };
    host.fileExists = filename => host.readFile(filename) !== undefined;
    delete host.directoryExists;
    delete host.getDirectories;
    delete host.realpath;
    while (true) {
        const program = ts.createProgram([filePath], options, host);
        if (pending.size === 0) return program;
        await Promise.all(Array.from(pending, async filename => {
            files.set(filename, await context.fs.readFile(filename, 'utf-8').catch(() => undefined));
        }));
        pending.clear();
    }
}

export async function utilityModuleFormat(context: ProjectContext, filePath: string, source?: ts.SourceFile): Promise<'esm' | 'cjs' | 'ts'> {
    switch (path.extname(filePath)) {
        case '.mjs': return 'esm';
        case '.cjs': return 'cjs';
        case '.js': break;
        default: return 'ts';
    }
    for (let directory = path.dirname(filePath); ; directory = path.dirname(directory)) {
        const packagePath = path.join(directory, 'package.json');
        if (await context.fs.pathExists(packagePath)) {
            const manifest = await context.fs.readJson<{ type?: string }>(packagePath);
            if (manifest.type === 'module') return 'esm';
            if (manifest.type === 'commonjs') return 'cjs';
            break;
        }
        if (directory === context.cwd || directory === path.dirname(directory)) break;
    }
    return source && ts.isExternalModule(source) ? 'esm' : 'cjs';
}
