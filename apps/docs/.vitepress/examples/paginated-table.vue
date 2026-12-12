<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue'
import { Button, DataTable, Pagination, useDataTablePagination, type DataTableColumn } from 'brutx-ui-vue'

interface Row {
    id: number
    name: string
}

const props = defineProps<{ fetchRows: () => Promise<Row[]>; pageSize: number }>()
const rows = shallowRef<Row[]>([])
const pending = ref(false)
const failed = ref(false)
const columns: DataTableColumn<Row>[] = [
    { id: 'name', accessorKey: 'name', header: 'Name' },
]

async function loadRows() {
    pending.value = true
    failed.value = false
    try {
        rows.value = await props.fetchRows()
    } catch {
        failed.value = true
    } finally {
        pending.value = false
    }
}

const { currentPage, totalPages, paginatedData, goToPage } = useDataTablePagination({
    paginated: true,
    pageSize: () => props.pageSize,
    totalItems: () => rows.value.length,
})
const visibleRows = computed(() => paginatedData(rows.value))
</script>

<template>
    <Button :disabled="pending" v-on="{ click: loadRows }">Load data</Button>
    <p v-if="failed" role="alert">Could not load data. Try again.</p>
    <DataTable :data="visibleRows" :columns="columns" row-key="id" />
    <Pagination
        :model-value="currentPage"
        :total-pages="totalPages"
        layout="prev, pager, next"
        @update:model-value="goToPage"
    />
</template>
