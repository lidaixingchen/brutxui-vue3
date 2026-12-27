<script setup lang="ts">
import { computed, onBeforeUpdate, onUpdated, useTemplateRef } from 'vue'
import { Minus, Square, X } from '@lucide/vue'
import Button from '../button/Button.vue'
import { iconSizeVariants } from '@/lib/icon-size-variants'
import { getTabStops } from '@/lib/tab-stops'
import { cn } from '@/lib/utils'
import { useLocale } from '@/composables/useLocale'
import {
    cardWindowHeaderVariants,
    cardWindowHeaderButtonVariants,
    cardWindowHeaderLampButtonClasses,
    cardWindowHeaderLampVariants,
} from './card-window-header-variants'

export interface CardWindowHeaderProps {
    /** 窗口标题（以等宽大写工控排版呈现） */
    title: string
    /** 是否渲染右侧静态 ASCII 风格窗口控制符（仅在无交互模式且无 actions 插槽时生效），默认 true */
    showControls?: boolean
    /** 是否开启关闭按钮（交互模式），默认 false */
    closable?: boolean
    /** 是否开启最小化/折叠按钮（交互模式），默认 false */
    minimizable?: boolean
    /** 是否开启最大化/展开按钮（交互模式），默认 false */
    maximizable?: boolean
    /** 左侧三色指示灯是否可点击触发对应动作（红=close, 黄=minimize, 绿=maximize），默认 false */
    interactiveLamps?: boolean
    /** 关闭按钮无障碍标签（未提供时使用 locale 默认值） */
    closeAriaLabel?: string
    /** 最小化按钮无障碍标签 */
    minimizeAriaLabel?: string
    /** 最大化按钮无障碍标签 */
    maximizeAriaLabel?: string
    /** 自定义 CSS 类名 */
    class?: string
}

export interface CardWindowHeaderEmits {
    (e: 'close', event: MouseEvent | KeyboardEvent): void
    (e: 'minimize', event: MouseEvent | KeyboardEvent): void
    (e: 'maximize', event: MouseEvent | KeyboardEvent): void
}

const props = withDefaults(defineProps<CardWindowHeaderProps>(), {
    showControls: true,
    closable: false,
    minimizable: false,
    maximizable: false,
    interactiveLamps: false,
    closeAriaLabel: undefined,
    minimizeAriaLabel: undefined,
    maximizeAriaLabel: undefined,
    class: undefined,
})

const emit = defineEmits<CardWindowHeaderEmits>()
const { t } = useLocale()

const lampGroup = useTemplateRef<HTMLElement>('lampGroup')
const actionGroup = useTemplateRef<HTMLElement>('actionGroup')
let focused: { element: HTMLElement; group: HTMLElement; index: number } | undefined

onBeforeUpdate(() => {
    focused = undefined
    for (const group of [lampGroup.value, actionGroup.value]) {
        const element = group?.ownerDocument.activeElement
        if (group && element instanceof HTMLElement && group.contains(element)) {
            focused = { element, group, index: getTabStops(group).indexOf(element) }
            break
        }
    }
})

onUpdated(() => {
    // 父级切换窗口状态或替换操作插槽时，优先保留同一组中的键盘位置。
    if (!focused) return
    const { element, group, index } = focused
    focused = undefined
    const doc = element.ownerDocument
    if (element.isConnected || !group.isConnected || index < 0 || doc.activeElement !== doc.body) return
    const buttons = getTabStops(group)
    buttons[Math.min(index, buttons.length - 1)]?.focus({ preventScroll: true })
})

const controls = computed(() => {
    const items = [
        {
            name: 'close' as const,
            enabled: props.closable,
            label: props.closeAriaLabel?.trim(),
            icon: X,
            text: '[ X ]',
            activate: (event: MouseEvent) => emit('close', event),
        },
        {
            name: 'minimize' as const,
            enabled: props.minimizable,
            label: props.minimizeAriaLabel?.trim(),
            icon: Minus,
            text: '[ _ ]',
            activate: (event: MouseEvent) => emit('minimize', event),
        },
        {
            name: 'maximize' as const,
            enabled: props.maximizable,
            label: props.maximizeAriaLabel?.trim(),
            icon: Square,
            text: '[ □ ]',
            activate: (event: MouseEvent) => emit('maximize', event),
        },
    ]
    const explicit = items.some(item => item.enabled)
    return items.map(item => {
        const interactive = props.interactiveLamps && (!explicit || item.enabled)
        return {
            ...item,
            interactive,
            label: item.label || t(`cardWindowHeader.${item.name}`),
            lampLabel: item.label || t(lampLabels[item.name]),
            lampClass: cardWindowHeaderLampVariants({ color: item.name, interactive }),
            buttonClass: cardWindowHeaderButtonVariants({ action: item.name === 'close' ? 'close' : 'default' }),
        }
    })
})

const lampLabels = {
    close: 'cardWindowHeader.lampClose',
    minimize: 'cardWindowHeader.lampMinimize',
    maximize: 'cardWindowHeader.lampMaximize',
} as const

const actions = computed(() => {
    const [close, minimize, maximize] = controls.value
    return [minimize, maximize, close].filter(item => item?.enabled)
})

const lampButtonClasses = computed(() => cn(cardWindowHeaderLampButtonClasses))
const hasControls = computed(() => props.interactiveLamps || actions.value.length > 0)
const headerClasses = computed(() => cn(cardWindowHeaderVariants(), props.class))
const iconClasses = computed(() => cn(iconSizeVariants({ size: 'sm' }), 'shrink-0'))
</script>

<template>
    <div
        :class="headerClasses"
        :role="hasControls ? 'group' : undefined"
        :aria-label="hasControls ? title : undefined"
    >
        <span ref="lampGroup" class="flex max-w-full flex-wrap items-center gap-1.5" :aria-hidden="!interactiveLamps || undefined">
            <template v-for="item in controls" :key="item.name">
                <Button
                    v-if="item.interactive"
                    type="button"
                    size="icon"
                    variant="ghost"
                    :class="lampButtonClasses"
                    :aria-label="item.lampLabel"
                    @click="item.activate"
                >
                    <span :class="item.lampClass" aria-hidden="true">
                        <component :is="item.icon" :class="iconClasses" />
                    </span>
                </Button>
                <i v-else :class="item.lampClass" :aria-hidden="interactiveLamps || undefined" />
            </template>
        </span>
        <span class="min-w-0 max-w-full flex-auto text-center font-mono text-xs font-bold uppercase tracking-widest text-brutal-fg wrap-anywhere">
            {{ props.title }}
        </span>
        <span
            v-if="$slots.actions || actions.length || (showControls && !interactiveLamps)"
            ref="actionGroup"
            class="ms-auto flex min-w-0 max-w-full flex-wrap items-center justify-end gap-2 empty:hidden"
        >
            <slot name="actions">
                <Button
                    v-for="item in actions"
                    :key="item.name"
                    type="button"
                    size="sm"
                    variant="link"
                    :class="item.buttonClass"
                    :aria-label="item.label"
                    @click="item.activate"
                >{{ item.text }}</Button>
                <span
                    v-if="!actions.length && showControls && !interactiveLamps"
                    class="max-w-full font-mono text-xs font-bold text-brutal-fg wrap-anywhere"
                    aria-hidden="true"
                >[ _ ] [ X ]</span>
            </slot>
        </span>
    </div>
</template>
