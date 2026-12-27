<script setup lang="ts">
import { onUnmounted, readonly, ref } from 'vue'
import { Button, Loading, vLoading } from 'brutx-ui-vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const PREVIEW_DURATION_MS = 2000

function useLoadingPreview() {
    const loading = ref(false)
    let timer: ReturnType<typeof setTimeout> | undefined

    function stop() {
        clearTimeout(timer)
        loading.value = false
    }

    function toggle() {
        if (loading.value) return stop()
        loading.value = true
        timer = setTimeout(stop, PREVIEW_DURATION_MS)
    }

    onUnmounted(stop)
    return { loading: readonly(loading), toggle }
}

const { loading: orderBusy, toggle: toggleOrder } = useLoadingPreview()
const { loading: trafficBusy, toggle: toggleTraffic } = useLoadingPreview()
</script>

<template>
    <div class="w-full min-w-0 space-y-8 wrap-anywhere">
        <div class="space-y-4">
            <h3 class="text-sm font-black">{{ text('组件加载', 'Loading component') }}</h3>
            <Button variant="accent" size="sm" :aria-pressed="orderBusy" @click="toggleOrder">
                {{ text('读取订单', 'Load orders') }}
            </Button>
            <Loading :loading="orderBusy" :text="text('正在读取订单…', 'Loading orders…')">
                <div class="flex min-h-40 flex-col justify-center rounded-brutal border-3 border-brutal bg-brutal-bg p-4 shadow-brutal">
                    <h4 class="mb-2 text-lg font-black">{{ text('订单明细', 'Order details') }}</h4>
                    <p class="text-sm font-bold">{{ text('应付金额', 'Amount due') }} ¥199.00</p>
                    <p class="mt-1 text-sm font-bold">{{ text('等待付款', 'Awaiting payment') }}</p>
                </div>
            </Loading>
        </div>
        <div class="space-y-4">
            <h3 class="text-sm font-black">{{ text('指令加载', 'Loading directive') }}</h3>
            <Button variant="accent" size="sm" :aria-pressed="trafficBusy" @click="toggleTraffic">
                {{ text('读取流量', 'Load traffic') }}
            </Button>
            <ClientOnly>
                <div
                    v-loading="trafficBusy"
                    :loading-text="text('正在读取流量…', 'Loading traffic…')"
                    class="flex min-h-40 flex-col justify-center rounded-brutal border-3 border-brutal bg-brutal-muted p-4 shadow-brutal"
                >
                    <h4 class="mb-2 text-lg font-black">{{ text('访问概览', 'Traffic') }}</h4>
                    <p class="text-sm font-bold">{{ text('当前在线', 'Online now') }} 3,421</p>
                    <p class="mt-1 text-sm font-bold">{{ text('今日流量', 'Today') }} 15.4 GB</p>
                </div>
            </ClientOnly>
        </div>
        <p class="text-sm font-bold">{{ text('再次点击可提前结束，两秒后自动结束。', 'Press again to stop early. Each preview ends after two seconds.') }}</p>
    </div>
</template>
