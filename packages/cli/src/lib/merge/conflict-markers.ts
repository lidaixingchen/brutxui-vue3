import { legacyMarkerLocations } from './legacy-marker-locations.js';
import { detectEol, normalizeEol, restoreEol } from './whitespace-normalizer.js';

export const LOCAL_MARKER_START = '<<<<<<< LOCAL';
export const CONFLICT_DIVIDER = '=======';
export const REMOTE_MARKER_END = '>>>>>>> REMOTE';

export function inspectConflictMarkers(content: string, filePath: string, upstream: string | undefined, legacy: boolean) {
    const normalized = normalizeEol(content);
    const lines = normalized.split('\n');
    const upstreamText = upstream === undefined ? undefined : `\n${normalizeEol(upstream)}\n`;
    const isUpstreamSequence = (sequence: string[]) => upstreamText?.includes(`\n${sequence.join('\n')}\n`) === true;
    const matchesLocation = legacy ? legacyMarkerLocations(normalized, filePath) : undefined;
    const blocks: Array<{ start: number; divider: number; end: number }> = [];
    const unmatched = new Set<number>();
    let start: number | undefined;
    let divider: number | undefined;
    let openingOffset = 0;
    let offset = 0;
    for (const [index, line] of lines.entries()) {
        if (line === LOCAL_MARKER_START) {
            unmatched.add(index);
            start = index;
            openingOffset = offset;
            divider = undefined;
        } else if (line === CONFLICT_DIVIDER && start !== undefined && divider === undefined) {
            divider = index;
        } else if (line === REMOTE_MARKER_END) {
            if (start !== undefined && divider !== undefined) {
                const remote = lines.slice(divider + 1, index);
                if (!isUpstreamSequence(lines.slice(start, index + 1))
                    && (!legacy || (matchesLocation ? matchesLocation(openingOffset) : isUpstreamSequence(remote)))) {
                    blocks.push({ start, divider, end: index });
                }
                unmatched.delete(start);
            } else {
                unmatched.add(index);
            }
            start = undefined;
            divider = undefined;
        }
        offset += line.length + 1;
    }

    const incomplete = !legacy && [...unmatched].some(index => !isUpstreamSequence([lines[index]]));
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
