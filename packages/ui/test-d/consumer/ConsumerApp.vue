<script setup lang="ts">
import { ref } from 'vue'
import {
    BreadcrumbLink,
    Button,
    DataTable,
    Form,
    FormField,
    Input,
    Select,
    VirtualScroll,
} from 'brutx-ui-vue'
import type { DataTableColumn, SelectOption } from 'brutx-ui-vue'
import { Button as SubButton } from 'brutx-ui-vue/button'
import { DataTable as SubDataTable } from 'brutx-ui-vue/data-table'
import { Form as SubForm } from 'brutx-ui-vue/form'
import { Select as SubSelect } from 'brutx-ui-vue/select'

interface ConsumerUser {
    id: number
    name: string
    active: boolean
}

const users: ConsumerUser[] = [
    { id: 1, name: 'Alice', active: true },
    { id: 2, name: 'Bob', active: false },
]

const columns: DataTableColumn<ConsumerUser>[] = [
    { id: 'id', header: 'ID', accessorKey: 'id' },
    {
        id: 'name',
        header: 'Name',
        cell: ({ row }) => {
            const userName: string = row.name
            return userName
        },
    },
]

const selectedValue = ref<string | undefined>('option1')
const options: SelectOption[] = [
    { label: 'Option 1', value: 'option1' },
    { label: 'Option 2', value: 'option2' },
]

const selectedUserCount = ref(0)
const lastSubmittedValue = ref<unknown>(null)

function handleSelect(rows: ConsumerUser[]) {
    selectedUserCount.value = rows.length
}

function handleSubmit(values: Record<string, unknown>) {
    lastSubmittedValue.value = values['username']
}
</script>

<template>
    <div>
        <BreadcrumbLink href="/guide" target="_self" hreflang="en">Guide</BreadcrumbLink>
        <h2 id="directory">Directory</h2>
        <p id="directory-help">Scroll to browse users</p>
        <VirtualScroll id="members" :items="users" aria-labelledby="directory" aria-describedby="directory-help">
            <template #default="{ item }">{{ item.name }}</template>
        </VirtualScroll>
        <Button variant="primary" size="default">Button</Button>
        <SubButton variant="secondary" size="sm">Sub Button</SubButton>

        <DataTable
            :data="users"
            :columns="columns"
            row-key="id"
            aria-labelledby="directory"
            aria-describedby="directory-help"
            selectable
            @select="handleSelect"
        >
            <template #cell-name="{ row }">
                <span>{{ row.name }}</span>
            </template>
        </DataTable>

        <SubDataTable
            :data="users"
            :columns="columns"
            row-key="id"
            aria-label="Directory"
        />

        <Form autocomplete="off" novalidate @input="lastSubmittedValue = undefined" @submit="handleSubmit">
            <FormField v-slot="{ textField }" name="username">
                <Input v-bind="textField" />
            </FormField>
        </Form>
        <SubForm @reset="lastSubmittedValue = undefined" @submit="handleSubmit" />

        <Select
            v-model="selectedValue"
            :options="options"
            clearable
        />
        <SubSelect
            v-model="selectedValue"
            :options="options"
            clearable
        />

        <div>Count: {{ selectedUserCount }}</div>
        <div>Submitted: {{ String(lastSubmittedValue) }}</div>
    </div>
</template>
