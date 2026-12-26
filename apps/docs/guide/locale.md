---
title: 国际化
description: 配置应用语言、切换局部语言和定制组件文案
---

# 国际化（i18n）

通过插件设置应用语言，也可在父组件调用 `provideLocale`，为后代单独设置语言。默认语言为简体中文（`zh-CN`），另有内置英文语言包（`en`）。

## 优先级链

组件提供文本 Props 时，显式传入的文本优先于 `texts` 中对应的键（若组件支持 `texts`）。其余文本读取最近的语言提供者，或应用级插件语言。缺失的键按[回退顺序](#自定义回退链-fallback-locale)解析。

## 快速上手

### 1. 默认中文（零配置）

不进行任何配置时，组件直接展示标准中文文本：

```vue
<script setup lang="ts">
import { Command, CommandInput } from 'brutx-ui-vue'
</script>

<template>
    <Command>
        <CommandInput />
        <!-- 默认 placeholder 显示 "输入命令或搜索..." -->
    </Command>
</template>
```

### 2. 全局配置语言包

在应用入口通过 `BrutxUIPlugin` 设置默认语言：

```ts
// main.ts
import { createApp } from 'vue'
import App from './App.vue'
import { BrutxUIPlugin } from 'brutx-ui-vue'
import { en } from 'brutx-ui-vue/locales'

const app = createApp(App)
app.use(BrutxUIPlugin, { locale: en })
app.mount('#app')
```

`brutx-ui-vue/locales` 子路径公开语言包 `en`、`zhCN` 和合并函数 `mergeLocale`，也公开 `Locale` 及 `SwitchLocale` 等组件语言类型。

---

## 响应式动态切换语言

`provideLocale` 接受 `MaybeRef<Locale>`，传入 `computed` 或 `ref` 时，依赖该语言包的后代会随之更新：

```vue
<script setup lang="ts">
import { ref, computed } from 'vue'
import { provideLocale, zhCN, en, Button, Command, CommandInput } from 'brutx-ui-vue'

const currentLang = ref<'zh' | 'en'>('zh')
const activeLocale = computed(() => (currentLang.value === 'en' ? en : zhCN))

// 向子树注入响应式 locale
provideLocale(activeLocale)

function toggleLanguage() {
    currentLang.value = currentLang.value === 'zh' ? 'en' : 'zh'
}
</script>

<template>
    <div class="flex flex-col gap-4 p-4">
        <div class="flex items-center gap-2">
            <Button variant="default" size="sm" v-on="{ click: toggleLanguage }">
                切换为 {{ currentLang === 'zh' ? 'English' : '中文' }}
            </Button>
        </div>
        <Command>
            <CommandInput />
        </Command>
    </div>
</template>
```

---

## 局部子树与降级覆盖

### 局部子树覆盖

使用 `provideLocale` 可以将某部分区域切换为不同语言，不影响外层其他模块：

```vue
<script setup lang="ts">
import { provideLocale, en, Command, CommandInput } from 'brutx-ui-vue'

// 为当前组件的后代提供英文
provideLocale(en)
</script>

<template>
    <div class="border-3 border-brutal p-4">
        <Command>
            <CommandInput />
        </Command>
    </div>
</template>
```

在子树内的后代组件 `setup()` 中创建 `useDialog()` 或 `useMessageBox()`，后续打开的弹窗会继续使用该组件继承的 `locale` 和 `fallbackLocale`。在 `setup()` 或生命周期钩子中直接调用 `showDialog()`、`showMessageBox()` 或其便捷方法时，也会继承调用组件的语言配置。语言引用变化时，已打开的弹窗会同步更新。

显式传入的 `appContext` 优先。在 Vue 组件上下文之外直接调用函数时，默认使用插件提供的应用级语言配置。

### 自定义回退链（Fallback Locale）

可通过 `fallbackLocale` 为当前语言包缺失的键提供文案。当前语言包已有的文本仍优先。

`provideLocale(locale)` 和 `provideLocale({ locale })` 都会开启新的语言作用域。当前作用域通过显式传入 `fallbackLocale` 使用自定义回退。`locale` 和 `fallbackLocale` 都接受响应式 ref。

回退顺序：`当前 locale` → `自定义 fallbackLocale` → `内置 zhCN` → `返回 path 原文`。

---

## 自定义与深度合并

### 使用 mergeLocale 部分覆盖

通过 `mergeLocale` 深合并现有语言包，定制特定组件提示文案：

```ts
import { zhCN, mergeLocale } from 'brutx-ui-vue/locales'

const customZh = mergeLocale(zhCN, {
    command: {
        placeholder: '键入快捷指令或检索文档...',
    },
    dataTable: {
        noData: '暂无符合筛选条件的数据记录',
    },
})
```

---

## 与 vue-i18n 共存

已经使用 `vue-i18n` 的项目，可以在共同的父组件中把应用语言映射为 BrutxUI 语言包。

```vue
<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { provideLocale, zhCN, en } from 'brutx-ui-vue'

const { locale } = useI18n()

// 映射 vue-i18n 的 locale 到 BrutxUI 语言包
const brutxLocale = computed(() => (locale.value === 'en' ? en : zhCN))
provideLocale(brutxLocale)
</script>
```

---

## useLocale 组合式函数

在自定义组件中，可通过 `locale.value` 响应式读取当前语言包，通过 `t()` 翻译文本。语言包及其嵌套字段均为只读。切换语言时，更新应用或子树提供的 `ref`，或更新 `computed` 依赖的状态。

```vue
<script setup lang="ts">
import { useLocale } from 'brutx-ui-vue'

const { locale, t } = useLocale()

// 普通键翻译
const placeholder = t('command.placeholder')

// 带占位符插值参数
const countLabel = t('combobox.selectedCount', { count: 5 }) // "已选 5 项"
const pageInfo = t('pagination.page', { number: 3 })         // "第 3 页"
</script>
```

---

## 支持的组件与文本键索引

下表列出常用键。当前安装版本的完整字段见 `brutx-ui-vue/locales` 的 `Locale` 类型，也可在 `mergeLocale()` 中使用编辑器补全。

| 模块 / 组件 | 语言包键前缀 | 核心文本键与插值说明 |
| :--- | :--- | :--- |
| **Command** | `command.*` | `placeholder`, `emptyText`, `dialogTitle`, `dialogDescription`, `searchLabel` |
| **Combobox** | `combobox.*` | `placeholder`, `multiPlaceholder`, `searchPlaceholder`, `emptyText`, `selectedCount` (`{count}`), `create` |
| **Pagination** | `pagination.*` | `firstPage`, `previousPage`, `nextPage`, `lastPage`, `page` (`{number}`), `perPageOption` (`{size}`), `total` (`{total}`) |
| **Carousel** | `carousel.*` | `previousSlide`, `nextSlide`, `goToSlide` (`{index}`) |
| **Spinner** | `spinner.*` | `loading` |
| **Button / Submit** | `submitButton.*` | `submitting` |
| **CopyToClipboard** | `copyToClipboard.*` | `copy`, `copied`, `copyFailed` |
| **BeforeAfter** | `beforeAfter.*` | `before`, `after`, `comparisonSlider` |
| **AuthCard** | `authCard.*` | `welcomeBack`, `signInToContinue`, `google`, `github`, `orEmailLogin`, `email`, `password`, `signIn`, `register` |
| **DashboardShell** | `dashboardShell.*` | `sidebarNavigation`, `signOut`, `brand`, `openNavigation`, `closeNavigation` |
| **BrutalistHero** | `brutalistHero.*` | `title`, `primaryCtaText`, `secondaryCtaText`, `neoBrutalismUI`, `defaultSubtitle` |
| **CardWindowHeader**| `cardWindowHeader.*`| `close`, `minimize`, `maximize` |
| **Toast** | `toast.*` | `close`, `container` |
| **Message** | `message.*` | `close` |
| **Dialog** | `dialog.*` | `close` |
| **MessageBox** | `messageBox.*` | `confirm`, `cancel` |
| **Sheet** | `sheet.*` | `close` |
| **Breadcrumb** | `breadcrumb.*` | `label`, `more` |
| **TreeView** | `treeView.*` | `fileTree` |
| **TreeSelect** | `treeSelect.*` | `placeholder`, `emptyText` |
| **Cascader** | `cascader.*` | `placeholder`, `emptyText` |
| **Transfer** | `transfer.*` | `sourceTitle`, `targetTitle`, `placeholder`, `emptyText`, `selectAll`, `movedItems` (`{count}`, `{title}`) |
| **Stepper** | `stepper.*` | `progressSteps`, `step` (`{index}`, `{title}`) |
| **HeaderSection** | `headerSection.*` | `defaultCtaText`, `menuLabel` |
| **FooterSection** | `footerSection.*` | `defaultDescription`, `defaultCopyright` |
| **FeedbackForm** | `feedbackForm.*` | `defaultTitle`, `defaultDescription`, `defaultSubmitText`, `successTitle`, `nameLabel`, `emailLabel`, `messageLabel` |
| **CookieConsent** | `cookieConsent.*` | `defaultTitle`, `defaultDescription`, `defaultAcceptText`, `defaultDeclineText` |
| **DataTable** | `dataTable.*` | `noData`, `filterSearchPlaceholder`, `selectedRows` (`{count}`) |
| **FormWizard** | `formWizard.*` | `previousStep`, `nextStep`, `complete`, `stepOf` (`{current}`, `{total}`) |
| **ChatBubble** | `chatBubble.*` | `delivered`, `read` |
| **ScratchCard** | `scratchCard.*` | `ariaLabel` |
| **SketchyChart** | `sketchyChart.*` | `lineAriaLabel`, `barAriaLabel`, `pieAriaLabel` |
| **Card3D** | `card3d.*` | `ariaLabel` |
| **Avatar** | `avatar.*` | `statusOnline`, `statusOffline`, `statusBusy` |
| **HardcoreInput** | `hardcoreInput.*` | `invalidInput` |
| **CodeBlock** | `codeBlock.*` | `copy`, `copied`, `expand`, `collapse` |
| **Calendar** | `calendar.*` | `previousMonth`, `nextMonth` |
| **DatePicker** | `datePicker.*` | `placeholder`, `clear` |
| **ColorPicker** | `colorPicker.*` | `placeholder`, `clear` |
| **Kanban** | `kanban.*` | `dropCardsHere`, `addCard`, `cardGrabbed`, `cardReleased`, `cardMoved`, `cardMovedToColumn` (`{column}`) |
| **Timeline** | `timeline.*` | `label` |
| **Tabs** | `tabs.*` | `emptyTitle` |
| **PricingSection** | `pricingSection.*` | `defaultTitle`, `mostPopular`, `perLifetime`, `planStarterName`, `planProName`, `planEnterpriseName` |
| **ColorModeSwitcher**| `colorModeSwitcher.*`| `light`, `dark`, `system`, `toggleTheme` |
| **Input / NumberInput / Textarea** | `input.*` / `numberInput.*` / `textarea.*` | `placeholder` |
| **VirtualScroll / InfiniteScroll** | `virtualScroll.*` / `infiniteScroll.*` | `emptyText` / `loading` |
| **Switch** | `switch.*` | `toggle`, `checkedLabel`, `uncheckedLabel` |
| **Checkbox** | `checkbox.*` | `check` |
| **TagsInput** | `tagsInput.*` | `label`, `delete` |
| **Badge / Alert** | `badge.*` / `alert.*` | `close` |
| **Popconfirm** | `popconfirm.*` | `confirm`, `cancel` |
| **Upload** | `upload.*` | `dragText`, `browseText`, `maxSizeError` (`{name}`), `typeError` (`{name}`), `validationError` (`{name}`), `requestError` (`{name}`), `limitError` (`{limit}`), `retryLimitError` (`{limit}`), `retry`, `retryUpload`, `deleteFile`, `delete` |
| **Tour** | `tour.*` | `prev`, `next`, `finish`, `skip` |
| **Statistic** | `statistic.*` | `empty`, `up`, `down` |
| **Countdown** | `countdown.*` | `finished` |
