<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { DialogRoot, DialogTrigger } from 'reka-ui'
import { Menu } from '@lucide/vue'
import { cn } from '@/lib/utils'
import { isSafeNavigationHref } from '@/lib/navigation-href'
import { getResizeObserverCtor } from '@/lib/env'
import { useLocale } from '@/composables/useLocale'
import { iconSizeVariants, type IconSize } from '@/lib/icon-size-variants'
import Button from '../button/Button.vue'
import SheetContent from '../sheet/SheetContent.vue'
import SheetHeader from '../sheet/SheetHeader.vue'
import SheetTitle from '../sheet/SheetTitle.vue'
import SheetDescription from '../sheet/SheetDescription.vue'
import Separator from '../separator/Separator.vue'
import type { NavItem } from './types'

export type { NavItem };

interface HeaderSectionProps {
    logoText?: string
    navItems?: NavItem[]
    ctaText?: string
    class?: string
    iconSize?: IconSize
}

const props = withDefaults(defineProps<HeaderSectionProps>(), {
    logoText: undefined,
    navItems: () => [],
    ctaText: undefined,
    class: undefined,
    iconSize: 'lg',
})

const emit = defineEmits<{
    'cta-click': []
    'nav-click': [index: number]
}>()

const { t } = useLocale()

// 品牌默认值属实例配置而非界面文案，不放入语言包
const DEFAULT_LOGO_TEXT = 'BrutxUI'

const resolvedLogoText = computed(() => props.logoText ?? DEFAULT_LOGO_TEXT)
const resolvedCtaText = computed(() => props.ctaText ?? t('headerSection.defaultCtaText'))
const menuLabel = computed(() => t('headerSection.menuLabel'))

const navigationItems = computed(() => props.navItems.map(({ label, href }) => ({
    label,
    href: isSafeNavigationHref(href) ? href : undefined,
})))

const navigationDrawerOpen = ref(false)
const headerRef = ref<HTMLElement | null>(null)
const containerRef = ref<HTMLElement | null>(null)
const drawerTrigger = ref<InstanceType<typeof Button> | null>(null)
const CTA_FOCUS_KEY = 'cta'
const DESKTOP_ITEM_ATTR = 'data-header-desktop-item'
const DRAWER_ITEM_ATTR = 'data-header-drawer-item'
let drawerFocusKey: string | null = null
let containerObserver: ResizeObserver | undefined

function isDesktopLayout() {
    const trigger = drawerTrigger.value?.$el
    // 读取容器查询对触发器的实际结果，保持关闭行为和 CSS 使用同一个断点。
    return trigger instanceof HTMLElement && trigger.ownerDocument.defaultView?.getComputedStyle(trigger).display === 'none'
}

onMounted(() => {
    const ResizeObserver = getResizeObserverCtor()
    if (!ResizeObserver || !containerRef.value) return

    containerObserver = new ResizeObserver(() => {
        if (!navigationDrawerOpen.value || !isDesktopLayout()) return
        drawerFocusKey = headerRef.value?.ownerDocument.activeElement
            ?.closest(`[${DRAWER_ITEM_ATTR}]`)?.getAttribute(DRAWER_ITEM_ATTR) ?? null
        navigationDrawerOpen.value = false
    })
    containerObserver.observe(containerRef.value)
})

onBeforeUnmount(() => containerObserver?.disconnect())

async function restoreNavigationFocus(event: Event) {
    const focusKey = drawerFocusKey
    drawerFocusKey = null
    const header = headerRef.value
    if (!header) return

    event.preventDefault()
    // 焦点作用域发出事件时，抽屉焦点可能还没有随节点一同移除。
    await nextTick()
    if (navigationDrawerOpen.value || !header.isConnected) return
    const { activeElement, body } = header.ownerDocument
    if (activeElement !== body && activeElement !== header && activeElement !== drawerTrigger.value?.$el) return
    if (!isDesktopLayout()) {
        drawerTrigger.value?.$el.focus()
        return
    }

    const items = [...header.querySelectorAll<HTMLElement>('nav a[href], nav button, .header-section-actions a[href], .header-section-actions button')]
        .filter(item => !item.matches(':disabled, [aria-disabled="true"]') && item.getClientRects().length > 0)
    const target = items.find(item => focusKey !== null && item.getAttribute(DESKTOP_ITEM_ATTR) === focusKey)
        ?? items[0] ?? header
    target.focus()
}

// 抽屉内的导航/CTA：先关闭抽屉再通知父组件，
// 父级监听器同步抛错也不会让用户卡在打开状态
function handleNavClick(index: number) {
    navigationDrawerOpen.value = false
    emit('nav-click', index)
}

function handleCtaClick() {
    navigationDrawerOpen.value = false
    emit('cta-click')
}

const rootClasses = computed(() =>
    cn(
        'sticky top-0 z-header w-full',
        'bg-brutal-bg border-b-3 border-brutal shadow-brutal-sm',
        props.class
    )
)

const menuIconClasses = computed(() => iconSizeVariants({ size: props.iconSize }))
</script>

<template>
    <header ref="headerRef" :class="rootClasses" tabindex="-1">
        <DialogRoot v-model:open="navigationDrawerOpen">
            <div ref="containerRef" class="@container/header-section header-section-inner mx-auto flex min-h-16 w-full max-w-7xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2 md:px-6">
                <div class="header-section-brand min-w-0 flex-1 basis-40 @4xl/header-section:flex-none">
                    <slot name="header">
                        <span class="block truncate text-xl font-black tracking-tight text-brutal-fg">
                            {{ resolvedLogoText }}
                        </span>
                    </slot>
                </div>

                <slot>
                    <nav class="header-section-nav hidden min-w-0 flex-1 flex-wrap items-center justify-center gap-0 @4xl/header-section:flex">
                        <Button
                            v-for="(item, index) in navigationItems"
                            :key="index"
                            v-bind="{ [DESKTOP_ITEM_ATTR]: index }"
                            type="button"
                            :as-child="Boolean(item.href)"
                            variant="ghost"
                            size="sm"
                            class="h-auto min-h-9 max-w-full shrink-0 whitespace-normal break-words px-1.5 text-left"
                            @click="emit('nav-click', index)"
                        >
                            <a v-if="item.href" :href="item.href" :type="undefined">{{ item.label }}</a>
                            <template v-else>{{ item.label }}</template>
                        </Button>
                    </nav>
                </slot>

                <div class="header-section-actions min-w-0 max-w-full flex flex-wrap items-center justify-end gap-3">
                    <slot name="footer">
                        <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            v-bind="{ [DESKTOP_ITEM_ATTR]: CTA_FOCUS_KEY }"
                            class="header-section-cta h-auto min-h-9 max-w-full min-w-0 whitespace-normal break-words"
                            @click="emit('cta-click')"
                        >
                            {{ resolvedCtaText }}
                        </Button>
                    </slot>

                    <!-- DialogTrigger 位于 DialogRoot 内，自动获得 aria-haspopup/aria-expanded/aria-controls 与焦点管理 -->
                    <DialogTrigger as-child>
                        <Button
                            ref="drawerTrigger"
                            type="button"
                            variant="outline"
                            size="sm"
                            class="header-section-menu-trigger @4xl/header-section:hidden"
                        >
                            <Menu :class="menuIconClasses" aria-hidden="true" />
                            <span class="sr-only">{{ menuLabel }}</span>
                        </Button>
                    </DialogTrigger>
                </div>
            </div>

            <SheetContent side="right" @close-auto-focus="restoreNavigationFocus">
                <SheetHeader>
                    <SheetTitle class="break-words">{{ resolvedLogoText }}</SheetTitle>
                    <SheetDescription>{{ menuLabel }}</SheetDescription>
                </SheetHeader>
                <nav class="flex flex-col gap-2 py-4">
                    <Button
                        v-for="(item, index) in navigationItems"
                        :key="index"
                        v-bind="{ [DRAWER_ITEM_ATTR]: index }"
                        type="button"
                        :as-child="Boolean(item.href)"
                        variant="ghost"
                        class="min-w-0 justify-start whitespace-normal break-words text-left"
                        @click="handleNavClick(index)"
                    >
                        <a v-if="item.href" :href="item.href" :type="undefined">{{ item.label }}</a>
                        <template v-else>{{ item.label }}</template>
                    </Button>
                </nav>
                <Separator />
                <div class="pt-4">
                    <Button
                        type="button"
                        variant="primary"
                        v-bind="{ [DRAWER_ITEM_ATTR]: CTA_FOCUS_KEY }"
                        class="w-full whitespace-normal break-words"
                        @click="handleCtaClick"
                    >
                        {{ resolvedCtaText }}
                    </Button>
                </div>
            </SheetContent>
        </DialogRoot>
    </header>
</template>
