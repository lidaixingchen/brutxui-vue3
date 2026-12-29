---
title: Dropdown Menu 下拉菜单
description: 下拉菜单组件，支持嵌套子菜单、复选菜单项、单选菜单项。
---

# Dropdown Menu 下拉菜单

新粗野主义风格的下拉菜单，基于 reka-ui 的 DropdownMenu 原语构建，支持菜单项、复选框、单选组、子菜单和快捷键。

## 选项交互

普通项执行动作，复选和单选项保留各自标记。危险动作通过 `data-tone="danger"` 指定配色；禁用项沿用原语导航和激活规则。 默认 Classic 使用柠檬黄配黑字，其他主题使用各自高亮色对。详见[主题定制](/guide/theme#集合选项高亮)。

## 预览

<ComponentPreview>
  <DropdownMenuDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="dropdown-menu" />

## 用法

### 基础用法

```vue
<script setup>
import { DropdownMenuRoot as DropdownMenu, DropdownMenuTrigger } from 'reka-ui'
import {
    Button,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuLabel,
    DropdownMenuShortcut,
} from 'brutx-ui-vue'
</script>

<template>
    <DropdownMenu>
        <DropdownMenuTrigger as-child>
            <Button variant="outline">Open Menu</Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
            <DropdownMenuLabel>My Account</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem>
                Profile
                <DropdownMenuShortcut>⇧⌘P</DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuItem>
                Settings
                <DropdownMenuShortcut>⌘S</DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem>Log out</DropdownMenuItem>
        </DropdownMenuContent>
    </DropdownMenu>
</template>
```

### 复选框项

使用 BrutxUI 的 `DropdownMenuCheckboxItem`，通过 `v-model` 绑定 `boolean` 或 `'indeterminate'` 状态。

```vue
<script setup>
import { ref } from 'vue'
import {
    DropdownMenuRoot as DropdownMenu,
    DropdownMenuTrigger,
} from 'reka-ui'
import { Button, DropdownMenuCheckboxItem, DropdownMenuContent } from 'brutx-ui-vue'

const showStatusBar = ref(true)
const showActivityBar = ref(false)
</script>

<template>
    <DropdownMenu>
        <DropdownMenuTrigger as-child>
            <Button variant="outline">View</Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
            <DropdownMenuCheckboxItem v-model="showStatusBar">
                Status Bar
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem v-model="showActivityBar">
                Activity Bar
            </DropdownMenuCheckboxItem>
        </DropdownMenuContent>
    </DropdownMenu>
</template>
```

### 单选项

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { DropdownMenuRoot as DropdownMenu, DropdownMenuTrigger, DropdownMenuRadioGroup } from 'reka-ui'
import {
    type ComponentProps,
    Button,
    DropdownMenuContent,
    DropdownMenuRadioItem,
} from 'brutx-ui-vue'

const position = ref<ComponentProps<typeof DropdownMenuRadioGroup>['modelValue']>('bottom')
</script>

<template>
    <DropdownMenu>
        <DropdownMenuTrigger as-child>
            <Button variant="outline">Position</Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
            <DropdownMenuRadioGroup v-model="position">
                <DropdownMenuRadioItem value="top">Top</DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="bottom">Bottom</DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="left">Left</DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="right">Right</DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
        </DropdownMenuContent>
    </DropdownMenu>
</template>
```

### 子菜单

```vue
<script setup>
import { DropdownMenuRoot as DropdownMenu, DropdownMenuTrigger, DropdownMenuSub } from 'reka-ui'
import {
    Button,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSubTrigger,
    DropdownMenuSubContent,
} from 'brutx-ui-vue'
</script>

<template>
    <DropdownMenu>
        <DropdownMenuTrigger as-child>
            <Button variant="outline">Open Menu</Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
            <DropdownMenuItem>New Tab</DropdownMenuItem>
            <DropdownMenuSub>
                <DropdownMenuSubTrigger>More Tools</DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                    <DropdownMenuItem>Save Page</DropdownMenuItem>
                    <DropdownMenuItem>Developer Tools</DropdownMenuItem>
                </DropdownMenuSubContent>
            </DropdownMenuSub>
        </DropdownMenuContent>
    </DropdownMenu>
</template>
```

## 局部主题

主菜单继承根触发器作用域的主题预设、暗色模式和 `--brutal-*` 令牌。子菜单沿自己的触发项继承，因此父菜单面板上的局部令牌覆盖也会传递到子菜单。打开期间，祖先主题类名和内联令牌的变化会同步更新。

通过 Reka UI 的 `DropdownMenuPortal` 单独挂载子菜单时，同样沿触发项继承主题。

内容面板自身的 `class` 和内联令牌可覆盖继承值。主题继承保留 Portal 定位、方向键导航与 Escape 关闭后的焦点恢复行为。详见[主题与令牌](/guide/theme#弹层的局部主题)。

## 子组件

| 组件                       | 说明                                         |
| -------------------------- | -------------------------------------------- |
| `DropdownMenu`             | 根组件，从 `reka-ui` 导入 `DropdownMenuRoot`  |
| `DropdownMenuTrigger`      | 打开菜单的按钮，从 `reka-ui` 导入             |
| `DropdownMenuContent`      | 下拉内容面板                                 |
| `DropdownMenuItem`         | 标准菜单项                                   |
| `DropdownMenuCheckboxItem` | 复选框菜单项                                 |
| `DropdownMenuRadioItem`    | 单选菜单项                                   |
| `DropdownMenuRadioGroup`   | 单选项分组，从 `reka-ui` 导入                 |
| `DropdownMenuLabel`        | 区域标签                                     |
| `DropdownMenuSeparator`    | 视觉分隔线                                   |
| `DropdownMenuShortcut`     | 键盘快捷键提示                               |
| `DropdownMenuSub`          | 子菜单容器，从 `reka-ui` 导入                 |
| `DropdownMenuSubTrigger`   | 子菜单触发器                                 |
| `DropdownMenuSubContent`   | 子菜单内容                                   |
| `DropdownMenuGroup`        | 菜单项分组，从 `reka-ui` 导入                 |

## API 参考

<span id="dropdownmenucontent"></span>
<span id="dropdownmenuitem"></span>
<span id="dropdownmenucheckboxitem"></span>
<span id="dropdownmenuradioitem"></span>
<span id="dropdownmenulabel"></span>
<span id="dropdownmenuseparator"></span>
<span id="dropdownmenushortcut"></span>
<span id="dropdownmenusubtrigger"></span>
<span id="dropdownmenusubcontent"></span>
<span id="事件"></span>
<span id="dropdownmenucheckboxitem-1"></span>
<span id="插槽"></span>

<ComponentApi name="dropdown-menu" />

## 可访问性

- **键盘操作**：支持 `Space` / `Enter` 打开菜单，`Escape` 关闭菜单，方向键导航菜单项
- **ARIA 属性**：自动管理 `aria-expanded`、`aria-haspopup`、`role="menu"` 等无障碍属性
- **焦点管理**：打开时焦点锁定在菜单内，关闭时恢复焦点到触发器
- **子菜单导航**：支持通过方向键展开和导航子菜单
