<script setup lang="ts">
import { computed, provide, shallowReactive, useSlots, type Ref } from 'vue'
import { type VariantProps } from 'class-variance-authority'
import { X } from '@lucide/vue'
import { cn } from '@/lib/utils'
import { alertVariants } from './alert-variants'
import { alertDescriptionIdsKey } from './alert-context'
import { iconSizeVariants } from '@/lib/icon-size-variants'
import Button from '../button/Button.vue'
import { useLocale } from '@/composables/useLocale'

const slots = useSlots()
type AlertVariantProps = VariantProps<typeof alertVariants>

interface AlertProps {
    /** 控制提示框的颜色、边框和背景变体 */
    variant?: NonNullable<AlertVariantProps['variant']>
    /** 是否显示右上角关闭按钮；点击该按钮会发出 `close` 事件 */
    closable?: boolean
    class?: string
}

const props = withDefaults(defineProps<AlertProps>(), {
    variant: 'default',
    closable: false,
    class: undefined,
})

const emit = defineEmits<{
    /** 点击 `closable` 按钮时发出，不附带参数 */
    close: []
}>()

const { t } = useLocale()

const descriptionIds = shallowReactive(new Set<Readonly<Ref<string>>>())
provide(alertDescriptionIdsKey, descriptionIds)

const describedBy = computed(() => Array.from(descriptionIds, id => id.value).join(' ') || undefined)

const classes = computed(() =>
    cn(
        alertVariants({ variant: props.variant }),
        props.closable && 'pr-12',
        props.class
    )
)

const closeIconClasses = computed(() =>
    cn(iconSizeVariants({ size: 'md' }), 'stroke-[3]')
)
</script>

<template>
    <div role="alert" :class="classes" :aria-describedby="describedBy">
        <slot />
        <div v-if="slots.actions" class="mt-3 flex min-w-0 flex-wrap items-center gap-2">
            <slot name="actions" />
        </div>
        <Button
            v-if="closable"
            type="button"
            variant="ghost"
            size="icon"
            class="absolute right-3 top-3 h-8 w-8"
            :aria-label="t('alert.close')"
            @click.stop="emit('close')"
        >
            <X :class="closeIconClasses" aria-hidden="true" />
        </Button>
    </div>
</template>
