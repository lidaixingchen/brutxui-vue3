import type { Ref } from 'vue'
import { useControlFocus } from './control-focus'

export const pageStepAttrs = { 'data-page-step': '' } as const

/** 优先定位当前页，简洁布局使用可用的单步翻页按钮。 */
export function usePaginationFocus(controls: Readonly<Ref<HTMLElement | null>>) {
    useControlFocus(controls, (group, active) => {
        if (active.parentElement !== group || !active.matches('button')) return
        return () => group.querySelector<HTMLButtonElement>('button[aria-current="page"]:enabled')
            ?? group.querySelector<HTMLButtonElement>('button[data-page-step]:enabled')
    })
}
