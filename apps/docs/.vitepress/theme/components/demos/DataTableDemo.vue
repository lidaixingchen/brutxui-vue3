<script setup lang="ts">
import { computed } from 'vue'
import { Badge } from 'brutx-ui-vue/badge'
import { DataTable, type DataTableColumn } from 'brutx-ui-vue/data-table'
import { useI18n } from '@/theme/lib/i18n'

interface Member {
    id: number
    name: string
    role: string
    status: string
}

const { text } = useI18n()
const pageSizes = [5, 10, 20]
const active = computed(() => text('活跃', 'Active'))
const away = computed(() => text('离开', 'Away'))
const roles = computed(() => ({
    admin: text('管理员', 'Admin'),
    editor: text('编辑', 'Editor'),
    viewer: text('访客', 'Guest'),
}))

const members = computed<Member[]>(() => [
    { id: 1, name: text('李妍', 'Yan Li'), role: roles.value.admin, status: active.value },
    { id: 2, name: text('林宁', 'Ning Lin'), role: roles.value.editor, status: active.value },
    { id: 3, name: text('何雨', 'Yu He'), role: roles.value.viewer, status: away.value },
    { id: 4, name: text('周越', 'Yue Zhou'), role: roles.value.editor, status: active.value },
    { id: 5, name: text('陆辰', 'Chen Lu'), role: roles.value.admin, status: away.value },
    { id: 6, name: text('吴雪', 'Xue Wu'), role: roles.value.viewer, status: active.value },
    { id: 7, name: text('唐悦', 'Yue Tang'), role: roles.value.editor, status: away.value },
    { id: 8, name: text('陈晨', 'Chen Chen'), role: roles.value.viewer, status: active.value },
    { id: 9, name: text('顾川', 'Chuan Gu'), role: roles.value.admin, status: active.value },
    { id: 10, name: text('王琪', 'Qi Wang'), role: roles.value.editor, status: away.value },
    { id: 11, name: text('许明', 'Ming Xu'), role: roles.value.viewer, status: active.value },
    { id: 12, name: text('赵清', 'Qing Zhao'), role: roles.value.admin, status: away.value },
])

const headings = computed(() => ({
    name: text('姓名', 'Name'),
    role: text('角色', 'Role'),
    status: text('状态', 'Status'),
}))
const columns = computed<DataTableColumn<Member>[]>(() => [
    { id: 'name', header: headings.value.name, accessorKey: 'name' },
    {
        id: 'role', header: headings.value.role, accessorKey: 'role', filterType: 'select',
        filterOptions: Object.values(roles.value).map(value => ({ label: value, value })),
    },
    {
        id: 'status', header: headings.value.status, accessorKey: 'status', filterType: 'multi-select',
        filterOptions: [active.value, away.value].map(value => ({ label: value, value })),
    },
])

function exportMembers(format: 'csv' | 'json', rows: Member[] = []) {
    if (format !== 'csv') return
    const values = [Object.values(headings.value), ...rows.map(row => [row.name, row.role, row.status])]
    const csv = values.map(line => line.map(value => `"${value.replaceAll('"', '""')}"`).join(',')).join('\r\n')
    const link = document.createElement('a')
    link.download = `members.${format}`
    link.href = `data:text/csv;charset=utf-8,${encodeURIComponent('\uFEFF' + csv)}`
    link.click()
}
</script>

<template>
    <DataTable
        :data="members"
        :columns="columns"
        row-key="id"
        :row-label="member => member.name"
        :aria-label="text('团队成员', 'Team members')"
        :filter-placeholder="text('搜索成员', 'Search team')"
        class="[&_th]:whitespace-nowrap [&_td]:whitespace-nowrap"
        sortable
        filterable
        selectable
        paginated
        :default-page-size="pageSizes[0]"
        :page-size-options="pageSizes"
        @export="exportMembers"
    >
        <template #cell-name="{ value }">
            <strong>{{ value }}</strong>
        </template>
        <template #cell-status="{ value }">
            <Badge :variant="value === active ? 'success' : 'accent'" size="sm">{{ value }}</Badge>
        </template>
    </DataTable>
</template>
