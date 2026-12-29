export interface DemoChoice<Value extends string> {
    value: Value
    label: string
}

/** 将以选项值为键的展示数据映射为单选项，保留键的字面量类型。 */
export function demoChoices<Value extends string>(entries: Record<Value, string | { label: string }>) {
    const options: DemoChoice<Value>[] = []
    for (const value in entries) {
        const item = entries[value]
        options.push({ value, label: typeof item === 'string' ? item : item.label })
    }
    return options
}
