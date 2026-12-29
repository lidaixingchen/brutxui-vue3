<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, useTemplateRef, type HTMLAttributes } from 'vue'
import { Menu, X } from '@lucide/vue'
import { DialogRoot, DialogContent, DialogTrigger, DialogOverlay, DialogClose, DialogTitle } from 'reka-ui'
import { useLocale } from '@/composables/useLocale'
import { ModalBackdropTarget } from '@/lib/modal-backdrop'
import { cn } from '@/lib/utils'
import { brutalDestructiveTextClasses } from '@/lib/semantic-text-variants'
import { getResizeObserverCtor, matchMedia } from '@/lib/env'
import Button from '../button/Button.vue'
import { iconSizeVariants, type IconSize } from '@/lib/icon-size-variants'
import {
    dashboardShellVariants,
    dashboardSidebarVariants,
    dashboardHeaderVariants,
    dashboardMainVariants,
} from './dashboard-shell-variants'

const DESKTOP_MIN_WIDTH = 768
const drawerAttrs = {
    'aria-modal': true,
    'aria-describedby': undefined,
} satisfies HTMLAttributes

interface DashboardShellProps {
    userEmail?: string
    class?: string
    iconSize?: IconSize
}

const props = withDefaults(defineProps<DashboardShellProps>(), {
    userEmail: undefined,
    class: undefined,
    iconSize: 'md',
})

const emit = defineEmits<{
    'sign-out': []
}>()

const { t } = useLocale()

const rootElement = ref<HTMLElement | null>(null)

const drawerHost = useTemplateRef<HTMLDivElement>('drawerHost')
const desktopSidebar = useTemplateRef<HTMLElement>('desktopSidebar')
const drawerTrigger = useTemplateRef<InstanceType<typeof Button>>('drawerTrigger')
const sidebarOpen = ref(false)
const isDesktop = ref(true)
let desktopQuery: MediaQueryList | undefined
let resizeObserver: ResizeObserver | undefined

function updateLayout(): void {
    const root = rootElement.value
    const width = root?.clientWidth
    const desktop = width ? width >= DESKTOP_MIN_WIDTH : desktopQuery?.matches ?? true
    if (desktop === isDesktop.value) return

    const document = root?.ownerDocument
    const focused = document?.activeElement
    const previousSidebar = desktop ? drawerHost.value : desktopSidebar.value
    const preserveFocus = focused instanceof HTMLElement && (previousSidebar?.contains(focused) || drawerTrigger.value?.$el === focused)

    isDesktop.value = desktop
    sidebarOpen.value = false

    if (document && preserveFocus) {
        void nextTick(() => {
            if (isDesktop.value !== desktop || (document.activeElement !== document.body && document.activeElement !== focused)) return

            if (!desktop) {
                drawerTrigger.value?.$el.focus()
                return
            }

            const sidebar = desktopSidebar.value
            const target = sidebar?.contains(focused) ? focused : sidebar
            target?.focus({ preventScroll: true })
        })
    }
}

function closeSidebar() {
    sidebarOpen.value = false
}

function onDrawerCloseAutoFocus(event: Event) {
    if (isDesktop.value) event.preventDefault()
}

onMounted(() => {
    desktopQuery = matchMedia(`(min-width: ${DESKTOP_MIN_WIDTH}px)`)
    desktopQuery?.addEventListener('change', updateLayout)
    const ResizeObserverCtor = getResizeObserverCtor()
    if (ResizeObserverCtor && rootElement.value) {
        resizeObserver = new ResizeObserverCtor(updateLayout)
        resizeObserver.observe(rootElement.value)
    }
    updateLayout()
})

onUnmounted(() => {
    resizeObserver?.disconnect()
    desktopQuery?.removeEventListener('change', updateLayout)
})

const rootClasses = computed(() => cn(dashboardShellVariants(), props.class))

const sidebarClasses = computed(() =>
    dashboardSidebarVariants({ layout: isDesktop.value ? 'fixed' : 'overlay' })
)

const headerClasses = computed(() =>
    cn(dashboardHeaderVariants(), 'relative z-header')
)

const mainClasses = computed(() => dashboardMainVariants())

const iconClasses = computed(() =>
    cn(iconSizeVariants({ size: props.iconSize }), 'stroke-[3]')
)

const signOutButtonClasses = computed(() =>
    cn('text-sm font-bold mt-1 hover:no-underline', brutalDestructiveTextClasses)
)
</script>

<template>
    <div ref="rootElement" :class="rootClasses">
        <DialogRoot v-model:open="sidebarOpen">
            <DialogOverlay class="absolute inset-0 z-popover bg-brutal-overlay">
                <ModalBackdropTarget />
            </DialogOverlay>
            <DialogContent
                v-if="!isDesktop"
                as="aside"
                :class="sidebarClasses"
                v-bind="drawerAttrs"
                @close-auto-focus="onDrawerCloseAutoFocus"
            >
                <DialogTitle class="sr-only">{{ t('dashboardShell.sidebarNavigation') }}</DialogTitle>
                <div ref="drawerHost" class="contents" />
            </DialogContent>
            <aside
                v-show="isDesktop"
                ref="desktopSidebar"
                :class="sidebarClasses"
                :aria-label="t('dashboardShell.sidebarNavigation')"
                tabindex="-1"
            >
                <!-- 同一份导航随抽屉移动，保留插槽中的输入和展开状态。 -->
                <Teleport :to="drawerHost" :disabled="!drawerHost">
                    <div class="mb-8 flex items-center justify-between gap-2">
                        <div class="font-black text-lg tracking-tight">
                            {{ t('dashboardShell.brand') }}
                        </div>
                        <DialogClose v-if="drawerHost" as-child>
                            <Button variant="default" size="icon" class="shrink-0 shadow-brutal-sm" :aria-label="t('dashboardShell.closeNavigation')">
                                <X :class="iconClasses" aria-hidden="true" />
                            </Button>
                        </DialogClose>
                    </div>
                    <div class="min-h-0 flex-1 overflow-y-auto">
                        <nav class="space-y-1">
                            <slot name="sidebar" :close="closeSidebar" />
                        </nav>
                        <div class="border-t-3 border-brutal pt-4 mt-4">
                            <div v-if="props.userEmail" class="text-sm font-bold truncate">
                                {{ props.userEmail }}
                            </div>
                            <Button variant="link" :class="signOutButtonClasses" @click="emit('sign-out')">
                                {{ t('dashboardShell.signOut') }}
                            </Button>
                        </div>
                    </div>
                </Teleport>
            </aside>

            <div class="relative flex min-w-0 flex-1 flex-col overflow-hidden">
                <header :class="headerClasses">
                    <DialogTrigger v-if="!isDesktop" as-child>
                        <Button ref="drawerTrigger" variant="default" size="icon" class="h-8 w-8 shrink-0 shadow-brutal-sm" :aria-label="t('dashboardShell.openNavigation')">
                            <Menu :class="iconClasses" aria-hidden="true" />
                        </Button>
                    </DialogTrigger>
                    <slot name="header" />
                </header>

                <main :class="mainClasses">
                    <slot />
                </main>
            </div>
        </DialogRoot>
    </div>
</template>
