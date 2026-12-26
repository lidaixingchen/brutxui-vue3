<script setup lang="ts">
import { ref, useId } from 'vue'
import { Checkbox, Label } from 'brutx-ui-vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const checked = ref(false)
const primaryChecked = ref(true)
const dangerChecked = ref(false)
const labeledChecked = ref(false)
const partialChecked = ref<boolean | 'indeterminate'>('indeterminate')

const defaultId = useId()
const primaryId = useId()
const dangerId = useId()
const partialId = useId()
const labeledId = useId()
</script>

<template>
    <div class="flex min-w-0 flex-col gap-3 wrap-anywhere">
        <div class="flex items-center gap-3">
            <Checkbox :id="defaultId" v-model:checked="checked" />
            <Label :for="defaultId">{{ text('默认', 'Default') }}</Label>
        </div>
        <div class="flex items-center gap-3">
            <Checkbox :id="primaryId" v-model:checked="primaryChecked" variant="primary" />
            <Label :for="primaryId">{{ text('主要', 'Primary') }}</Label>
        </div>
        <div class="flex items-center gap-3">
            <Checkbox :id="dangerId" v-model:checked="dangerChecked" variant="danger" />
            <Label :for="dangerId">{{ text('危险', 'Danger') }}</Label>
        </div>
        <div class="flex items-center gap-3">
            <Checkbox :id="partialId" v-model:checked="partialChecked" />
            <Label :for="partialId">{{ text('全选（初始为部分选中）', 'Select all (initially mixed)') }}</Label>
        </div>
        <div class="flex items-center gap-3">
            <Checkbox :id="labeledId" v-model:checked="labeledChecked" :aria-label="text('接收营销邮件', 'Receive marketing emails')" />
            <Label :for="labeledId">{{ text('接收营销邮件', 'Receive marketing emails') }}</Label>
        </div>
    </div>
</template>
