<script setup lang="ts">
import { ref, useId } from 'vue'
import { Button, Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from 'brutx-ui-vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const expanded = ref(false)
const saved = ref(false)
const detailsId = useId()
const finishes = ['default', 'elevated', 'flat', 'primary', 'secondary', 'accent-subtle'] as const
const paddings = ['none', 'sm', 'default', 'lg'] as const
</script>

<template>
    <div class="@container w-full min-w-0 space-y-6 wrap-anywhere">
        <Card
            variant="interactive"
            :aria-label="text('海报印刷清单', 'Poster print checklist')"
            :aria-controls="detailsId"
            :aria-expanded="expanded"
            @activate="expanded = !expanded"
        >
            <CardHeader>
                <CardTitle class="text-xl @sm:text-2xl">{{ text('海报印刷清单', 'Poster print checklist') }}</CardTitle>
                <CardDescription>{{ text('工作室手册 · 印前准备', 'Studio handbook · Prepress') }}</CardDescription>
            </CardHeader>
            <CardContent :id="detailsId" v-show="expanded" class="pb-4 text-sm font-medium">
                <ul class="list-disc space-y-1 ps-5">
                    <li>{{ text('核对纸张尺寸与出血线', 'Check the paper size and bleed.') }}</li>
                    <li>{{ text('在样张上确认套色与裁切位置', 'Check ink alignment and trim marks on the proof.') }}</li>
                </ul>
            </CardContent>
            <CardFooter class="justify-between gap-3">
                <span class="text-sm font-black underline underline-offset-4">
                    {{ expanded ? text('收起清单', 'Hide checklist') : text('展开清单', 'Show checklist') }}
                </span>
                <Button
                    type="button"
                    size="sm"
                    :variant="saved ? 'accent' : 'outline'"
                    :pressed="saved"
                    :aria-label="text('收藏清单', 'Save checklist')"
                    @click="saved = !saved"
                >
                    {{ saved ? text('已收藏', 'Saved') : text('收藏', 'Save') }}
                </Button>
            </CardFooter>
        </Card>
        <div class="space-y-3">
            <h3 class="text-sm font-black">{{ text('边框与阴影', 'Borders and shadows') }}</h3>
            <div class="grid gap-4 @sm:grid-cols-2 @xl:grid-cols-3">
                <Card v-for="variant in finishes" :key="variant" :variant="variant" padding="sm">
                    <span class="font-mono text-sm font-bold">{{ variant }}</span>
                </Card>
            </div>
        </div>
        <div class="space-y-3">
            <h3 class="text-sm font-black">{{ text('内边距', 'Padding') }}</h3>
            <div class="grid items-start gap-4 @sm:grid-cols-2">
                <Card v-for="padding in paddings" :key="padding" :padding="padding">
                    <span class="block bg-brutal-muted text-center font-mono text-sm font-bold">{{ padding }}</span>
                </Card>
            </div>
        </div>
        <div class="space-y-3">
            <h3 class="text-sm font-black">{{ text('纹理与装饰', 'Patterns and details') }}</h3>
            <div class="grid gap-4 @sm:grid-cols-2">
                <Card texture="grid" deco="hud" class="font-bold">{{ text('蓝图与准星', 'Grid and crosshairs') }}</Card>
                <Card texture="dots" class="font-bold">{{ text('半色调网点', 'Halftone dots') }}</Card>
            </div>
        </div>
    </div>
</template>
