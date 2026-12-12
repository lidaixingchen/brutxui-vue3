# 接入项目

示例采用 Vue 3.5 和 pnpm。沿用项目的包管理器和锁文件。已安装的项目先查看相邻页面、依赖版本和样式入口，再添加缺少的组件。

## npm 包

```bash
pnpm add brutx-ui-vue @lucide/vue reka-ui
```

在应用入口加载一次 `import 'brutx-ui-vue/style.css'`。页面从公开子路径具名导入。

```vue
<script setup lang="ts">
import { Button } from 'brutx-ui-vue/button'
</script>

<template>
  <Button variant="primary">开始使用</Button>
</template>
```

按功能补充依赖。表单校验使用 `vee-validate`，轮播使用 `embla-carousel-vue`，日历和日期选择使用 `v-calendar`，虚拟滚动使用 `@tanstack/vue-virtual`。当 Node.js 直接加载 `brutx-ui-vue` 根入口时，运行环境需要能解析 `@lucide/vue`、`embla-carousel-vue` 和 `vee-validate`。打包项目根据实际入口和构建结果核对依赖。

## CLI 源码

在新建的 Vue + Vite 项目中安装 Tailwind CSS 4 及其插件。

```bash
pnpm add -D tailwindcss @tailwindcss/vite
```

在 `vite.config.ts` 中保留现有插件，注册 Tailwind 插件并配置 `@` 别名。

```ts
import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

export default defineConfig({
    plugins: [vue(), tailwindcss()],
    resolve: {
        alias: {
            '@': fileURLToPath(new URL('./src', import.meta.url)),
        },
    },
})
```

把 `"paths": { "@/*": ["./src/*"] }` 合并到应用 TypeScript 配置的 `compilerOptions`，Vite 模板使用 `tsconfig.app.json`。在全局 CSS 顶部写入 `@import 'tailwindcss';`，并在 `src/main.ts` 引入该样式文件。

在项目根目录执行初始化和安装。已有 `components.json` 的项目从 `add` 开始。

```bash
pnpm dlx brutx-vue@latest init --yes
pnpm dlx brutx-vue@latest add button
```

默认配置下，Button 从 `@/components/ui/button/Button.vue` 默认导入。`sharedBase` 为 `@/components/brutx/shared` 时，工具文件位于 `src/components/brutx/shared/utils.ts`。已有项目可能由 `aliases.utils` 指向 `src/lib/utils.ts`。按配置和实际文件解析路径。工作区项目先定位目标包，用 `init --cwd apps/web` 和 `add button --filter apps/web` 选择该包。

```ts
import Button from '@/components/ui/button/Button.vue'
```

## 核对安装和更新

- 按钮应显示边框和硬阴影，Tab 聚焦时焦点可见。只有默认样式时，检查 npm 样式入口，或检查 CLI 配置的 `tailwind.css` 是否已加载 Tailwind CSS 和 `tailwind.tokensFile` 指向的令牌。
- CLI 项目用 `list` 查看本地状态，`doctor` 检查配置与依赖。运行 `pnpm dlx brutx-vue@latest update button --dry-run` 预览更新。状态为 `partial` 时，核对待处理文件，再执行 `update button`。检查合并结果和冲突标记，本地删除的已登记文件默认保持缺失。
- 普通更新会沿用锁定版本。跨版本升级时，先执行 `pnpm dlx brutx-vue@latest update button --across-versions --dry-run`。注册表地址指向固定发行标签，或自定义 HTTP(S) 注册表缺少 `registryBaseSource` 时，用 `--registry <基础地址>` 指定更新来源。确认变更后移除 `--dry-run` 执行。
- 需要项目物料清单时，用 `pnpm dlx brutx-vue@latest doctor --sbom --sbom-output ./brutx-sbom.json` 导出。

## 登录表单与通知

下面的 npm 示例使用 [Form](./components/form.md#form) 和 [Toast](./components/feedback.md#toast)。先安装 `vee-validate`，按根入口的依赖要求补齐环境。在应用挂载前调用 `app.use(BrutxUIPlugin)`，让触发方和 `ToastContainer` 共用队列。也可以在它们的共同祖先中调用 `provideToast()`。在应用布局中挂载一个 `<ToastContainer />`，从 `brutx-ui-vue` 具名导入所用的插件和容器。

登录页面由父组件传入 `login` 方法。请求成功时该方法完成，失败时拒绝。字段名、校验规则和提交参数保持一致。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import {
  Button, Form, FormControl, FormField, FormItem, FormLabel, FormMessage, Input, useToast,
} from 'brutx-ui-vue'

const props = defineProps<{ login: (email: string, password: string) => Promise<void> }>()
const { success, error } = useToast()
const pending = ref(false)
const schema = {
  email: (value: unknown) => typeof value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) || '请填写有效邮箱',
  password: (value: unknown) => typeof value === 'string' && value.length > 0 || '请填写密码',
}

async function submit(values: Record<string, unknown>) {
  if (pending.value) return
  pending.value = true
  try {
    await props.login(String(values.email), String(values.password))
    success('登录成功')
  } catch {
    error('登录失败，请重试')
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <Form :validation-schema="schema" @submit="submit">
    <FormField v-slot="{ componentField }" name="email">
      <FormItem>
        <FormLabel>邮箱</FormLabel>
        <FormControl>
          <Input v-bind="componentField" :model-value="String(componentField.modelValue ?? '')" type="email" autocomplete="username" />
        </FormControl>
        <FormMessage />
      </FormItem>
    </FormField>
    <FormField v-slot="{ componentField }" name="password">
      <FormItem>
        <FormLabel>密码</FormLabel>
        <FormControl>
          <Input v-bind="componentField" :model-value="String(componentField.modelValue ?? '')" type="password" autocomplete="current-password" />
        </FormControl>
        <FormMessage />
      </FormItem>
    </FormField>
    <Button type="submit" :disabled="pending">登录</Button>
  </Form>
</template>
```

验证空字段会显示提示且不发送请求。填写两项后提交，确认成功时只有一条通知，失败后按钮恢复可用。
