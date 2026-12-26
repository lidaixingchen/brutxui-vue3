---
title: Popconfirm 气泡确认框
description: 在触发器旁确认一项操作，支持自定义按钮和危险操作提示。
---

# Popconfirm 气泡确认框

在操作按钮旁询问一次，用户可以就地确认或取消。需要填写表单或阅读多段内容时，使用 [Dialog 对话框](./dialog.md)。

## 预览

试着收藏项目、提交申请或删除草稿。每个例子只改变当前预览中的状态，再次操作可以还原。

<ComponentPreview>
  <PopconfirmDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="popconfirm" />

## 用法

<<< @/.vitepress/examples/PopconfirmBasic.vue

### 自定义按钮文字

<<< @/.vitepress/examples/PopconfirmCustom.vue

需要进一步限制高度时，给 `class` 对应的样式设置 `max-height: min(8rem, var(--reka-popover-content-available-height))`。这样即使横屏时触发器下方不足 `8rem`，操作区也能滚动到可见位置。

### 危险操作

示例把草稿移入回收站，用户可以还原。删除时隐藏取消按钮，焦点先停在提示框，按 `Tab` 后才会选中删除操作。对不可恢复的操作，建议保留明确的取消入口。

<<< @/.vitepress/examples/PopconfirmDestructive.vue

## API 参考

<span id="事件"></span>
<span id="插槽"></span>

<ComponentApi name="popconfirm" />

## 可访问性

- 触发器通过 `aria-controls` 关联一个 `alertdialog`。标题提供名称，`description` 插槽提供说明。测试可按角色和标题定位确认框。
- 默认先聚焦取消按钮。只有危险确认按钮或需要先阅读超长内容时，焦点先停在面板上。按 `Tab` 进入第一项，按 `Shift+Tab` 进入最后一项。继续按键可在说明链接与按钮间循环。
- 按 `Escape` 关闭并回到触发器。点击外部也会关闭。两种操作均更新 `open`，只有激活取消按钮才触发 `cancel`。`:cancelable="false"` 只隐藏取消按钮。
