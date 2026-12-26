import { h } from 'vue'

/**
 * WebKit 在触摸的 pointerdown 被取消后可能省略 click，Reka 依赖该点击区分轻触和滚动。
 * 内层承接触摸，避开遮罩自身的 pointerdown.prevent，只阻止后续鼠标按下移走焦点。
 */
export function ModalBackdropTarget() {
    return h('span', {
        class: 'absolute inset-0 hidden any-pointer-coarse:block',
        'aria-hidden': true,
        onMousedown: (event: MouseEvent) => event.preventDefault(),
    })
}
