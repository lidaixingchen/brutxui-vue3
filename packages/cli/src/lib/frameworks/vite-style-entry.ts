import path from 'node:path';
import { parse as parseSfc } from '@vue/compiler-sfc';
import { SfcAstEngine } from 'brutx-shared-vue/ast';
import { getModuleSpecifierPath } from 'brutx-shared-vue/module-resolver';
import { isInsideDir, toPosixPath } from 'brutx-shared-vue/path';
import { parse as parseHtml, type DefaultTreeAdapterTypes } from 'parse5';
import { scanCssGraph } from '../css/css-dependency-graph.js';
import type { FileSystemAdapter } from '../fs/index.js';

const HTML_ENTRY = 'index.html';
const SCRIPT_EXTENSION = /\.(?:[cm]?[jt]s|[jt]sx|vue)$/;
const VITE_RESOLVE_EXTENSIONS = ['.mjs', '.js', '.mts', '.ts', '.jsx', '.tsx', '.json'];
const RESOURCE_QUERIES = ['raw', 'url', 'inline', 'worker', 'sharedworker', 'init', 'direct'];

type MarkupNode = DefaultTreeAdapterTypes.ChildNode;
type MarkupElement = DefaultTreeAdapterTypes.Element;

function attribute(element: MarkupElement, name: string): string | undefined {
    return element.attrs.find(prop => prop.name === name)?.value;
}

function isGlobalStyleLink(node: MarkupElement): boolean {
    const media = attribute(node, 'media')?.trim().toLowerCase();
    return attribute(node, 'rel')?.trim().toLowerCase() === 'stylesheet' &&
        attribute(node, 'disabled') === undefined && (!media || media === 'all');
}

function modulePath(specifier: string): string | undefined {
    if (!specifier || /^(?:[a-z][a-z\d+.-]*:|\/\/)|\\/i.test(specifier)) return;
    const file = getModuleSpecifierPath(specifier);
    const suffix = specifier.slice(file.length).split('#')[0];
    const query = new URLSearchParams(suffix);
    if (RESOURCE_QUERIES.some(key => query.has(key))) return;
    return file;
}

function extensionSubstitutions(file: string): string[] {
    const extension = path.extname(file);
    if (!/\.(?:[cm]?js|jsx)$/.test(extension)) return [];
    const stem = file.slice(0, -extension.length);
    const typescript = stem + extension.replace('js', 'ts');
    return extension === '.js' ? [typescript, `${stem}.tsx`] : [typescript];
}

function staticModuleSpecifiers(content: string, file: string): string[] {
    const analysis = SfcAstEngine.analyzeModules(content, file);
    if (analysis.completeness === 'invalid') return [];
    return analysis.references
        .filter(ref => !ref.isTypeOnly && (ref.kind === 'import-declaration' || ref.kind === 'export-declaration'))
        .map(ref => ref.specifier);
}

async function isFile(fs: FileSystemAdapter, file: string): Promise<boolean> {
    return (await fs.stat(file).catch(() => undefined))?.isFile() ?? false;
}

export async function findViteStyleEntry(cwd: string, fs: FileSystemAdapter): Promise<string | null> {
    const htmlFile = path.join(cwd, HTML_ENTRY);
    const html = await fs.readFile(htmlFile, 'utf-8').catch(() => undefined);
    if (html === undefined) return null;

    const styles = new Set<string>();
    const visited = new Set<string>();

    async function follow(source: string, specifier: string, fromHtml = false): Promise<void> {
        const reference = modulePath(specifier);
        if (!reference) return;
        const rootRelative = reference.startsWith('/');
        if (!fromHtml && !rootRelative && !/^\.{1,2}\//.test(reference)) return;

        const file = rootRelative ? path.resolve(cwd, `.${reference}`) : path.resolve(path.dirname(source), reference);
        if (!isInsideDir(cwd, file) || path.relative(cwd, file).split(path.sep).includes('node_modules')) return;

        if (file.endsWith('.css')) {
            if (!file.endsWith('.module.css') && await isFile(fs, file)) styles.add(file);
            return;
        }

        if (await isFile(fs, file)) {
            await visitModule(file);
        } else {
            const candidates = [
                ...extensionSubstitutions(file),
                ...VITE_RESOLVE_EXTENSIONS.map(extension => file + extension),
                ...VITE_RESOLVE_EXTENSIONS.map(extension => path.join(file, `index${extension}`)),
            ];
            for (const candidate of candidates) {
                if (await isFile(fs, candidate)) return visitModule(candidate);
            }
        }
    }

    async function visitModule(file: string): Promise<void> {
        if (!SCRIPT_EXTENSION.test(file) || visited.has(file)) return;
        visited.add(file);
        const content = await fs.readFile(file, 'utf-8').catch(() => undefined);
        if (content === undefined) return;

        for (const specifier of staticModuleSpecifiers(content, file)) await follow(file, specifier);
        if (file.endsWith('.vue')) {
            const { descriptor, errors } = parseSfc(content, { filename: file });
            if (errors.length > 0) return;
            if (descriptor.script?.src) await follow(file, descriptor.script.src);
            for (const style of descriptor.styles) {
                if (!style.scoped && !style.module && style.src && modulePath(style.src)?.endsWith('.css')) await follow(file, style.src);
            }
        }
    }

    async function visitHtml(nodes: readonly MarkupNode[]): Promise<void> {
        for (const node of nodes) {
            if (!('tagName' in node)) continue;
            const tag = node.tagName;
            if (tag === 'link' && isGlobalStyleLink(node)) {
                const href = attribute(node, 'href')?.trim();
                if (href && modulePath(href)?.endsWith('.css')) await follow(htmlFile, href, true);
            } else if (tag === 'script' && attribute(node, 'type') === 'module') {
                const src = attribute(node, 'src');
                if (src !== undefined) {
                    await follow(htmlFile, src.trim(), true);
                } else {
                    const script = node.childNodes.map(child => 'value' in child ? child.value : '').join('');
                    for (const specifier of staticModuleSpecifiers(script, `${htmlFile}.js`)) await follow(htmlFile, specifier);
                }
            } else if (tag !== 'template' && tag !== 'noscript') {
                await visitHtml(node.childNodes);
            }
        }
    }

    await visitHtml(parseHtml(html).childNodes);

    const entries = [...styles];
    if (entries.length > 1) {
        const tailwindEntries = [];
        for (const entry of entries) {
            const graph = await scanCssGraph(entry, { cwd, fs });
            if ([...graph.nodes.values()].some(node => node.hasTailwindCore)) tailwindEntries.push(entry);
        }
        return tailwindEntries.length === 1 ? toPosixPath(path.relative(cwd, tailwindEntries[0])) : null;
    }

    return entries.length === 1 ? toPosixPath(path.relative(cwd, entries[0])) : null;
}
