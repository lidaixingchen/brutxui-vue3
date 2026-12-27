/** 逻辑列数和描述项跨度都按完整列排版。 */
export function normalizeDescriptionColumns(value: number) {
    return Number.isFinite(value) && value >= 1 ? Math.floor(value) : 1
}
