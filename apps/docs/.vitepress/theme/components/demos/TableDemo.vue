<script setup lang="ts">
import {
    Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from 'brutx-ui-vue'

const rows = [
    { name: '发票 #001', status: '已支付', amount: '$250.00' },
    { name: '发票 #002', status: '待处理', amount: '$150.00' },
]
</script>

<template>
    <div class="@container w-full min-w-0 space-y-6">
        <Table>
            <TableHeader>
                <TableRow>
                    <TableHead class="px-2 @sm:px-4">名称</TableHead>
                    <TableHead class="whitespace-nowrap px-2 @sm:px-4">状态</TableHead>
                    <TableHead class="whitespace-nowrap px-2 @sm:px-4">金额</TableHead>
                </TableRow>
            </TableHeader>
            <TableBody>
                <TableRow v-for="row in rows" :key="row.name">
                    <TableCell class="wrap-anywhere px-2 @sm:px-4">{{ row.name }}</TableCell>
                    <TableCell class="whitespace-nowrap px-2 @sm:px-4">{{ row.status }}</TableCell>
                    <TableCell class="whitespace-nowrap px-2 @sm:px-4">{{ row.amount }}</TableCell>
                </TableRow>
            </TableBody>
        </Table>

        <div>
            <p class="text-sm font-black mb-3">自定义 aria-label</p>
            <Table aria-label="近期发票列表">
                <TableHeader>
                    <TableRow>
                        <TableHead>名称</TableHead>
                        <TableHead>金额</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    <TableRow v-for="row in rows" :key="row.name">
                        <TableCell>{{ row.name }}</TableCell>
                        <TableCell>{{ row.amount }}</TableCell>
                    </TableRow>
                </TableBody>
            </Table>
        </div>

        <div>
            <p class="text-sm font-black mb-3">表头底纹（texture）</p>
            <div class="flex flex-wrap gap-6">
                <Table>
                    <TableHeader texture="hatch">
                        <TableRow>
                            <TableHead>剖面线</TableHead>
                            <TableHead>HATCH</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        <TableRow>
                            <TableCell>A-01</TableCell>
                            <TableCell>¥ 120</TableCell>
                        </TableRow>
                    </TableBody>
                </Table>
                <Table>
                    <TableHeader texture="dots">
                        <TableRow>
                            <TableHead>点阵</TableHead>
                            <TableHead>DOTS</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        <TableRow>
                            <TableCell>B-02</TableCell>
                            <TableCell>¥ 340</TableCell>
                        </TableRow>
                    </TableBody>
                </Table>
            </div>
        </div>
    </div>
</template>
