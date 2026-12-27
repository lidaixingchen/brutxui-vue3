<script setup lang="ts">
import { computed, ref } from 'vue'
import { Descriptions, DescriptionsItem, Switch } from 'brutx-ui-vue'
import DemoField from '@/theme/components/DemoField.vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const withBorder = ref(true)
const labelsAbove = ref(false)
const COLUMNS = 2
const orderId = 'BX-2077'
const status = computed(() => text('校样通过', 'Proof approved'))
</script>

<template>
    <div class="mx-auto w-full min-w-0 max-w-2xl space-y-5 wrap-anywhere">
        <div class="flex flex-wrap items-center gap-x-6 gap-y-3">
            <DemoField v-slot="{ id }" inline :label="text('显示边框', 'Show border')">
                <Switch :id="id" v-model="withBorder" size="sm" />
            </DemoField>
            <DemoField v-slot="{ id }" inline :label="text('标签置顶', 'Labels above')">
                <Switch :id="id" v-model="labelsAbove" size="sm" />
            </DemoField>
        </div>

        <Descriptions
            :title="text('海报印单', 'Poster order')"
            :border="withBorder"
            :column="COLUMNS"
            :direction="labelsAbove ? 'vertical' : 'horizontal'"
        >
            <template #stamp>
                <span class="me-auto self-center font-mono text-sm font-bold">{{ orderId }}</span>
                <span class="-rotate-3 border-3 border-brutal bg-brutal-accent px-2 py-1 text-xs font-black uppercase tracking-wide text-brutal-accent-foreground">
                    {{ status }}
                </span>
            </template>
            <template v-if="!withBorder">
                <DescriptionsItem :label="text('单号', 'Order ID')">{{ orderId }}</DescriptionsItem>
                <DescriptionsItem :label="text('状态', 'Status')">{{ status }}</DescriptionsItem>
            </template>
            <DescriptionsItem :label="text('作品', 'Design')">{{ text('海边电车', 'Coastal tram') }}</DescriptionsItem>
            <DescriptionsItem :label="text('数量', 'Quantity')">{{ text('50 张', '50 prints') }}</DescriptionsItem>
            <DescriptionsItem :label="text('纸张', 'Paper')">{{ text('米白色卡纸', 'Ivory card') }}</DescriptionsItem>
            <DescriptionsItem :label="text('尺寸', 'Format')">A3</DescriptionsItem>
            <DescriptionsItem :label="text('取件地点', 'Pickup')" :span="COLUMNS">
                {{ text('北区印刷室，二楼服务台', 'North print studio, reception on level 2') }}
            </DescriptionsItem>
        </Descriptions>
    </div>
</template>
