/** 字段优先朗读当前错误，按传入顺序保留其余说明。 */
export function fieldDescriptionIds(errorId: string | undefined, describedBy: unknown) {
    const description = typeof describedBy === 'string' ? describedBy : undefined
    if (!errorId) return description
    const ids = description?.split(/\s+/).filter(Boolean) ?? []
    return [...new Set([errorId, ...ids])].join(' ')
}
