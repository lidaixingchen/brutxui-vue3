import { Primitive } from 'reka-ui'
import { defineComponent, h } from 'vue'

// 原语注册的键盘监听器只接收控件负责的按键。其余按键保留原生默认行为和冒泡路径。
export function createSelectionKeyTarget(as: 'button' | 'input' | 'div', accepts: (event: KeyboardEvent) => boolean) {
    return defineComponent({
        name: 'SelectionKeyTarget',
        inheritAttrs: false,
        emits: ['keydown'],
        setup(_, { attrs, slots, emit }) {
            function onKeydown(event: KeyboardEvent) {
                const target = event.currentTarget as HTMLElement
                if (!target.matches(':disabled') && accepts(event)) emit('keydown', event)
            }
            return () => h(Primitive, {
                ...attrs,
                as,
                type: as === 'button' ? 'button' : attrs.type,
                onKeydown,
            }, slots)
        },
    })
}
