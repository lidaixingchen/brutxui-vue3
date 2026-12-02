import { detectEol, normalizeEol, restoreEol } from './whitespace-normalizer.js';

export const LOCAL_MARKER_START = '<<<<<<< LOCAL';
export const CONFLICT_DIVIDER = '=======';
export const REMOTE_MARKER_END = '>>>>>>> REMOTE';

function scanConflictMarkers(lines: readonly string[]) {
    const blocks: Array<{ start: number; divider: number; end: number }> = [];
    let unmatchedStarts = 0;
    let unmatchedEnds = 0;
    let start: number | undefined;
    let divider: number | undefined;
    for (const [index, line] of lines.entries()) {
        if (line === LOCAL_MARKER_START) {
            if (start !== undefined) unmatchedStarts++;
            start = index;
            divider = undefined;
        } else if (line === CONFLICT_DIVIDER && start !== undefined && divider === undefined) {
            divider = index;
        } else if (line === REMOTE_MARKER_END) {
            if (start !== undefined && divider !== undefined) {
                blocks.push({ start, divider, end: index });
            } else {
                if (start !== undefined) unmatchedStarts++;
                unmatchedEnds++;
            }
            start = undefined;
            divider = undefined;
        }
    }
    if (start !== undefined) unmatchedStarts++;
    return { blocks, unmatchedStarts, unmatchedEnds };
}

export function inspectConflictMarkers(content: string, upstream: string | undefined) {
    const lines = normalizeEol(content).split('\n');
    const upstreamContent = upstream === undefined ? '' : normalizeEol(upstream);
    const upstreamText = `\n${upstreamContent}\n`;
    const local = scanConflictMarkers(lines);
    const blocks = local.blocks.filter(({ start, end }) =>
        !upstreamText.includes(`\n${lines.slice(start, end + 1).join('\n')}\n`));
    const upstreamScan = local.unmatchedStarts || local.unmatchedEnds
        ? scanConflictMarkers(upstreamContent.split('\n'))
        : undefined;
    const incomplete = local.unmatchedStarts > (upstreamScan?.unmatchedStarts ?? 0)
        || local.unmatchedEnds > (upstreamScan?.unmatchedEnds ?? 0);
    return {
        count: blocks.length,
        incomplete,
        select(side: 'ours' | 'theirs') {
            const selected: string[] = [];
            let cursor = 0;
            for (const { start, divider, end } of blocks) {
                selected.push(...lines.slice(cursor, start));
                selected.push(...(side === 'ours' ? lines.slice(start + 1, divider) : lines.slice(divider + 1, end)));
                cursor = end + 1;
            }
            selected.push(...lines.slice(cursor));
            return restoreEol(selected.join('\n'), detectEol(content));
        },
    };
}
