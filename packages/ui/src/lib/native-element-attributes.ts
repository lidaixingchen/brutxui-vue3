import type { HTMLAttributes } from 'vue'

/** 按实际渲染的元素校验原语透传属性，带修饰符的监听器沿用对应原生事件的参数类型。 */
export type NativeElementAttributes<T extends HTMLAttributes = HTMLAttributes> = T & {
    [Key in keyof T as Key extends `on${string}` ? `${Key}Capture` | `${Key}Passive` : never]?: T[Key]
} & {
    [name: `data-${string}`]: string | number | boolean | null | undefined
}

/** 展示文本沿用原生元素的定位、语言和辅助说明。 */
export type TextElementAttributes = Pick<HTMLAttributes,
    'id' | 'dir' | 'lang' | 'aria-describedby' | 'aria-hidden'
>
