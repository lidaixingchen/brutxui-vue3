# 页面模板

## AuthCard

登录卡片从[语言提供者](../locale.md)读取默认文案。可通过 `title`、`description` 和 `texts` 覆盖。

```vue
<AuthCard
  title="欢迎回来"
  description="登录以继续"
  :submitting="submitting"
  @register-click="openRegistration"
  @login-submit="handleLogin"
  @forgot-password="handleForgotPassword"
  @google-click="handleGoogle"
  @github-click="handleGithub"
/>
```

`login-submit` 传出 `{ email, password }`。提交期间把 `submitting` 设为 `true`，请求结束后恢复。`register-click` 和 `forgot-password` 交给业务路由处理。自定义字段与校验规则时，参考[表单与通知](../installation.md#登录表单与通知)。

## 页面加载

已有页面内容时，用 [Loading](../components/feedback.md#loading) 包裹忙碌区域。首次请求且布局已知时，用 [Skeleton](../components/data.md#skeleton) 占位。有可计量进度时，用 [Progress](../components/data.md#progress) 展示已处理数量和总量。

```vue
<Loading :loading="fetching" text="正在加载订单">
  <slot />
</Loading>
<Progress v-if="total > 0" :model-value="completed" :max="total" show-label />
```

请求成功或失败时都要结束加载。失败时提供[重试操作](./feedback.md#提交结果与重试)。
