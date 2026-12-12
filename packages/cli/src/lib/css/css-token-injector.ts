import path from 'node:path';
import type { FileSystemAdapter } from '../fs/index.js';
import type { TailwindConfig } from '../types.js';
import type { RepairAction } from '../diagnostics/types.js';
import { readRepairTarget, rememberRepairTarget } from '../diagnostics/repair-targets.js';
import type { FileTransaction } from '../file-transaction.js';
import type { ResolvedTsConfig } from '../env-detector.js';
import {
    BRUTX_CSS_END_MARKER,
    BRUTX_CSS_START_MARKER,
    getBrutalistCssStyles,
    hasBrutxCssBlock,
    replaceBrutxCssBlock,
} from '../constants.js';
import {
    computeRelativeImportSpecifier,
    injectImportStatement,
    scanCssGraph,
    type CssImportStatement,
    type CssNode,
} from './css-dependency-graph.js';
import { isSafePath } from '../security.js';
import { isSameWriteTarget, resolveWriteTarget } from '../fs/write-target.js';

export interface CssTokenPlanContext {
    cwd: string;
    tailwind: TailwindConfig;
    fs: FileSystemAdapter;
    tokensCss?: string;
    resolveAlias?: (specifier: string) => Promise<string> | string;
    tsConfig?: ResolvedTsConfig | null;
    preserveInlineTokens?: boolean;
}

export interface CssTokenPlan {
    readonly hasChanges: boolean;
    readonly actions: readonly RepairAction[];
    readonly mainCssPath: string;
    readonly tokensPath: string | null;
}

const CSS_STRUCTURE = /\/\*[\s\S]*?\*\/|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\\[\s\S]|@import\b|[{}()[\];]/gu;

function topLevelImportEnds(css: string): Map<number, number> {
    const ends = new Map<number, number>();
    let depth = 0;
    let start: number | undefined;
    for (const match of css.matchAll(CSS_STRUCTURE)) {
        const token = match[0];
        if (depth === 0) {
            if (token === '@import') start = match.index;
            if (token === ';' && start !== undefined) ends.set(start, match.index + token.length);
            if (token === ';' || token === '{') start = undefined;
        }
        if (token === '(' || token === '[' || token === '{') depth++;
        if (token === ')' || token === ']' || token === '}') depth = Math.max(0, depth - 1);
    }
    return ends;
}

export async function findCssSelfImports(node: CssNode, fs: FileSystemAdapter): Promise<CssImportStatement[]> {
    if (!node.imports.some(item => item.resolvedPath)) return [];
    // 依赖图提供导入路径，写入使用完整的顶层语句范围。
    const ends = topLevelImportEnds(node.content);
    const mainTarget = await resolveWriteTarget(node.absolutePath, fs);
    const imports = await Promise.all(node.imports.map(async item => {
        const end = ends.get(item.start);
        if (!item.resolvedPath || end === undefined || !await fs.pathExists(item.resolvedPath)) return null;
        const target = await resolveWriteTarget(item.resolvedPath, fs);
        return isSameWriteTarget(mainTarget, target) ? { ...item, end } : null;
    }));
    return imports.filter(item => item !== null);
}

function removeSelfImports(css: string, imports: readonly CssImportStatement[]): string {
    let content = '';
    let offset = 0;
    for (const { start, end } of imports) {
        const comments = [...css.slice(start, end).matchAll(CSS_STRUCTURE)]
            .map(match => match[0])
            .filter(token => token.startsWith('/*'));
        content += css.slice(offset, start) + comments.join(' ');
        offset = end;
    }
    return content + css.slice(offset);
}

export async function planCssTokenInjection(
    context: CssTokenPlanContext
): Promise<CssTokenPlan> {
    const { cwd, tailwind, fs } = context;

    const fullMainPath = context.resolveAlias
        ? await context.resolveAlias(tailwind.css)
        : path.resolve(cwd, tailwind.css);

    if (!(await isSafePath(fullMainPath, cwd, fs))) {
        throw new Error(`Security Error: CSS path traversal detected. Access denied to path "${fullMainPath}".`);
    }

    const brutalistCss = context.tokensCss ?? (await getBrutalistCssStyles());
    const brutxBlock = `${BRUTX_CSS_START_MARKER}\n${brutalistCss}\n${BRUTX_CSS_END_MARKER}`;

    const trimmedTokensFile = tailwind.tokensFile?.trim();
    let fullTokensPath: string | null = null;
    if (trimmedTokensFile) {
        fullTokensPath = context.resolveAlias
            ? await context.resolveAlias(trimmedTokensFile)
            : path.resolve(cwd, trimmedTokensFile);
        if (!(await isSafePath(fullTokensPath, cwd, fs))) {
            throw new Error(`Security Error: CSS path traversal detected. Access denied to path "${fullTokensPath}".`);
        }
        const [mainTarget, tokensTarget] = await Promise.all([
            resolveWriteTarget(fullMainPath, fs),
            resolveWriteTarget(fullTokensPath, fs),
        ]);
        if (isSameWriteTarget(mainTarget, tokensTarget)) fullTokensPath = null;
    }

    const actions: RepairAction[] = [];

    if (fullTokensPath) {
        actions.push({
            type: 'ensure-dir',
            dirPath: path.dirname(fullTokensPath),
            description: 'Ensure tokens directory exists',
        });

        let tokenContent: string;
        const tokens = await readRepairTarget(fullTokensPath, fs);
        const existingTokens = tokens.content ?? '';
        const tokensExist = tokens.content !== undefined;
        if (tokensExist) {
            if (hasBrutxCssBlock(existingTokens)) {
                tokenContent = replaceBrutxCssBlock(existingTokens, brutxBlock);
            } else {
                const cleaned = existingTokens
                    .replaceAll(BRUTX_CSS_START_MARKER, '')
                    .replaceAll(BRUTX_CSS_END_MARKER, '')
                    .trimEnd();
                tokenContent = cleaned.length > 0 ? `${cleaned}\n${brutxBlock}` : brutxBlock;
            }
        } else {
            tokenContent = brutxBlock;
        }

        if (!tokensExist || tokenContent !== existingTokens) {
            actions.push(rememberRepairTarget({
                type: 'write-file',
                filePath: fullTokensPath,
                content: tokenContent,
                expectedContent: tokensExist ? existingTokens : null,
                description: 'Write BrutxUI tokens to tokens file',
            }, tokens.target));
        }

        actions.push({
            type: 'ensure-dir',
            dirPath: path.dirname(fullMainPath),
            description: 'Ensure css directory exists',
        });

        const importSpecifier = computeRelativeImportSpecifier(fullMainPath, fullTokensPath);
        let mainContent: string;
        const entry = await readRepairTarget(fullMainPath, fs);
        const existingMain = entry.content ?? '';
        const mainExists = entry.content !== undefined;
        if (mainExists) {
            mainContent = existingMain;
            if (hasBrutxCssBlock(mainContent)) {
                mainContent = replaceBrutxCssBlock(mainContent, '').trimEnd();
            } else {
                mainContent = mainContent
                    .replaceAll(BRUTX_CSS_START_MARKER, '')
                    .replaceAll(BRUTX_CSS_END_MARKER, '');
            }
            const graph = await scanCssGraph(fullMainPath, {
                cwd,
                fs,
                resolveAlias: context.resolveAlias,
                tsConfig: context.tsConfig,
            }, mainContent);
            if (!graph.nodes.has(path.resolve(cwd, fullTokensPath))) {
                mainContent = injectImportStatement(mainContent, importSpecifier);
            }
        } else {
            mainContent = `@import "tailwindcss";\n@import "${importSpecifier}";\n`;
        }

        if (!mainExists || mainContent !== existingMain) {
            actions.push(rememberRepairTarget({
                type: 'write-file',
                filePath: fullMainPath,
                content: mainContent,
                expectedContent: mainExists ? existingMain : null,
                description: 'Write main CSS imports',
            }, entry.target));
        }

        const hasChanges = actions.some((a) => a.type === 'write-file');
        return {
            hasChanges,
            actions,
            mainCssPath: fullMainPath,
            tokensPath: fullTokensPath,
        };
    }

    actions.push({
        type: 'ensure-dir',
        dirPath: path.dirname(fullMainPath),
        description: 'Ensure css directory exists',
    });

    let content: string;
    const entry = await readRepairTarget(fullMainPath, fs);
    const existingMain = entry.content ?? '';
    const exists = entry.content !== undefined;
    if (exists) {
        const graph = await scanCssGraph(fullMainPath, context, existingMain);
        const selfImports = await findCssSelfImports(graph.rootNode, fs);
        const main = removeSelfImports(existingMain, selfImports);
        if (hasBrutxCssBlock(main)) {
            content = context.preserveInlineTokens ? main : replaceBrutxCssBlock(main, brutxBlock);
        } else {
            const cleaned = main
                .replaceAll(BRUTX_CSS_START_MARKER, '')
                .replaceAll(BRUTX_CSS_END_MARKER, '')
                .trimEnd();
            content = cleaned.length > 0
                ? `${cleaned}\n${brutxBlock}`
                : `@import "tailwindcss";\n${brutxBlock}`;
        }
    } else {
        content = `@import "tailwindcss";\n${brutxBlock}`;
    }

    if (!exists || content !== existingMain) {
        actions.push(rememberRepairTarget({
            type: 'write-file',
            filePath: fullMainPath,
            content,
            expectedContent: exists ? existingMain : null,
            description: 'Write BrutxUI tokens to main CSS file',
        }, entry.target));
    }

    const hasChanges = actions.some((a) => a.type === 'write-file');
    return {
        hasChanges,
        actions,
        mainCssPath: fullMainPath,
        tokensPath: null,
    };
}

export async function applyCssTokenPlan(
    plan: CssTokenPlan,
    transaction: FileTransaction
): Promise<void> {
    for (const action of plan.actions) {
        if (action.type === 'ensure-dir') {
            await transaction.ensureDir(action.dirPath);
        } else if (action.type === 'write-file') {
            await transaction.writeFile(action.filePath, action.content);
        }
    }
}
