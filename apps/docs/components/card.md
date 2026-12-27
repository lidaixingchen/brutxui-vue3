---
title: Card 卡片
description: 卡片容器组件，支持多种内边距与可组合的头部、标题、描述和底部块。
---

# Card 卡片

用粗边框和硬阴影把标题、正文和操作组织成一张卡片。需要整卡响应时，可以保留独立的收藏或下载按钮。

## 预览

<ComponentPreview>
  <CardDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="card" />

## 用法

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from 'brutx-ui-vue/card'
import { Button } from 'brutx-ui-vue/button'

const saved = ref(false)
</script>

<template>
    <Card>
        <CardHeader>
            <CardTitle>海报印刷</CardTitle>
            <CardDescription>工作室手册</CardDescription>
        </CardHeader>
        <CardContent class="pb-4">
            <p>先印一张样张，检查颜色和裁切线。</p>
        </CardContent>
        <CardFooter>
            <Button type="button" :pressed="saved" @click="saved = !saved">
                {{ saved ? '已收藏' : '收藏' }}
            </Button>
        </CardFooter>
    </Card>
</template>
```

## 变体

| 变体 | 效果 |
| --- | --- |
| `default` | 标准硬阴影 |
| `elevated` | 较大阴影，突出重点 |
| `flat` | 仅保留边框 |
| `interactive` | 悬停上浮、按压反馈，启用 `activate` |
| `primary` / `secondary` | 使用主题色边框和阴影 |
| `primary-subtle` / `secondary-subtle` / `accent-subtle` | 使用对应的浅色背景 |
| `destructive-subtle` / `success-subtle` / `info-subtle` | 提示状态的柔和背景，搭配文字说明 |

## 纹理与装饰

`texture="grid"` 绘制网格，`texture="dots"` 绘制网点。`deco="hud"` 在四角加上准星。两项均默认关闭，适合在内容较少的卡片上组合使用。

```vue
<script setup lang="ts">
import { Card, CardTitle, CardDescription } from 'brutx-ui-vue/card'
</script>

<template>
    <Card texture="grid" deco="hud">
        <CardTitle>印刷机状态</CardTitle>
        <CardDescription>纸张和油墨已就绪</CardDescription>
    </Card>
</template>
```

## 内边距

| 内边距 | 值 |
|--------|----|
| `none` | `p-0` |
| `sm` | `p-3` |
| `default` | `p-5` |
| `lg` | `p-8` |

## 模板组合

下面的组合分别展示按需展开、文件预览和静态引用。

### 文章卡片

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from 'brutx-ui-vue/card'
import { Button } from 'brutx-ui-vue/button'

const open = ref(false)
</script>

<template>
    <Card variant="primary-subtle">
        <CardHeader>
            <CardTitle>如何校对样张</CardTitle>
            <CardDescription>印刷工坊 · 入门</CardDescription>
        </CardHeader>
        <CardContent v-show="open" class="pb-4">
            在自然光下检查颜色，并沿裁切线核对成品尺寸。
        </CardContent>
        <CardFooter>
            <Button type="button" variant="link" :expanded="open" @click="open = !open">
                {{ open ? '收起正文' : '阅读全文' }}
            </Button>
        </CardFooter>
    </Card>
</template>
```

### 文件卡片

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from 'brutx-ui-vue/card'
import { Button } from 'brutx-ui-vue/button'

const preview = ref(false)
</script>

<template>
    <Card>
        <CardHeader>
            <CardTitle>poster.txt</CardTitle>
            <CardDescription>纯文本 · 海报文案</CardDescription>
        </CardHeader>
        <CardContent v-show="preview" class="pb-4">
            <p>周六开放工作室，欢迎带上你的版画作品。</p>
        </CardContent>
        <CardFooter>
            <Button type="button" variant="outline" :expanded="preview" @click="preview = !preview">
                {{ preview ? '关闭预览' : '预览文件' }}
            </Button>
        </CardFooter>
    </Card>
</template>
```

### 评价卡片

```vue
<script setup lang="ts">
import { Card, CardContent, CardFooter } from 'brutx-ui-vue/card'
</script>

<template>
    <Card variant="elevated">
        <CardContent class="pb-4">
            <blockquote class="font-bold">“第一张样张就让我看出了文字对齐的问题。”</blockquote>
        </CardContent>
        <CardFooter>
            <span class="text-sm font-black">林溪 · 编辑</span>
        </CardFooter>
    </Card>
</template>
```

## 子组件

| 组件 | 说明 |
|------|------|
| `Card` | 根容器，支持 variant 和 padding 属性 |
| `CardHeader` | 头部区域，带底部内边距 |
| `CardTitle` | 标题文本，加粗且带字间距 |
| `CardDescription` | 柔和的描述文本 |
| `CardContent` | 主内容区域 |
| `CardFooter` | 底部区域，弹性布局 |

## API 参考

<span id="card"></span>
<span id="事件"></span>
<span id="cardtitle"></span>
<span id="cardheader-carddescription-cardcontent-cardfooter"></span>
<span id="插槽"></span>

<ComponentApi name="card" />

## 可访问性

- `CardTitle` 默认是 `h3`，用 `as` 配合页面的标题层级。
- `interactive` 属性和同名变体均可启用主操作。按下 Enter 或松开空格触发一次 `activate`。
- 只含展示内容时，卡面本身充当按钮。插槽中有链接、按钮或输入框时，主操作使用独立按钮，默认优先读取标题。可用 `aria-label` 或 `aria-labelledby` 明确命名。
- `disabled` 将主操作移出 Tab 顺序。内部控件可以独立使用和禁用。

### 可点击卡片

点击标题或空白处切换详情，收藏按钮只改变收藏状态。

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Card, CardHeader, CardTitle, CardDescription, CardFooter } from 'brutx-ui-vue/card'
import { Button } from 'brutx-ui-vue/button'

const detailsId = useId()
const expanded = ref(false)
const saved = ref(false)
</script>

<template>
    <Card
        interactive
        aria-label="活动详情"
        :aria-controls="detailsId"
        :aria-expanded="expanded"
        @activate="expanded = !expanded"
    >
        <CardHeader>
            <CardTitle>开放工作室</CardTitle>
            <CardDescription>{{ expanded ? '收起详情' : '查看详情' }}</CardDescription>
        </CardHeader>
        <p v-show="expanded" :id="detailsId" class="pb-4">周六下午 · 版画教室</p>
        <CardFooter>
            <Button type="button" :pressed="saved" @click="saved = !saved">
                {{ saved ? '已收藏' : '收藏' }}
            </Button>
        </CardFooter>
    </Card>
</template>
```
