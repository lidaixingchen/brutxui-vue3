<script setup lang="ts">
import { computed, ref, type HTMLAttributes } from 'vue'
import {
    PopoverRoot,
    PopoverTrigger,
    SelectItem,
    SelectRoot,
    SelectTrigger,
    SelectValue,
} from 'reka-ui'
import PopoverContent from '@/components/popover/PopoverContent.vue'
import SelectContent from '@/components/select/SelectContent.vue'
import ColorPicker from '@/components/color-picker/ColorPicker.vue'

const props = withDefaults(defineProps<{ showAll?: boolean }>(), { showAll: true })
// 主题对照同时展示所有面板，交互用例由各自的触发器控制开关。
const open = computed(() => props.showAll || undefined)
const color = ref<string | null>('#cc3366')

function themeContentAttrs(scope: string) {
    return { 'data-theme-content': scope }
}

function selectTriggerAttrs(scope: string) {
    return {
        id: `${scope}-select-trigger`,
        class: 'portal-theme-test-trigger',
    } satisfies HTMLAttributes
}

</script>

<template>
    <main>
        <section id="root-scope">
            <PopoverRoot :open="open">
                <PopoverTrigger as-child>
                    <button id="root-popover-trigger" class="portal-theme-test-trigger">Root popover</button>
                </PopoverTrigger>
                <PopoverContent v-bind="themeContentAttrs('root-popover')">Root popover content</PopoverContent>
            </PopoverRoot>
            <SelectRoot :open="open" default-value="one">
                <SelectTrigger v-bind="selectTriggerAttrs('root')">
                    <SelectValue />
                </SelectTrigger>
                <SelectContent v-bind="themeContentAttrs('root-select')">
                    <SelectItem value="one">One</SelectItem>
                </SelectContent>
            </SelectRoot>
        </section>

        <section id="pastel-scope" class="theme-pastel dark">
            <PopoverRoot :open="open">
                <PopoverTrigger as-child>
                    <button id="pastel-popover-trigger" class="portal-theme-test-trigger">Pastel popover</button>
                </PopoverTrigger>
                <PopoverContent v-bind="themeContentAttrs('pastel-popover')">Pastel popover content</PopoverContent>
            </PopoverRoot>
            <PopoverRoot :open="open">
                <PopoverTrigger as-child>
                    <button id="pastel-override-trigger" class="portal-theme-test-trigger">Override popover</button>
                </PopoverTrigger>
                <PopoverContent
                    v-bind="themeContentAttrs('pastel-override')"
                    class="portal-theme-class-override"
                    style="--brutal-fg: rgb(78, 90, 123)"
                >
                    Override content
                </PopoverContent>
            </PopoverRoot>
            <SelectRoot :open="open" default-value="one">
                <SelectTrigger v-bind="selectTriggerAttrs('pastel')">
                    <SelectValue />
                </SelectTrigger>
                <SelectContent v-bind="themeContentAttrs('pastel-select')">
                    <SelectItem value="one">One</SelectItem>
                </SelectContent>
            </SelectRoot>
            <PopoverRoot :open="open">
                <PopoverTrigger as-child>
                    <button id="pastel-nested-root-trigger" class="portal-theme-test-trigger">Nested parent</button>
                </PopoverTrigger>
                <PopoverContent v-bind="themeContentAttrs('nested-parent-popover')">
                    <PopoverRoot :open="open">
                        <PopoverTrigger as-child>
                            <button id="nested-popover-trigger" class="portal-theme-test-trigger">Nested child</button>
                        </PopoverTrigger>
                        <PopoverContent v-bind="themeContentAttrs('nested-popover')">Nested content</PopoverContent>
                    </PopoverRoot>
                </PopoverContent>
            </PopoverRoot>
            <div id="color-picker-scope">
                <ColorPicker v-model="color" />
            </div>
        </section>

        <section id="mono-scope" class="theme-mono">
            <PopoverRoot :open="open">
                <PopoverTrigger as-child>
                    <button id="mono-popover-trigger" class="portal-theme-test-trigger">Mono popover</button>
                </PopoverTrigger>
                <PopoverContent v-bind="themeContentAttrs('mono-popover')">
                    <button type="button">Mono popover action</button>
                </PopoverContent>
            </PopoverRoot>
            <SelectRoot :open="open" default-value="one">
                <SelectTrigger v-bind="selectTriggerAttrs('mono')">
                    <SelectValue />
                </SelectTrigger>
                <SelectContent v-bind="themeContentAttrs('mono-select')" position="item-aligned">
                    <SelectItem value="one">One</SelectItem>
                </SelectContent>
            </SelectRoot>
        </section>
    </main>
</template>

<style>
.portal-theme-test-trigger {
    background: var(--brutal-bg, #ffffff);
    border: var(--brutal-border-width, 3px) solid var(--brutal-border-color, #000000);
    border-radius: var(--brutal-radius, 0px);
    color: var(--brutal-fg, #000000);
}

.portal-theme-class-override {
    --brutal-bg: rgb(17, 34, 51);
    --brutal-border-width: 5px;
    --brutal-radius: 14px;
}
</style>
