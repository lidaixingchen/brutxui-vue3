---
title: Popconfirm 气泡确认框
description: 轻量级的确认气泡弹窗，用于确认操作。
---

# Popconfirm 气泡确认框

轻量级的确认气泡弹窗，点击触发元素后弹出。比 Dialog 更适合简单的确认/取消操作。

## 预览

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

<<< @/.vitepress/examples/PopconfirmDestructive.vue

## API 参考

<span id="事件"></span>
<span id="插槽"></span>

<ComponentApi name="popconfirm" />

## 可访问性

- 触发器通过 `aria-controls` 关联一个 `alertdialog`。标题提供名称，`description` 插槽提供说明。测试可按角色和标题定位确认框。
- 默认先聚焦取消按钮。只有危险确认按钮或需要先阅读超长内容时，焦点先停在面板上。按 `Tab` 进入第一项，按 `Shift+Tab` 进入最后一项。继续按键可在说明链接与按钮间循环。
- 按 `Escape` 关闭并回到触发器。点击外部也会关闭。两种操作均更新 `open`，只有激活取消按钮才触发 `cancel`。`:cancelable="false"` 只隐藏取消按钮。
