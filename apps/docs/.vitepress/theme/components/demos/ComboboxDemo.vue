<script setup lang="ts">
import { onUnmounted, ref, useId } from 'vue'
import { Button, Combobox, Label, type ComponentProps } from 'brutx-ui-vue'
import { useI18n } from '@/theme/lib/i18n'

type ComboboxValue = ComponentProps<typeof Combobox>['modelValue']

const { text } = useI18n()
const id = useId()
const LOAD_DURATION_MS = 2000

const initialOptions = [
    { value: 'vue', label: 'Vue' },
    { value: 'react', label: 'React' },
]
const options = [
    ...initialOptions,
    { value: 'angular', label: 'Angular' },
    { value: 'svelte', label: 'Svelte' },
]

const selected = ref<ComboboxValue>()
const loadingSelected = ref<ComboboxValue>()
const loading = ref(false)
const loadingOpen = ref(false)
let loadingTimer: ReturnType<typeof setTimeout>

function simulateLoading() {
    loading.value = true
    loadingOpen.value = true
    loadingTimer = setTimeout(() => { loading.value = false }, LOAD_DURATION_MS)
}

onUnmounted(() => clearTimeout(loadingTimer))

const creativeOptions = ref([...initialOptions])
const creativeSelected = ref<ComboboxValue>()
const multiOptions = ref([...initialOptions])
const multiSelected = ref<ComboboxValue>([])

function handleCreate(label: string) {
    const value = label.toLowerCase()
    creativeOptions.value.push({ value, label })
    creativeSelected.value = value
}

function handleMultiCreate(label: string) {
    const value = label.toLowerCase()
    multiOptions.value.push({ value, label })
    const current = multiSelected.value
    multiSelected.value = Array.isArray(current) ? [...current, value] : [value]
}
</script>

<template>
    <div class="w-full min-w-0 max-w-sm space-y-6">
        <div class="space-y-2">
            <Label class="block" :id="`${id}-framework-label`" :for="`${id}-framework`">
                {{ text('选择框架', 'Framework') }}
            </Label>
            <Combobox
                :id="`${id}-framework`"
                v-model="selected"
                :aria-labelledby="`${id}-framework-label`"
                :options="options"
                :placeholder="text('请选择…', 'Choose…')"
                :search-placeholder="text('搜索框架…', 'Search…')"
            />
        </div>

        <div class="space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2">
                <Label :id="`${id}-loading-label`" :for="`${id}-loading`">
                    {{ text('加载选项', 'Loading options') }}
                </Label>
                <Button variant="outline" size="sm" :disabled="loading" @click="simulateLoading">
                    {{ loading ? text('加载中…', 'Loading…') : text('模拟加载', 'Try loading') }}
                </Button>
            </div>
            <p class="text-xs text-brutal-muted-foreground">
                {{ text('加载时，搜索框前会出现转圈提示。已有选项仍可选。', 'You can still pick an option while the spinner is visible.') }}
            </p>
            <Combobox
                :id="`${id}-loading`"
                v-model="loadingSelected"
                v-model:open="loadingOpen"
                :aria-labelledby="`${id}-loading-label`"
                :options="options"
                :loading="loading"
                :placeholder="text('请选择…', 'Choose…')"
                :search-placeholder="text('搜索框架…', 'Search…')"
            />
        </div>

        <div class="space-y-2">
            <Label class="block" :id="`${id}-single-label`" :for="`${id}-single`">
                {{ text('创建一项', 'Create one') }}
            </Label>
            <p class="text-xs text-brutal-muted-foreground">
                {{ text('输入新名称，选择“创建”后列表会关闭。', 'Enter a name and choose Create. The list closes.') }}
            </p>
            <Combobox
                :id="`${id}-single`"
                v-model="creativeSelected"
                :aria-labelledby="`${id}-single-label`"
                :options="creativeOptions"
                creative
                :placeholder="text('请选择…', 'Choose…')"
                :search-placeholder="text('输入名称…', 'Name…')"
                @create="handleCreate"
            />
        </div>

        <div class="space-y-2">
            <Label class="block" :id="`${id}-multiple-label`" :for="`${id}-multiple`">
                {{ text('创建多项', 'Create multiple') }}
            </Label>
            <p class="text-xs text-brutal-muted-foreground">
                {{ text('创建后列表保持打开，可继续输入下一个名称。', 'The list stays open for the next name.') }}
            </p>
            <Combobox
                :id="`${id}-multiple`"
                v-model="multiSelected"
                :aria-labelledby="`${id}-multiple-label`"
                :options="multiOptions"
                multiple
                creative
                :placeholder="text('请选择…', 'Choose…')"
                :search-placeholder="text('输入名称…', 'Name…')"
                @create="handleMultiCreate"
            />
        </div>
    </div>
</template>
