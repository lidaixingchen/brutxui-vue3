# 语言与翻译

## 应用语言

默认语言为简体中文。应用使用英文时，在入口安装插件并传入语言包。已安装插件的项目，把 `locale` 合并到现有选项中。

```ts
import { BrutxUIPlugin } from 'brutx-ui-vue'
import { en } from 'brutx-ui-vue/locales'

app.use(BrutxUIPlugin, { locale: en })
```

需要在运行时切换整个应用的语言时，将入口的 `locale` 改为响应式值。应用切换语言时更新 `english.value`，也可从业务语言状态直接计算 `activeLocale`。

```ts
import { computed, ref } from 'vue'
import { BrutxUIPlugin } from 'brutx-ui-vue'
import { en, zhCN } from 'brutx-ui-vue/locales'

const english = ref(false)
const activeLocale = computed(() => english.value ? en : zhCN)
app.use(BrutxUIPlugin, { locale: activeLocale })
```

CLI 项目从目标项目已安装的本地文件导入语言包与 `provideLocale`。业务文案沿用应用自己的翻译系统。

## 局部切换

在共同父组件提供响应式语言包。在使用 `vue-i18n` 的项目中，也可以直接把业务语言映射为下面的 `activeLocale`。

```vue
<script setup lang="ts">
import { computed, ref } from 'vue'
import { Button, Command, CommandInput, provideLocale } from 'brutx-ui-vue'
import { en, mergeLocale, zhCN } from 'brutx-ui-vue/locales'

const customZh = mergeLocale(zhCN, { command: { placeholder: '搜索操作' } })
const english = ref(false)
const activeLocale = computed(() => english.value ? en : customZh)
provideLocale(activeLocale)
</script>

<template>
  <Button type="button" v-on="{ click: () => english = !english }">{{ english ? '中文' : 'English' }}</Button>
  <Command><CommandInput /></Command>
</template>
```

切换时检查搜索框占位符，切回中文后应显示「搜索操作」。父组件提供的语言作用于后代。其他子树保留各自的语言。后代组件可用 `useLocale()` 的 `t()` 读取组件翻译。

## 文案优先级

组件的显式文本属性优先，再查看其支持的 `texts` 字段。需要替换某一组默认文案时，用 `mergeLocale` 合并到现有语言包。

语言包缺少某个键时，依次查找当前作用域的 `fallbackLocale`、内置 `zhCN`，最后返回键路径。需要自定义回退时，在该作用域调用 `provideLocale({ locale: activeLocale, fallbackLocale: en })`。在后代组件的 `setup` 中创建 [命令式浮层](./composables.md#命令式浮层与应用上下文)，让弹窗跟随其语言作用域。
