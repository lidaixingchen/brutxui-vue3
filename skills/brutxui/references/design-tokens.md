# 主题与设计令牌

## 选择作用域

| 需要 | 做法 |
| --- | --- |
| 固定一个区域的配色 | 在容器上加 `theme-pastel`、`theme-mono` 或 `theme-warm`。Classic 是默认主题。嵌套时可用 `theme-classic` 配合 `data-brutx-color-mode="light"` 或 `"dark"` 明确模式 |
| 整页应用同一主题 | 在应用安装 `BrutxUIPlugin`，省略 `target`，作用于 `<html>`。文档级偏好保存在 `brutx-theme` 和 `brutx-color-mode` |
| 同页多个独立应用 | 各自调用 `app.use(BrutxUIPlugin, { theme: { target } })`，传入各自的容器 |
| 子树单独切换 | 在父组件中调用 `provideTheme({ target })`，把模板 ref 绑定到包裹该子树的元素。偏好保存在局部实例中 |

`useTheme()` 读取最近的主题提供者。下面的例子让切换按钮只影响预览区域。CLI 项目从已安装源码导入组件和主题函数，并加载配套样式。

```vue
<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { ColorModeSwitcher, provideTheme } from 'brutx-ui-vue'

const target = useTemplateRef<HTMLElement>('preview')
provideTheme({ target, defaultTheme: 'warm', defaultColorMode: 'light' })
</script>

<template>
  <section ref="preview">
    <ColorModeSwitcher />
    <slot />
  </section>
</template>
```

切换模式后，检查预览区的 `data-brutx-color-mode` 和外层页面的颜色。浮层挂载到其他容器时，检查它实际继承的 CSS 变量。

## 切换与定制

```ts
import { useTheme } from 'brutx-ui-vue'

const { setTheme, applyColorMode, setCustomVariable, removeCustomVariable } = useTheme()
setTheme('pastel')
applyColorMode('system')
setCustomVariable('--brutal-primary', 'var(--brutal-accent)')
setCustomVariable('--brutal-primary-foreground', 'var(--brutal-accent-foreground)')

function resetPrimary() {
  removeCustomVariable('--brutal-primary')
  removeCustomVariable('--brutal-primary-foreground')
}
```

在组件 `setup` 中获取实例，在用户操作时调用设置方法。`theme` 表示预设，`colorMode` 保存 `light`、`dark` 或 `system`，`resolvedColorMode` 给出实际亮暗模式。`toggleColorMode()` 在亮暗两种模式间切换。

- 背景与文字使用 `--brutal-bg`、`--brutal-fg`。改主色时同步检查前景文字，输入框占位符使用 `--brutal-placeholder`。
- 集合当前项使用 `--brutal-item-highlight` 和 `--brutal-item-highlight-foreground`。键盘焦点使用 `--brutal-ring`。分别检查亮暗模式下的可读性。
- 硬阴影用 `--brutal-shadow-offset-x`、`--brutal-shadow-offset-y` 和 `--brutal-shadow-color`。自定义按压反馈时，位移跟随两个偏移量，按下时收起阴影。根据用户的减少动态效果偏好调整过渡。
- 使用浏览器计算样式查看目标元素的当前令牌值。在全局样式之后加载自定义规则，按实际层叠顺序检查覆盖效果。

## 首屏与水合

纯客户端应用可在安装插件后、挂载前调用 `app.runWithContext(() => useTheme().initTheme())` 恢复文档级偏好。

服务端渲染时，为每个请求创建应用。服务端和客户端使用相同的主题快照，安装插件时传入 `theme: { initialization: 'manual', initialState }`。需要首帧样式时，在目标元素上根据快照输出相同的主题类和已解析的 `data-brutx-color-mode`。等使用该实例的水合边界都完成后再调用 `initTheme()`。局部主题调用 `provideTheme` 返回的实例方法。

依赖浏览器对象的业务逻辑在挂载后初始化。核对服务端输出与客户端首次渲染，单独隔离确实只能在浏览器运行的部分。
