/** 当前步骤必须对应数组中的完整条目，空列表的初始位置为零。 */
export function clampStepIndex(index: number, length: number): number {
    const position = Math.trunc(index) || 0
    return Math.min(Math.max(position, 0), Math.max(length - 1, 0))
}

/** 主动跳转只接受现有步骤。 */
export function isStepIndex(index: number, length: number): boolean {
    return Number.isInteger(index) && index >= 0 && index < length
}
