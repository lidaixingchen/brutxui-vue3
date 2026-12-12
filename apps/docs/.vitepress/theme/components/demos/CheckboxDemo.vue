<script setup lang="ts">
import { ref, useId } from 'vue'
import { Checkbox, Label } from 'brutx-ui-vue'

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
    <div class="flex flex-col gap-3">
        <div class="flex items-center gap-3">
            <Checkbox :id="defaultId" v-model:checked="checked" />
            <Label :for="defaultId">默认</Label>
        </div>
        <div class="flex items-center gap-3">
            <Checkbox :id="primaryId" v-model:checked="primaryChecked" variant="primary" />
            <Label :for="primaryId">主要</Label>
        </div>
        <div class="flex items-center gap-3">
            <Checkbox :id="dangerId" v-model:checked="dangerChecked" variant="danger" />
            <Label :for="dangerId">危险</Label>
        </div>
        <div class="flex items-center gap-3">
            <Checkbox :id="partialId" v-model:checked="partialChecked" />
            <Label :for="partialId">不确定状态（初始为部分选中）</Label>
        </div>
        <div class="flex items-center gap-3">
            <Checkbox :id="labeledId" v-model:checked="labeledChecked" aria-label="接收营销邮件" />
            <Label :for="labeledId">接收营销邮件（自定义 aria-label）</Label>
        </div>
    </div>
</template>
