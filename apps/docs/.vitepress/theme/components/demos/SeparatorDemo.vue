<script setup lang="ts">
import { ref } from 'vue'
import { Separator, Switch } from 'brutx-ui-vue'
import DemoField from '@/theme/components/DemoField.vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const labels = ref(true)
</script>

<template>
    <div class="mx-auto grid w-full min-w-0 max-w-md grid-cols-1 gap-5 wrap-anywhere">
        <div class="rounded-brutal border-3 border-brutal bg-brutal-bg text-brutal-fg shadow-brutal">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b-3 border-brutal bg-brutal-accent p-3 text-brutal-accent-foreground">
                <h3 class="text-lg font-black">{{ text('海报印单', 'Poster order') }}</h3>
                <span class="font-mono text-base font-black">#024</span>
            </div>
            <div class="grid min-w-0 grid-cols-1 gap-4 p-3">
                <div class="flex min-h-6 items-center">
                    <Separator
                        variant="primary"
                        size="lg"
                        :decorative="false"
                        :aria-label="labels ? undefined : text('印制规格', 'Print specs')"
                    >
                        <span v-if="labels" class="text-sm font-black">{{ text('印制规格', 'Print specs') }}</span>
                    </Separator>
                </div>
                <div class="grid min-w-0 grid-cols-[minmax(0,1fr)_1em_minmax(0,1fr)] items-center justify-items-center gap-2 text-center">
                    <div>
                        <p class="text-sm font-bold">{{ text('尺寸', 'Size') }}</p>
                        <p class="font-mono text-2xl font-black">A3</p>
                    </div>
                    <Separator orientation="vertical" variant="muted" size="sm">
                        <span v-if="labels" aria-hidden="true" class="font-black">×</span>
                    </Separator>
                    <div>
                        <p class="text-sm font-bold">{{ text('数量', 'Qty') }}</p>
                        <p class="font-mono text-2xl font-black">24</p>
                    </div>
                </div>
                <Separator />
                <p class="text-center text-sm font-bold">{{ text('双色丝网印刷', 'Two-color screen print') }}</p>
            </div>
        </div>
        <DemoField v-slot="{ id }" inline :label="text('显示分隔文字', 'Show labels')">
            <Switch :id="id" v-model="labels" />
        </DemoField>
    </div>
</template>
