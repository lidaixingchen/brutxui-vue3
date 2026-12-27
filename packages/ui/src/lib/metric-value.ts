import { defineComponent, h, onBeforeUnmount, onMounted, ref, type PropType } from 'vue'
import { cancelAnimationFrame, getResizeObserverCtor, requestAnimationFrame } from './env'

// 字形和容器在不同布局引擎中可能向不同方向取整。
const ROUNDING_ALLOWANCE_PX = 1

/** 以等宽数字的自然宽度确定字号，达到正文大小后允许长读数换行。 */
export const MetricValue = defineComponent({
    name: 'MetricValue',
    props: {
        groups: { type: Array as PropType<string[]>, required: true },
        measure: { type: String, default: undefined },
        animating: Boolean,
    },
    setup(props, { slots }) {
        const viewport = ref<HTMLElement>()
        const sample = ref<HTMLElement>()
        const scale = ref(1)
        let observer: ResizeObserver | undefined
        let frame: number | undefined

        function fit() {
            const available = viewport.value!.getBoundingClientRect().width
            const natural = sample.value!.getBoundingClientRect().width
            scale.value = natural > available ? Math.max(0, available - ROUNDING_ALLOWANCE_PX) / natural : 1
        }

        onMounted(() => {
            const Resize = getResizeObserverCtor()
            if (!Resize) return
            // 字号会改变行高与父级的可用宽度，合并到下一帧后再读取最终布局。
            observer = new Resize(() => {
                if (frame !== undefined) return
                frame = requestAnimationFrame(() => {
                    frame = undefined
                    fit()
                })
            })
            observer.observe(viewport.value!)
            observer.observe(sample.value!)
            fit()
        })
        onBeforeUnmount(() => {
            observer?.disconnect()
            if (frame !== undefined) cancelAnimationFrame(frame)
        })

        return () => h('span', {
            dir: 'ltr',
            'aria-hidden': props.animating || undefined,
            class: 'inline-grid min-w-0 max-w-full grid-cols-1',
        }, [
            h('span', {
                class: 'metric-reading min-w-0 leading-tight whitespace-normal break-keep wrap-anywhere text-balance',
                style: scale.value < 1 ? { fontSize: `min(1em, max(var(--text-base), ${scale.value}em))` } : undefined,
            }, [
                slots.prefix?.(),
                slots.default?.() ?? props.groups.flatMap((group, index) => index ? [h('wbr'), group] : [group]),
                slots.suffix?.(),
            ]),
            // 测量层只用格式化文本占位，前后缀组件与插槽仅在可见行挂载。
            h('span', {
                ref: viewport,
                class: 'invisible h-0 select-none overflow-clip',
                'aria-hidden': true,
            }, h('span', {
                ref: sample,
                class: 'block w-max whitespace-nowrap before:content-[attr(data-value)]',
                'data-value': props.measure ?? props.groups.join(''),
            })),
        ])
    },
})
