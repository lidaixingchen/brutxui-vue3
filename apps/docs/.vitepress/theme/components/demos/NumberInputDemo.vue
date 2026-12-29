<script setup lang="ts">
import { ref } from 'vue'
import { NumberInput } from 'brutx-ui-vue'
import DemoField from '@/theme/components/DemoField.vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const amounts = ref<Record<'split' | 'stacked' | 'sound', number | null>>({
    split: 10,
    stacked: 20,
    sound: 10,
})
</script>

<template>
    <div class="flex w-full min-w-0 max-w-xs flex-col gap-6 wrap-anywhere">
        <DemoField v-slot="{ id }" :label="text('两侧按钮', 'Buttons on both sides')">
            <NumberInput :id="id" v-model="amounts.split" :min="0" :max="100" layout="split" />
        </DemoField>
        <DemoField v-slot="{ id }" :label="text('堆叠按钮', 'Stacked buttons')">
            <NumberInput :id="id" v-model="amounts.stacked" :min="0" :max="100" layout="stacked" />
        </DemoField>
        <DemoField v-slot="{ id }" :label="text('机械音效', 'Mechanical sound')">
            <NumberInput
                :id="id"
                v-model="amounts.sound"
                :aria-describedby="`${id}-hint`"
                :min="0"
                :max="100"
                sound
            />
            <p :id="`${id}-hint`" class="text-xs font-medium text-brutal-muted-foreground">
                {{ text('点击加减按钮时播放机械咔哒声。', 'The step buttons make a mechanical click.') }}
            </p>
        </DemoField>
    </div>
</template>
