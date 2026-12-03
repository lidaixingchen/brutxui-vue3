import { describe, expect, it } from 'vitest';
import { SCHEMA_URL, CURRENT_CONFIG_VERSION } from '../src/lib/constants.js';
import { MemoryFileSystemAdapter } from '../src/lib/fs/index.js';
import { ProjectContext } from '../src/lib/project-context.js';
import { analyzeUtilitySource, renderUtilityTemplate } from '../src/lib/utils-source.js';

const cwd = '/app';

async function project(files: Record<string, string> = {}) {
    const fs = new MemoryFileSystemAdapter();
    for (const [name, contents] of Object.entries(files)) {
        await fs.writeFile(`${cwd}/${name}`, contents);
    }
    await fs.writeJson(`${cwd}/tsconfig.json`, {
        compilerOptions: {
            module: 'NodeNext', moduleResolution: 'NodeNext',
            paths: { '@/*': ['./src/*'] },
        },
    });
    return ProjectContext.loadUninitialized(cwd, {
        fs,
        configOverride: {
            $schema: SCHEMA_URL,
            $version: CURRENT_CONFIG_VERSION,
            style: 'brutalism',
            tailwind: { config: '', css: './src/site.css' },
            aliases: { components: './src/components', utils: './src/utils', composables: './src/composables' },
        },
    });
}

describe('utility source repair', () => {
    it('resolves runtime exports from a chained barrel through a project alias', async () => {
        const ctx = await project({
            'src/barrel.mts': 'export * from "./focus.mjs";',
            'src/focus.mts': 'export const FOCUS_RING_CLASSES = "user-focus";',
        });
        const path = `${cwd}/src/utils.mts`;
        const source = 'export * from "@/barrel.mjs";\n';
        const analysis = await analyzeUtilitySource(ctx, path, source);
        expect(analysis.hasCn).toBe(false);
        expect(analysis.hasFocusRing).toBe(true);

        const output = analysis.planCompletion().content;
        expect(output).toContain('export function cn(');
        expect(output).not.toContain('export const FOCUS_RING_CLASSES');
        const repaired = await analyzeUtilitySource(ctx, path, output);
        expect(repaired.hasCn).toBe(true);
        expect(repaired.hasFocusRing).toBe(true);
        expect(repaired.planCompletion().content).toBe(output);
    });

    it('adds a value to a local type export alias while reserving enum and namespace names', async () => {
        const ctx = await project();
        const path = `${cwd}/src/utils.ts`;
        const source = [
            'export enum BRUTAL_COLOR_NAMES { Primary = "primary" }',
            'export namespace customTwMerge { export const label = "kept"; }',
            'type Existing<T extends string = "kept"> = { value: T };',
            'export type { Existing as cn, Existing as Original };',
            'export const FOCUS_RING_CLASSES = "user-focus";',
        ].join('\n');

        const analysis = await analyzeUtilitySource(ctx, path, source);
        expect(analysis.hasCn).toBe(false);
        const output = analysis.planCompletion().content;
        expect(output).toContain('type Existing<T extends string = "kept">');
        expect(output).toContain('export type { Existing as Original }');
        expect(output).toContain('export type cn<T extends string = "kept"> = Existing<T>;');
        expect(output).toContain('export function cn(...inputs:');
        expect(output).toContain('const _BRUTAL_COLOR_NAMES');
        expect(output).toContain('const _customTwMerge');
        const repaired = await analyzeUtilitySource(ctx, path, output);
        expect(repaired.hasCn).toBe(true);
        expect(repaired.planCompletion().content).toBe(output);
    });

    it('preserves the focus ring of an object assigned to CommonJS exports', async () => {
        const ctx = await project();
        const path = `${cwd}/src/utils.cjs`;
        const source = 'module.exports = { FOCUS_RING_CLASSES: "user-focus" };\n';
        const analysis = await analyzeUtilitySource(ctx, path, source);

        expect(analysis.hasCn).toBe(false);
        expect(analysis.hasFocusRing).toBe(true);
        const output = analysis.planCompletion().content;
        expect(output.startsWith(source)).toBe(true);
        expect(output).toContain('module.exports.cn = cn;');
        expect(output).not.toContain('module.exports.FOCUS_RING_CLASSES =');
        const repaired = await analyzeUtilitySource(ctx, path, output);
        expect(repaired.hasCn).toBe(true);
        expect(repaired.hasFocusRing).toBe(true);
    });

    it.each([
        { filename: 'utils.mjs', packageType: 'commonjs', exportSyntax: 'export function cn' },
        { filename: 'utils.js', packageType: 'module', exportSyntax: 'export function cn' },
        { filename: 'utils.js', packageType: 'commonjs', exportSyntax: 'module.exports.cn = cn' },
        { filename: 'utils.cjs', packageType: 'module', exportSyntax: 'module.exports.cn = cn' },
    ])('renders strict JavaScript utilities in $filename inside a $packageType project', async ({ filename, packageType, exportSyntax }) => {
        const ctx = await project({ 'package.json': JSON.stringify({ type: packageType }) });
        const output = await renderUtilityTemplate(ctx, `${cwd}/src/${filename}`);
        expect(output).toContain('/** @param {...import("clsx").ClassValue} inputs */');
        expect(output).toContain(exportSyntax);
        expect(output).not.toContain('as const');
    });
});
