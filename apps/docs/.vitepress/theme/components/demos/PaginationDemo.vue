<script setup lang="ts">
import { reactive, ref } from 'vue'
import { Pagination } from 'brutx-ui-vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const TOTAL_PAGES = 20
const INITIAL_PAGE = 5
const JUMP_PAGES = 50
const ITEM_COUNT = 100
const BASIC_PAGES = 3
const basicPage = ref(1)
const jumpPage = ref(10)
const layoutPage = ref(1)
const pageSize = ref(10)
const middlePage = Math.ceil(JUMP_PAGES / 2)
const pageLayout = 'prev, pager, next'
const compare = reactive([
    {
        title: text('按钮样式', 'Button styles'),
        rows: [
            { label: text('默认', 'Default'), props: { variant: 'default' as const } },
            { label: text('圆角', 'Rounded'), props: { variant: 'rounded' as const } },
            { label: text('极简', 'Minimal'), props: { variant: 'minimal' as const } },
        ],
    },
    {
        title: text('尺寸', 'Sizes'),
        rows: [
            { label: text('小号', 'Small'), props: { size: 'sm' as const } },
            { label: text('标准', 'Regular'), props: { size: 'default' as const } },
            { label: text('大号', 'Large'), props: { size: 'lg' as const } },
        ],
    },
    {
        title: text('相邻页码', 'Sibling pages'),
        rows: [0, 1, 2].map(count => ({
            label: text(`每侧 ${count} 页`, `${count} per side`), props: { siblingCount: count },
        })),
    },
    {
        title: text('首末页与页码', 'Page controls'),
        rows: [
            { label: text('显示首末页按钮', 'First and last buttons'), props: { showFirstLast: true } },
            { label: text('仅单步翻页', 'Single-step arrows'), props: { showFirstLast: false } },
            { label: text('显示页码', 'Page numbers'), props: { showPageNumbers: true } },
            { label: text('当前页与总页数', 'Current and total pages'), props: { showPageNumbers: false } },
        ],
    },
].map(group => ({
    title: group.title,
    rows: group.rows.map(row => ({ ...row, page: INITIAL_PAGE })),
})))
</script>

<template>
    <div class="w-full min-w-0 space-y-8 wrap-anywhere">
        <div>
            <h3 class="mb-3 text-sm font-black">{{ text('基础用法', 'Basic pagination') }}</h3>
            <Pagination v-model="basicPage" :total-pages="BASIC_PAGES" :layout="pageLayout" :aria-label="text('基础分页', 'Basic pagination')" />
        </div>
        <section v-for="group in compare" :key="group.title" class="space-y-5">
            <h3 class="text-sm font-black">{{ group.title }}</h3>
            <div v-for="row in group.rows" :key="row.label" class="space-y-2">
                <p class="text-xs font-bold text-brutal-muted-foreground">{{ row.label }}</p>
                <Pagination
                    v-model="row.page"
                    v-bind="row.props"
                    :total-pages="TOTAL_PAGES"
                    :layout="pageLayout"
                    :aria-label="row.label"
                    :class="'variant' in row.props && row.props.variant === 'rounded' ? '[--brutal-radius:var(--radius-lg)]' : undefined"
                />
            </div>
        </section>
        <div class="space-y-3">
            <h3 class="text-sm font-black">{{ text('每页条数与快速跳转', 'Page size and quick jump') }}</h3>
            <p class="text-xs text-brutal-muted-foreground">
                {{ text('点击省略号可聚焦跳页框。输入页码，按回车跳转。', 'Select an ellipsis to focus the page field. Enter a page number and press Enter.') }}
            </p>
            <Pagination
                v-model="layoutPage"
                v-model:page-size="pageSize"
                :total="ITEM_COUNT"
                layout="total, sizes, prev, pager, next, jumper"
                :aria-label="text('快速跳转', 'Quick jump')"
            />
        </div>
        <div class="space-y-3">
            <h3 class="text-sm font-black">{{ text('自定义省略号操作', 'Custom ellipsis action') }}</h3>
            <p class="text-xs text-brutal-muted-foreground">
                {{ text(`点击省略号跳到中间页（第 ${middlePage} 页）。`, `Select an ellipsis to go to the middle page (page ${middlePage}).`) }}
            </p>
            <Pagination
                v-model="jumpPage"
                :total-pages="JUMP_PAGES"
                :layout="pageLayout"
                :aria-label="text('跳到中间页', 'Jump to the middle page')"
                @jump="jumpPage = middlePage"
            />
            <p role="status" class="text-center text-sm font-bold">{{ text(`当前第 ${jumpPage} 页`, `Current page ${jumpPage}`) }}</p>
        </div>
    </div>
</template>
