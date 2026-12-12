# 布局与导航区块

## HeaderSection

```vue
<HeaderSection
  :nav-items="[{ label: '首页', href: '/' }, { label: '文档', href: '/docs' }]"
  logo-text="BrutxUI" cta-text="注册"
  @cta-click="handleCta" @nav-click="handleNav"
/>
```

- `navItems`: `NavItem[]` — `{ label: string; href?: string }[]`
- `logoText`: `string`
- `ctaText`: `string`
- 事件为 `cta-click()`, `nav-click(index)`
- 插槽为 `header`, `default`, `footer`

## FooterSection

```vue
<FooterSection
  logo-text="BrutxUI" description="构建大胆的界面"
  :link-groups="[{ title: '产品', links: [{ label: '组件', href: '/components' }] }]"
  copyright="© BrutxUI"
  @link-click="handleLinkClick"
/>
```

- `logoText`/`description`/`copyright`: `string`
- `linkGroups`: `FooterLinkGroup[]` — `{ title: string; links: FooterLink[] }[]`
- `FooterLink`: `{ label: string; href?: string }`
- 事件为 `link-click({ groupIndex, linkIndex, event })`
- 插槽为 `header`, `default`, `footer`

## DashboardShell

仪表盘外壳，含侧边栏和顶栏。

```vue
<DashboardShell user-email="user@example.com" @sign-out="handleSignOut">
  <template #sidebar><nav>侧边栏</nav></template>
  <template #header><span>标题</span></template>
  <template #default><h1>内容</h1></template>
</DashboardShell>
```

- `userEmail`: `string`
- 事件为 `sign-out`
- 插槽为 `sidebar`, `header`, `default`

需要在同一内容区切换视图时，参考 [Tabs](../components/layout.md#tabs)。

## 仪表盘导航与命令搜索

用 `DashboardShell` 的 `sidebar` 插槽放置导航项，用 `header` 插槽放置全局搜索按钮。桌面侧栏常驻，窄屏由外壳提供开关。顶部按钮和 Ctrl+K 或 Cmd+K 打开同一个 `CommandDialog`。搜索词由 `CommandInput` 用于筛选命令，选中后与侧栏共用页面状态。父组件通过 `sign-out` 事件接入应用的登出流程。

```vue
<script setup lang="ts">
import { onMounted, onUnmounted, ref, type ButtonHTMLAttributes } from 'vue'
import {
  Button, CommandDialog, CommandEmpty, CommandGroup, CommandInput,
  CommandItem, CommandList, DashboardShell,
} from 'brutx-ui-vue'

const emit = defineEmits<{ 'sign-out': [] }>()

const sections = [
  { id: 'overview', label: '概览', description: '查看控制台的运行概况。' },
  { id: 'settings', label: '系统设置', description: '管理控制台的配置。' },
] as const
type Section = (typeof sections)[number]
const activeSection = ref<Section>(sections[0])
const commandOpen = ref(false)
const searchButton = {
  type: 'button',
  'aria-keyshortcuts': 'Control+K Meta+K',
  'aria-haspopup': 'dialog',
  onClick: () => { commandOpen.value = true },
} satisfies ButtonHTMLAttributes

function sectionButton(section: Section) {
  return {
    type: 'button',
    'aria-current': activeSection.value.id === section.id ? 'page' : undefined,
    onClick: () => selectSection(section),
  } satisfies ButtonHTMLAttributes
}

function selectSection(section: Section) {
  activeSection.value = section
  commandOpen.value = false
}

function handleKeydown(event: KeyboardEvent) {
  if (event.defaultPrevented || event.isComposing || event.altKey || event.shiftKey) return
  if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return

  event.preventDefault()
  commandOpen.value = true
}

onMounted(() => window.addEventListener('keydown', handleKeydown))
onUnmounted(() => window.removeEventListener('keydown', handleKeydown))
</script>

<template>
  <DashboardShell user-email="admin@example.com" @sign-out="emit('sign-out')">
    <template #sidebar>
      <Button
        v-for="section in sections"
        :key="section.id"
        v-bind="sectionButton(section)"
        :variant="activeSection.id === section.id ? 'primary' : 'ghost'"
        class="w-full justify-start"
      >
        {{ section.label }}
      </Button>
    </template>

    <template #header>
      <Button v-bind="searchButton" size="sm" variant="outline">
        搜索页面
      </Button>
    </template>

    <section class="space-y-2">
      <h1 class="text-2xl font-black">{{ activeSection.label }}</h1>
      <p>{{ activeSection.description }}</p>
    </section>
  </DashboardShell>

  <CommandDialog v-model:open="commandOpen" title="搜索页面" description="查找并打开控制台页面">
    <CommandInput placeholder="输入页面名称" />
    <CommandList>
      <CommandEmpty>没有匹配的页面</CommandEmpty>
      <CommandGroup title="快捷跳转">
        <CommandItem
          v-for="section in sections"
          :key="section.id"
          :value="section.id"
          @select="selectSection(section)"
        >
          {{ section.label }}
        </CommandItem>
      </CommandGroup>
    </CommandList>
  </CommandDialog>
</template>
```
