---
title: TagsInput 标签输入
description: 标签输入框组件，用于输入或粘贴以添加标签、分类，支持键盘快捷键和退格键删除。
---

# TagsInput 标签输入

新粗野主义风格的标签录入组件，基于 reka-ui 原语构建，常用于文章标签、邮件收件人、关键词筛选等表单场景。支持键盘快捷键、分隔符自动添加和多种配色变体。

## 预览

<ComponentPreview>
  <TagsInputDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="tags-input" />

## 用法

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Label, TagsInput, TagsInputInput, TagsInputItem, TagsInputItemDelete, TagsInputItemText } from 'brutx-ui-vue'

const id = useId()
const tags = ref(['vue', 'css'])
</script>

<template>
    <div class="min-w-0 space-y-2">
        <Label :for="id">文章标签</Label>
        <TagsInput :model-value="tags" @update:model-value="tags = $event.map(String)" aria-label="文章标签">
            <TagsInputItem v-for="tag in tags" :key="tag" :value="tag">
                <TagsInputItemText>{{ tag }}</TagsInputItemText>
                <TagsInputItemDelete />
            </TagsInputItem>
            <TagsInputInput :id="id" placeholder="输入后按回车" />
        </TagsInput>
    </div>
</template>
```

## 变体

可以使用 `TagsInputItem` 的 `variant` 属性定制单个标签的配色方案：

| 变体 | 说明 |
|------|------|
| `primary` | 默认珊瑚红背景，配黑色粗边框 |
| `secondary` | 薄荷青背景 |
| `accent` | 粗野黄色背景 |
| `success` | 经典绿色背景 |
| `danger` | 经典红色背景 |
| `default` | 纯白背景 |

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Label, TagsInput, TagsInputInput, TagsInputItem, TagsInputItemDelete, TagsInputItemText } from 'brutx-ui-vue'

const id = useId()
const tags = ref(['vue', 'css'])
</script>

<template>
    <div class="min-w-0 space-y-2">
        <Label :for="id">技术标签</Label>
        <TagsInput :model-value="tags" @update:model-value="tags = $event.map(String)" aria-label="技术标签">
            <TagsInputItem v-for="tag in tags" :key="tag" :value="tag" variant="secondary">
                <TagsInputItemText>{{ tag }}</TagsInputItemText>
                <TagsInputItemDelete />
            </TagsInputItem>
            <TagsInputInput :id="id" placeholder="输入后按回车" />
        </TagsInput>
    </div>
</template>
```

## 子组件

| 组件 | 说明 |
|------|------|
| `TagsInput` | 根组件，管理标签列表状态 |
| `TagsInputInput` | 文本输入框 |
| `TagsInputItem` | 单个标签项容器 |
| `TagsInputItemText` | 标签文本内容 |
| `TagsInputItemDelete` | 标签删除按钮 |

## API 参考

<span id="tagsinput"></span>
<span id="tagsinputinput"></span>
<span id="tagsinputitem"></span>
<span id="tagsinputitemdelete"></span>
<span id="tagsinputitemtext"></span>
<span id="事件"></span>
<span id="插槽"></span>
<span id="tagsinput-1"></span>
<span id="tagsinputitemdelete-1"></span>

<ComponentApi name="tags-input" />

## 可访问性

- 用 `TagsInput` 的 `ariaLabel` 为整组控件命名，例如“文章标签”。默认名称来自 `t('tagsInput.label')`。编辑框通过原生 `title` 继承组名作为名称回退，悬停时浏览器也会显示该提示。可以用可见的 `Label`、`aria-label` 或 `aria-labelledby` 为编辑框单独命名。
- `TagsInputItemDelete` 默认将“删除标签”和标签文字一起作为按钮名称。通过它的 `ariaLabel` 可以提供完整的操作名称，例如“移除收件人小林”。
- 在空编辑框中按一次 `Backspace` 选中最后一个可用标签，再按 `Backspace` 或 `Delete` 删除。方向键按展示顺序跳过禁用项。点击删除按钮后，焦点回到编辑框。如果需要将焦点移到其他位置，可以在 `removeTag` 回调中主动移焦。

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Label, TagsInput, TagsInputInput, TagsInputItem, TagsInputItemDelete, TagsInputItemText } from 'brutx-ui-vue'

const id = useId()
const tags = ref(['vue', 'css'])
</script>

<template>
    <div class="min-w-0 space-y-2">
        <Label :for="id">文章标签</Label>
        <TagsInput :model-value="tags" @update:model-value="tags = $event.map(String)" aria-label="文章标签">
            <TagsInputItem v-for="tag in tags" :key="tag" :value="tag">
                <TagsInputItemText>{{ tag }}</TagsInputItemText>
                <TagsInputItemDelete :ariaLabel="'移除标签 ' + tag" />
            </TagsInputItem>
            <TagsInputInput :id="id" placeholder="输入后按回车" />
        </TagsInput>
    </div>
</template>
```

## 常见问题

**Q: 如何使用对象作为标签值而非字符串？**

A: 当标签值为对象时，必须提供 `convertValue` 函数将输入字符串转换为目标对象类型，同时建议提供 `displayValue` 函数来自定义标签的显示文本。如果未提供 `convertValue`，组件将使用字符串作为标签值。

**Q: 为什么设置了 `max` 属性后添加标签没有反应？**

A: 当标签数量达到 `max` 限制时，新标签不会被添加，同时会触发 `invalid` 事件。可以通过监听该事件来向用户展示提示信息。如果 `max` 设为 `0`，则表示不限制标签数量。

**Q: 粘贴多个标签时如何自动拆分？**

A: 设置 `addOnPaste` 为 `true` 后，粘贴包含分隔符的文本时会自动拆分为多个标签。默认分隔符为逗号（`,`），可通过 `delimiter` 属性自定义，支持字符串和正则表达式。例如设置 `delimiter=";"` 可以按分号拆分。
