---
"brutx-ui-vue": minor
---

统一 Toast、命令式浮层和运行时清理的公开入口，并将 Form 的 vee-validate 最低版本提高到 4.15.1。

#### 破坏性变更 · Toast 工厂与自定义展示

**影响范围**  调用 `createToast(isFallback, options)`、调用 `clearAllTimers()`，或用队列 ID 管理分组提示展示的代码。

**变更原因**  工厂随当前 Vue 作用域释放资源。分组合并时保留关闭按钮的焦点，并为当前展示重启倒计时。

**迁移步骤**

```ts
// 升级前
const toast = createToast(false, { grouping: true })
toast.clearAllTimers()
```

```ts
// 升级后
import { createToast } from 'brutx-ui-vue'

const toast = createToast({ grouping: true })
```

原来传 `true` 来跳过作用域销毁、且确实需要应用级队列时，通过 `app.use(BrutxUIPlugin, { toast: { grouping: true } })` 建立队列，组件内使用 `useToast()`。移除 `clearAllTimers()` 调用。需要清空队列时使用 `clearToasts()`。

自定义容器原来可能通过队列 ID 标识并关闭展示：

```vue
<ToastContainer v-slot="{ toasts }">
  <Toast
    v-for="{ toast } in toasts"
    :key="toast.id"
    :title="toast.title"
    @close="removeToast(toast.id)"
  />
</ToastContainer>
```

升级后使用默认作用域插槽提供的 `key` 标识每项的最外层节点，通过 `presentation-revision` 向 `Toast` 传递当前的 `revision`，并绑定同一轮展示的 `close`。分组合并时保留 `key`，上一轮展示的关闭回调失效。

```vue
<ToastContainer v-slot="{ toasts }">
  <Toast
    v-for="{ toast, key, revision, close } in toasts"
    :key="key"
    :title="toast.title"
    :description="toast.description"
    :variant="toast.variant"
    :size="toast.size"
    :duration="toast.duration"
    :count="toast.count"
    :presentation-revision="revision"
    @close="close"
  />
</ToastContainer>
```

**自动迁移可行性**  调用点可去掉前置布尔参数。应用级队列的所有者与自定义插槽的渲染结构需人工确认。

#### 破坏性变更 · 运行时销毁

**影响范围**  导入 `destroyBrutxFallbacks` 或 `destroyMessageSystem` 的代码。

**变更原因**  统一共享运行时清理入口，并明确 Message 的清理范围。

**迁移步骤**

```ts
// 升级前
import { destroyBrutxFallbacks, destroyMessageSystem } from 'brutx-ui-vue'
```

```ts
// 升级后
import { destroyBrutxUI, destroyMessageFallback } from 'brutx-ui-vue'
```

`brutx-ui-vue/composables` 同样提供上述两个新名字。继续使用原子路径的项目按下例替换：

```ts
import { destroyBrutxUI } from 'brutx-ui-vue/destroyFallbacks'
import { destroyFallback } from 'brutx-ui-vue/useMessage'
```

**自动迁移可行性**  可批量替换导入及对应调用。

#### 破坏性变更 · Dialog 几何

**影响范围**  导入 `useDialogEnhanced`、`UseDialogEnhancedOptions`、`UseDialogEnhancedReturn` 或从旧子路径导入拖拽、缩放相关类型和辅助函数的代码。

**变更原因**  用同一公开入口管理拖拽、缩放和几何状态。

**迁移步骤**

```ts
// 升级前
import { useDialogEnhanced, type UseDialogEnhancedOptions } from 'brutx-ui-vue/useDialogEnhanced'

const options: UseDialogEnhancedOptions = { draggable: true }
const geometry = useDialogEnhanced(options)
```

```ts
// 升级后
import { useDialogGeometry, type UseDialogGeometryOptions } from 'brutx-ui-vue/useDialogGeometry'

const options: UseDialogGeometryOptions = { draggable: true }
const geometry = useDialogGeometry(options)
```

返回类型改为 `UseDialogGeometryReturn`。`DraggableDialogOptions`、`ResizableDialogOptions`、`ResizeCorner` 和 `isInteractiveElement` 均可从新子路径导入。

**自动迁移可行性**  可批量替换函数名、类型名和子路径。

#### 破坏性变更 · Carousel 播放间隔

**影响范围**  导入 `DEFAULT_AUTOPLAY_DELAY` 的代码。

**变更原因**  Carousel 和组合式函数统一使用内置默认间隔。

**迁移步骤**

```ts
// 升级前
import { DEFAULT_AUTOPLAY_DELAY, useCarousel } from 'brutx-ui-vue/useCarousel'

const carousel = useCarousel({ autoplay: true, autoplayDelay: DEFAULT_AUTOPLAY_DELAY })
```

```ts
// 升级后
import { useCarousel } from 'brutx-ui-vue/useCarousel'

const carousel = useCarousel({ autoplay: true })
```

如需按业务固定间隔，用应用自己的毫秒值配置 `Carousel` 的 `autoplay-delay`、`useCarousel` 或 `useCarouselEnhanced` 的 `autoplayDelay`。

**自动迁移可行性**  可批量去掉只为使用组件默认值而传入的间隔。其他用法由应用设置具体时长。

#### 破坏性变更 · 命令式浮层

**影响范围**  使用 `renderImperative`、`RenderImperativeOptions`、`RenderImperativeReturn` 或 `MountOverlayOptions.enableEsc` 的代码。

**变更原因**  浮层统一通过可关闭、可销毁且带完成结果的句柄管理生命周期，Escape 交给浮层使用的无头原语。

**迁移步骤**

```ts
// 升级前
import { renderImperative } from 'brutx-ui-vue'

const overlay = renderImperative(Notice, { title: '保存成功' }, { enableEsc: false })
overlay.destroy()
```

```ts
// 升级后
import { mountOverlay } from 'brutx-ui-vue'

const overlay = mountOverlay(Notice, { title: '保存成功' }, { modal: false })
overlay.destroy()
```

上例的选项类型为 `MountOverlayOptions`，显式配置 `modal: false` 以沿用原有的非模态行为。使用 `close(result)` 播放离场动画，使用 `destroy(result)` 立即卸载。未提供默认结果时，无参关闭或销毁以 `undefined` 结算。使用 `MountOverlayOptions<R>` 时须通过 `defaultResults: { close, destroy }` 同时指定两个默认值，返回 `OverlayInstanceHandle<R>`，结果可从 `overlay.promise` 读取。

**自动迁移可行性**  可批量替换函数和类型。需确认原先的模态设置、Escape 处理和终态类型。

#### 破坏性变更 · 表单依赖

**影响范围**  使用 Form 或由 Node.js 直接加载 npm ESM 根入口的项目。根入口会静态加载 Form 和 Carousel 相关模块，即使只从根入口导入 `useTheme`。

**变更原因**  Form 的字段校验依赖新版 vee-validate 的表单上下文能力。

**迁移步骤**  升级前项目可能使用较低的依赖范围：

```json
{ "vee-validate": "^4.0.0" }
```

升级后运行以下命令，更新依赖范围并刷新锁文件：

```bash
pnpm add 'vee-validate@^4.15.1'
```

Node.js 直接加载 npm ESM 根入口还需要 `embla-carousel-vue@^8.6.0`。独立子路径（例如 `brutx-ui-vue/useTheme`）可以绕开这两条依赖链。打包时，每个可选 peer 能否省略取决于构建能否去掉对应的导入链。

**自动迁移可行性**  可批量调整依赖范围。使用 Zod 适配器时一并更新到 `@vee-validate/zod@^4.15.1`。
