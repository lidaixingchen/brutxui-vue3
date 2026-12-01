<script setup lang="ts">
import { computed, provide, ref, watch } from 'vue'
import { TabsRoot } from 'reka-ui'
import { cn } from '@/lib/utils'
import { useLocale } from '@/composables/useLocale'
import TabsList from './TabsList.vue'
import TabsTrigger from './TabsTrigger.vue'
import TabsContent from './TabsContent.vue'
import Card from '../card/Card.vue'
import Result from '../result/Result.vue'
import { type TabItem, TABS_ORIENTATION_KEY } from './types'

export type { TabItem }

interface TabsProps {
    modelValue?: string
    defaultValue?: string
    tabs?: TabItem[]
    orientation?: 'horizontal' | 'vertical'
    class?: string
}

const props = withDefaults(defineProps<TabsProps>(), {
    modelValue: undefined,
    defaultValue: undefined,
    tabs: undefined,
    orientation: 'horizontal',
    class: undefined,
})

const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const { t } = useLocale()

const orientation = computed(() => props.orientation)
provide(TABS_ORIENTATION_KEY, orientation)

const internalValue = ref(props.defaultValue)
const tabValues = computed(() => props.tabs?.map(tab => tab.value))

watch(
    [tabValues, () => props.modelValue, internalValue],
    ([values, modelValue, current], [previousValues]) => {
        if (modelValue !== undefined) return
        if (values === undefined) {
            if (previousValues !== undefined) internalValue.value = props.defaultValue
            return
        }
        if (current !== undefined && values.includes(current)) return

        const defaultValue = props.defaultValue
        internalValue.value = defaultValue !== undefined && values.includes(defaultValue)
            ? defaultValue
            : values[0]
    },
    { immediate: true },
)

const activeValue = computed(() => props.modelValue !== undefined
    ? props.modelValue
    : internalValue.value ?? props.defaultValue)

function handleUpdateModelValue(value: string) {
    if (props.modelValue === undefined) {
        internalValue.value = value
    }
    emit('update:modelValue', value)
}

const wrapperClasses = computed(() => cn('w-full max-w-4xl mx-auto', props.class))
const rootClasses = computed(() => cn(props.class))
</script>

<template>
    <div v-if="tabs && tabs.length > 0" :class="wrapperClasses">
        <slot name="header" />

        <TabsRoot
            :model-value="activeValue"
            :orientation="orientation"
            class="w-full"
            @update:model-value="handleUpdateModelValue"
        >
            <TabsList :class="orientation === 'vertical' ? 'w-fit' : 'w-full'">
                <TabsTrigger
                    v-for="tab in tabs"
                    :key="tab.value"
                    :value="tab.value"
                    :disabled="tab.disabled"
                    :class="orientation === 'horizontal' ? 'grow' : 'w-full'"
                >
                    {{ tab.label }}
                </TabsTrigger>
            </TabsList>

            <slot>
                <TabsContent
                    v-for="tab in tabs"
                    :key="tab.value"
                    :value="tab.value"
                >
                    <Card variant="flat">
                        <p class="text-brutal-muted-foreground font-medium wrap-anywhere">
                            {{ tab.label }}
                        </p>
                    </Card>
                </TabsContent>
            </slot>
        </TabsRoot>

        <slot name="footer" />
    </div>

    <div v-else-if="tabs && tabs.length === 0" :class="wrapperClasses">
        <slot name="header" />
        <Result status="empty" :title="t('tabs.emptyTitle')" />
        <slot name="footer" />
    </div>

    <TabsRoot
        v-else
        :model-value="activeValue"
        :orientation="orientation"
        :class="rootClasses"
        @update:model-value="(val) => { if (typeof val === 'string') handleUpdateModelValue(val) }"
    >
        <slot />
    </TabsRoot>
</template>
