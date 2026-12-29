<script setup lang="ts">
import { computed } from 'vue'
import {
    Table, TableHeader, TableBody, TableCaption, TableRow, TableHead, TableCell,
} from 'brutx-ui-vue/table'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const invoices = computed(() => [
    { id: 'INV001', status: text('已支付', 'Paid'), amount: '$250.00' },
    { id: 'INV002', status: text('待处理', 'Pending'), amount: '$150.00' },
])
const samples = computed(() => [
    { texture: 'hatch', label: text('剖面线', 'Hatch'), code: 'A-01', price: '¥120' },
    { texture: 'dots', label: text('点阵', 'Dots'), code: 'B-02', price: '¥340' },
] as const)
</script>

<template>
    <div class="@container grid w-full min-w-0 grid-cols-1 gap-6 wrap-anywhere">
        <Table class="@max-3xs:text-xs">
            <TableCaption>{{ text('近期发票', 'Recent invoices') }}</TableCaption>
            <TableHeader>
                <TableRow>
                    <TableHead class="px-1 @sm:px-4">{{ text('发票', 'Invoice') }}</TableHead>
                    <TableHead class="hidden @xs:table-cell">{{ text('状态', 'Status') }}</TableHead>
                    <TableHead class="px-1 text-end @sm:px-4">{{ text('金额', 'Amount') }}</TableHead>
                </TableRow>
            </TableHeader>
            <TableBody>
                <TableRow v-for="row in invoices" :key="row.id">
                    <TableHead scope="row" class="px-1 py-2 @sm:px-4">
                        {{ row.id }}
                        <span class="block text-xs font-medium @xs:hidden">{{ row.status }}</span>
                    </TableHead>
                    <TableCell class="hidden @xs:table-cell">{{ row.status }}</TableCell>
                    <TableCell class="px-1 text-end whitespace-nowrap tabular-nums @sm:px-4">{{ row.amount }}</TableCell>
                </TableRow>
            </TableBody>
        </Table>

        <div class="grid grid-cols-1 gap-3">
            <p class="text-sm font-black">{{ text('无障碍名称', 'Accessible name') }}</p>
            <Table class="@max-3xs:text-xs" :aria-label="text('发票金额', 'Invoice amounts')">
                <TableHeader variant="primary">
                    <TableRow>
                        <TableHead class="px-1 @sm:px-4">{{ text('编号', 'ID') }}</TableHead>
                        <TableHead class="px-1 text-end @sm:px-4">{{ text('金额', 'Amount') }}</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    <TableRow v-for="row in invoices" :key="row.id">
                        <TableCell class="px-1 @sm:px-4">{{ row.id }}</TableCell>
                        <TableCell class="px-1 text-end whitespace-nowrap tabular-nums @sm:px-4">{{ row.amount }}</TableCell>
                    </TableRow>
                </TableBody>
            </Table>
        </div>

        <div class="grid grid-cols-1 gap-3">
            <p class="text-sm font-black">{{ text('表头底纹', 'Header textures') }}</p>
            <div class="grid grid-cols-1 gap-5 @lg:grid-cols-2">
                <Table v-for="sample in samples" :key="sample.texture">
                    <TableCaption>{{ sample.label }}</TableCaption>
                    <TableHeader :texture="sample.texture">
                        <TableRow>
                            <TableHead class="px-2">{{ text('货号', 'Item') }}</TableHead>
                            <TableHead class="px-2 text-end">{{ text('单价', 'Price') }}</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        <TableRow>
                            <TableCell class="px-2">{{ sample.code }}</TableCell>
                            <TableCell class="px-2 text-end whitespace-nowrap tabular-nums">{{ sample.price }}</TableCell>
                        </TableRow>
                    </TableBody>
                </Table>
            </div>
        </div>
    </div>
</template>
