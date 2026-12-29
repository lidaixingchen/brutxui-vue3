---
title: Command 命令面板
description: 命令面板组件，支持键盘快捷键、分组过滤和快捷指令执行。
---

# Command 命令面板

新粗野主义风格的命令面板组件，用于搜索和导航。基于 reka-ui 的 Listbox 原语构建，内置搜索过滤功能。

## 选项交互

结果行高亮与命令执行分别表达。搜索框持有焦点时，键盘导航为当前结果显示行内焦点；确认后执行命令。 默认 Classic 使用柠檬黄配黑字，其他主题使用各自高亮色对。详见[主题定制](/guide/theme#集合选项高亮)。

## 预览

<ComponentPreview>
  <CommandDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="command" />

## 用法

```vue
<script setup>
import { Command, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandItem, CommandSeparator, CommandShortcut } from 'brutx-ui-vue'
</script>

<template>
    <Command>
        <CommandInput placeholder="Type a command or search..." />
        <CommandEmpty>No results found.</CommandEmpty>
        <CommandList>
            <CommandGroup title="Suggestions">
                <CommandItem value="calendar">Calendar</CommandItem>
                <CommandItem value="search">Search Emoji</CommandItem>
                <CommandItem value="calculator">Calculator</CommandItem>
            </CommandGroup>
            <CommandSeparator />
            <CommandGroup title="Settings">
                <CommandItem value="profile">
                    Profile
                    <CommandShortcut>⌘P</CommandShortcut>
                </CommandItem>
                <CommandItem value="billing">
                    Billing
                    <CommandShortcut>⌘B</CommandShortcut>
                </CommandItem>
                <CommandItem value="settings">
                    Settings
                    <CommandShortcut>⌘S</CommandShortcut>
                </CommandItem>
            </CommandGroup>
        </CommandList>
    </Command>
</template>
```

## 搜索过滤

`CommandInput` 按 `CommandItem` 插槽中的可见文案过滤，文案更新后会重新匹配。没有可见文案时使用 `value`。将 `CommandEmpty` 放在 `CommandList` 旁边。当没有匹配项时，它会显示并播报状态，没有匹配项的分组会自动隐藏。放在相邻分组之间的 `CommandSeparator` 会随结果更新，只在两个可见分组之间显示一条分隔线。

服务端渲染时，预设查询先按 `value` 匹配。如果查询只命中插槽文案，对应选项会在浏览器水合后显示。

```vue
<Command>
    <CommandInput />
    <CommandEmpty />
    <CommandList>
        <CommandGroup title="Suggestions">
            <CommandItem value="calendar">Calendar</CommandItem>
            <CommandItem value="search">Search Emoji</CommandItem>
        </CommandGroup>
        <CommandGroup title="Settings">
            <CommandItem value="profile">Profile</CommandItem>
        </CommandGroup>
    </CommandList>
</Command>
```

### 禁用内部过滤

当外部组件自行处理过滤逻辑时（如 Combobox），可使用 `disable-filter` 禁用 Command 的内部搜索过滤，避免双重过滤冲突：

```vue
<Command disable-filter>
    <CommandInput v-model="searchQuery" />
    <CommandEmpty />
    <CommandList>
        <CommandGroup>
            <CommandItem
                v-for="item in filteredItems"
                :key="item.value"
                :value="item.value"
            >
                {{ item.label }}
            </CommandItem>
        </CommandGroup>
    </CommandList>
</Command>
```

### 搜索组件 recipe

可直接用 `Command disable-filter` 组合搜索框、分组结果、最近搜索和加载状态。

```vue
<script setup>
import { computed, ref } from 'vue'
import {
    Command,
    CommandInput,
    CommandList,
    CommandEmpty,
    CommandGroup,
    CommandItem,
} from 'brutx-ui-vue'

const query = ref('')
const suggestions = [
    { label: 'Button 按钮', value: 'button', group: '组件' },
    { label: '主题配置', value: 'theming', group: '文档' },
]

const filteredItems = computed(() =>
    suggestions.filter(item => item.label.toLowerCase().includes(query.value.toLowerCase()))
)
</script>

<template>
    <Command disable-filter class="w-full max-w-lg border-3 border-brutal shadow-brutal">
        <CommandInput v-model="query" placeholder="搜索组件或文档..." />
        <CommandEmpty />
        <CommandList>
            <CommandGroup title="搜索结果">
                <CommandItem v-for="item in filteredItems" :key="item.value" :value="item.value">
                    {{ item.label }}
                </CommandItem>
            </CommandGroup>
        </CommandList>
    </Command>
</template>
```

## 命令对话框

使用 `CommandDialog` 实现模态命令面板。注意 `CommandDialog` 是**完全受控组件**：必须绑定 `v-model:open`（或监听 `update:open`），否则用户操作（如 Escape / 点击遮罩）不会改变开合状态。

```vue
<script setup>
import { ref } from 'vue'
import { CommandDialog, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandItem } from 'brutx-ui-vue'

const open = ref(false)
</script>

<template>
    <button @click="open = true">Open Command Palette</button>
    <CommandDialog v-model:open="open">
        <CommandInput placeholder="Type a command..." />
        <CommandEmpty />
        <CommandList>
            <CommandGroup title="Actions">
                <CommandItem value="new">New File</CommandItem>
                <CommandItem value="open">Open File</CommandItem>
            </CommandGroup>
        </CommandList>
    </CommandDialog>
</template>
```

## 子组件

| 组件 | 说明 |
|------|------|
| `Command` | 根容器，管理过滤状态，基于 `ListboxRoot` 构建 |
| `CommandDialog` | 模态对话框包装器，基于 `DialogRoot` 构建 |
| `CommandInput` | 搜索输入框，输入时自动过滤项目 |
| `CommandList` | 可滚动列表容器，基于 `ListboxContent` 构建，必须在 `Command` 内使用 |
| `CommandEmpty` | 无匹配结果时显示 |
| `CommandGroup` | 带标题的分组区域，过滤为空时自动隐藏 |
| `CommandItem` | 可选项，基于 `ListboxItem` 构建，支持 `@select` 事件 |
| `CommandSeparator` | 分组之间的视觉分隔线 |
| `CommandShortcut` | 键盘快捷键提示 |

## 程序化控制

`Command` 通过 `defineExpose` 暴露 `filterSearch` 响应式引用，允许父组件程序化读取或设置搜索关键词，从而在不依赖 `CommandInput` 的情况下触发项目过滤。当内部存在 `CommandInput` 时，外部写入 `filterSearch` 会同步回显到输入框；若写入的值与输入框当前显示不一致，还会同步触发 `CommandInput` 的 `update:modelValue` 事件，保证父组件 `v-model` 与输入框显示一致（父组件 `v-model` 驱动的回写不会重复触发该事件，无回环）。

> 注意：仅当内部过滤启用时（即未设置 `disable-filter`）写入 `filterSearch` 才会触发过滤逻辑；`disable-filter` 为 `true` 时内部过滤被禁用，写入不会影响项目显示。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, Command, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandItem } from 'brutx-ui-vue'

const commandRef = ref<InstanceType<typeof Command> | null>(null)

function setSearch(query: string) {
    if (commandRef.value) commandRef.value.filterSearch = query
}
</script>

<template>
    <Command ref="commandRef">
        <CommandInput />
        <CommandEmpty />
        <CommandList>
            <CommandGroup title="建议">
                <CommandItem value="calendar">日历</CommandItem>
                <CommandItem value="search">搜索表情</CommandItem>
                <CommandItem value="calculator">计算器</CommandItem>
            </CommandGroup>
        </CommandList>
    </Command>

    <Button @click="setSearch('cal')">外部触发搜索 "cal"</Button>
    <Button @click="setSearch('')">清除搜索</Button>
</template>
```

## API 参考

<span id="暴露的-api"></span>
<span id="command"></span>
<span id="commandinput"></span>
<span id="commanditem"></span>
<span id="commandgroup"></span>
<span id="commandlist"></span>
<span id="commandempty"></span>
<span id="commandseparator"></span>
<span id="commandshortcut"></span>
<span id="commanddialog"></span>
<span id="事件"></span>
<span id="commandinput-1"></span>
<span id="commanditem-1"></span>
<span id="commanddialog-1"></span>
<span id="插槽"></span>

<ComponentApi name="command" />

## 可访问性

- `CommandInput` 将 `id`、`aria-describedby` 等属性传给原生输入框。可用 `Label` 的 `for` 关联 `id`，也可以使用 `ariaLabel` 或 `ariaLabelledby`。默认名称来自 `command.searchLabel`。
- 搜索框用 `aria-controls` 关联当前挂载的 `CommandList`。按 `↑` / `↓` 移动高亮时，焦点留在输入框。按 `Enter` 执行当前命令，在 `CommandDialog` 内按 `Escape` 关闭。
- 输入搜索词时，可用 `Shift + Home` 或 `Shift + End` 选择文本。搜索框为空时，`Shift + ↑` 和 `Shift + ↓` 也能移动高亮。输入法组字或使用组合键确认时，组件会保留选中值。
- 在 `CommandInput` 上监听 `@keydown` 可以先处理业务快捷键。调用 `event.preventDefault()` 后，本次按键会跳过导航和命令执行。
- 搜索框获得焦点时，可用 `Page Up` 和 `Page Down` 浏览长列表。翻页或将高亮行滚出视野后，高亮会清除。按 `↓` 从当前可见的首个可用结果继续，按 `↑` 从末个可用结果继续。按 `Enter` 确认高亮的结果。
- **ARIA 属性**：CommandDialog 支持 `title` 和 `description` 属性用于无障碍访问
- **焦点管理**：打开对话框时焦点锁定在组件内，关闭时恢复焦点
