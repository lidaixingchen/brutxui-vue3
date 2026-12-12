# 样式定制指南

BrutxUI 提供了灵活的样式定制系统。本指南介绍如何通过 CSS 变量、主题系统和 Tailwind 扩展来自定义组件外观。

## 1. CSS 变量覆盖

### 1.1 变量体系概览

颜色、背景与前景配对、边框、阴影偏移和圆角见[主题令牌参考](../theme)。在库样式表之后为目标组件所在的作用域设置覆盖值。

### 1.2 全局变量覆盖

```css
/* 在你的全局样式文件中覆盖变量 */
:root {
  --brutal-primary: #6366f1;
  --brutal-primary-foreground: #ffffff;
  --brutal-border-width: 2px;
  --brutal-radius: 8px;
  --brutal-shadow-offset-x: 4px;
  --brutal-shadow-offset-y: 4px;
}
```

### 1.3 局部变量覆盖

```vue
<template>
  <!-- 在特定容器内覆盖变量 -->
  <div
    class="custom-section"
    style="--brutal-primary: #10b981; --brutal-radius: 12px;"
  >
    <Button variant="primary">绿色按钮</Button>
    <Card>圆角卡片</Card>
  </div>
</template>

<style scoped>
.custom-section {
  --brutal-primary: #10b981;
  --brutal-primary-foreground: #ffffff;
  --brutal-radius: 12px;
}
</style>
```

### 1.4 深色模式变量

```css
/* 深色模式变量覆盖 */
.dark {
  --brutal-bg: #0a0a0a;
  --brutal-fg: #fafafa;
  --brutal-primary: #818cf8;
  --brutal-primary-foreground: #0a0a0a;
  --brutal-border-color: #404040;
  --brutal-shadow-color: #262626;
}
```

## 2. 主题定制

### 2.1 使用预设主题

在容器上添加 `theme-pastel`、`theme-mono` 或 `theme-warm` 来应用对应[预设](../theme#主题预设)。动态切换内置预设见 [`useTheme` 示例](../theme#使用示例)。

### 2.2 自定义 CSS 类主题

```css
/* 定义自定义主题类 */
.theme-corporate {
  --brutal-bg: #f8fafc;
  --brutal-fg: #1e293b;
  --brutal-primary: #0f172a;
  --brutal-primary-foreground: #f8fafc;
  --brutal-secondary: #475569;
  --brutal-secondary-foreground: #f8fafc;
  --brutal-border-color: #cbd5e1;
  --brutal-border-width: 1px;
  --brutal-radius: 6px;
  --brutal-shadow-offset-x: 2px;
  --brutal-shadow-offset-y: 2px;
  --brutal-shadow-color: #94a3b8;
}

.theme-vibrant {
  --brutal-bg: #fef3c7;
  --brutal-fg: #78350f;
  --brutal-primary: #f43f5e;
  --brutal-primary-foreground: #ffffff;
  --brutal-accent: #8b5cf6;
  --brutal-accent-foreground: #ffffff;
  --brutal-border-color: #fbbf24;
  --brutal-border-width: 4px;
  --brutal-radius: 0px;
  --brutal-shadow-offset-x: 6px;
  --brutal-shadow-offset-y: 6px;
  --brutal-shadow-color: #f43f5e;
}
```

### 2.4 运行时主题切换

加载上一节的自定义主题类，把当前选中的类绑定在需要切换主题的区域。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button } from 'brutx-ui-vue'

const themes = [
  { name: '默认', value: '' },
  { name: '企业', value: 'theme-corporate' },
  { name: '活力', value: 'theme-vibrant' },
]

const currentTheme = ref('')
</script>

<template>
  <section :class="['bg-brutal-bg text-brutal-fg', currentTheme]">
    <div class="flex gap-2">
      <Button
        v-for="{ name, value } in themes"
        :key="name"
        :pressed="currentTheme === value"
        v-on="{ click: () => currentTheme = value }"
      >
        {{ name }}
      </Button>
    </div>
    <slot />
  </section>
</template>
```

## 3. Tailwind 扩展

### 3.1 使用内置工具类

BrutxUI 扩展了 Tailwind，提供了专用工具类：

```vue
<template>
  <!-- 边框 -->
  <div class="border-3 border-brutal">3px 粗野边框</div>
  
  <!-- 阴影 -->
  <div class="shadow-brutal">粗野阴影</div>
  
  <!-- 颜色 -->
  <div class="bg-brutal-primary text-brutal-primary-foreground">
    主色调背景
  </div>
  
  <!-- 组合使用 -->
  <div class="border-3 border-brutal shadow-brutal bg-brutal-bg text-brutal-fg">
    完整粗野风格
  </div>
</template>
```

### 3.2 自定义 Tailwind v4 主题扩展

在 Tailwind CSS 4 中，直接在主 CSS 文件中通过 `@theme` 扩展品牌色与自定义令牌：

```css
/* src/style.css */
@import 'tailwindcss';

@theme {
  --color-brand-50: #f0f9ff;
  --color-brand-500: #3b82f6;
  --color-brand-900: #1e3a5f;

  --border-width-4: 4px;
  --border-width-5: 5px;

  --shadow-brutal-lg: 8px 8px 0px 0px var(--brutal-shadow-color);
  --shadow-brutal-xl: 12px 12px 0px 0px var(--brutal-shadow-color);
}
```

### 3.3 使用 computed() 包裹 cn() 合并类名

当类名取决于 Props 或其他响应式状态时，可以用 `computed()` 集中计算合并后的类名。

```vue
<script setup lang="ts">
import { computed } from 'vue'
import { cn } from 'brutx-ui-vue'

interface Props {
  variant?: 'default' | 'highlighted'
  class?: string
}

const props = withDefaults(defineProps<Props>(), {
  variant: 'default',
})

const classes = computed(() =>
  cn(
    'px-4 py-2 border-3 border-brutal',
    props.variant === 'highlighted' && 'bg-brutal-primary text-brutal-primary-foreground shadow-brutal',
    props.class
  )
)
</script>

<template>
  <div :class="classes">
    <slot />
  </div>
</template>
```

### 3.4 条件样式

```vue
<script setup lang="ts">
import { computed } from 'vue'
import { cn } from 'brutx-ui-vue'

interface Props {
  isActive?: boolean
  isError?: boolean
  size?: 'sm' | 'md' | 'lg'
}

const props = withDefaults(defineProps<Props>(), {
  isActive: false,
  isError: false,
  size: 'md',
})

const classes = computed(() => cn(
  'border-3 border-brutal transition-all',
  {
    'bg-brutal-bg': !props.isActive && !props.isError,
    'bg-brutal-primary text-brutal-primary-foreground': props.isActive,
    'bg-brutal-destructive text-brutal-destructive-foreground': props.isError,
    'text-sm px-2 py-1': props.size === 'sm',
    'text-base px-4 py-2': props.size === 'md',
    'text-lg px-6 py-3': props.size === 'lg',
  }
))
</script>

<template>
  <div :class="classes">
    <slot />
  </div>
</template>
```

## 4. 自定义样式

### 4.1 组件级样式覆盖

```vue
<template>
  <!-- 通过 class prop 覆盖 -->
  <Button
    variant="primary"
    class="w-full text-lg font-bold tracking-wider uppercase"
  >
    自定义按钮
  </Button>
  
  <!-- 通过 style prop 覆盖 -->
  <Card class="border-4 border-dashed border-brutal-primary">
    <CardContent class="p-8">
      自定义卡片样式
    </CardContent>
  </Card>
</template>
```

### 4.2 深度选择器

```vue
<style scoped>
/* 覆盖子组件样式 */
:deep(.brutal-button) {
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

:deep(.brutal-input) {
  font-family: 'Courier New', monospace;
}
</style>
```

### 4.3 创建可复用样式类

```css
/* styles/custom-components.css */

/* 自定义卡片变体 */
.card-featured {
  @apply border-4 border-brutal-primary shadow-brutal-lg;
  background: linear-gradient(135deg, var(--brutal-bg) 0%, var(--brutal-primary) 100%);
}

.card-minimal {
  @apply border border-brutal;
  box-shadow: none;
}

/* 自定义按钮变体 */
.btn-glow {
  @apply border-3 border-brutal shadow-brutal;
  transition: all 0.3s ease;
}

.btn-glow:hover {
  box-shadow: 0 0 20px var(--brutal-primary), var(--brutal-shadow-offset-x) var(--brutal-shadow-offset-y) 0 0 var(--brutal-shadow-color);
}

/* 自定义输入框 */
.input-dashed {
  @apply border-2 border-dashed border-brutal;
  border-radius: var(--brutal-radius);
}

.input-dashed:focus {
  @apply border-solid border-brutal-primary;
  outline: 2px solid var(--brutal-ring);
}
```

### 4.4 响应式样式

```vue
<template>
  <!-- 响应式布局 -->
  <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
    <Card v-for="item in items" :key="item.id">
      <CardContent class="p-4 md:p-6">
        {{ item.name }}
      </CardContent>
    </Card>
  </div>
  
  <!-- 响应式可见性 -->
  <Button class="hidden md:inline-flex">
    桌面端按钮
  </Button>
  <Button class="md:hidden" size="icon">
    <IconMenu />
  </Button>
</template>
```

## 5. 样式架构建议

### 5.1 项目结构

```
src/
├── assets/
│   └── styles/
│       ├── main.css           # 主入口
│       ├── variables.css      # CSS 变量定义
│       ├── themes/
│       │   ├── default.css    # 默认主题
│       │   ├── dark.css       # 深色主题
│       │   └── custom.css     # 自定义主题
│       └── utilities/
│           ├── buttons.css    # 按钮工具类
│           └── cards.css      # 卡片工具类
├── components/
│   └── ...
└── App.vue
```

### 5.2 变量优先级

```css
/* 优先级从低到高 */
:root {
  --brutal-primary: #6366f1;  /* 全局默认 */
}

.theme-custom {
  --brutal-primary: #8b5cf6;  /* 主题覆盖 */
}

.section-special {
  --brutal-primary: #10b981;  /* 局部覆盖 */
}
```

### 5.3 性能优化

```css
/* 避免在组件中重复定义变量 */
:root {
  /* 将常用变量集中在根级别定义 */
  --spacing-xs: 4px;
  --spacing-sm: 8px;
  --spacing-md: 16px;
  --spacing-lg: 24px;
  --spacing-xl: 32px;
}

/* 使用 CSS 简写属性 */
.badge {
  /* 推荐 */
  border: var(--brutal-border-width) solid var(--brutal-border-color);
  
  /* 避免 */
  border-width: var(--brutal-border-width);
  border-style: solid;
  border-color: var(--brutal-border-color);
}
```

## 6. 常见问题

### Q: 如何让按钮有圆角？

```css
/* 全局设置圆角 */
:root {
  --brutal-radius: 8px;
}

/* 或仅对特定组件设置 */
.my-button {
  --brutal-radius: 8px;
}
```

### Q: 如何移除阴影？

```css
.no-shadow {
  --brutal-shadow-offset-x: 0px;
  --brutal-shadow-offset-y: 0px;
}
```

### Q: 如何使用自定义字体？

```css
@import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;700&display=swap');

:root {
  font-family: 'Space Grotesk', sans-serif;
}
```

### Q: 如何创建渐变背景？

```vue
<template>
  <div class="bg-gradient-to-br from-brutal-primary to-brutal-accent p-8">
    <Card class="bg-brutal-bg/90 backdrop-blur-sm">
      <CardContent>渐变背景上的卡片</CardContent>
    </Card>
  </div>
</template>
```
