# 反馈与状态区块

## 提交结果与重试

由页面根据请求结果切换 [Result](../components/feedback.md#result) 的 `status`。父组件接收 `retry` 时重发请求，接收 `confirm` 时返回列表。请求期间将 `pending` 设为 `true`。

```vue
<script setup lang="ts">
import { Button } from 'brutx-ui-vue/button'
import { Result } from 'brutx-ui-vue/result'

defineProps<{ saved: boolean; pending: boolean }>()
const emit = defineEmits<{ retry: []; confirm: [] }>()
</script>

<template>
  <Result :status="saved ? 'success' : 'error'" :title="saved ? '已保存' : '保存失败'">
    <template #extra>
      <Button v-if="saved" type="button" v-on="{ click: () => emit('confirm') }">返回列表</Button>
      <Button v-else type="button" :disabled="pending" v-on="{ click: () => emit('retry') }">重试</Button>
    </template>
  </Result>
</template>
```

## CookieConsent

`v-model` 控制横幅是否可见。用户操作时组件先将绑定值更新为 `false`，再触发 `accept` 或 `decline`。应用保存选择，并用它决定下次访问时的初始可见性。

```vue
<CookieConsent
  v-model="showConsent"
  title="Cookie 设置"
  description="允许使用分析 Cookie 帮助改进体验吗？"
  accept-text="允许"
  decline-text="仅必要"
  @accept="saveChoice(true)"
  @decline="saveChoice(false)"
/>
```

## FeedbackForm

姓名、邮箱和消息必填，组件会校验邮箱格式。主题可选，留空时 `subject` 为空字符串。`submit` 传出 `{ name, email, subject, message }`。页面在请求期间设置 `loading`，成功后将 `success` 设为 `true`，表单会显示结果。失败时保留表单，向用户提供重试提示。

```vue
<FeedbackForm
  title="给我们反馈"
  :loading="submitting"
  :success="submitted"
  success-title="收到反馈"
  success-description="感谢你的建议。"
  success-confirm-text="返回"
  @submit="sendFeedback"
  @success-confirm="goBack"
/>
```

需要定制内容时可用 `header`、默认插槽和 `footer`。替换默认表单时，业务代码负责渲染字段并处理提交。
