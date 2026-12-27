<script setup lang="ts">
import { ref, useId } from 'vue'
import { BeforeAfter, Button, Switch } from 'brutx-ui-vue'
import DemoField from '@/theme/components/DemoField.vue'
import { useDemoGallery } from '@/theme/lib/demo-gallery'
import { useI18n } from '@/theme/lib/i18n'

const { prints } = useDemoGallery()
const { text } = useI18n()
const position = ref(40)
const vertical = ref(false)
const locked = ref(false)
const missing = ref(false)
const titleId = useId()
const hintId = useId()
</script>

<template>
    <div class="mx-auto grid w-full min-w-0 max-w-lg gap-4 wrap-anywhere">
        <div class="flex flex-wrap items-center justify-between gap-2">
            <h3 :id="titleId" class="text-base font-black">
                {{ prints.tram.title }}
            </h3>
            <span class="font-mono text-sm font-bold tabular-nums">
                {{ text('分割位置', 'Split') }} <span class="inline-block min-w-[4ch] text-end">{{ position }}%</span>
            </span>
        </div>
        <BeforeAfter
            v-model="position"
            :before="prints.tram.src"
            :after="missing ? '' : prints.tram.src"
            :before-alt="text('海边电车的黑白稿', 'Monochrome print of the coastal tram')"
            :after-alt="prints.tram.alt"
            :orientation="vertical ? 'vertical' : 'horizontal'"
            :disabled="locked"
            :aria-labelledby="titleId"
            :aria-describedby="hintId"
            class="[&>img]:grayscale"
        />
        <div class="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-3">
            <DemoField v-slot="{ id }" inline :label="text('垂直方向', 'Vertical')">
                <Switch :id="id" v-model="vertical" :disabled="missing" size="sm" />
            </DemoField>
            <DemoField v-slot="{ id }" inline :label="text('锁定', 'Lock')">
                <Switch :id="id" v-model="locked" :disabled="missing" size="sm" />
            </DemoField>
            <Button type="button" size="sm" variant="outline" @click="missing = !missing">
                <span class="inline-grid">
                    <span class="col-start-1 row-start-1" :class="missing && 'invisible'">{{ text('模拟缺图', 'Hide image') }}</span>
                    <span class="col-start-1 row-start-1" :class="!missing && 'invisible'">{{ text('恢复图片', 'Restore') }}</span>
                </span>
            </Button>
        </div>
        <p :id="hintId" class="text-sm text-brutal-muted-foreground">
            <template v-if="missing">{{ text('恢复彩色稿后会回到刚才的位置。', 'Restore the colour print to return to the same position.') }}</template>
            <template v-else-if="locked">{{ text('分割线已锁定，解锁后可继续调整。', 'Unlock the divider to adjust the split.') }}</template>
            <template v-else-if="vertical">{{ text('向下拖动或按 ↓，让更多画面变成彩色。', 'Drag down or press ↓ to reveal more colour.') }}</template>
            <template v-else>{{ text('向右拖动或按 →，让更多画面变成彩色。', 'Drag right or press → to reveal more colour.') }}</template>
        </p>
    </div>
</template>
