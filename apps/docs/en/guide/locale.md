---
title: Internationalization
description: Configure the app locale, switch a subtree, and customize component text
---

# Internationalization (i18n)

Use the plugin to set the app language, or call `provideLocale` in a parent component to set the language of its descendants. The built-in default is Simplified Chinese (`zh-CN`), and the library also ships an English (`en`) locale.

## Resolution Priority

For components that expose text props, a value passed directly takes precedence over its key in the `texts` prop, where available. Otherwise the component uses the closest locale provider, or the plugin’s locale at app level. Missing keys use the [fallback chain](#custom-fallback-locale).

## Quick Start

### 1. Default Chinese (Zero Configuration)

Without any configuration, components render standard Chinese strings:

```vue
<script setup lang="ts">
import { Command, CommandInput } from 'brutx-ui-vue'
</script>

<template>
    <Command>
        <CommandInput />
        <!-- Default placeholder displays "输入命令或搜索..." -->
    </Command>
</template>
```

### 2. Global English Configuration

Configure the locale in your application entry point:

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

The `brutx-ui-vue/locales` entry exports `en`, `zhCN`, and `mergeLocale`, along with the `Locale` type and component locale types such as `SwitchLocale`.

---

## Reactive Dynamic Language Switching

`provideLocale` accepts `MaybeRef<Locale>`. Passing a `computed` or `ref` updates descendants that read the provided locale.

```vue
<script setup lang="ts">
import { ref, computed } from 'vue'
import { provideLocale, zhCN, en, Button, Command, CommandInput } from 'brutx-ui-vue'

const currentLang = ref<'zh' | 'en'>('zh')
const activeLocale = computed(() => (currentLang.value === 'en' ? en : zhCN))

// Inject reactive locale to subtree
provideLocale(activeLocale)

function toggleLanguage() {
    currentLang.value = currentLang.value === 'zh' ? 'en' : 'zh'
}
</script>

<template>
    <div class="flex flex-col gap-4 p-4">
        <div class="flex items-center gap-2">
            <Button variant="default" size="sm" v-on="{ click: toggleLanguage }">
                Switch to {{ currentLang === 'zh' ? 'English' : '中文' }}
            </Button>
        </div>
        <Command>
            <CommandInput />
        </Command>
    </div>
</template>
```

---

## Subtree Overrides and Fallback Locales

### Subtree Locale Override

Use `provideLocale` to isolate a subtree to a specific language without affecting outer modules:

```vue
<script setup lang="ts">
import { provideLocale, en, Command, CommandInput } from 'brutx-ui-vue'

// Provide English to descendants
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

Create `useDialog()` or `useMessageBox()` in a descendant component's `setup()` to keep using its inherited `locale` and `fallbackLocale` when opening dialogs later. Direct calls to `showDialog()`, `showMessageBox()`, and their shortcuts also inherit the calling component's locale in `setup()` and lifecycle hooks. Open dialogs update when those reactive locales change.

An explicit `appContext` takes precedence. Direct calls outside a Vue component context use the app-level locale provided by the plugin by default.

### Custom Fallback Locale

Provide a partial `fallbackLocale` for keys missing from the current locale. An existing translation in the current locale takes precedence.

Both `provideLocale(locale)` and `provideLocale({ locale })` start a new locale scope. To use a custom fallback in that scope, pass `fallbackLocale` explicitly. Both `locale` and `fallbackLocale` accept reactive refs.

Resolution chain: `Active locale` → `Custom fallbackLocale` → `Built-in zhCN` → `Raw path string`.

---

## Deep Merging and Customization

### Partial Override with mergeLocale

Deep merge with existing locale packs to customize specific messages:

```ts
import { zhCN, mergeLocale } from 'brutx-ui-vue/locales'

const customZh = mergeLocale(zhCN, {
    command: {
        placeholder: 'Type a command or search docs...',
    },
    dataTable: {
        noData: 'No matching records found',
    },
})
```

---

## Coexisting with vue-i18n

When integrating with `vue-i18n`, keep BrutxUI synchronized via a computed property:

```vue
<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { provideLocale, zhCN, en } from 'brutx-ui-vue'

const { locale } = useI18n()

// Map vue-i18n locale to BrutxUI pack
const brutxLocale = computed(() => (locale.value === 'en' ? en : zhCN))
provideLocale(brutxLocale)
</script>
```

---

## useLocale Composable

Use `locale.value` to read the active locale reactively and `t()` to translate text. The locale pack and its nested fields are readonly. To switch languages, update the `ref` or the source of the `computed` provided by your app or subtree.

```vue
<script setup lang="ts">
import { useLocale } from 'brutx-ui-vue'

const { locale, t } = useLocale()

// Standard key translation
const placeholder = t('command.placeholder')

// Translation with interpolation parameters
const countLabel = t('combobox.selectedCount', { count: 5 }) // "5 selected"
const pageInfo = t('pagination.page', { number: 3 })         // "Page 3"
</script>
```

---

## Supported Component & Key Index

Use this table to find common keys. For the installed version’s full set, inspect `Locale` from `brutx-ui-vue/locales` or use editor completion in `mergeLocale()`.

| Module / Component | Key Prefix | Core Keys & Interpolation Parameters |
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
