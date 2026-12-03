# 更新日志

根 `CHANGELOG.md` 仅保留**最近 3 个版本**的完整变更记录，历史版本详见[归档版本](#归档版本)。

## [Unreleased](https://github.com/lidaixingchen/brutxui-vue3/compare/v0.12.0...HEAD)

## [0.12.0](https://github.com/lidaixingchen/brutxui-vue3/compare/v0.11.4...v0.12.0) - 2026-12-03

### ⚠️ Breaking Changes

* **release:** 补齐公开接口与安装工具的升级指南 ([56c88c4](https://github.com/lidaixingchen/brutxui-vue3/commit/56c88c4cbb67d5d30d02d77652376abf9201e567))

  从 0.11.4 升级时，组件受控状态、浮层、CLI 安装凭据和物料清单的接入方式请按以下指南调整。

  #### 破坏性变更 · Toast 工厂与自定义展示

  **影响范围**  手动调用 `createToast(isFallback, options)`、调用 `clearAllTimers()`，以及自行渲染 `ToastContainer` 列表的调用方。

  **变更原因**  队列随所属 Vue 作用域释放。合并同类提示时沿用同一个展示节点并重启倒计时，由当前展示轮次负责结算离场。关闭动效停用时直接结算。

  **迁移步骤**

  升级前，在组件 setup 中创建队列时传入前置布尔参数：

  ```ts
  import { createToast } from 'brutx-ui-vue'

  const toast = createToast(false, { grouping: true })
  toast.clearAllTimers()
  ```

  升级后，在组件 setup 或 Vue effect scope 中只传选项：

  ```ts
  import { createToast } from 'brutx-ui-vue'

  const toast = createToast({ grouping: true })
  ```

  移除空操作 `clearAllTimers()`。要主动清空队列时使用 `toast.clearToasts()`。过去传 `true` 来让队列跨组件存活的应用，在入口用 `app.use(BrutxUIPlugin, { toast: { grouping: true } })` 建立应用级队列，组件内用 `useToast()` 访问；应用卸载时队列随之释放。如果要在组件子树内共享队列，在祖先 setup 使用 `provideToast({ grouping: true })`。

  升级前，自定义容器从 `useToast()` 读取队列并按队列 ID 删除：

  ```vue
  <script setup>
  import { Toast, ToastContainer, useToast } from 'brutx-ui-vue'

  const { toasts, removeToast } = useToast()
  </script>

  <template>
    <ToastContainer>
      <Toast
        v-for="toast in toasts"
        :key="toast.id"
        :title="toast.title"
        :description="toast.description"
        :variant="toast.variant"
        :size="toast.size"
        :duration="toast.duration"
        :count="toast.count"
        @close="removeToast(toast.id)"
      />
    </ToastContainer>
  </template>
  ```

  升级后，从默认作用域插槽读取渲染列表：

  ```vue
  <script setup>
  import { Toast, ToastContainer } from 'brutx-ui-vue'
  </script>

  <template>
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
  </template>
  ```

  有包装节点时，把 `key` 放在每项的最外层节点。合并时保留 `key` 并重启展示，上一轮的 `close` 随轮次更新失效。离场时焦点让给其他提示，满足焦点恢复条件时合并后的提示会恢复原焦点。关闭分组的提示独立展示。

  **自动迁移可行性**  可批量移除工厂的前置布尔参数和 `clearAllTimers()` 调用。队列的共享范围、外层键和自定义关闭回调需按调用处检查。

  #### 破坏性变更 · 运行时销毁

  **影响范围**  导入 `destroyBrutxFallbacks` 或 `destroyMessageSystem` 的代码。

  **变更原因**  统一共享运行时清理入口，覆盖 fallback 实例、命令式浮层和共享音频运行时。Message 的专用清理只处理 Message fallback。

  **迁移步骤**

  ```ts
  // 升级前
  import { destroyBrutxFallbacks, destroyMessageSystem } from 'brutx-ui-vue'

  destroyBrutxFallbacks()
  // 如果只需清理 Message，单独调用 destroyMessageSystem()。
  ```

  ```ts
  // 升级后
  import { destroyBrutxUI, destroyMessageFallback } from 'brutx-ui-vue'

  destroyBrutxUI()
  // 如果只需清理 Message，单独调用 destroyMessageFallback()。
  ```

  `brutx-ui-vue/composables` 同样提供上述两个新名字。继续使用子路径的项目按下例替换：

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
  import { h } from 'vue'
  import { renderImperative, type RenderImperativeOptions } from 'brutx-ui-vue'

  const Notice = () => h('output', '保存成功')
  const options: RenderImperativeOptions = { enableEsc: false }
  const overlay = renderImperative(Notice, {}, options)
  overlay.destroy()
  ```

  ```ts
  // 升级后
  import { h } from 'vue'
  import { mountOverlay, type MountOverlayOptions } from 'brutx-ui-vue'

  const Notice = () => h('output', '保存成功')
  const options: MountOverlayOptions = { modal: false }
  const overlay = mountOverlay(Notice, {}, options)
  overlay.destroy()
  ```

  旧包装器默认以非模态方式挂载。迁移时显式设置 `modal: false` 来保留这一行为，并移除旧的 `enableEsc` 选项。使用 `close(result)` 播放离场动画，使用 `destroy(result)` 立即卸载。未提供默认结果时，无参关闭或销毁以 `undefined` 结算。句柄类型可由调用推导；如需具名类型，将 `RenderImperativeReturn` 迁移为 `OverlayInstanceHandle<R>`，其中 `R` 是 `overlay.promise` 的值类型。使用 `MountOverlayOptions<R>` 时须提供两种默认结果。

  ```ts
  import { h } from 'vue'
  import { mountOverlay, type MountOverlayOptions } from 'brutx-ui-vue'

  type Result = 'dismissed' | 'destroyed'
  const options: MountOverlayOptions<Result> = {
    modal: false,
    defaultResults: { close: 'dismissed', destroy: 'destroyed' },
  }

  const Notice = () => h('output', '保存成功')
  const overlay = mountOverlay(Notice, {}, options)
  overlay.close()
  const result: Result = await overlay.promise
  ```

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

  #### 破坏性变更 · 应用运行上下文中的浮层挂载时机

  **影响范围**  已安装 `BrutxUIPlugin` 的应用中，通过 `app.runWithContext()` 创建浮层并在同一回调中读取其 DOM 的调用方。

  **变更原因**  浮层在最外层应用回调结束后、该次 `app.runWithContext()` 返回前挂载，使浮层及其后代能读取所属应用和浮层内部的注入值。

  **迁移步骤**

  升级前，可以在回调内查询同步挂载的元素。以下代码用于已安装插件的应用入口：

  ```ts
  import { h, type App } from 'vue'
  import { mountOverlay } from 'brutx-ui-vue'

  const Notice = () => h('output', { id: 'save-status' }, '保存成功')

  function openStatus(app: App) {
    return app.runWithContext(() => {
      const overlay = mountOverlay(Notice, {}, { modal: false })
      const status = document.getElementById('save-status')
      status?.scrollIntoView()
      return overlay
    })
  }
  ```

  升级后，在最外层调用返回后操作 DOM：

  ```ts
  import { h, type App } from 'vue'
  import { mountOverlay } from 'brutx-ui-vue'

  const Notice = () => h('output', { id: 'save-status' }, '保存成功')

  function openStatus(app: App) {
    const overlay = app.runWithContext(() => mountOverlay(Notice, {}, { modal: false }))
    const status = document.getElementById('save-status')
    status?.scrollIntoView()
    return overlay
  }
  ```

  回调内仍可用返回的句柄调用 `close()` 或 `destroy()`。嵌套调用时，DOM 操作要等到最外层 `app.runWithContext()` 返回。

  **自动迁移可行性**  需按调用处移动 DOM 操作并检查嵌套上下文。

  #### 破坏性变更 · DataTable 每页条数与行键

  **影响范围**  传入 DataTable 的 `pageSize`、用可写 ref 或 computed 调用 `useDataTablePagination()`，以及用 getter 为 `useDataTableSelection()` 提供响应式行键配置的调用方。

  **变更原因**  用父组件或可写来源确认的条数统一行切片、总页数和页尺寸选择器。选择组合式函数按明确的类型区分配置来源和逐行取键函数。

  **迁移步骤**

  升级前，组件可以把 `page-size` 当作初始条数，并在之后自行切换：

  ```vue
  <DataTable :data="rows" :columns="columns" row-key="id" paginated :page-size="20" />
  ```

  升级后，使用 `default-page-size` 设置非受控分页的初始条数：

  ```vue
  <DataTable :data="rows" :columns="columns" row-key="id" paginated :default-page-size="20" />
  ```

  需要由父组件控制时使用 `v-model:page-size`。自定义接受逻辑时，可改为绑定 `:page-size` 并在 `@update:pageSize` 中确认请求。

  ```vue
  <script setup lang="ts">
  import { ref } from 'vue'
  import { DataTable, type DataTableColumn } from 'brutx-ui-vue'

  const rows = [{ id: 'u1', name: '张三' }]
  const columns: DataTableColumn<(typeof rows)[number]>[] = [
    { id: 'name', header: '姓名', accessorKey: 'name' },
  ]
  const pageSize = ref(20)
  </script>

  <template>
    <DataTable :data="rows" :columns="columns" row-key="id" paginated v-model:page-size="pageSize" />
  </template>
  ```

  `page-size-change` 仍承载用户在选择器中请求的值。程序化调用 `pagination.setPageSize()` 通过 `update:pageSize` 请求更新；`useDataTablePagination()` 收到可写 ref 或 computed 时，以 setter 写完后读到的值为准。若父组件不接受请求，受控条数保持原值。

  升级前，直接使用选择组合式函数时可传入无参 getter：

  ```ts
  import { ref } from 'vue'
  import { useDataTableSelection } from 'brutx-ui-vue'

  type Row = { id: string; code: string }
  const rows = ref<Row[]>([{ id: 'u1', code: 'A01' }])
  const keyField = ref<keyof Row>('id')

  const selection = useDataTableSelection({
    selectable: true,
    rowKey: () => keyField.value,
    displayData: rows,
    data: rows,
  })
  ```

  升级后，若配置由响应式状态推导，使用 computed。已有单独的字段 ref 时也可用它直接传入：

  ```ts
  import { computed, ref } from 'vue'
  import { useDataTableSelection } from 'brutx-ui-vue'

  type Row = { id: string; code: string }
  const rows = ref<Row[]>([{ id: 'u1', code: 'A01' }])
  const keyField = ref<keyof Row>('id')

  const selection = useDataTableSelection({
    selectable: true,
    rowKey: computed(() => keyField.value),
    displayData: rows,
    data: rows,
  })
  ```

  直接传入的函数按行取键，例如 `rowKey: (row) => row.id`。DataTable 组件仍支持字段名和逐行取键函数。

  **自动迁移可行性**  可搜索 `page-size` 和 `rowKey`。需判断页尺寸由谁管理，以及函数是配置 getter 还是取键函数。明确只用初始条数的调用可批量改名。

  #### 破坏性变更 · NumberInput 的空值

  **影响范围**  绑定 NumberInput 的 `v-model`、处理 `update:modelValue`，或为清空值编写校验与序列化的调用方。

  **变更原因**  清空后按 Enter 或失焦提交时使用明确的 `null` 表达空值，使显示值和原生提交值一致。非受控字段在表单重置时恢复到初始值，受控字段回到当前父组件值。

  **迁移步骤**

  升级前，公开更新事件的参数类型为 `number`，使用数值绑定的页面可能这样写：

  ```vue
  <script setup lang="ts">
  import { ref } from 'vue'
  import { NumberInput } from 'brutx-ui-vue'

  const quantity = ref(1)

  function updateQuantity(value: number) {
    quantity.value = value
  }
  </script>

  <template>
    <NumberInput :model-value="quantity" @update:modelValue="updateQuantity" />
  </template>
  ```

  升级后，让绑定与事件处理器接收 `number | null`。表单中需要保留空值时按下例保存 `null`，提交给业务接口时按接口约定映射：

  ```vue
  <script setup lang="ts">
  import { ref } from 'vue'
  import { NumberInput } from 'brutx-ui-vue'

  const quantity = ref<number | null>(1)

  function updateQuantity(value: number | null) {
    quantity.value = value
  }
  </script>

  <template>
    <NumberInput :model-value="quantity" @update:modelValue="updateQuantity" />
  </template>
  ```

  空值的原生表单字段值为空字符串，设置 `required` 时清空会导致必填校验失败。

  **自动迁移可行性**  可以批量扩大组件绑定与事件参数的类型。数值运算、必填判断和提交序列化需确认业务对空值的处理。

  #### 破坏性变更 · Switch 初始状态和变体

  **影响范围**  传入 `defaultChecked` 或 `shape` 的组件调用方，以及直接使用 `switchRootVariants` 或 `switchThumbVariants` 的组合与样式。

  **变更原因**  Switch 统一使用 `defaultValue` 表达非受控初值，并由轨道的尺寸、边框和间距令牌推导滑钮尺寸与行程。

  **迁移步骤**

  升级前：

  ```vue
  <script setup>
  import { Switch } from 'brutx-ui-vue'
  </script>

  <template>
    <Switch default-checked shape="rocker" aria-label="接收通知" />
  </template>
  ```

  升级后：

  ```vue
  <script setup>
  import { Label, Switch } from 'brutx-ui-vue'
  </script>

  <template>
    <Label for="notifications">接收通知</Label>
    <Switch id="notifications" :default-value="true" />
  </template>
  ```

  原有 `v-model` 继续用于受控状态。若要参加原生表单提交，可在表单内给 Switch 设置 `name="notifications"`。开启时默认提交 `on`，可通过 `value` 自定义；设置 `required` 可参与必填校验。非受控开关重置到挂载时的初值。受控开关由应用在表单的 `reset` 处理器中更新绑定值。

  自定义组合原来给两套变体分别选形态和尺寸：

  ```ts
  import { switchRootVariants, switchThumbVariants } from 'brutx-ui-vue/switch'

  const rootClass = switchRootVariants({ variant: 'primary', shape: 'rocker', size: 'sm' })
  const thumbClass = switchThumbVariants({ shape: 'rocker', size: 'sm' })
  ```

  升级后在根节点设置变体和尺寸，滑钮沿用根节点令牌：

  ```ts
  import { switchRootVariants, switchThumbVariants } from 'brutx-ui-vue/switch'

  const rootClass = switchRootVariants({ variant: 'primary', size: 'sm' })
  const thumbClass = switchThumbVariants()
  ```

  **自动迁移可行性**  可批量将 `default-checked` 改为 `default-value`，移除组件及根节点变体的 `shape`、滑钮函数的变体参数。可见标签、表单提交值和受控重置按业务确认。

  #### 破坏性变更 · CLI 项目配置 v1

  **影响范围**  使用旧版 `components.json` 或通过 `doctor` 补配置的项目。

  **变更原因**  CLI 按项目显式配置解析文件位置和别名。

  **迁移步骤**  0.11.4 的诊断命令可以补写缺失的 schema、版本或样式。

  ```bash
  brutx-vue doctor --category config --fix
  ```

  0.12.0 先补齐 `components.json`，按项目实际情况保留已有选项和路径。Tailwind v4 项目没有配置文件时，`tailwind.config` 写为 `""`。

  ```json
  {
    "$schema": "https://lidaixingchen.github.io/brutxui-vue3/schema.json",
    "$version": 1,
    "style": "brutalism",
    "tailwind": { "config": "", "css": "src/index.css" },
    "aliases": {
      "components": "@/components",
      "utils": "@/lib/utils",
      "composables": "@/composables"
    }
  }
  ```

  ```bash
  brutx-vue doctor --category config
  ```

  **自动迁移可行性**  可批量补齐 schema、版本和样式。按工程核对 CSS、Tailwind 配置路径和别名。移除脚本中的 `add-schema`、`add-config-version`、`set-style` 修复项。新版 `doctor --fix` 与 `init --force` 都保留无效配置原文。

  #### 破坏性变更 · 逐文件安装与恢复

  **影响范围**  使用 `.brutx/manifest.json` 管理旧安装、修复缺失文件或合并上游更新的项目。

  **变更原因**  组件级摘要描述整个组件，恢复和合并需要知道每个文件实际安装的内容。

  **迁移步骤**  0.11.4 的 `doctor` 可用注册表内容恢复旧清单中的缺失文件。

  ```bash
  brutx-vue doctor --fix
  ```

  0.12.0 按项目相对路径读取 `installedFiles`。`baseline` 使用登记的安装基线，`snapshot` 使用 `.brutx/installed/` 中的实际安装副本，`unavailable` 表示原始内容无法确证。旧清单缺少逐文件来源时，从版本控制的已知良好提交或原安装副本恢复需要找回的文件，再预览升级。下例的 `KNOWN_GOOD_COMMIT` 是保存正确内容的提交，`MISSING_FILE` 是确需恢复的项目相对路径。

  ```bash
  git restore --source="$KNOWN_GOOD_COMMIT" -- "$MISSING_FILE"
  brutx-vue update button --dry-run
  ```

  普通更新保留本地删除。上游改动或缺失基线导致冲突时，检查差异再执行 `brutx-vue update button --ours` 保留本地选择，或执行 `brutx-vue update button --theirs` 接受上游内容。

  **自动迁移可行性**  可列出缺少登记的路径，从能确认的原始副本自动恢复。仅凭旧组件摘要或基线文件名无法重建逐文件来源。

  #### 破坏性变更 · 工作区安装目标

  **影响范围**  读取旧清单或重试带工作区目标的依赖安装脚本。0.11.4 的组件清单没有工作区字段。若已使用带 `npmDependencyTargets` 的中间版本，读取这类条目时还需提供原工作区根。

  **变更原因**  工作区成员路径以根为基准。重试依赖安装时需要复用原安装时的工作区和成员。

  **迁移步骤**  0.11.4 可以从组件项目目录发起安装，CLI 根据工程配置选择依赖目标。

  ```bash
  brutx-vue add button --cwd packages/ui
  ```

  0.12.0 对已有工作区目标的条目补齐根记录。下例的清单位于 `packages/ui`，仓库根包名为 `my-workspace`，安装目标为 `apps/web`。将这两个字段并入现有组件条目。

  ```json
  {
    "npmDependencyWorkspace": { "path": "../..", "packageName": "my-workspace" },
    "npmDependencyTargets": [{ "path": "apps/web", "packageName": "web" }]
  }
  ```

  根包无名称时省略其 `packageName`。目标路径为 `.` 时，目标包名与根包名使用相同值。若待安装状态只有成员路径，确认工作区根和目标后按上面的字段重新登记，再从组件项目目录重试。

  ```bash
  brutx-vue update button --cwd packages/ui
  ```

  **自动迁移可行性**  可检查工作区根字段和待安装状态。原来的根、目标包与待办归属需依据安装记录核实。

  #### 破坏性变更 · 已锁定组件的跨版本来源

  **影响范围**  自定义 HTTP(S) 注册表中已锁定版本、清单内缺少 `registryBaseSource` 的组件。

  **变更原因**  CLI 用基础来源选择发行标签，用具体来源复用已锁定的快照。

  **迁移步骤**  0.11.4 的更新检查默认使用清单的 `registrySource`，脚本也可直接提供目标版本对应的完整地址。旧脚本示例中的 `REGISTRY_AT_TAG` 是已确认的目标版本注册表地址。

  ```bash
  brutx-vue update button --across-versions --registry "$REGISTRY_AT_TAG"
  ```

  0.12.0 对这种跨版本迁移显式提供可选择标签的基础地址和目标版本。下例的 `REGISTRY_BASE` 是实际提供标签快照的 GitHub Raw 产物目录，如 `https://raw.githubusercontent.com/my-org/ui-registry/main/registry`。

  ```bash
  brutx-vue update button@1.2.0 --across-versions --registry "$REGISTRY_BASE"
  brutx-vue info button@1.2.0 --registry "$REGISTRY_BASE"
  brutx-vue diff button@1.2.0 --registry "$REGISTRY_BASE"
  ```

  在该目录结构下，CLI 选择 `v1.2.0/registry/button.json`。更新成功登记后，后续命令可复用清单保存的基础来源。读取特定快照时仍可使用其固定标签地址。

  **自动迁移可行性**  可定位使用固定地址的脚本。选用哪个基础来源需核对原项目与 Registry 的发行记录。

  #### 破坏性变更 · 手动安装组件的卸载

  **影响范围**  使用 `remove` 清理从文件系统发现的手动安装组件的项目和脚本。

  **变更原因**  CLI 按清单归属和剩余引用确定可移除文件。

  **迁移步骤**  0.11.4 的 `remove` 可处理扫描发现的组件目录。

  ```bash
  brutx-vue remove button
  ```

  0.12.0 先预览删除计划。手动安装项仍可通过 `list`、`info` 或 `diff` 查看，核对项目引用后逐一处理文件。

  ```bash
  brutx-vue remove button --dry-run
  brutx-vue info button
  ```

  **自动迁移可行性**  编程调用可从 `prepareRemoveComponents(context, ['button'])` 的结果读取 `unmanaged`。项目自行决定相应文件的去留。

  #### 破坏性变更 · 使用 ProjectContext 编程写入

  **影响范围**  调用 `writeComponentFiles` 的工程工具。

  **变更原因**  写入从同一上下文取得工作目录、项目配置、文件系统和路径解析。

  **迁移步骤**  0.11.4 可直接传入组件和项目配置。

  ```ts
  import { writeComponentFiles } from 'brutx-vue/api'

  await writeComponentFiles(items, config, cwd, options)
  ```

  0.12.0 从 `brutx-vue` 或 `brutx-vue/api` 导入 `ProjectContext`。已落盘的项目配置可直接通过 `ProjectContext.load(cwd)` 加载。

  ```ts
  import { ProjectContext, writeComponentFiles } from 'brutx-vue/api'

  const context = await ProjectContext.load(cwd, { configOverride: config })
  await writeComponentFiles(context, items, options)
  ```

  **自动迁移可行性**  可按签名改写调用点。内存配置按 v1 补齐，自定义文件系统通过 `ProjectContext.load` 的 `fs` 选项接入。

  #### 破坏性变更 · Nuxt 配置注入

  **影响范围**  使用 `injectNuxtConfig` 三参数重载的调用方。

  **变更原因**  返回值显式区分写入、已配置与需要人工检查。

  **迁移步骤**  0.11.4 的三参数调用返回字符串或 `null`。

  ```ts
  import { injectNuxtConfig } from 'brutx-vue/api'

  const next = injectNuxtConfig(content, cssPath, componentsRelDir)
  if (next === null) console.warn('请检查 Nuxt 的 css 和 components 配置')
  else if (next !== content) await writeConfig(next)
  ```

  0.12.0 使用对象参数和结构化结果。`unchanged` 时保留原文。

  ```ts
  import { injectNuxtConfig } from 'brutx-vue/api'

  const result = injectNuxtConfig(content, { cssPath, componentsRelDir })
  if (result.status === 'manual-required') console.warn('请检查 Nuxt 的 css 和 components 配置')
  else if (result.changed) await writeConfig(result.content)
  ```

  **自动迁移可行性**  可自动合并参数并替换分支判断。动态 Nuxt 配置出现 `manual-required` 时人工核对样式入口与组件扫描目录。

  #### 破坏性变更 · 组件解析与写入计划的快照

  **影响范围**  读取或自建 `ComponentMutationPlan` 或 `ResolvedComponentPlan` 的调用方。

  **变更原因**  逐组件保留同一次解析得到的条目、命中来源、基础来源和版本。

  **迁移步骤**  0.11.4 分别读取解析命中地址及计划的来源与版本。

  ```ts
  const resolved = await client.resolve(['button'])
  const resolvedSource = resolved.hitSources.get('button')
  const source = plan.registrySources.button
  const version = plan.versionByName.get('button')
  ```

  0.12.0 将解析结果的 `itemSnapshots` 直接交给自建的变更计划。快照以组件名为键，每项包含 `item` 和 `source`，有记录时还包含 `baseSource` 和 `version`。`ResolvedComponentPlan` 仍提供 `hitSources`。

  ```ts
  import type { ComponentMutationPlan } from 'brutx-vue/api'

  const resolved = await client.resolve(['button'])
  const plan: ComponentMutationPlan = { ...planFields, itemSnapshots: resolved.itemSnapshots }
  const snapshot = plan.itemSnapshots.get('button')
  const source = snapshot?.source
  const version = snapshot?.version
  ```

  其中 `client` 为 `RegistryClient`，`planFields` 为原有文件操作等其余计划字段。自建解析器从同一次解析填充该映射，覆盖计划内的组件及其注册表依赖。

  **自动迁移可行性**  标准解析器的返回值可直接传递。自定义解析器需核对来源与版本记录的语义。

  #### 破坏性变更 · CLI 项目 CycloneDX 物料清单

  **影响范围**  读取 `brutx-vue doctor --sbom` 生成的 `brutx-sbom.json`，或使用编程入口 `generateProjectSbom` 的调用方。

  **变更原因**  CycloneDX 1.5 的标准依赖图通过物料引用关联项目、BrutxUI 组件与实际安装的直接 npm 依赖。

  **迁移步骤**  以下片段中的 `bom` 为对应版本项目 SBOM 的 JSON 内容。0.11.4 从物料对象和工具数组读取数据。

  ```js
  const button = bom.components.find(entry => entry.name === 'button' && entry.type === 'application')
  const refs = button?.dependencies ?? []
  const tools = bom.metadata.tools
  ```

  0.12.0 重新执行 `brutx-vue doctor --sbom`，从顶层 `dependencies` 获取边，再按 `bom-ref` 关联 `components`。项目根物料位于 `metadata.component`。

  ```js
  const button = bom.components.find(entry => entry['bom-ref'] === 'brutx:button')
  const refs = bom.dependencies.find(edge => edge.ref === button?.['bom-ref'])?.dependsOn ?? []
  const byRef = new Map(bom.components.map(entry => [entry['bom-ref'], entry]))
  const npmPackages = refs.map(ref => byRef.get(ref)).filter(entry => entry?.type === 'library')
  const tools = bom.metadata.tools.components
  const generatedAt = bom.metadata.timestamp
  ```

  npm 物料使用安装目标中实际找到的包名和版本，作用域存于 `group`，待安装目标跳过。无法确证的版本字段省略。项目导出在 `metadata.timestamp` 写入导出时间，Registry 的来源绑定属性属于发布物料清单。

  **自动迁移可行性**  CI 可重新导出、替换读取脚本并用 CycloneDX 1.5 校验。实际版本与目标覆盖范围以导出时的项目安装状态为准。

  #### 破坏性变更 · Registry 发布 CycloneDX 物料清单

  **影响范围**  读取 `registry-sbom.json` 或根据其内容关联 Registry 发布清单的工具。

  **变更原因**  标准依赖图表达 Registry 条目和声明的 npm 依赖，标准 `properties` 保存对应发行版的清单绑定。

  **迁移步骤**  以下片段中的 `bom` 为与对应发行版配套的 Registry SBOM。0.11.4 从物料对象取依赖，从顶层自定义字段取摘要。

  ```js
  const button = bom.components.find(entry => entry['bom-ref'] === 'brutx:button')
  const refs = button?.dependencies ?? []
  const tools = bom.metadata.tools
  const { manifestIntegrity, integrity: sbomIntegrity } = bom
  const builtAt = bom.metadata.timestamp
  ```

  0.12.0 从同一发行版取得 `registry-sbom.json` 和 `registry-manifest.json`。通过物料实际的 `bom-ref` 读取依赖，并从属性数组读取两个摘要。

  ```js
  const button = bom.components.find(entry => entry['bom-ref'] === 'brutx:item:button')
  const refs = bom.dependencies.find(edge => edge.ref === button?.['bom-ref'])?.dependsOn ?? []
  const byRef = new Map(bom.components.map(entry => [entry['bom-ref'], entry]))
  const npmSpecifiers = refs.map(ref => byRef.get(ref)).filter(entry => entry?.type === 'library')
    .map(entry => entry.properties?.find(prop => prop.name === 'brutx:registry:npmSpecifier')?.value ?? entry.name)
  const tools = bom.metadata.tools.components
  const properties = new Map(bom.properties.map(({ name, value }) => [name, value]))
  const manifestIntegrity = properties.get('brutx:registry:manifestIntegrity')
  const sbomIntegrity = properties.get('brutx:registry:sbomIntegrity')
  const builtAt = bom.metadata.timestamp
  ```

  Registry 根物料见 `metadata.component`，其引用格式为 `brutx:registry:<名称>`。npm 物料描述注册表声明的规格，安装版本由消费项目解析。旧版未提供构建时间时写入 `null`。新版构建设置 RFC 3339 格式的 `BRUTX_REGISTRY_BUILD_TIMESTAMP` 时写入该值，未设置时省略字段。

  **自动迁移可行性**  可更新字段读取和 CycloneDX 1.5 校验步骤，并按发行版本取配套资产。保留发布产物提供的摘要和可选构建时间。

* **ui:** 按实际动效结算提示展示 ([65b50fb](https://github.com/lidaixingchen/brutxui-vue3/commit/65b50fb10ecc4940fbaeb560d670de5312c88c13))

  自定义 ToastContainer 插槽通过 revision 标识当前展示，使用 presentation-revision 传入 Toast。

  在列表项外层绑定 key，在 Toast 上绑定 :presentation-revision="revision" 并把 close 绑定到关闭事件。

* **ui:** 以确认值协调表格分页和行选择 ([202e174](https://github.com/lidaixingchen/brutxui-vue3/commit/202e174b614c88764d670111e760d16b637c0a5b))

  DataTable 的 pageSize 由父组件控制，初始条数使用 defaultPageSize。动态行键配置使用 ref 或 computed，直接传入的函数按行取键。

  用 v-model:page-size 接受分页请求，或用 defaultPageSize 初始化内部分页。向 useDataTableSelection 传递动态配置时将 getter 包装为 computed。

* **ui:** 按应用运行上下文挂载命令式浮层 ([34f17b1](https://github.com/lidaixingchen/brutxui-vue3/commit/34f17b16378d565451e6f4723924cf8c8e67f4d3))

  在安装 BrutxUIPlugin 的应用运行回调内创建的浮层，在最外层 runWithContext 返回前同步挂载。回调内可立即使用句柄，读取面板 DOM 的代码移至回调返回之后。

  需要访问新浮层的元素时，在最外层 app.runWithContext 调用返回后读取 DOM。

* **cli:** 按安装目标导出 CycloneDX 物料清单 ([d7ac793](https://github.com/lidaixingchen/brutxui-vue3/commit/d7ac793a0d0b232b063ca1857b8300b8ef914895))

  doctor --sbom 导出 CycloneDX 1.5，工具、物料和关系分别使用标准元数据、components 和 dependencies。

  重新运行 doctor --sbom，以 bom-ref 关联 dependencies，通过 metadata.tools.components 读取 CLI 身份。

* **cli:** 按逐文件归属和注册表来源更新组件 ([935e56b](https://github.com/lidaixingchen/brutxui-vue3/commit/935e56b313f55b25e3fac129d7b627dd4cb936b3))

  CLI 使用完整的 v1 项目配置及逐文件安装凭据，编程写入传入 ProjectContext，Nuxt 注入和组件计划使用当前对象接口。

  补齐 components.json 的必填字段，编程写入改用 ProjectContext.load(cwd)。跨版本更新固定来源时显式提供可选择标签的基础注册表。

* **ui:** 统一组件运行时契约与应用资源释放 ([573f21e](https://github.com/lidaixingchen/brutxui-vue3/commit/573f21e325cee11c96e9e0df3cdaeab8b6822e7f))

  Toast、Dialog 几何辅助、命令式浮层及共享实例清理使用当前公开入口，Form 的 vee-validate peer 从 4.15.1 起。

  使用 useDialogGeometry、mountOverlay 和 destroyBrutxUI；自定义 Toast 使用插槽的 key 与 close。使用 Form 时安装 vee-validate@^4.15.1，Node 直接加载根入口时一并安装 embla-carousel-vue。

* **registry:** 统一编译快照与发布验收产物 ([bbd6661](https://github.com/lidaixingchen/brutxui-vue3/commit/bbd6661f28c7fac2772abba50a92ff878781e0d6))

  注册表 SBOM 使用 CycloneDX 1.5 的物料、依赖图和标准属性，注册表编译与快照读取共用当前元数据契约。

  读取 registry-sbom.json 的工具通过组件 bom-ref 关联顶层 dependencies，从 properties 读取注册表清单及 SBOM 的完整性属性。

* **release:** 将公开 API 迁移说明纳入发行记录 ([6b37c17](https://github.com/lidaixingchen/brutxui-vue3/commit/6b37c17d3fd1266cfaea1956669bbdd3aba73319))

  useLocale().locale 与 useInfiniteScroll().isLoading 改为只读。

  #### `useLocale().locale` 深只读

  **影响范围**：直接修改 `locale.value` 嵌套字段的调用方。

  **变更原因**：保护默认语言包及上层组件提供的文案，避免一个读取方的写入影响其他组件。

  升级前，读取方直接改写嵌套文案。

  ```ts
  import { useLocale } from 'brutx-ui-vue'

  const { locale } = useLocale()
  locale.value.avatar.statusOnline = 'Available'
  ```

  升级后，在上层组件的 `setup` 中持有并提供语言包。动态更新时替换提供方持有的 `appLocale.value`，后代组件继续通过 `useLocale()` 读取。

  ```ts
  import { ref } from 'vue'
  import { provideLocale } from 'brutx-ui-vue'
  import { mergeLocale, zhCN } from 'brutx-ui-vue/locales'

  const appLocale = ref(zhCN)
  provideLocale(appLocale)
  appLocale.value = mergeLocale(appLocale.value, {
    avatar: { statusOnline: 'Available' },
  })
  ```

  **自动迁移可行性**：可搜索直接写入点，提供方位置及文案应用范围需要人工确认。

  #### `useInfiniteScroll().isLoading` 只读

  **影响范围**：直接改写 `isLoading.value` 的调用方。

  **变更原因**：组合式函数协调加载锁和当前观察目标。复位时会根据当前目标及禁用状态决定是否重新检查加载条件。

  升级前，加载成功后直接清除加载状态。

  ```ts
  const { isLoading } = useInfiniteScroll(target, {
    async onLoad() {
      await loadNextPage()
      isLoading.value = false
    },
  })
  ```

  升级后，将 `target` 绑定到滚动哨兵元素，通过同一次调用返回的 `resetLoading()` 完成复位。示例中的 `loadNextPage()` 返回是否还有下一页，通过读取响应式状态的 `disabled` getter 暂停或恢复自动加载。

  ```ts
  import { ref } from 'vue'
  import { useInfiniteScroll } from 'brutx-ui-vue'

  const target = ref<HTMLElement | null>(null)
  const paused = ref(false)

  const { resetLoading } = useInfiniteScroll(target, {
    get disabled() {
      return paused.value
    },
    async onLoad() {
      const hasMore = await loadNextPage()
      paused.value = !hasMore
      resetLoading()
    },
  })
  ```

  **自动迁移可行性**：可搜索直接写入点，按业务意图区分完成加载和暂停自动加载。

* **ui:** 让无限滚动跟随当前目标并保护加载状态 ([2b54f22](https://github.com/lidaixingchen/brutxui-vue3/commit/2b54f225833c0b43515042e025803e59a5bdc941))

  useInfiniteScroll().isLoading 改为只读。通过 resetLoading() 结束加载并复查当前目标，通过 disabled 控制暂停。

* **ui:** 统一数值输入的空值提交与步进规则 ([85c7697](https://github.com/lidaixingchen/brutxui-vue3/commit/85c76975e1017c44495affc031a39b5d54b61940))
* **ui:** 完善 Switch 视觉与表单交互 ([47d9497](https://github.com/lidaixingchen/brutxui-vue3/commit/47d9497509007d6e675a3fd9031cb64e3dbf7aa9))

  defaultChecked 统一为 defaultValue，移除 shape；switchThumbVariants 的尺寸由根节点令牌推导。迁移方式见公开 API 迁移指南。


### ♻️ Code Refactoring

* **registry:** 统一组件样式资源的交付路径 ([525bb9b](https://github.com/lidaixingchen/brutxui-vue3/commit/525bb9b8e51dda060b63f3f2ed43f0c91a1ca14e))
* **ui:** 在浮层模块统一继承触发器主题 ([7c0fa8d](https://github.com/lidaixingchen/brutxui-vue3/commit/7c0fa8ddb2a8ab1f7f62e6b55089941c578441bc))
* **ui:** 统一单日与范围日期的选择状态 ([098df73](https://github.com/lidaixingchen/brutxui-vue3/commit/098df73509ff35e7f2b9ec591308733c54849d1e))

### 🐛 Bug Fixes

* **release:** 统一加载注册表验收所需的 TypeScript 模块 ([fc3374e](https://github.com/lidaixingchen/brutxui-vue3/commit/fc3374e1388cf311f3fde4b5c9ccd65950940e54))
* **tokens:** 让浮层继承文档根元素的层级令牌 ([85d18ab](https://github.com/lidaixingchen/brutxui-vue3/commit/85d18aba70a4551a340a4aa112e370ebdad71a93))
* **cli:** 完整输出诊断预览和告警 ([6c4b2eb](https://github.com/lidaixingchen/brutxui-vue3/commit/6c4b2eb2d9c97ec822fda3575193dbd0ad8911c8))
* **registry:** 在独立线程加载 TypeScript 构建入口 ([0d80e16](https://github.com/lidaixingchen/brutxui-vue3/commit/0d80e16937b4e1e4e6af6bf4128a4a38c0d1bab6))
* **testing:** 按候选包版本生成消费者锁文件 ([5deb461](https://github.com/lidaixingchen/brutxui-vue3/commit/5deb4612e0950eaabb0045782981ad9fc1d91127))
* **release:** 原子推进发布引用与暂存区 ([fc7db06](https://github.com/lidaixingchen/brutxui-vue3/commit/fc7db06de95840276df63cdd9a750397d63d4aa4))
* **theme:** 还原宿主最近声明的主题样式 ([4029474](https://github.com/lidaixingchen/brutxui-vue3/commit/402947439fa7a4c866db66aef5719eded0169c5c))
* **registry:** 按输出文件系统识别快照路径冲突 ([c830e7a](https://github.com/lidaixingchen/brutxui-vue3/commit/c830e7ab54c029d41d689b66a45e2acbab352b41))
* **ui:** 在发布包中交付声明映射所引用的源码 ([54d3861](https://github.com/lidaixingchen/brutxui-vue3/commit/54d38617edb21d8e0c0a6933876127030a91292d))
* **ui:** 核对语言子入口的实际导出与契约 ([5272e2b](https://github.com/lidaixingchen/brutxui-vue3/commit/5272e2be80c1f20b5ee04f7b06d503328f89fd6f))
* **release:** 按版本产物原子恢复发布准备 ([6cff195](https://github.com/lidaixingchen/brutxui-vue3/commit/6cff195b2994f484a75271185dc9cb8accbcad7d))
* **theme:** 让局部颜色与宿主更新保持同步 ([0c58007](https://github.com/lidaixingchen/brutxui-vue3/commit/0c58007b49fae1c815475efb539b67a01adacf0e))
* **ui:** 按文件载荷身份确认上传操作 ([178d405](https://github.com/lidaixingchen/brutxui-vue3/commit/178d405d15011c51a2247e60e321c4c08fac2c47))
* **ui:** 协调提示离场动效与键盘焦点 ([9de63c5](https://github.com/lidaixingchen/brutxui-vue3/commit/9de63c536de784ba654166168f768505d3ded7bf))
* **ui:** 按独立快照比较表格筛选条件 ([ba90004](https://github.com/lidaixingchen/brutxui-vue3/commit/ba90004202e54c01f4858fd4b8dbcc3256878408))
* **ui:** 跨月更新后续接日期网格键盘操作 ([54fc376](https://github.com/lidaixingchen/brutxui-vue3/commit/54fc376573dd3c1b79b5cf1b9a5d4d59765e54a0))
* **registry:** 按快照事务发布依赖图 ([cb2de4a](https://github.com/lidaixingchen/brutxui-vue3/commit/cb2de4a6cbfb6dc0241d72a9dc70e78b39fa6211))
* **cli:** 按实际模块导出补齐工程工具 ([dc2c974](https://github.com/lidaixingchen/brutxui-vue3/commit/dc2c974429f27ff647b31aa420cc9f901ff6b677))
* **ui:** 按 ESM 解析规则交付公开类型声明 ([302567a](https://github.com/lidaixingchen/brutxui-vue3/commit/302567a471b2bddd91154ef127110f468c6951ee))
* **docs:** 按声明作用域链接同名类型 ([ec1088a](https://github.com/lidaixingchen/brutxui-vue3/commit/ec1088ac0128faaafb31d425d6a588e14937bb3b))
* **release:** 从版本写入前记录发布计划 ([882fba4](https://github.com/lidaixingchen/brutxui-vue3/commit/882fba4dc92b27d765910d04505fbe7c7f089ce0))
* **theme:** 按目标容器管理主题与语言作用域 ([aacc07f](https://github.com/lidaixingchen/brutxui-vue3/commit/aacc07fc7660fd4e5b5e2d627ce9f622c176c185))
* **ui:** 按当前文件归属结算上传和移除 ([af44c15](https://github.com/lidaixingchen/brutxui-vue3/commit/af44c15b2403c05cc53b1143411276a903d8e85e))
* **ui:** 同步日期选区、可见月份和语言 ([00a467c](https://github.com/lidaixingchen/brutxui-vue3/commit/00a467c165eda2e7673d3688b19ee87613fba305))
* **registry:** 同步编译输入与分发快照 ([f37d9c2](https://github.com/lidaixingchen/brutxui-vue3/commit/f37d9c26df29edf79316ed0d762727e2bb337b6c))
* **shared:** 交付 Vue 泛型和 JSDoc 的类型依赖 ([d271518](https://github.com/lidaixingchen/brutxui-vue3/commit/d27151840d313b607149aaf5ad7d01fd3b0148f9))
* **cli:** 按项目实际文件规划诊断修复 ([57b0599](https://github.com/lidaixingchen/brutxui-vue3/commit/57b05991a371163f2b6dd94c6488c2bab6e31b77))
* **docs:** 按包公开契约生成可导航的类型文档 ([50339a7](https://github.com/lidaixingchen/brutxui-vue3/commit/50339a751c25d648a67cacaabdbffd17f901d073))
* **ui:** 释放模态隔离时保留应用的交互声明 ([b3e9dc6](https://github.com/lidaixingchen/brutxui-vue3/commit/b3e9dc637e442d7743a5941862b5d46518061308))
* **docs:** 从浏览器入口直接加载设计令牌和对比度 ([eeba556](https://github.com/lidaixingchen/brutxui-vue3/commit/eeba556db050c29fc87bac9e430b387a722dd1b7))
* **cli:** 以独立前台作业运行交互式命令 ([b3308fe](https://github.com/lidaixingchen/brutxui-vue3/commit/b3308fee38b9739ad10ce2aa1094a78d9cc6a20c))
* **docs:** 按 TypeScript 声明解析公开类型形状 ([d407cc1](https://github.com/lidaixingchen/brutxui-vue3/commit/d407cc1088349d58363564a848f3e80b2bad8fcc))
* **docs:** 按明确归属发布生成的 API 文档 ([be76909](https://github.com/lidaixingchen/brutxui-vue3/commit/be769094079483cc038a0273d3c1a0a69cbd9fb8))
* **ui:** 结算浮层挂载异常并接续同批生命周期 ([f8a984a](https://github.com/lidaixingchen/brutxui-vue3/commit/f8a984a58ec063df80df0e044d55252c039b442f))
* **ui:** 按可见模态面板管理焦点和交互隔离 ([a31668d](https://github.com/lidaixingchen/brutxui-vue3/commit/a31668d6a40ca012be7bee9a3fee5e5088a094af))
* **cli:** 取消时释放等待并恢复可重试的脚手架状态 ([f0b2dc0](https://github.com/lidaixingchen/brutxui-vue3/commit/f0b2dc031fafcc34d0569017a234194cbd4adabb))
* **release:** 统一候选目录和预发布渠道的选择 ([36fc952](https://github.com/lidaixingchen/brutxui-vue3/commit/36fc9522094b5f9c96763cfc033cb5a304204dbc))
* **docs:** 由公开契约生成组件与组合式函数文档 ([3c93441](https://github.com/lidaixingchen/brutxui-vue3/commit/3c934412a5889f7bdb86b531bf20f9d4875bddbc))
* **ui:** 按树结构和可视范围协调集合交互 ([959ff58](https://github.com/lidaixingchen/brutxui-vue3/commit/959ff58acbaa225fe21f816100840b8a764be0ea))
* **ui:** 统一表单校验归属和数值步进边界 ([7c31e57](https://github.com/lidaixingchen/brutxui-vue3/commit/7c31e578f5a3bcf9dbad80252c76b4faa53327eb))
* **registry:** 统一发布文件复制与契约加载来源 ([3711987](https://github.com/lidaixingchen/brutxui-vue3/commit/371198711ebbadf22c738459f0ab47c61b5c5875))
* **registry:** 跟踪样式包链接切换并接续监听 ([922c13b](https://github.com/lidaixingchen/brutxui-vue3/commit/922c13bf13771fbcc095cbd03b3e94986188709b))
* **cli:** 按最终归并操作安排写入和依赖重试 ([b131046](https://github.com/lidaixingchen/brutxui-vue3/commit/b1310466462a349e76378b8bff014ad3b024192c))
* **cli:** 中断依赖安装时结算已完成的工作区目标 ([337a174](https://github.com/lidaixingchen/brutxui-vue3/commit/337a17464d3418ca803ca436b9a69236528aeaff))
* **cli:** 按实际安装计划处理共享文件与依赖 ([a390842](https://github.com/lidaixingchen/brutxui-vue3/commit/a3908422f923f2951a826ff39d06841fcfb6897f))
* **docs:** 核对双语镜像中的文件名大小写冲突 ([0d26e30](https://github.com/lidaixingchen/brutxui-vue3/commit/0d26e3030dc81429f0f1d097407c500492a96774))
* **ui:** 同步导览面板焦点和当前目标观察 ([9f4394a](https://github.com/lidaixingchen/brutxui-vue3/commit/9f4394a8e778f0a42b1c0aa5291b12dfa08d3658))
* **ui:** 根据同批卡片移动结果协调看板反馈 ([bf55bbd](https://github.com/lidaixingchen/brutxui-vue3/commit/bf55bbd80a2aa6a79ec021a8f3ca88eeafc4ecdf))
* **ui:** 按有效整百分比发送滑块变更 ([47c8ee2](https://github.com/lidaixingchen/brutxui-vue3/commit/47c8ee23fe458b4455cfee0f9609c747dbb84188))
* **ui:** 支持表格筛选空字符串选项 ([249efef](https://github.com/lidaixingchen/brutxui-vue3/commit/249efefbbc3ca2bfd01a32de71ca0bc9bcf281c4))
* **cli:** 按消费配置目录展开 TypeScript 路径模板 ([3900685](https://github.com/lidaixingchen/brutxui-vue3/commit/390068507f317e1c7a9f67d99054566508c0c4ff))
* **cli:** 按传递交付文件重定位和恢复源码引用 ([16820d3](https://github.com/lidaixingchen/brutxui-vue3/commit/16820d391bd0bdd983dc643b011e3768126329cd))
* **cli:** 按样式解析顺序和实际文件归属清理资源 ([4b3d4be](https://github.com/lidaixingchen/brutxui-vue3/commit/4b3d4bef2c826678f076497a70bdc9c1e47640b4))
* **registry:** 按源码规则筛选语言包文件 ([1da7397](https://github.com/lidaixingchen/brutxui-vue3/commit/1da73973f8159da8f6bd376d14208fc241141887))
* **registry:** 交付脚本资源并区分类型与运行时引用 ([e2c85bf](https://github.com/lidaixingchen/brutxui-vue3/commit/e2c85bfa099bb1c1e71446ec9c581a946529fb98))
* **ui:** 保留刮刮卡内容的原生键盘操作 ([07ffb25](https://github.com/lidaixingchen/brutxui-vue3/commit/07ffb25069f7caf1bdb868e6523d67905b44715b))
* **ui:** 随阈值变化同步返回顶部按钮 ([31aabd4](https://github.com/lidaixingchen/brutxui-vue3/commit/31aabd4f30817fcfe41ff8aa4b7e2d22b8fe362b))
* **ui:** 按当前导览步骤管理定位与键盘焦点 ([0d88426](https://github.com/lidaixingchen/brutxui-vue3/commit/0d884261ad3690581bd34e89918b094af13d862e))
* **ui:** 同步图片对比滑块的受控位置 ([0f93d1f](https://github.com/lidaixingchen/brutxui-vue3/commit/0f93d1fd2324f62ae3ef9979f579920fbafeef51))
* **ui:** 按看板最终卡片位置恢复焦点与播报 ([d836812](https://github.com/lidaixingchen/brutxui-vue3/commit/d836812244ffaef6121dff83c441767898857ac4))
* **ui:** 统一表格筛选值和即时有效页码 ([7ae2f43](https://github.com/lidaixingchen/brutxui-vue3/commit/7ae2f43e047942d05d535d42f87723265206607a))
* **cli:** 使用 TypeScript 解析继承的工程配置 ([1e62eae](https://github.com/lidaixingchen/brutxui-vue3/commit/1e62eae288ecf571d78d57ab241d1eac293143ee))
* **cli:** 从实际安装位置生成项目导入 ([ce72156](https://github.com/lidaixingchen/brutxui-vue3/commit/ce72156d535039250afe465498315b78487fe882))
* **registry:** 核对官方快照的完整条目集合 ([edb3c77](https://github.com/lidaixingchen/brutxui-vue3/commit/edb3c771bfafc2e9415eb37f2c0552c4a188c68e))
* **registry:** 按引用类别解析模块和静态资源 ([13eb903](https://github.com/lidaixingchen/brutxui-vue3/commit/13eb90352956ba14db266d53ec537be7d4a25e00))
* **registry:** 按安装文件校验引用并交付嵌套语言模块 ([0eef2b8](https://github.com/lidaixingchen/brutxui-vue3/commit/0eef2b8f44d5186a8dcbb545b47c742ebf4dc39c))
* **cli:** 清理退役文件时保留样式引用的资源 ([fc73110](https://github.com/lidaixingchen/brutxui-vue3/commit/fc73110fdc021e0e712b4199c65920b10854cf05))
* **docs:** 同步公开接口迁移与站点成员锚点 ([d72bc7d](https://github.com/lidaixingchen/brutxui-vue3/commit/d72bc7de254c14ea60ded24b86efc7b47d835352))
* **release:** 核验版本提交并支持恢复发行日志 ([8c3b98b](https://github.com/lidaixingchen/brutxui-vue3/commit/8c3b98b57d414d5a729fd5671aa3c1f877ffb380))
* **registry:** 按安装位置交付组件样式引用的资源 ([ff4cf32](https://github.com/lidaixingchen/brutxui-vue3/commit/ff4cf3252e71f089444f0890f0af16ff43f5a4af))
* **ui:** 对齐选择器受控绑定的公开类型 ([aa18bb5](https://github.com/lidaixingchen/brutxui-vue3/commit/aa18bb5289bd662a9a3958d2713e102b9c70baa3))
* **ui:** 协调穿梭框搜索与原生表单回车 ([2fa4910](https://github.com/lidaixingchen/brutxui-vue3/commit/2fa4910f78f7ab82862b9ad00fd97c1df64bcc31))
* **ui:** 在树节点更新后接续键盘焦点 ([958b8ba](https://github.com/lidaixingchen/brutxui-vue3/commit/958b8bab1026705c3d67cbd287e1910380bb5843))
* **ui:** 同步图片加载状态与预览位置 ([ff018dc](https://github.com/lidaixingchen/brutxui-vue3/commit/ff018dc1221d1be89ca00b7ae314b246e3ab54a0))
* **ui:** 按最近一次复制操作显示反馈 ([4327a86](https://github.com/lidaixingchen/brutxui-vue3/commit/4327a868dc8ec03899ac87c28664a6219335b795))
* **cli:** 让项目创建和注册表管理遵循演练模式 ([55794e1](https://github.com/lidaixingchen/brutxui-vue3/commit/55794e1c772be4cfd5e1a73e71bf0805f9ddafdb))
* **cli:** 保留诊断修复报告的机器可读输出 ([abaa855](https://github.com/lidaixingchen/brutxui-vue3/commit/abaa855f6a96d0a7d07833c2e0388e153834bdb8))
* **cli:** 按登记的工作区根与成员安装依赖 ([4e5ad54](https://github.com/lidaixingchen/brutxui-vue3/commit/4e5ad545a461a944916acc961e3a16b675e6ffeb))
* **ui:** 同步选择器的表单重置与原生提交值 ([2b7c41a](https://github.com/lidaixingchen/brutxui-vue3/commit/2b7c41af223057ecbe1dde87d515873dfe826d3b))
* **ui:** 按重置后的字段状态完成表单校验 ([c58aa49](https://github.com/lidaixingchen/brutxui-vue3/commit/c58aa49518616451318f0e3c206215046c614116))
* **ui:** 统一消息确认框的关闭与销毁结果 ([5b5e583](https://github.com/lidaixingchen/brutxui-vue3/commit/5b5e58384b1bc9b6449abc1f086bd9f43e9256cb))
* **ui:** 让分组提示各自完成当前轮次的展示 ([854f912](https://github.com/lidaixingchen/brutxui-vue3/commit/854f912d200ea2acb599a8e009d86f2ed38dd063))
* **registry:** 在监听构建中跟踪失败输入与链接目标 ([789a644](https://github.com/lidaixingchen/brutxui-vue3/commit/789a6445c4ba372dcf262bc41489d8938d3b1750))
* **registry:** 按源码交付闭包核对运行时包依赖 ([20ef5c3](https://github.com/lidaixingchen/brutxui-vue3/commit/20ef5c337651e3d1dd3b6f2b2199c6e6903c76f7))
* **ui:** 按展示精度处理倒计时的最后一秒 ([ab860de](https://github.com/lidaixingchen/brutxui-vue3/commit/ab860de4164139c722d2dd81aa287d15f50a4361))
* **ui:** 按饼图实际显示的百分比判断舍入提示 ([11afc67](https://github.com/lidaixingchen/brutxui-vue3/commit/11afc674f85fbd8bc864ab27fb4b67afd525e233))
* **ui:** 按整列数据确定表格排序规则 ([5aa31b6](https://github.com/lidaixingchen/brutxui-vue3/commit/5aa31b6f75cc50a1298235897a3519cf95cea081))
* **docs:** 归档增删时刷新开发站侧边栏 ([141e16e](https://github.com/lidaixingchen/brutxui-vue3/commit/141e16eca2e9039e96f872ebb8577e2225c8bd57))
* **ui:** 将步骤键盘导航限定在所属实例 ([0bec5ee](https://github.com/lidaixingchen/brutxui-vue3/commit/0bec5ee11a8a25a2814d62f2b798c86fd5548a5e))
* **ui:** 从当前标签集合恢复有效面板 ([62b308f](https://github.com/lidaixingchen/brutxui-vue3/commit/62b308f91663ef8a9c66097bdf92046a894b1368))
* **ui:** 按页面可见性协调轮播播放与进度 ([fe34705](https://github.com/lidaixingchen/brutxui-vue3/commit/fe34705eb9a711e30941617c6e82e3b1f0fc80f0))
* **cli:** 从引用的应用配置解析工程路径别名 ([3fd35d4](https://github.com/lidaixingchen/brutxui-vue3/commit/3fd35d408ecf6974458686a7e81bcdd5b65319b2))
* **cli:** 从 Vite 应用入口选择全局样式 ([3f38e7e](https://github.com/lidaixingchen/brutxui-vue3/commit/3f38e7e4e417027b656e25498536eb38124370c3))
* **cli:** 按共享工具的实际落位投影导入 ([93334af](https://github.com/lidaixingchen/brutxui-vue3/commit/93334af58221e3bacad2f18e5a7962e0ad7a2b94))
* **ui:** 将有效语言包作为深只读视图提供 ([2758e6b](https://github.com/lidaixingchen/brutxui-vue3/commit/2758e6bfb1955f0f76e278df2e5dde6b8918e6d1))
* **cli:** 让阴影回退遵循工具类级联顺序 ([d0d4148](https://github.com/lidaixingchen/brutxui-vue3/commit/d0d41488ebf56b6669aa041426bc8e996b5de625))
* **ui:** 在数值输入失焦时同步原生表单重置 ([1ac72a6](https://github.com/lidaixingchen/brutxui-vue3/commit/1ac72a6c24d20ab0eb17d47d1157aee5358f3004))
* **ui:** 根据确认后的上传列表完成移除 ([cbd902f](https://github.com/lidaixingchen/brutxui-vue3/commit/cbd902fefe32ea5236b8cc60f06f944a8f07924f))
* **ui:** 按精确字段路径读取单项校验结果 ([14ebdc5](https://github.com/lidaixingchen/brutxui-vue3/commit/14ebdc5b3c47fdb2790db89f38f278f3de82eb44))
* **release:** 准备发行版本并同步草稿说明 ([b6e581c](https://github.com/lidaixingchen/brutxui-vue3/commit/b6e581c6eeb219673f7964e9af31705fbeda3950))
* **docs:** 切换语言时定位到译文有效片段 ([ca80fcf](https://github.com/lidaixingchen/brutxui-vue3/commit/ca80fcf9cfd5946637f657fe91ae1319e220b904))
* **ui:** 对齐表格图标点击与虚拟滚动触底事件 ([f4b2ca4](https://github.com/lidaixingchen/brutxui-vue3/commit/f4b2ca4b825c75613ba33b1ba10d121a6d5945d8))
* **ui:** 按文档协调模态层级与浮层主题 ([ebf3259](https://github.com/lidaixingchen/brutxui-vue3/commit/ebf325951e6dc842c9cc06610c24779568535419))
* **ui:** 保留日期面板的只读约束与公历年份 ([cf664dd](https://github.com/lidaixingchen/brutxui-vue3/commit/cf664dd6de03498a04433aebfe587ff40a47e9a8))
* **docs:** 按公开组件实例提取暴露成员类型 ([68be1fe](https://github.com/lidaixingchen/brutxui-vue3/commit/68be1fe6069e7ed723124784cae277dafadf2261))
* **registry:** 按完整快照发布并核对实际构建工作 ([a528ffb](https://github.com/lidaixingchen/brutxui-vue3/commit/a528ffbcbddfb91559541a31b7c015efbbef60a9))
* **cli:** 让私有注册表的探测与读取共用请求设置 ([b7cd906](https://github.com/lidaixingchen/brutxui-vue3/commit/b7cd90645d7141a57261b3fac1788a48e1146fb5))
* **cli:** 在创建与初始化中沿用项目包管理器 ([e673dc5](https://github.com/lidaixingchen/brutxui-vue3/commit/e673dc5f8cb46aa1510907320a43d0f529d7e5d9))
* **docs:** 按章节和成员定位本地搜索结果 ([d8703ee](https://github.com/lidaixingchen/brutxui-vue3/commit/d8703eee2996c78c4c703739af95108480438248))
* **ui:** 按顺序应用连续的表格列筛选 ([c7b1917](https://github.com/lidaixingchen/brutxui-vue3/commit/c7b19178cdc45b0b3fb7ce2662aa393548fcda57))
* **ui:** 让树筛选随当前节点与展开状态更新 ([984d0c3](https://github.com/lidaixingchen/brutxui-vue3/commit/984d0c35422ffd5a917185e1e8711984ed557842))
* **ui:** 同步表单原生重置并定位可见字段 ([1ae5c3d](https://github.com/lidaixingchen/brutxui-vue3/commit/1ae5c3dede149c98c1f66ce3cb4b07fcc4e9452f))
* **registry:** 按模板引用校验交付资源 ([4c933ca](https://github.com/lidaixingchen/brutxui-vue3/commit/4c933caf9c349b6a487d0a97a299e03e63c82d54))
* **registry:** 按声明顺序解析和监听本地别名 ([58c8dc1](https://github.com/lidaixingchen/brutxui-vue3/commit/58c8dc1f171b578a6cc9bb0f184a42e7ca7f07e5))
* **cli:** 按上次实际安装的内容逐文件恢复 ([2cb8592](https://github.com/lidaixingchen/brutxui-vue3/commit/2cb85922e1730186231f8ffcd98f5ea0f43e65a3))
* **cli:** 按安装归属保护比较与卸载中的项目文件 ([67773de](https://github.com/lidaixingchen/brutxui-vue3/commit/67773de31b2e3acfd3489df07f39e6142894f75e))
* **release:** 发布前验收待分发的签名注册表和候选包 ([4465a29](https://github.com/lidaixingchen/brutxui-vue3/commit/4465a2907dd92088a9177674992b236f81212ef9))
* **docs:** 对齐组件成员展示与搜索定位 ([ae5a224](https://github.com/lidaixingchen/brutxui-vue3/commit/ae5a224526a1ba28d61f9db903e2ac76215f4f44))
* **ui:** 保留选择器中的特殊分组名称 ([3e777a4](https://github.com/lidaixingchen/brutxui-vue3/commit/3e777a4d3b6b904240275272e46b157616a3dda6))
* **ui:** 按上传实例取消在途任务 ([6dadb26](https://github.com/lidaixingchen/brutxui-vue3/commit/6dadb2672cd8e6aaeb3b211c4057105c7102ea85))
* **ui:** 按存储键同步颜色历史与待写操作 ([007a341](https://github.com/lidaixingchen/brutxui-vue3/commit/007a3413ff13163fdd8888606e9e4a0bc9bf88f0))
* **ui:** 按实例管理提示和主题的后备状态 ([ce8268a](https://github.com/lidaixingchen/brutxui-vue3/commit/ce8268a279f0b48669d3d48d69593433ff99e770))
* **registry:** 按实际解析的输入触发重新构建 ([00c4447](https://github.com/lidaixingchen/brutxui-vue3/commit/00c4447de0a1b247f8928011db672102fba9297e))
* **registry:** 从模板引用到安装路径交付静态资源 ([6a19420](https://github.com/lidaixingchen/brutxui-vue3/commit/6a1942038b4b6740da0f24d7d9862d57acf7fc3d))
* **cli:** 保留组件更新中待解决的文件冲突 ([f3a23f2](https://github.com/lidaixingchen/brutxui-vue3/commit/f3a23f2918933d5eb27d610cba603ab71535a84d))
* **cli:** 按组件记录工作区依赖的安装目标 ([5cb065e](https://github.com/lidaixingchen/brutxui-vue3/commit/5cb065ef6172d90070e61fde82c7749ff77465e5))
* **docs:** 按当前检出的历史渲染页面更新时间 ([fb688ef](https://github.com/lidaixingchen/brutxui-vue3/commit/fb688ef919ac272b48b674963abf973f9385f517))
* **release:** 按完整候选产物恢复发布资产 ([f1bf29b](https://github.com/lidaixingchen/brutxui-vue3/commit/f1bf29bf867a59b5bc745a94457e83f3c5adb82a))
* **theme:** 在手动初始化时应用主题副作用 ([3b3042a](https://github.com/lidaixingchen/brutxui-vue3/commit/3b3042ab613958d0bb1935d0e32a92f24bfc3837))
* **ui:** 让命令式弹层沿用调用处的语言配置 ([ef70e73](https://github.com/lidaixingchen/brutxui-vue3/commit/ef70e732af9c9cbef33221ce0807c5a042ec2a68))
* **ui:** 统一表单字段与向导步骤的校验状态 ([9f1fc68](https://github.com/lidaixingchen/brutxui-vue3/commit/9f1fc685c09405ba80b9483f16870388715a1ef5))
* **ui:** 同步日期面板交互与受控值 ([0524be3](https://github.com/lidaixingchen/brutxui-vue3/commit/0524be3f5353af66c61c676c302b55574aa65ba0))
* **ui:** 按行标识管理虚拟表格的渲染与测量 ([ffee6cc](https://github.com/lidaixingchen/brutxui-vue3/commit/ffee6cc0755bda8fc478153aa3873dd867c3fbe3))
* **cli:** 按安装基线逐文件恢复缺件 ([2d6d2c1](https://github.com/lidaixingchen/brutxui-vue3/commit/2d6d2c19bfb1eaca355d1bb1a2e301cb745eaf12))
* **cli:** 按工作区成员选择安装目标并续装依赖 ([46f9fda](https://github.com/lidaixingchen/brutxui-vue3/commit/46f9fda157b64b8c91d0ec270d839ac0f0d3005f))
* **cli:** 统一项目配置读取与错误诊断 ([6069fa0](https://github.com/lidaixingchen/brutxui-vue3/commit/6069fa0e09cbf0b51e0d24dfc3709068b7755c02))
* **deps:** 补齐候选包的依赖声明与代码块语法交付 ([96637c8](https://github.com/lidaixingchen/brutxui-vue3/commit/96637c8ca34869e10b309eb8d04f616a8cf821a4))
* **registry:** 统一源码交付中的类型与运行时依赖解析 ([a80d70b](https://github.com/lidaixingchen/brutxui-vue3/commit/a80d70bbab4d9c5153860caf12634c6c18da1c04))
* **docs:** 对齐文档生成监听与暂存检查的输入 ([e469f44](https://github.com/lidaixingchen/brutxui-vue3/commit/e469f4476b52b92615ecf4a8d2f9b7f9eebae70b))
* **docs:** 随页面与生成数据同步开发搜索索引 ([4522a2b](https://github.com/lidaixingchen/brutxui-vue3/commit/4522a2bce843d948489dfd5417e185126b493749))
* **release:** 在两个包就绪后推进发布渠道 ([42bdea8](https://github.com/lidaixingchen/brutxui-vue3/commit/42bdea8fd380f955f6a0f4fba65ffb361cb509b8))
* **ui:** 按文件确认准入并启动上传 ([f13b2fa](https://github.com/lidaixingchen/brutxui-vue3/commit/f13b2fa764990e9e664a73ea48b53e7ab6c208a5))
* **ui:** 按节点管理树懒加载请求的生命周期 ([da3c812](https://github.com/lidaixingchen/brutxui-vue3/commit/da3c8126639dfa4c677ec512ddac384dbd4e8d67))
* **ui:** 按父组件确认的值决定向导导航 ([e8410c9](https://github.com/lidaixingchen/brutxui-vue3/commit/e8410c9b0d54915828ce1fa70ac987c0abfe92ba))
* **ui:** 统一表单规则切换与异步校验 ([7b9b3ca](https://github.com/lidaixingchen/brutxui-vue3/commit/7b9b3cae460381cef04a6c5fbe0971ca9f9ac941))
* **registry:** 将浏览器测试夹具移入测试目录 ([b875439](https://github.com/lidaixingchen/brutxui-vue3/commit/b875439a6d4b048af301f5e35f0a752b115570b2))
* **cli:** 在差异结果中报告依赖声明变化 ([37f9e3f](https://github.com/lidaixingchen/brutxui-vue3/commit/37f9e3faa72a910292ecf2b7cc5b94c17f456380))
* **cli:** 统一依赖升级计划并恢复待安装包 ([59b5f55](https://github.com/lidaixingchen/brutxui-vue3/commit/59b5f55fd3e2c6e781e35be2a65ccd55271010ec))
* **cli:** 按本地依赖与源码引用识别卸载影响 ([9b1c223](https://github.com/lidaixingchen/brutxui-vue3/commit/9b1c223701fb9e93807d55bab890e643dd99c9a7))
* **cli:** 按实际文件类型投影注册表导入 ([2a99a51](https://github.com/lidaixingchen/brutxui-vue3/commit/2a99a51f09c77e66e05f80139a8ba4730fbbd3e3))
* **docs:** 按真实译本解析语言导航与示例语言 ([acaf6ff](https://github.com/lidaixingchen/brutxui-vue3/commit/acaf6fffd181acdf5b3b4f0bbf62aca84ea27942))
* **ui:** 让提示浮层继承最近的定位配置 ([6ce2a7c](https://github.com/lidaixingchen/brutxui-vue3/commit/6ce2a7ca2514074ab84192ad1babde37e99e64dd))
* **ui:** 同步弹层与实际触发元素的无障碍关联 ([d5e1d83](https://github.com/lidaixingchen/brutxui-vue3/commit/d5e1d834237cd69ffc47df6350b4903359925167))
* **ui:** 统一年份选择与日期时间快捷项的边界 ([0a34961](https://github.com/lidaixingchen/brutxui-vue3/commit/0a34961fd29d3732ff3ebc1142afb961c0832bc2))
* **ui:** 对齐穿梭框筛选后的计数与移动范围 ([0686dce](https://github.com/lidaixingchen/brutxui-vue3/commit/0686dceba019bd5303abe60bcc4d1b307d2d49a1))
* **ui:** 统一级联选择的路径解析与勾选状态 ([cc74585](https://github.com/lidaixingchen/brutxui-vue3/commit/cc7458503d574ce9f692c1d984965b70992c4895))
* **ui:** 保留树选择搜索中的节点身份与展开状态 ([2f4a404](https://github.com/lidaixingchen/brutxui-vue3/commit/2f4a4044a05f937fe93cf31404d2b0eabfe6117b))
* **docs:** 对齐分组与全量组件 API 生成结果 ([a59fc61](https://github.com/lidaixingchen/brutxui-vue3/commit/a59fc612ce5366c4798df1da9b4f82b698887523))
* **cli:** 统一初始化计划与 Nuxt 配置写入 ([7090ecd](https://github.com/lidaixingchen/brutxui-vue3/commit/7090ecd833585adfec2a877301a4220e047fe600))
* **ci:** 按实际输入调度浏览器和注册表检查 ([036f2dc](https://github.com/lidaixingchen/brutxui-vue3/commit/036f2dc70abe5ee388dc29de703e9fdfd42b3c4d))
* **registry:** 在写出前校验依赖图并统一物料清单生成 ([6f86573](https://github.com/lidaixingchen/brutxui-vue3/commit/6f8657314d505717805257940c726e2e0eed8475))
* **ui:** 同步分页条数菜单的禁用与关闭状态 ([41d9c10](https://github.com/lidaixingchen/brutxui-vue3/commit/41d9c1004e517dcb3a043e82ad242c3ddde4ff5d))
* **ui:** 同步选择项的动态文案 ([116db9c](https://github.com/lidaixingchen/brutxui-vue3/commit/116db9c81c2b39c55808fd70a05198b695de4485))
* **ui:** 统一颜色选择器的提交、精度与历史记录 ([d3685c5](https://github.com/lidaixingchen/brutxui-vue3/commit/d3685c5bc7b04b05276af9e71e64b8d5d4d64fc9))
* **cli:** 按安装记录解析查询名称与注册表来源 ([3ecfb15](https://github.com/lidaixingchen/brutxui-vue3/commit/3ecfb15ad94db39466fb5a5a9757748e5f38d494))
* **ui:** 区分表格单选筛选的全部选项与业务值 ([2450d9c](https://github.com/lidaixingchen/brutxui-vue3/commit/2450d9cce0657fd2e7bb0c41518ae3d617a24c3a))
* **cli:** 按实际安装结果维护文件归属与合并基线 ([0fcf026](https://github.com/lidaixingchen/brutxui-vue3/commit/0fcf0267ab3ada163ba2b6c8f955e0c768a23c13))
* **docs:** 统一页面与搜索使用的成员名称 ([0a448f0](https://github.com/lidaixingchen/brutxui-vue3/commit/0a448f011710f2f67bf0ae4e43ebebeb2fd4be11))
* **registry:** 让监听重建读取最新构建输入 ([3d0de9a](https://github.com/lidaixingchen/brutxui-vue3/commit/3d0de9aa185fd4c5ceb0f252962efa983dd3a59a))
* **ui:** 同步命令搜索与多选框的选择状态 ([baa2cbf](https://github.com/lidaixingchen/brutxui-vue3/commit/baa2cbf6b3544359ecc166fa3b2a32d7a38fbff0))
* **ui:** 按焦点所在分支处理菜单键盘导航 ([13ec85d](https://github.com/lidaixingchen/brutxui-vue3/commit/13ec85de12830107f71709a360ed10b082a249f4))
* **ui:** 统一对话框关闭决议与交互几何 ([138b47e](https://github.com/lidaixingchen/brutxui-vue3/commit/138b47e9116003bad3e9cb40e2df648d9c474e6f))
* **ui:** 按步骤标识与已确认的值驱动表单向导 ([aa8a563](https://github.com/lidaixingchen/brutxui-vue3/commit/aa8a56386be07bf7e82070137ba44997e7ce14bc))
* **ui:** 让表单提交与错误状态跟随当前校验 ([2c6c2da](https://github.com/lidaixingchen/brutxui-vue3/commit/2c6c2da6fb371f8144fe9f14b2dd13d3ea295d05))
* **cli:** 按磁盘配置生成诊断与修复计划 ([4d70b4e](https://github.com/lidaixingchen/brutxui-vue3/commit/4d70b4e478984ab6fc0c789b1203946bf2fa1928))
* **cli:** 按项目路径映射保护组件安装与移除 ([1808494](https://github.com/lidaixingchen/brutxui-vue3/commit/18084949165cc9b5c95ae1f34760815b96b75d9d))
* **release:** 按最近启动的检查记录发布结果 ([f45fe8f](https://github.com/lidaixingchen/brutxui-vue3/commit/f45fe8f1aadb9328a029e3e81ad4fad6b3476dd1))
* **ui:** 按当前指针位置更新图表读数 ([9a82f3f](https://github.com/lidaixingchen/brutxui-vue3/commit/9a82f3fa5060b6488d636affd2588944cdcd9f7a))
* **ui:** 统一图表绘图区与自适应刻度 ([cfd0e20](https://github.com/lidaixingchen/brutxui-vue3/commit/cfd0e209693d0587f4d737fabaf9580942780f55))
* **ui:** 为树视图保留唯一可达的键盘入口 ([dd3c46e](https://github.com/lidaixingchen/brutxui-vue3/commit/dd3c46e272d4f2d31e09b1d782da2dc5760e228a))
* **ui:** 同步数据表格的列配置与排序筛选状态 ([74e05d9](https://github.com/lidaixingchen/brutxui-vue3/commit/74e05d92e2795a1d948cc45bfc80ffa1b1e958b8))
* **cli:** 在合并事务中校验基线与批量文件归属 ([2fecc01](https://github.com/lidaixingchen/brutxui-vue3/commit/2fecc014e823ad5c3354cfd872abfef38793e17b))
* **cli:** 保护安装与更新演练中的注册表缓存 ([86e07d7](https://github.com/lidaixingchen/brutxui-vue3/commit/86e07d74c0cd6c1d83b586f31219c95b8de2fe77))
* **cli:** 按安装路径核对组件归属与卸载范围 ([5dc3dfd](https://github.com/lidaixingchen/brutxui-vue3/commit/5dc3dfdfa34e5bdbf9e79c0236613c6518505ced))
* **cli:** 串行提交项目文件与安装清单 ([b91e146](https://github.com/lidaixingchen/brutxui-vue3/commit/b91e14670605df5757e88a6e0a78d2c9caf60d32))
* **ui:** 同步级联选项的复选框名称与禁用状态 ([e3cd83a](https://github.com/lidaixingchen/brutxui-vue3/commit/e3cd83a7ce348e913c7a9a04a4b9f80947f2ce37))
* **ui:** 按任务生命周期结算异步提示 ([76381cd](https://github.com/lidaixingchen/brutxui-vue3/commit/76381cd69e2301db809f393c622ce8da9a292d53))
* **ui:** 统一上传队列的取消与重试状态 ([a071c8a](https://github.com/lidaixingchen/brutxui-vue3/commit/a071c8a8838e85b6434617241cb2506d68a53cdb))
* **ui:** 同步原生表单重置与控件提交状态 ([d263c8b](https://github.com/lidaixingchen/brutxui-vue3/commit/d263c8ba254c354ac1c57a06917d763d0b1b9bb1))
* **registry:** 统一源码扫描与交付路径解析 ([8953254](https://github.com/lidaixingchen/brutxui-vue3/commit/8953254098f970237932ab6d920c3624b3efe115))
* **cli:** 在安装与更新中保留注册表来源和版本 ([3df461b](https://github.com/lidaixingchen/brutxui-vue3/commit/3df461bfce6a79421fefaaf9c9038c4d03ae6e55))
* **docs:** 校验单独暂存的组件 API 生成文件 ([9c3fdcb](https://github.com/lidaixingchen/brutxui-vue3/commit/9c3fdcb9ae54bc6969f4e5dbcd5be6bd19cf54b3))
* **ui:** 改善窄栏数值与长文本排版 ([8e1c3f3](https://github.com/lidaixingchen/brutxui-vue3/commit/8e1c3f32a5f353a881b767bdc11e92b8c48c025f))
* **ui:** 改善窄容器布局和选项可读性 ([bcc6c0f](https://github.com/lidaixingchen/brutxui-vue3/commit/bcc6c0fdd4fae6126dfdfee5e8ba51d6da587320))
* **ui:** 完善响应式布局、状态辨识与局部主题 ([3f47a18](https://github.com/lidaixingchen/brutxui-vue3/commit/3f47a182e1fca836f6e4655fe2088876b32ec3ea))
* **ui:** 改善窄容器布局与控件对比度 ([abb51c8](https://github.com/lidaixingchen/brutxui-vue3/commit/abb51c8cf8f524ce3f02caf1073c86c4509905c5))
* **ui:** 改善长文本排版、状态反馈与弹层主题 ([b1866ab](https://github.com/lidaixingchen/brutxui-vue3/commit/b1866abf50ce827c90448417843aa2e0a0e1eaba))
* **ui:** 完善组件内容可读性与状态反馈 ([f6c1db0](https://github.com/lidaixingchen/brutxui-vue3/commit/f6c1db050203bf7d1eafe09f5e2a64180b2b3099))
* **ui:** 改善组件窄屏排版与状态可读性 ([8626da2](https://github.com/lidaixingchen/brutxui-vue3/commit/8626da2d32ad276c1d503eaa995b1b0f8713673a))
* **ui:** 修复空状态图标的主题前景色 ([9255ec6](https://github.com/lidaixingchen/brutxui-vue3/commit/9255ec64cf70269381855728c4e051388f112bed))
* **ui:** 修复提示框长文本与关闭按钮布局 ([a422f9f](https://github.com/lidaixingchen/brutxui-vue3/commit/a422f9f1879f4544a31331779322ee7cac75bbd5))
* **theme:** 同步提示与菜单浮层的局部主题 ([574ca9b](https://github.com/lidaixingchen/brutxui-vue3/commit/574ca9b2b91655770a6a52a861c2c282f3acd32c))
* **ui:** 修复标签列表溢出时的滚动可达性 ([55c0725](https://github.com/lidaixingchen/brutxui-vue3/commit/55c0725cae4e56d385739033270c8842b5aea8bf))
* **theme:** 完善浮层的局部主题继承 ([4ecf1f0](https://github.com/lidaixingchen/brutxui-vue3/commit/4ecf1f074daa49f9385a0b8ed3bfa03da95feb3f))
* **ui:** 修复消息长文本的换行布局 ([a293e67](https://github.com/lidaixingchen/brutxui-vue3/commit/a293e67d8aac4d0332f3d11678edf92b189c70b8))
* **ui:** 修复数据表格长标题与描述的溢出 ([8d57df3](https://github.com/lidaixingchen/brutxui-vue3/commit/8d57df378f8f912a7fb13f99069c8ba1f3265f96))
* **ui:** 保持代码块文件名的前景色对比度 ([3696d15](https://github.com/lidaixingchen/brutxui-vue3/commit/3696d159612a61a2e68ca2161202d3d1daaafe1c))
* **ui:** 修复菜单长标签的换行布局 ([a4199fc](https://github.com/lidaixingchen/brutxui-vue3/commit/a4199fc31818a782244db7792d9dbd74aaabc6ec))
* **ui:** 完善日期控件的清除焦点与位移反馈 ([b106642](https://github.com/lidaixingchen/brutxui-vue3/commit/b106642b737503bb9a67adcaa95c2452b1a2b3d7))
* **theme:** 修复局部作用域的形态令牌解析 ([01df4d9](https://github.com/lidaixingchen/brutxui-vue3/commit/01df4d9539316ee3d1e924b9778687fdd887bfe5))
* **ui:** 修复 Toggle 初始状态并同步组件回归 ([efcefc0](https://github.com/lidaixingchen/brutxui-vue3/commit/efcefc0ddd896ce69a72634b4d6c280526da0d8c))
* **ui:** 同步日期选择器的清除动作位移 ([bd956d7](https://github.com/lidaixingchen/brutxui-vue3/commit/bd956d71ec9899fc5e6be92fb6ea0c6929d72fac))
* **ui:** 约束选择器和提示框的可用尺寸 ([0b1a538](https://github.com/lidaixingchen/brutxui-vue3/commit/0b1a538b8050aa5875990d95aaa8f7ec4a56fea1))
* **theme:** 修复局部主题颜色的运行时解析 ([67d4203](https://github.com/lidaixingchen/brutxui-vue3/commit/67d4203a4fbb5aa64054289dee7d06268ff09805))
* **ui:** 同步 Toggle 系列的原生表单状态 ([2f927ac](https://github.com/lidaixingchen/brutxui-vue3/commit/2f927ac271f36197cf741925125caf024f3303b3))
* **ui:** 完善表单控件名称与弹层关联 ([293a0ec](https://github.com/lidaixingchen/brutxui-vue3/commit/293a0ec7a22c7a6a1c4903642016d25e8c86139c))
* **ui:** 修复输入组件的原生字段属性透传 ([5e79bca](https://github.com/lidaixingchen/brutxui-vue3/commit/5e79bca2994d0c061f575110a45277643360cc2e))
* **ci:** 补齐源码契约检查的生成前置步骤 ([613d318](https://github.com/lidaixingchen/brutxui-vue3/commit/613d3188159a1a54888ca6529169d530dca5ac45))
* **release:** 统一自动提交格式与体积检查策略 ([7e584c0](https://github.com/lidaixingchen/brutxui-vue3/commit/7e584c0afee940158f5e4342d43e4ad71da5a026))

### 📝 Documentation

* **release:** 同步浮层与命令行修复的发行说明 ([51ab0ff](https://github.com/lidaixingchen/brutxui-vue3/commit/51ab0ffab2e155635f009aa3e14e2c675b939a02))
* **theme:** 对齐层级默认值与浮层覆盖用法 ([87da642](https://github.com/lidaixingchen/brutxui-vue3/commit/87da64260e59ee0c142e9a612e723b5d53d687cf))
* **release:** 同步候选包验收的发行记录 ([29f3976](https://github.com/lidaixingchen/brutxui-vue3/commit/29f3976e7104b21af29caacb1aaf7920eba096f1))
* 对齐分发、组件开发与发布操作手册 ([cd94104](https://github.com/lidaixingchen/brutxui-vue3/commit/cd94104fdf571586cc1a156ecd96f2e481d8717d))
* **site:** 同步双语组件和安装升级指南 ([dee1676](https://github.com/lidaixingchen/brutxui-vue3/commit/dee16761bc58f72ee6508c451d2d7bf3470f87bd))
* **skill:** 同步组件与命令行的集成示例 ([8e9b598](https://github.com/lidaixingchen/brutxui-vue3/commit/8e9b5989225c6666637abdadfc0a61efeb211d3f))
* **cli:** 说明工作区依赖恢复与命令预览 ([29bddb4](https://github.com/lidaixingchen/brutxui-vue3/commit/29bddb42bdced8f7b38bfb5ab99a2f10c98b9c59))
* **stepper:** 展示动态步骤插槽的双语 API ([61c7e42](https://github.com/lidaixingchen/brutxui-vue3/commit/61c7e42027f51f4fe4dbd2beb80bea3f1f241d70))
* **popconfirm:** 让双语预览与复制示例使用同一源码 ([b11273d](https://github.com/lidaixingchen/brutxui-vue3/commit/b11273d5281b2cd47236930557c0e664bce37ce8))
* **theme:** 在应用上下文中初始化入口主题 ([cbc5316](https://github.com/lidaixingchen/brutxui-vue3/commit/cbc5316fb73ecf7a4b1628737e3c9270c61b15ba))
* **form:** 对齐条件字段接收的表单值说明 ([1ba93db](https://github.com/lidaixingchen/brutxui-vue3/commit/1ba93db8212f35d6c032e8989ea711dbfd310865))
* 收录动效调研与首批组件改进方案 ([c8d68fa](https://github.com/lidaixingchen/brutxui-vue3/commit/c8d68fa0b17f6ce84249ef10dc1d36c79ce97be0))
* **switch:** 同步演示与交互规范 ([3272bb2](https://github.com/lidaixingchen/brutxui-vue3/commit/3272bb2477e54d5cab364007bc50258e9506e664))

### ✅ Tests

* **cli:** 验证修复命令保留自定义类名工具 ([91b1c9e](https://github.com/lidaixingchen/brutxui-vue3/commit/91b1c9ef909be2b6561e364a577c8db73cbe9531))
* **ci:** 验证消费进程就绪超时与证据目录隔离 ([218389d](https://github.com/lidaixingchen/brutxui-vue3/commit/218389d685483d79d90839af24015710e2c1f0f7))
* **ci:** 按子进程就绪事件同步消费矩阵验证 ([9c16493](https://github.com/lidaixingchen/brutxui-vue3/commit/9c164939709cd0c82e57c0b0d00d81e19d800e8b))
* **cli:** 同步源码消费者的 HTML 解析依赖 ([bbf8854](https://github.com/lidaixingchen/brutxui-vue3/commit/bbf8854df4c9d1f05410efa0d9c3cdac406374b6))
* **cli:** 按命令场景管理隔离工程与子进程 ([a2f6db2](https://github.com/lidaixingchen/brutxui-vue3/commit/a2f6db2d376840d352e8921af0302c2945883432))
* **cli:** 批量校验源码消费者的独立类型配置 ([0fc21d3](https://github.com/lidaixingchen/brutxui-vue3/commit/0fc21d3048aa8869435163d76b8d92059da0f52d))
* 按候选包依赖验证消费者锁文件 ([fb9b241](https://github.com/lidaixingchen/brutxui-vue3/commit/fb9b24153f6ffa5065b45ff629a93eac7ff9aa0d))
* **ui:** 覆盖树节点独立渲染与键盘焦点交互 ([18a2586](https://github.com/lidaixingchen/brutxui-vue3/commit/18a25860ede0eff173edb95479c7fa7584e628f6))
* **ui:** 稳定浮层主题回归的布局场景 ([aff23ff](https://github.com/lidaixingchen/brutxui-vue3/commit/aff23ff4a91d854e7321cd112ff09d9ceb47889b))

### ⚡ Performance

* **registry:** 在一次完整编译中复用已读取源码 ([1f66af8](https://github.com/lidaixingchen/brutxui-vue3/commit/1f66af89a9045006bf0ee135ba0d3a767aa5b5e1))
* **cli:** 按需加载所选命令的实现 ([d9cd6f8](https://github.com/lidaixingchen/brutxui-vue3/commit/d9cd6f860d6034d7a2b54d13f09be63b6dd1422a))
* 复用测试与文档生成资源 ([5a6c14d](https://github.com/lidaixingchen/brutxui-vue3/commit/5a6c14d22be942e5fdd5c9aab1f408f8a783f4c3))

### 🔧 CI

* 隔离触发事件并跟踪共享测试输入 ([8e3f0a8](https://github.com/lidaixingchen/brutxui-vue3/commit/8e3f0a8ae15f51ae7d23df74675c4fe3fb475b13))
* 按生成器和站点交互依赖选择检查 ([4873ffd](https://github.com/lidaixingchen/brutxui-vue3/commit/4873ffd61ae8bfcad5237ed6029168dbf2e05bc8))
* 按消费者夹具与发布输入选择验证任务 ([5e1eb28](https://github.com/lidaixingchen/brutxui-vue3/commit/5e1eb281eda445d72701af2bd0280440da1ce896))
* 在合并结果中验证新增的版本声明 ([a0750ff](https://github.com/lidaixingchen/brutxui-vue3/commit/a0750ffca2d0ef5fe08cca399cc08164c582393b))
* 按实际发布输入选择并验证签发流程 ([0f374b0](https://github.com/lidaixingchen/brutxui-vue3/commit/0f374b07f30f771a08fd3e199f1c18ad650e47b8))
* 将共享锁安装器纳入浏览器成本检查 ([f124f5e](https://github.com/lidaixingchen/brutxui-vue3/commit/f124f5edc7010d52c87824035ee26fbe011c09a1))
* **docs:** 验证文档路由与构建产物的语言切换 ([3122413](https://github.com/lidaixingchen/brutxui-vue3/commit/31224137c983ada563ff480f1a9639cf371e26bd))
* 统一检查作业的选择与结果判定 ([eb362ed](https://github.com/lidaixingchen/brutxui-vue3/commit/eb362eda847c14c7983452af86717be9e2d5b280))
* **deps:** 升级 pnpm 安装 Action ([e6e62a9](https://github.com/lidaixingchen/brutxui-vue3/commit/e6e62a9d67a19258721ae8ff5361560041fab80d))
* **deps:** 升级官方 Actions 依赖 ([a0301fe](https://github.com/lidaixingchen/brutxui-vue3/commit/a0301fe31f86066fb8694ec6adf02f38ebf5affa))
* 精简覆盖率汇总与缓存搬运 ([ae6b58d](https://github.com/lidaixingchen/brutxui-vue3/commit/ae6b58d3f5f4e0a428bc403cb528d8f04a8051fb))
* 统一 Node 22 测试运行时 ([805efb7](https://github.com/lidaixingchen/brutxui-vue3/commit/805efb71a9eb95aa2c3db061b81a7eae4ff3c702))
* 并行质量检查并复用文档构建产物 ([98c29eb](https://github.com/lidaixingchen/brutxui-vue3/commit/98c29eb21736b466904abf12b6c7f904202fc173))

## [0.11.4](https://github.com/lidaixingchen/brutxui-vue3/compare/v0.11.3...v0.11.4) - 2026-11-01

### 0.11.4 升级迁移

UI 包 `brutx-ui-vue` 与 CLI 包 `brutx-vue` 同步使用 `0.11.4`。本轮包含以下主题、状态与首帧行为调整，升级时应按实际使用方式迁移。

#### 自定义主题高亮色

**影响范围**：手工构造完整 `ThemeTokens` 对象的工具，以及覆盖集合选项高亮颜色的自定义主题。内置主题预设已提供新增字段。

**变更原因**：集合选项使用独立的背景、前景色对，使鼠标当前项与键盘焦点在亮暗主题中保持清晰。

升级前，自定义主题仅包含既有字段：

```ts
const tokens = { ...customTokens }
```

升级后，完整对象补齐两项高亮令牌；以下示例复用自定义主题的强调色对：

```ts
const tokens = {
  ...customTokens,
  itemHighlight: customTokens.accent,
  itemHighlightForeground: customTokens.accentForeground,
}
```

直接覆盖 CSS 变量时，升级前的强调色仍控制原有强调区域：

```css
.theme-custom {
  --brutal-accent: var(--app-accent);
  --brutal-accent-foreground: var(--app-accent-foreground);
}
```

升级后，集合选项的高亮色单独配置：

```css
.theme-custom {
  --brutal-accent: var(--app-accent);
  --brutal-accent-foreground: var(--app-accent-foreground);
  --brutal-item-highlight: var(--app-accent);
  --brutal-item-highlight-foreground: var(--app-accent-foreground);
}
```

**自动迁移可行性**：可以为完整令牌对象和自定义 CSS 主题批量补齐字段；具体色值需结合各主题的前景对比度审查。

#### 集合选项样式

**影响范围**：Select、Command、Combobox、Cascader、TreeSelect、TreeView、Transfer 与 DropdownMenu 的自定义选项行样式。值绑定和选择事件沿用各组件原有契约。

**变更原因**：当前项高亮、业务选中与键盘可见焦点分别表达，交互期间保持行位置、字重、边框宽度和投影稳定。

升级前，应用可能按旧高亮色和交互字重覆盖 CommandItem：

```vue
<CommandItem value="settings" class="data-[highlighted]:bg-brutal-secondary data-[highlighted]:font-black">
  设置
</CommandItem>
```

升级后，使用配对的集合高亮令牌，字重由普通行样式统一提供：

```vue
<CommandItem value="settings" class="data-[highlighted]:bg-brutal-item-highlight data-[highlighted]:text-brutal-item-highlight-foreground">
  设置
</CommandItem>
```

自定义焦点样式应同时考虑真实焦点的 `:focus-visible` 与虚拟焦点的 `data-focus-visible`。业务选中状态仍依据各原语的选中属性和独立标记判断。CLI 源码安装用户通过 `brutx-vue update` 审查组件及共享依赖的差异。

**自动迁移可行性**：可以统一替换已知高亮类；自定义位移、字重、选中判断和焦点选择器需要人工审查。

#### Countdown 首帧与 Calendar 语言

**影响范围**：Countdown 自定义默认插槽，以及依赖 Calendar 默认语言的页面。

**变更原因**：Countdown 在挂载后按当前时钟计算剩余时间，首帧显示占位状态；Calendar 默认沿用提供的语言包。

Countdown 升级前，自定义插槽直接展示数值：

```vue
<Countdown :value="targetTime" v-slot="{ remaining }">
  {{ remaining }}
</Countdown>
```

升级后，通过 `isReady` 区分占位状态和已计算值：

```vue
<Countdown :value="targetTime" v-slot="{ remaining, isReady }">
  {{ isReady ? remaining : '正在准备倒计时' }}
</Countdown>
```

Calendar 升级前，页面可能直接依赖默认语言：

```vue
<Calendar v-model="date" />
```

需要固定中文的页面在升级后显式指定语言：

```vue
<Calendar v-model="date" locale="zh-CN" />
```

**自动迁移可行性**：Calendar 的固定语言可以批量补充；Countdown 的占位文案与业务数值分支需要按页面语义审查。

#### 开发环境

仓库开发和构建要求 Node.js `^22.13.0 || ^24.0.0 || >=26.0.0`。维护本仓库的开发与发布流水线时，按该范围选择运行时并重新安装依赖。

完整指南：[公开 API 迁移指南](https://github.com/lidaixingchen/brutxui-vue3/blob/v0.11.4/docs/guides/API_MIGRATION.md)。

### ⚠️ Breaking Changes

* **ui:** 统一集合选项状态与焦点反馈 ([d3e4818](https://github.com/lidaixingchen/brutxui-vue3/commit/d3e48182dc4f22be8075f807262feacacb035ca3))
* **theme:** 新增集合选项高亮色对 ([d82eb96](https://github.com/lidaixingchen/brutxui-vue3/commit/d82eb96ea22920b50e6d8d2ae4a9f1f4a59ca440))
* **ui:** 完善组件水合与层级覆盖 ([51929d3](https://github.com/lidaixingchen/brutxui-vue3/commit/51929d39db14f005c4598f38bdb1663abe911fa8))
* **deps:** 修复依赖安全告警并升级发布工具链 (#119) ([36e9c83](https://github.com/lidaixingchen/brutxui-vue3/commit/36e9c830995f043cfbfcc9526cc9ce572366361e))
* **deps:** 修复依赖安全告警并升级发布工具链 ([789a88c](https://github.com/lidaixingchen/brutxui-vue3/commit/789a88ca42b42eca470f08b561ee1f0c34770c1b))

### ✨ Features

* **sketchy-chart:** 重构数据契约、等价数据表与全通道读数交互 ([5426af2](https://github.com/lidaixingchen/brutxui-vue3/commit/5426af2a86658fe137e2a598a2b368f0a068864b))
* **slider:** 扩展无障碍外部标签与自定义可读值格式化 ([4345a03](https://github.com/lidaixingchen/brutxui-vue3/commit/4345a03f6e353d6398e43e49a71ea3be627fdf72))
* **tabs:** 解耦 Tabs 内容区外壳并完善公开类型分发契约 ([c75297a](https://github.com/lidaixingchen/brutxui-vue3/commit/c75297afe216258e8f7b1bd1a2850aa55788d208))
* **accordion:** 重塑折叠面板视觉层级、消除展开布局跳动并解耦分隔线 ([35ad2a5](https://github.com/lidaixingchen/brutxui-vue3/commit/35ad2a566c37a04915e2f3fdd01182683809a552))

### ♻️ Code Refactoring

* **ci:** 合并工作流工具与交付文件清理 (#118) ([5e5cd27](https://github.com/lidaixingchen/brutxui-vue3/commit/5e5cd27426c9b8b308e7e412547f76f73bc2e1c3))
* **ci:** 收敛门禁工具与分发解析 ([4b53a86](https://github.com/lidaixingchen/brutxui-vue3/commit/4b53a86b7370e08a43a5c252561118d5d36c83e1))
* **ci:** 精简消费者产物验收回执 ([690e6e6](https://github.com/lidaixingchen/brutxui-vue3/commit/690e6e63e4e838d49350ecd1d0ea537ae60f62ba))
* **ci:** 收敛生成与语义门禁 ([42f740a](https://github.com/lidaixingchen/brutxui-vue3/commit/42f740a3387fa388bc4c6c0540e3d24a8844d28a))

### 🐛 Bug Fixes

* **ci:** 同步完整入口体积预算 ([1f76692](https://github.com/lidaixingchen/brutxui-vue3/commit/1f76692f3c3e4756dc2863d415613c53038f3796))
* **ci:** 使用源码解析组件自引用 ([614d9bc](https://github.com/lidaixingchen/brutxui-vue3/commit/614d9bc89a01bf4f54d124d853e853b148f74ee8))
* **ci:** 完善跨包类型检查与焦点测试 ([3297e90](https://github.com/lidaixingchen/brutxui-vue3/commit/3297e90df86c1b0dbf7bb9895f3b525808333f6b))
* **build:** 完善跨包类型检查与树节点交互回归 ([17e996d](https://github.com/lidaixingchen/brutxui-vue3/commit/17e996da7d287f3bf11fb27571d0977247dc8537))
* **docs:** 优化评分轮播与图片底栏排版 ([89aab39](https://github.com/lidaixingchen/brutxui-vue3/commit/89aab395819b9581a937470393506cfbdb43b8a8))
* **ui:** 完善窄屏布局与主题状态呈现 ([bab5fd5](https://github.com/lidaixingchen/brutxui-vue3/commit/bab5fd557ebb7152a82b5f228b52014207a39968))
* **ui:** 统一组合框触发器悬浮样式 ([d456733](https://github.com/lidaixingchen/brutxui-vue3/commit/d4567331395c784db3f39b6a481c11713d992eab))
* **ui:** 同步颜色选择器清除按钮位移 ([b298984](https://github.com/lidaixingchen/brutxui-vue3/commit/b298984b6566293a4b8d0eafae1975c657a9e57f))
* **docs:** 强化 API 面板色块层级 ([e736a94](https://github.com/lidaixingchen/brutxui-vue3/commit/e736a94808e0de165987edfc78a87dcffe9c2966))
* **docs:** 修复 API 分类栏按压位移与边框叠加 ([4a1e98c](https://github.com/lidaixingchen/brutxui-vue3/commit/4a1e98cc8914af53325ad48e83c770c13388d034))
* **docs:** 修复安装页签阴影重叠 ([4e4bf52](https://github.com/lidaixingchen/brutxui-vue3/commit/4e4bf525d073c2b6fbe6d64cb3923b15329efbda))
* **ui:** 优化颜色选择器响应式双栏布局 ([650f27b](https://github.com/lidaixingchen/brutxui-vue3/commit/650f27bfafb8a63009d9fe2897a50c88b6b19693))
* **docs:** 修复文档表格宽度与滚动布局 ([11dd4b4](https://github.com/lidaixingchen/brutxui-vue3/commit/11dd4b409f27647dc6a41ab031c7793a9e82aebf))
* **docs:** 改善时间线日期文字可读性 ([73176c7](https://github.com/lidaixingchen/brutxui-vue3/commit/73176c78f9dc4d6815c5a4f7dd465084be8281a3))
* **ui:** 完善日期选择布局与状态前景 ([83ee71e](https://github.com/lidaixingchen/brutxui-vue3/commit/83ee71ec4cf2ffd1b8b83613f1df57c0e2548acd))
* **docs:** 完善组件示例的主题前景配色 ([c3bca5c](https://github.com/lidaixingchen/brutxui-vue3/commit/c3bca5c056d308b67874d8cbc9569ee49b6ffde0))
* **ui:** 完善确认操作布局与状态可读性 ([ae78f15](https://github.com/lidaixingchen/brutxui-vue3/commit/ae78f15bb7d04d4af5c3339947523ec8bae5303e))
* **docs:** 完善窄屏示例与主题配色 ([3a29069](https://github.com/lidaixingchen/brutxui-vue3/commit/3a29069b684fd4b5929a0ff18571696666b08e3c))
* **ui:** 改善组件布局与主题可读性 ([4d13e6a](https://github.com/lidaixingchen/brutxui-vue3/commit/4d13e6a6b53626d77f3afc8b4298906b861230a2))
* **docs:** 隔离预览排版并统一示例视觉 ([af7d6b2](https://github.com/lidaixingchen/brutxui-vue3/commit/af7d6b22ea429bc25d8baf903751f2670ec628ef))
* **ui:** 修复样式层级与窄屏组件布局 ([adb8c35](https://github.com/lidaixingchen/brutxui-vue3/commit/adb8c3568ed5090c6681da977ffd7e41c769ed34))
* **docs:** 统一组件示例的语义配色 ([869f725](https://github.com/lidaixingchen/brutxui-vue3/commit/869f72586d8d7dbe4329313274cb5fc297768f63))
* **ui:** 修复浮层布局与组件状态配色 ([9855461](https://github.com/lidaixingchen/brutxui-vue3/commit/9855461d69b33bb386cb601842b064d15393c448))
* **docs:** 改善窄屏组件示例展示布局 ([93220d8](https://github.com/lidaixingchen/brutxui-vue3/commit/93220d8267f2da38a32ddca284cc7b3c92c1eb86))
* **ui:** 修复区块文字对比度与推荐徽标布局 ([f12ee73](https://github.com/lidaixingchen/brutxui-vue3/commit/f12ee7319647c8652ecf7f05f2e407ef1e634edd))
* **ui:** 修复组件与文档的响应式视觉布局 ([03a8925](https://github.com/lidaixingchen/brutxui-vue3/commit/03a89253402ff549cb60570d4b2d7174ef352845))
* **ui:** 修复组件布局与主题视觉效果 ([4888f11](https://github.com/lidaixingchen/brutxui-vue3/commit/4888f11d2f4f1927748d68de16d2cc6911b7ea00))
* **ui:** 修复组件键盘导航与动态状态 ([0f9317c](https://github.com/lidaixingchen/brutxui-vue3/commit/0f9317cc5419e26c61f7d5bdc2e04d4f4f559fbc))
* **ui:** 修复组件动态状态与键盘交互 ([80f9de9](https://github.com/lidaixingchen/brutxui-vue3/commit/80f9de9e2b490a545454987b2a3ec4fd7ca6c425))
* **ui:** 修复组件视觉状态与浮层交互 ([8a782a2](https://github.com/lidaixingchen/brutxui-vue3/commit/8a782a22ca8b5ffcacff405c6d2d4bda7bdc73cd))
* 修复配置分发与异步状态一致性 (#121) ([a123b5e](https://github.com/lidaixingchen/brutxui-vue3/commit/a123b5eeafe667db79ed3770e0c767303fa2e41a))
* 完善别名解析与浏览器验证契约 ([0da9ad9](https://github.com/lidaixingchen/brutxui-vue3/commit/0da9ad9ed447895b28da183d59139916a5ae6e2b))
* 修复配置分发与异步状态一致性 ([b385b08](https://github.com/lidaixingchen/brutxui-vue3/commit/b385b08c3b86e30b5a6bec036037b9d86c57187a))
* 修复组件交互与分发发布缺陷 (#120) ([308ae54](https://github.com/lidaixingchen/brutxui-vue3/commit/308ae54f8a4702d403f6a2311e2e696b9f750273))
* 修复组件交互与分发发布缺陷 ([4c36e41](https://github.com/lidaixingchen/brutxui-vue3/commit/4c36e4161431c1c8988fb56cc8d9105b31613300))
* **ui:** 对齐样式审计与自动修复的例外值判断 ([0130f77](https://github.com/lidaixingchen/brutxui-vue3/commit/0130f771db82a9422e8b1ba5477537ef61bb7f09))
* **build:** 传递文档构建的平台环境变量 ([f29df84](https://github.com/lidaixingchen/brutxui-vue3/commit/f29df848099bad94fc55e3e2c4e2d3ee02bce3d0))
* **docs:** 完善API目录缓存更新与错误恢复 ([23458e6](https://github.com/lidaixingchen/brutxui-vue3/commit/23458e6ba31301baecb0ace2a298d4be5ee82ef8))
* **cli:** 修复依赖图解析与并发请求隔离 ([75ad115](https://github.com/lidaixingchen/brutxui-vue3/commit/75ad11554b4499ec5caf8d206b086e21fb9cf97f))
* **cli:** 完善响应体接收的超时与取消处理 ([af896f5](https://github.com/lidaixingchen/brutxui-vue3/commit/af896f5f9b3599402ae11c6c064712e434723f36))
* **cli:** 完善组件事务报告与更新快照复用 ([cf1184b](https://github.com/lidaixingchen/brutxui-vue3/commit/cf1184b38d83392a0218b479644147962d427b33))
* **ui:** 修复组件生命周期与派生状态同步 ([d465a9f](https://github.com/lidaixingchen/brutxui-vue3/commit/d465a9ff8c2b77e48e29ca39e83bfa4f16d98b3c))
* **docs:** 补齐图表手动安装依赖与复制说明 ([ad90da9](https://github.com/lidaixingchen/brutxui-vue3/commit/ad90da9f1ba6ead32971122254277978ec0a557b))
* **ui:** 统一饼图扇区绘制与读数命中范围 ([ebcf994](https://github.com/lidaixingchen/brutxui-vue3/commit/ebcf994d390a7c20a03ddde7803bbfe7de56a6fa))
* **docs:** 合并组件API排版与响应式布局修复 (#115) ([64943ff](https://github.com/lidaixingchen/brutxui-vue3/commit/64943ffb56ea6205c45ca542280137cebefc7cd7))
* **docs:** 支持类型代码区域键盘滚动 ([a4a02e1](https://github.com/lidaixingchen/brutxui-vue3/commit/a4a02e195a0980d29d71643818bc62b9dd42de15))
* **docs:** 完善文档表格与导航响应式布局 ([32c7a95](https://github.com/lidaixingchen/brutxui-vue3/commit/32c7a95b443bf114deedf787b969b3e4835c0c53))
* **docs:** 优化组件API主表与详情排版 ([9d59231](https://github.com/lidaixingchen/brutxui-vue3/commit/9d59231f2a37a98c2d7b721f1763e6b4476ffd9c))
* **docs:** 生成语义等价的API类型摘要 ([b4ac39d](https://github.com/lidaixingchen/brutxui-vue3/commit/b4ac39dc359db3e8630fc4f007fbd29bdcdfc975))
* **menu:** 采用环境检测模块获取 matchMedia 以保证 SSR 安全 ([df0834f](https://github.com/lidaixingchen/brutxui-vue3/commit/df0834fd1dcb7e58604af6a60daabebad152c320))
* **menu:** 完善 SubMenu 横向浮层过渡、上下文同步与无障碍支持 ([8cdb0c3](https://github.com/lidaixingchen/brutxui-vue3/commit/8cdb0c34e3ee8697ecb39851c84e4130908baa23))

### 📝 Documentation

* 同步0.11.4最终发布说明 ([a61288c](https://github.com/lidaixingchen/brutxui-vue3/commit/a61288c19f77fefcfc9cfa3c4b643d052de1f665))
* 同步0.11.4诊断报告验证说明 ([30f3fd0](https://github.com/lidaixingchen/brutxui-vue3/commit/30f3fd04f6393e3635476f38dcb6d601df2f64ce))
* 更新0.11.4发布说明与版本归档 ([4e72d0e](https://github.com/lidaixingchen/brutxui-vue3/commit/4e72d0e92955500ac6f2c1b5424d7fe4c1d1dad0))
* **ui:** 补充选择项交互调研报告与索引 ([5d1096f](https://github.com/lidaixingchen/brutxui-vue3/commit/5d1096f0e28edd32722210f3e7f4c06680b6d8e7))
* **ui:** 完成集合交互说明与方案归档 ([c4f4f20](https://github.com/lidaixingchen/brutxui-vue3/commit/c4f4f204aef970444b17c2f20e1c9cd30207ce93))
* **form:** 同步字段插槽绑定说明 ([9ea73cf](https://github.com/lidaixingchen/brutxui-vue3/commit/9ea73cf7d04324a37633515ab03fa43ee32ab654))
* **ci:** 清理工作流审计记录并统一操作说明 ([98f2394](https://github.com/lidaixingchen/brutxui-vue3/commit/98f239410f7a95eb97972f79b6bd6acd3511defd))
* **ci:** 记录门禁优化实测验收 ([662f82d](https://github.com/lidaixingchen/brutxui-vue3/commit/662f82d516fbac63cca9127dc90eb17e20bc453e))
* **ci:** 对齐静态契约命令职责 ([b403975](https://github.com/lidaixingchen/brutxui-vue3/commit/b403975a3af39b1b99bdc062123b5cb852bf57c8))
* **ci:** 保存工作流耗时与测试覆盖证据 ([e240c07](https://github.com/lidaixingchen/brutxui-vue3/commit/e240c07191ad58ad85d3904d12c5f0676b16fb9a))
* **ci:** 记录门禁冗余与性能基线 ([7c7c4d8](https://github.com/lidaixingchen/brutxui-vue3/commit/7c7c4d83e5dd349fc057dea97c2ce84e2ef24670))
* **ui:** 补充图表数据契约与读数交互示例 ([032191f](https://github.com/lidaixingchen/brutxui-vue3/commit/032191f60e2c59ca6b987a83e998388b9e9f4b65))
* **sketchy-chart:** 补充图表读数原型、验收记录并归档数据契约方案 ([f1fdf03](https://github.com/lidaixingchen/brutxui-vue3/commit/f1fdf03d66098d3cb9605ff689c4516f86e8d6db))
* 同步 Tabs 与 Accordion 文档示例并归档视觉层级改造方案 ([078b410](https://github.com/lidaixingchen/brutxui-vue3/commit/078b410caad48b12787ec40ec44add9640bb3c84))

### ✅ Tests

* **release:** 同步0.11.4消费者安装锁文件 ([b0d06cc](https://github.com/lidaixingchen/brutxui-vue3/commit/b0d06ccf3dfd720482cbbdb4cfe992de03123ac6))
* **cli:** 稳定诊断报告文件输出验证 ([48f237c](https://github.com/lidaixingchen/brutxui-vue3/commit/48f237cfabaf6ed6142cacc88f63b51de74ba12c))
* **cli:** 验证集合组件与共享依赖升级 ([3daa68b](https://github.com/lidaixingchen/brutxui-vue3/commit/3daa68b9862037e55844da487f826adfdb6075be))
* **ui:** 按实际字宽构建浏览器布局场景 ([8ba02ad](https://github.com/lidaixingchen/brutxui-vue3/commit/8ba02adee682a17cef0fe880a8f251ad4d8722e1))
* **ui:** 同步安全升级后的成本测试依赖 ([20baad2](https://github.com/lidaixingchen/brutxui-vue3/commit/20baad2b5ffaf1014d6856b959822d6c8dbc5642))
* **release:** 验证主分支验收等待流程 ([6282349](https://github.com/lidaixingchen/brutxui-vue3/commit/628234983116a718ea0aa451e2293ea5c3173e39))
* **ci:** 精简任务图验证并核对生成输入 ([f3fe8b0](https://github.com/lidaixingchen/brutxui-vue3/commit/f3fe8b02978d05e98a751a720598faa94c13a757))
* **ui:** 配置 vitest 别名直连源码以支持独立测试与覆盖率采集 ([5bbfe26](https://github.com/lidaixingchen/brutxui-vue3/commit/5bbfe26caea92a8b1a26f76a6e23781d99feeed6))
* **release:** 同步0.11.3消费者锁文件 ([4f7f5b6](https://github.com/lidaixingchen/brutxui-vue3/commit/4f7f5b655f51f84d96b841296630561ea6344d71))

### ⚡ Performance

* **ui:** 复用图表布局与文本测量 ([d602dbd](https://github.com/lidaixingchen/brutxui-vue3/commit/d602dbd46d03bd6c7cb62b2d6251d85eb0016828))
* **registry:** 复用编译会话的AST依赖分析 ([6beec49](https://github.com/lidaixingchen/brutxui-vue3/commit/6beec49bd6717b30d4ad3a463abed475c6c07f90))
* **ci:** 优化流水线关键路径并解除单测构建依赖 ([6ea7001](https://github.com/lidaixingchen/brutxui-vue3/commit/6ea70013c17ea464ab9eea8b4477c5b3b0c277dc))

### 🔧 CI

* 合并工作流门禁优化 (#116) ([90ffdb3](https://github.com/lidaixingchen/brutxui-vue3/commit/90ffdb349f82240b1bc1c0427785ae6fa0fcd6bd))
* 按构建领域恢复任务缓存 ([c2ab45f](https://github.com/lidaixingchen/brutxui-vue3/commit/c2ab45f1f10e918715576eaa6f9265a752af7189))
* 并行分片 UI 测试并汇总覆盖率 ([598b219](https://github.com/lidaixingchen/brutxui-vue3/commit/598b219cb3dfe51e0d62dfee4110c44667315758))
* **release:** 衔接同提交的主分支验收 ([51665b3](https://github.com/lidaixingchen/brutxui-vue3/commit/51665b3758da410e8d3f7afc6744f36523c5e56a))
* 对齐源码测试缓存与任务图检查范围 ([9f81857](https://github.com/lidaixingchen/brutxui-vue3/commit/9f81857779906aeb3ede0317b975a28d71efe327))
* 提供按提交范围的耗时复测入口 ([ab4f033](https://github.com/lidaixingchen/brutxui-vue3/commit/ab4f033d9f99cacc03520283f7fda8c9e0424ca0))
* 完善产物与站点的依赖闭包 ([8ecb63e](https://github.com/lidaixingchen/brutxui-vue3/commit/8ecb63ed014657d824e8ab03af3eccb8bab7f6b9))
* 优化任务依赖与变更领域调度 ([e286013](https://github.com/lidaixingchen/brutxui-vue3/commit/e286013e49a3070a8bee8643623dcdfdc648a170))
* 在 coverage 任务中补全组件索引与样式生成前置步骤 ([40b3e91](https://github.com/lidaixingchen/brutxui-vue3/commit/40b3e914daeb94a8b19150467a83a97f27f1fe9a))
* 将单测覆盖率提取为独立任务并校准流水线契约 ([b9e20f1](https://github.com/lidaixingchen/brutxui-vue3/commit/b9e20f153977a636ed722a33aaf68091fffa8be2))
* 增加门禁聚合任务并完善交互单测与过渡断言 ([eba49c8](https://github.com/lidaixingchen/brutxui-vue3/commit/eba49c85abc8866f38cfebcc4066bdaece8ce739))

### 🎨 Styles

* **tokens:** 迁移 border-brutal 至 @utility 并扩充嵌入式触发器视觉规范 ([e348448](https://github.com/lidaixingchen/brutxui-vue3/commit/e3484489600d5465ecb7f66d5af5fae381670480))

## [0.11.3](https://github.com/lidaixingchen/brutxui-vue3/compare/v0.11.2...v0.11.3) - 2026-09-28

### 0.11.3 升级迁移

本次按 patch 发布，包含以下公开 API 与默认视觉行为调整。

#### ⚠️ Breaking Change: 公开入口 — 测试夹具与内部辅助函数

**影响范围与原因**：测试夹具 DialogTestFixture、NestedDialogTestFixture、SelectTestFixture、VirtualScrollTestFixture，以及 useClearableSelection、useSelectableTrigger、useSelectionDisplayText、useTransferPanelSelection 收敛为内部实现。应用应使用公开组件或自行维护测试夹具和选择逻辑。

Before：
```ts
import { DialogTestFixture } from 'brutx-ui-vue'
```
After（由应用提供夹具文件）：
```ts
import DialogTestFixture from './fixtures/DialogTestFixture.vue'
```
**自动迁移可行性**：辅助函数没有一对一替代，需人工审查；组件 Props 改用 `InstanceType<typeof Button>['$props']` 推导。详见[公开 API 迁移指南](https://github.com/lidaixingchen/brutxui-vue3/blob/v0.11.3/docs/guides/API_MIGRATION.md)。

#### ⚠️ Breaking Change: Accordion — 标题与面板位置稳定

**影响范围与原因**：默认及 interactive 变体采用底色、阴影和展开动画反馈，保持标题与边框对齐。

Before / After（调用方式保持一致，接受新的位置稳定行为）：
```vue
<AccordionItem value="details"><AccordionTrigger>详情</AccordionTrigger><AccordionContent>内容</AccordionContent></AccordionItem>
```
**自动迁移可行性**：无需 API 替换；定制位移样式需人工复核。

#### ⚠️ Breaking Change: Breadcrumb — 实体标签

**影响范围与原因**：默认链接具有完整边框、底色与硬阴影，按压时文字与框整体移动。

Before / After（调用方式保持一致，接受实体标签外观）：
```vue
<BreadcrumbLink href="/components">组件</BreadcrumbLink>
```
**自动迁移可行性**：无需 API 替换；布局和视觉快照需人工复核。

#### ⚠️ Breaking Change: TableHead — 继承表头配色

**影响范围与原因**：单元格默认继承 TableHeader，确保整行底纹一致。需要保留独立默认配色时显式指定 variant。

Before：
```vue
<TableHead>名称</TableHead>
```
After：
```vue
<TableHead variant="default">名称</TableHead>
```
**自动迁移可行性**：仅对需要独立配色的单元格添加属性。

#### ⚠️ Breaking Change: FormItem — 标签布局

**影响范围与原因**：FormItem 遵循 Form.labelPosition；默认 right 为左侧标签右对齐。保留上下布局时指定 top。

Before：
```vue
<Form><FormItem><FormLabel>名称</FormLabel><Input /></FormItem></Form>
```
After：
```vue
<Form label-position="top"><FormItem><FormLabel>名称</FormLabel><Input /></FormItem></Form>
```
**自动迁移可行性**：可对需要上下布局的 Form 添加属性。

#### ⚠️ Breaking Change: showDialog — 结构化终态

**影响范围与原因**：ShowDialogOptions 移除 onConfirm，返回句柄的 promise 统一携带 action 与可选 data。

Before：
```ts
showDialog({ title: '确认', onConfirm: () => console.log('确认') })
```
After：
```ts
const dialog = showDialog({ title: '确认' })
dialog.promise.then(result => {
    if (result.action === 'confirm') console.log('确认')
})
// 自定义确认操作通过句柄或 footer 的 close 回传终态。
dialog.close({ action: 'confirm' })
```
**自动迁移可行性**：需人工检查确认操作与终态分支，不能只重命名回调。

### ⚠️ Breaking Changes

* **docs:** 建立组件API生成展示体系并迁移双语文档 ([b69414b](https://github.com/lidaixingchen/brutxui-vue3/commit/b69414b7a4fe17a8bd20b937ffeb21e3afb1673f))
* **ui:** 完善折叠面板与面包屑交互 ([44832c9](https://github.com/lidaixingchen/brutxui-vue3/commit/44832c977c01bff0135ea5bc5e9f467bc59a53ce))
* **ui:** 改善表格状态与移动导航布局 ([6ed299b](https://github.com/lidaixingchen/brutxui-vue3/commit/6ed299b043ce3a2429b4021053d49d5ebbf1e357))
* **ui:** 完善表单布局与输入控件状态 ([28dbf36](https://github.com/lidaixingchen/brutxui-vue3/commit/28dbf36aeca3ea31b49124a0b80e8707acab9b14))
* **ui:** 对齐对话框结构化终态并为门面注入上下文自动捕获 ([4299097](https://github.com/lidaixingchen/brutxui-vue3/commit/42990970926b0b6b5797644fae1830d9e4e685cb))

### ✨ Features

* **docs:** 知识地图归档区方案主题收敛至最新5个并完善跨环境确定性排序 ([5b82e4c](https://github.com/lidaixingchen/brutxui-vue3/commit/5b82e4cfe7a3318984fd932f171a2bb259bc586c))
* **shared:** 增强内存文件系统跨平台语义与真实路径映射 ([e9c733a](https://github.com/lidaixingchen/brutxui-vue3/commit/e9c733a93ec1bf33b45c95faf3cb482fcc79a8b5))
* **shared:** 提供跨平台路径工具模块与双轨对称实现 ([9287937](https://github.com/lidaixingchen/brutxui-vue3/commit/92879376c0c0e910b29bdbd896515f1c314a57ec))
* **scripts:** 增强文档自愈引擎与命令有效性门禁 ([303d995](https://github.com/lidaixingchen/brutxui-vue3/commit/303d995a0decee156afb5e432ebba0193fc25b01))
* **ui:** 扩充国际化字典并对齐设计令牌回退基线 ([d399949](https://github.com/lidaixingchen/brutxui-vue3/commit/d399949994d373b52a051fbe54668b2d8bc8c900))
* **shared:** 增补 floating 语义层级令牌并同步全包设计令牌 ([b017784](https://github.com/lidaixingchen/brutxui-vue3/commit/b017784d2a15b05172fb9cef8235b0aa50eb09de))
* **ui/audio:** 落地单 realm 共享音频运行时与动态响应式启停 ([c649440](https://github.com/lidaixingchen/brutxui-vue3/commit/c649440428bff3a05bdc0f1ea352dd4cd7e8331c))
* **release:** 引入统一发布状态机协调器与双哈希不可变发布校验 ([4ffa1d9](https://github.com/lidaixingchen/brutxui-vue3/commit/4ffa1d9c4df9004cb9b05b8ea063da2dae134471))
* **cli:** 实现本地基线镜像持久化与确定性 3-way replay 合并 ([5e4a912](https://github.com/lidaixingchen/brutxui-vue3/commit/5e4a91230a0d00d4b822d651c13077df336993f6))
* **registry:** 支持版本化不可变快照元数据与 Canonical JSON 校验 ([c8120f9](https://github.com/lidaixingchen/brutxui-vue3/commit/c8120f903c1e0f79d45af3240d83844e4b93df5d))
* **ui:** 实现 SSR 应用级上下文隔离与主题安全水合 ([d8d2e56](https://github.com/lidaixingchen/brutxui-vue3/commit/d8d2e56d1b8825cce360940e9d87b8b42f24cded))
* **ui:** 补齐消费端类型测试门禁与主入口组合式函数导出守卫 ([fccbfd5](https://github.com/lidaixingchen/brutxui-vue3/commit/fccbfd598b2065570f4f21abd3ba4af7afc6c37c))
* **ui:** 新增 Statistic 与 Countdown 组件并完善国际化与元数据 ([4759f92](https://github.com/lidaixingchen/brutxui-vue3/commit/4759f9257692d4588468be1ed756e8f9d92b017c))
* **cli:** 支持初始化交互式令牌文件拆分与相对路径解析 ([b95f6d1](https://github.com/lidaixingchen/brutxui-vue3/commit/b95f6d12561efbf6e1e7ef76bb0a7733d9e73842))
* **cli:** 实现 CssTokenInjector 样式深模块并分离规划与执行接缝 ([1b37ba8](https://github.com/lidaixingchen/brutxui-vue3/commit/1b37ba8b5b31f9a58c2cfe8fd3476c1b2a0569c6))
* **cli:** 新增 Nuxt 框架配置语法深模块与词法状态机解析器 ([9198305](https://github.com/lidaixingchen/brutxui-vue3/commit/9198305013c1aa2dbeb36d55b2d64018990c4706))
* **cli:** 重构自愈引擎支持全景差异预览与四阶段原子调度 ([ef351a9](https://github.com/lidaixingchen/brutxui-vue3/commit/ef351a9e3f6fb9fef99e48f24c5763d770dab71b))
* **cli:** 命令服务层收敛至上下文门面并补充沙箱单测 ([ac17821](https://github.com/lidaixingchen/brutxui-vue3/commit/ac178211cd02bdc43edf7a4c1cacc3e583c7de43))
* **docs:** 实现方案自动归档与知识地图自愈引擎 ([8c2a848](https://github.com/lidaixingchen/brutxui-vue3/commit/8c2a848308f01db230c453b2229ab00c9894a881))

### ♻️ Code Refactoring

* **ui:** 收敛组合式函数内部状态只读视图并增强单例销毁 ([f910def](https://github.com/lidaixingchen/brutxui-vue3/commit/f910defb7c48595f01d30fb4c817b4dd059981ca))
* **ui:** 收敛反馈图表与日期选择组件模板样式计算 ([6aa1835](https://github.com/lidaixingchen/brutxui-vue3/commit/6aa1835db11c393e19b854ed5af2a28dbf77674d))
* **ui:** 收敛布局与导航类组件模板样式计算 ([ed4b6a2](https://github.com/lidaixingchen/brutxui-vue3/commit/ed4b6a28107057d3048729bf17f357ee78027be8))
* **ui:** 收敛表单与选择类组件模板样式计算 ([98673b4](https://github.com/lidaixingchen/brutxui-vue3/commit/98673b4de4b4a0651f95e79b3f2457accdf8a16f))
* **ui/data-table:** 引入 useDataTablePipeline 编排数据处理流 ([6593021](https://github.com/lidaixingchen/brutxui-vue3/commit/659302159b22fae46d332ccef68153cb48a1e72f))
* **ui/kanban:** 抽离看板纯操作函数并规范化移动控制器 ([da9ab08](https://github.com/lidaixingchen/brutxui-vue3/commit/da9ab08bced507e40cac667d28aa65898ff26815))
* **ui:** 提取 selection-value 统一空值与有效选择值判定 ([204ebd5](https://github.com/lidaixingchen/brutxui-vue3/commit/204ebd5e5ed1b889887cecfb4610ba795d6bf6a9))
* **tooling:** 收敛门禁职责与 CI 覆盖 ([936abf9](https://github.com/lidaixingchen/brutxui-vue3/commit/936abf9bbd0f61c01dcf7af74a15ae451aeb1262))
* **core:** 建立生成编排、显式 API 契约与按钮成本控制 ([553091e](https://github.com/lidaixingchen/brutxui-vue3/commit/553091ec0b53edf6f41e817e6f1c776f244b7fde))
* **cli:** 消除内部依赖泄露并实现纯结构文件系统契约 ([e6115d2](https://github.com/lidaixingchen/brutxui-vue3/commit/e6115d2f4df9ff520cf8c9432d5991bbc4944f6d))
* **scripts:** 契约与文档门禁接入调度引擎 ([bc76e44](https://github.com/lidaixingchen/brutxui-vue3/commit/bc76e44e3446f61e1208133852e9d3f63bb441d5))
* **scripts:** 抽取门禁调度引擎深模块与配套测试 ([c4168b0](https://github.com/lidaixingchen/brutxui-vue3/commit/c4168b08d39b55cd730ae85d51b38f6cbb04e52a))
* **cli:** 实现令牌本地自治生成并切断门禁对 UI 的跨包依赖 ([2893414](https://github.com/lidaixingchen/brutxui-vue3/commit/289341437f7867a9a80887328502c61f85ff34a5))
* **ui:** 消除生成脚本对 CLI 的跨包写并清理寄生编译器 ([0b55443](https://github.com/lidaixingchen/brutxui-vue3/commit/0b554430415a88d85c95a3ac15ddbd6c09418fa2))
* **shared:** 下沉设计令牌纯计算编译器深模块 ([fab20e6](https://github.com/lidaixingchen/brutxui-vue3/commit/fab20e67dc64924c8c67d0063c1434e4fe232e87))
* **cli:** 将add与update命令收敛为薄终端适配器 ([844b526](https://github.com/lidaixingchen/brutxui-vue3/commit/844b526739b15b45d874646e3bcf2b2ba5a4432d))
* **cli:** 构建Plan-Execute组件变更编排引擎 ([ba52243](https://github.com/lidaixingchen/brutxui-vue3/commit/ba52243ba0385255170dde926c0f7b8be10bb0aa))
* **ui:** 深化命令式宿主控制器与生命周期管理 ([b6f516c](https://github.com/lidaixingchen/brutxui-vue3/commit/b6f516cca181d90c442addb8c6f9fb01890057f7))
* **ui:** 规范化复合区块变体与测试覆盖 ([3e20490](https://github.com/lidaixingchen/brutxui-vue3/commit/3e20490cf169a1d33a1a7f732f60adf26684c64d))
* **cli:** 引入 jsonc-parser 保护代码片段注释并接入事务落盘 ([071cebb](https://github.com/lidaixingchen/brutxui-vue3/commit/071cebb69ab1730d779cffeb01dd5ef92d23c846))
* **cli:** 重构 init-service 与 tailwind-rules 消除双重手写实现 ([dc334b5](https://github.com/lidaixingchen/brutxui-vue3/commit/dc334b5a31f6e25b2a3cec05d41712b35c88971f))
* **cli:** 迁移诊断规则至纯声明式PlanFix动作原语 ([e0c8a41](https://github.com/lidaixingchen/brutxui-vue3/commit/e0c8a4123f9b2be8cdf4e7631fc55a1f75fa8706))
* **cli:** 抽取环境探测与组件扫描专职模块并升级上下文门面 ([6e59987](https://github.com/lidaixingchen/brutxui-vue3/commit/6e599878602f246ca598d52a627d7dd5e8da5978))
* **cli:** 迁移上层命令与服务至 RegistryClient ([e683ee1](https://github.com/lidaixingchen/brutxui-vue3/commit/e683ee13a42f9e2e5dd950fee391979c7bf68ac3))
* **cli:** 重构注册表客户端深模块与只读契约 ([ec9843a](https://github.com/lidaixingchen/brutxui-vue3/commit/ec9843aab085beee11f21861516acd7bedf688d6))

### 🐛 Bug Fixes

* **docs:** 修正函数式API文档校验与提取测试初始化 ([82a7562](https://github.com/lidaixingchen/brutxui-vue3/commit/82a7562bc1cefd89b341bbbb2fda62dd9681db65))
* **ui:** 统一脚手架引擎内部路径为标准Posix格式 ([46a0e2c](https://github.com/lidaixingchen/brutxui-vue3/commit/46a0e2c9dd55ba5178da699e88501b572970a92c))
* **scripts:** 修复快照检查与短路径兼容性 ([aec5e6c](https://github.com/lidaixingchen/brutxui-vue3/commit/aec5e6c96d7188dd0db9dc38ecce9a866766545b))
* **cli:** 统一模块解析与诊断报告器跨平台路径处理 ([a079e6a](https://github.com/lidaixingchen/brutxui-vue3/commit/a079e6ac4c43a1bd355030e26fae5b05badfdf77))
* **ui:** 规范倒计时格式化正则字符类语法满足代码风格检查 ([3614b86](https://github.com/lidaixingchen/brutxui-vue3/commit/3614b86fc8b14904156a2f47f6e291152e4b3136))
* 修复代码扫描报告中的安全漏洞与回溯隐患 ([c1f39d2](https://github.com/lidaixingchen/brutxui-vue3/commit/c1f39d24928ea8dc246c9e67fbd83e45c6fceffd))
* **ui:** 恢复 z-index 常量自包含定义消除消费端模块缺失 ([4703885](https://github.com/lidaixingchen/brutxui-vue3/commit/470388525dfa7ecd90acd5a9ed8f1ff6c42e8482))
* **ui:** 规范组件结构合法性与可访问名称并对齐层叠令牌 ([2cfb519](https://github.com/lidaixingchen/brutxui-vue3/commit/2cfb51986b9f166380cfdbc2ef44fa148d968b3f))
* **ci:** 调整契约门禁执行顺序至构建物化完成之后 ([f02b56b](https://github.com/lidaixingchen/brutxui-vue3/commit/f02b56b67c2bf92292400a7898aea234f783db9e))
* **docs:** 移除组件总览 vp-raw 以恢复全局粗野主义表格样式 ([23e8f6d](https://github.com/lidaixingchen/brutxui-vue3/commit/23e8f6d458b95481394c1620cabb0fe92972a6e8))
* **core:** 修复跨平台路径大小写判定并清除文档死链 ([d7e90af](https://github.com/lidaixingchen/brutxui-vue3/commit/d7e90af4149d40f6590c889855b587c1e183f94f))
* **docs:** 隔离组件预览样式并同步主题实验室 ([644d857](https://github.com/lidaixingchen/brutxui-vue3/commit/644d857981307b457246a4b942b423b2e22d1e09))
* **ui:** 优化代码图表与复合组件视觉 ([2a6d3a6](https://github.com/lidaixingchen/brutxui-vue3/commit/2a6d3a6713bc200b1f49f7b7a6dacdb37ecd4724))
* **ui:** 修复浮层生命周期与消息可读性 ([7ab9b6a](https://github.com/lidaixingchen/brutxui-vue3/commit/7ab9b6a29cc5d0049109070bd5e8f1c45cc2902e))
* **ui:** 修复日期主题与树选择焦点状态 ([dcfa3cb](https://github.com/lidaixingchen/brutxui-vue3/commit/dcfa3cbf40ad6834869b7d1be7a5386937286a41))
* **theme:** 提升主题对比度并修复纹理类合并 ([7142054](https://github.com/lidaixingchen/brutxui-vue3/commit/7142054dc3565933b95e44ef3fb063cc33c28f8c))
* 修复生成锁异常链与基线恢复测试 ([7d30ca7](https://github.com/lidaixingchen/brutxui-vue3/commit/7d30ca7e31dac58c75c17c9d67e1535f7ffd5bb6))
* **ui:** 消除默认值魔法数字并导出集中式 z-index 层叠常量 ([55f9058](https://github.com/lidaixingchen/brutxui-vue3/commit/55f9058a8cd586717b62f7d6e51c4d60d2eed169))
* 修复通过状态携带自愈标记缺陷并补齐现行方案文档 ([17679a0](https://github.com/lidaixingchen/brutxui-vue3/commit/17679a0e746cacd31e9c0d237763a31c73118d2d))
* 隔离测试环境看板输出并修复跨包代码检查与测试断言 ([dd7f7bd](https://github.com/lidaixingchen/brutxui-vue3/commit/dd7f7bd667baf0e5f72d3b9ba5d54ee8a496b44f))
* **cli:** 为 FileTransaction 的 ensureDir 与 remove 补齐路径安全校验 ([4fb721c](https://github.com/lidaixingchen/brutxui-vue3/commit/4fb721ca95b0530d766f94657367d2b6d0db49c1))
* **ui:** 优化多层投影比例与警戒按钮文字对比 ([0331728](https://github.com/lidaixingchen/brutxui-vue3/commit/03317288b0dd631d4d7bbda818c7a6f72a1d14bb))
* **ui:** 修复 VirtualScroll 斑马纹背景显示 ([414dc02](https://github.com/lidaixingchen/brutxui-vue3/commit/414dc0292f3c1a15041a195edd3522ee14b475dc))
* **ui:** 保留按钮悬停时的多层投影 ([146e2f3](https://github.com/lidaixingchen/brutxui-vue3/commit/146e2f3068f8d8379fcdb2d910b958db4668b1d1))

### 📝 Documentation

* 完善组件API维护指南并归档改造方案 ([bee27f9](https://github.com/lidaixingchen/brutxui-vue3/commit/bee27f967ba7080d32c0b7420a3bb589067b37de))
* 归档测试质量治理方案并记录验收 ([0265b6f](https://github.com/lidaixingchen/brutxui-vue3/commit/0265b6fde2e84af699e61c35ce6eaeb91eb575cf))
* 清理根级领域词汇表 CONTEXT.md 并回归常青架构单一信源 ([d4d1605](https://github.com/lidaixingchen/brutxui-vue3/commit/d4d1605985ef28f1eef98311a7c3c547c5e89583))
* 同步根目录 README 至英文镜像并完善文档治理四象限契约 ([cc3e103](https://github.com/lidaixingchen/brutxui-vue3/commit/cc3e1031bb6e53b5b185b54b8d0ec0a841a988fe))
* 归档跨平台路径输入与解析一致性修复方案并同步知识地图 ([9e10d14](https://github.com/lidaixingchen/brutxui-vue3/commit/9e10d14ac9841e741f946b80e4f0a601e15650f3))
* **agents:** 完善任务入口与优先复用原则 ([3cc34da](https://github.com/lidaixingchen/brutxui-vue3/commit/3cc34da1360cb9d45f37ebc7b90c415c9b0ba005))
* **archive:** 统一历史方案归档状态并刷新知识地图 ([b383354](https://github.com/lidaixingchen/brutxui-vue3/commit/b3833547b1eac6306a3521d729485728ddedd5af))
* **agents:** 精简统一 AI 入口并校准协同技能与包导向 ([aa53007](https://github.com/lidaixingchen/brutxui-vue3/commit/aa53007bb936f780826b1c94bb6cd4317c6b634e))
* **site:** 补充受测代码示例并优化双语指引与部署门禁 ([31716cb](https://github.com/lidaixingchen/brutxui-vue3/commit/31716cbafa83132dfc085202d382ed4b5383b88d))
* **architecture:** 新增现行架构说明并校准工程指南 ([6cf09d8](https://github.com/lidaixingchen/brutxui-vue3/commit/6cf09d8e73423f65c1f554428f7c57ef7c8002b7))
* 归档组件库规范偏离与无障碍深度治理并同步知识地图 ([8a1f9bb](https://github.com/lidaixingchen/brutxui-vue3/commit/8a1f9bb6b6fc7881adebd119c1b51dfc30a9cb28))
* 归档CI工作流性能优化与去冗余方案并同步知识地图 ([c6ba942](https://github.com/lidaixingchen/brutxui-vue3/commit/c6ba9427d640e8960591564cbd8b72ad74fe7d82))
* **guide:** 规范贡献指南脚手架门禁并清空历史迁移正文 ([7cb4be8](https://github.com/lidaixingchen/brutxui-vue3/commit/7cb4be84e26b61a77b71a8ef55de86b3287e07df))
* **guide:** 更新图表组件体系、设计令牌预设与全量国际化索引 ([a0ad4ae](https://github.com/lidaixingchen/brutxui-vue3/commit/a0ad4aea7a92172711db79a87b482eecf2122984))
* **guide:** 重构最佳实践体系并对齐最新 API 契约 ([8e54847](https://github.com/lidaixingchen/brutxui-vue3/commit/8e548470ff34f8e053219be3016c01e47e91b85f))
* **cli:** 补齐中英文 CLI 命令参数与错误排查手册 ([be69674](https://github.com/lidaixingchen/brutxui-vue3/commit/be69674bf8066eec0891108fe21a17f8d6a8127c))
* **guide:** 修正起步安装导入路径与 Tailwind v4 编译配置 ([a9a160b](https://github.com/lidaixingchen/brutxui-vue3/commit/a9a160b3e2c45827f1869210524adfeb2b5eb77e))
* **guide:** 新增中英文供应链安全指南与侧边栏配置 ([b94066b](https://github.com/lidaixingchen/brutxui-vue3/commit/b94066b23cb992f27ccb1b950e22642c4b0f5cd5))
* 抽离 AI 技能维护规范至 skills/README.md ([0d7aaa6](https://github.com/lidaixingchen/brutxui-vue3/commit/0d7aaa635b50b982b5d2cb98eb6d674cb75b12dc))
* **ui:** 归档组件状态与音频资源深化方案并更新验收报告 ([a471c65](https://github.com/lidaixingchen/brutxui-vue3/commit/a471c655e692b992b06d1bf11461a51efbeb6ca8))
* 归档架构交付契约第三批修复并同步知识地图 ([d1f6133](https://github.com/lidaixingchen/brutxui-vue3/commit/d1f6133d2d44ac616b812edb7b1647ac10edaa55))
* 完成第三批架构交付验收与文档更新 ([e134164](https://github.com/lidaixingchen/brutxui-vue3/commit/e134164aaf3c081ce0590b0f70f8a7e3ce65cfc7))
* 归档第二批交付方案并更新发布架构与 CLI 指南 ([2a3af93](https://github.com/lidaixingchen/brutxui-vue3/commit/2a3af930937543f33721bc3ec8e81ae111faa0a1))
* 归档架构交付契约首批修复方案并同步知识地图 ([f1ee89c](https://github.com/lidaixingchen/brutxui-vue3/commit/f1ee89ca1b81ad0cf6574f0b82d0688c2f5f74cf))
* 更新门禁调度引擎常青架构与指令说明文档 ([ff426cb](https://github.com/lidaixingchen/brutxui-vue3/commit/ff426cbb259e4ebac2f6c2532e1beb6bf8a6b629))
* 归档工程门禁与巡检调度引擎收敛方案并同步知识地图 ([31d532d](https://github.com/lidaixingchen/brutxui-vue3/commit/31d532dbf0fe9ccf2d1b90162af4dfd720b0522c))
* **cli:** 归档CLI组件安装与变更编排引擎重构方案 ([43f272c](https://github.com/lidaixingchen/brutxui-vue3/commit/43f272c90241301698346a30db0b83c1d5e29886))
* 归档命令式宿主控制器与弹层调度栈重构并同步知识地图 ([cc311e7](https://github.com/lidaixingchen/brutxui-vue3/commit/cc311e73dfe4a633a9b6da68284712583b38924c))
* 归档系统演进与存量任务收敛方案并同步知识地图 ([f196416](https://github.com/lidaixingchen/brutxui-vue3/commit/f1964166ae75ba5d061891a47f5e77be880b5642))
* 交付组件动态 API 元数据并规范化 Statistic 与 Countdown 使用文档 ([372ba03](https://github.com/lidaixingchen/brutxui-vue3/commit/372ba03c1740b6538e87d8dd09e4096fd2cee797))
* **cli:** 归档 CLI代码修改与配置注入深模块重构方案并同步知识地图 ([bd4691e](https://github.com/lidaixingchen/brutxui-vue3/commit/bd4691ea220f1799af053415653d7bb338395a66))
* **cli:** 归档CLI诊断自愈纯声明式方案与差异预览重构并同步知识地图 ([25fda9d](https://github.com/lidaixingchen/brutxui-vue3/commit/25fda9dd9dda5e4f994fde01d46078ea334ebd36))
* **cli:** 归档CLI项目上下文深模块凝聚与辅助函数收敛方案 ([eaaf051](https://github.com/lidaixingchen/brutxui-vue3/commit/eaaf0515e2eebe09048f0c4139273f7ea6c67201))
* **cli:** 归档注册表深模块演进方案并同步知识地图 ([77cff5a](https://github.com/lidaixingchen/brutxui-vue3/commit/77cff5ac0b36beecdb097809916760db5d8d033e))
* 完善提交前归档闭环规范并精简 AGENTS 指针 ([97cd014](https://github.com/lidaixingchen/brutxui-vue3/commit/97cd01496a652624cada84d47b5c3982e393098a))
* **core:** 归档已结项方案并声明式同步知识地图 ([2f6efe4](https://github.com/lidaixingchen/brutxui-vue3/commit/2f6efe472fba81e0b9ae35c435a3f0d328ab184a))
* **core:** 更新工程门禁重构方案状态为已完成 ([e4ab98c](https://github.com/lidaixingchen/brutxui-vue3/commit/e4ab98ca5f93c0cca95fed87069174321d49a95f))

### ✅ Tests

* **ui:** 完善交互测试与覆盖率门禁 ([906eaf8](https://github.com/lidaixingchen/brutxui-vue3/commit/906eaf86b70d16e5ef0ea649688911a10215eebd))
* **testing:** 引入真实消费者矩阵与 Chromium 浏览器回归测试套件 ([1c7f696](https://github.com/lidaixingchen/brutxui-vue3/commit/1c7f69656da3a90c1a0b9b3696f547ff34f546ad))
* **cli:** 补充变更引擎VFS测试并更新命令契约断言 ([681629c](https://github.com/lidaixingchen/brutxui-vue3/commit/681629c1a5ad5a864e8fa7654b360c93918e6f53))
* **cli:** 补齐声明式自愈与碰撞拦截测试套件 ([106a9e7](https://github.com/lidaixingchen/brutxui-vue3/commit/106a9e76d2a1d8ca143e1238a411d346737845aa))
* **cli:** 重构注册表单测套件并补齐测试覆盖 ([401ee30](https://github.com/lidaixingchen/brutxui-vue3/commit/401ee3021532dd85ac2e571627cc0558d5ec9c70))

### ⚡ Performance

* **shared:** 增加模块解析器路径缓存并优化跨平台构建任务契约 ([b9f9885](https://github.com/lidaixingchen/brutxui-vue3/commit/b9f9885fbb74d722ca11c86882052c11dc4d218a))

### 📦 Build

* **docs:** 接通API生成任务与开发监听检查 ([b8d5fdc](https://github.com/lidaixingchen/brutxui-vue3/commit/b8d5fdc82e52a694b577f789e41a098d84e382c6))
* 补齐 Turbo 任务依赖拓扑并新增排他并发生成锁 ([f0c415b](https://github.com/lidaixingchen/brutxui-vue3/commit/f0c415beb0ae77078ad794d90c9a1ae98c4986dd))

### 🔧 CI

* 豁免自动化提交的 PR commitlint 校验 ([76655d3](https://github.com/lidaixingchen/brutxui-vue3/commit/76655d3340ef52115162cd17d023ae942401fccc))
* **deps:** bump pnpm/action-setup to 6.1.0 ([bc2c052](https://github.com/lidaixingchen/brutxui-vue3/commit/bc2c052be871bb91496bcda5cb4be293a36db7a8))
* 优化工作流任务拓扑与缓存机制并对齐门禁契约 ([830c17d](https://github.com/lidaixingchen/brutxui-vue3/commit/830c17d084d898d5db8a0b7921907f2829812f47))
* **release:** 规范化 GitHub Release 说明提取与发版工作流 ([5b77c53](https://github.com/lidaixingchen/brutxui-vue3/commit/5b77c530b4444a6e9c1a41a68f1d64e99b012441))

## 归档版本

> 以下版本已归档至 [apps/docs/changelog/](apps/docs/changelog/)，点击版本号查看完整变更记录：

* **[0.11.2](apps/docs/changelog/v0.11.2.md)** - 2026-09-09
* **[0.11.1](apps/docs/changelog/v0.11.1.md)** - 2026-08-24
* **[0.11.0](apps/docs/changelog/v0.11.0.md)** - 2026-08-19
* **[0.10.2](apps/docs/changelog/v0.10.2.md)** - 2026-08-13
* **[0.10.1](apps/docs/changelog/v0.10.1.md)** - 2026-08-11
* **[0.10.0](apps/docs/changelog/v0.10.0.md)** - 2026-08-11
* **[0.9.12](apps/docs/changelog/v0.9.12.md)** - 2026-08-09
* **[0.9.11](apps/docs/changelog/v0.9.11.md)** - 2026-08-08
* **[0.9.10](apps/docs/changelog/v0.9.10.md)** - 2026-08-07
* **[0.9.9](apps/docs/changelog/v0.9.9.md)** - 2026-08-05
* **[0.9.8](apps/docs/changelog/v0.9.8.md)** - 2026-08-05
* **[0.9.7](apps/docs/changelog/v0.9.7.md)** - 2026-08-04
* **[0.9.6](apps/docs/changelog/v0.9.6.md)** - 2026-07-27
* **[0.9.5](apps/docs/changelog/v0.9.5.md)** - 2026-07-18
* **[0.9.4](apps/docs/changelog/v0.9.4.md)** - 2026-07-12
* **[0.9.3](apps/docs/changelog/v0.9.3.md)** - 2026-07-09
* **[0.9.2](apps/docs/changelog/v0.9.2.md)** - 2026-07-08
* **[0.9.1](apps/docs/changelog/v0.9.1.md)** - 2026-07-06
* **[0.9.0](apps/docs/changelog/v0.9.0.md)** - 2026-07-03
* **[0.8.2](apps/docs/changelog/v0.8.2.md)** - 2026-06-30
* **[0.8.1](apps/docs/changelog/v0.8.1.md)** - 2026-06-30
* **[0.8.0](apps/docs/changelog/v0.8.0.md)** - 2026-06-29
* **[0.7.8](apps/docs/changelog/v0.7.8.md)** - 2026-06-28
* **[0.7.7](apps/docs/changelog/v0.7.7.md)** - 2026-06-28
* **[0.7.6](apps/docs/changelog/v0.7.6.md)** - 2026-06-28
* **[0.7.5](apps/docs/changelog/v0.7.5.md)** - 2026-06-27
* **[0.7.4](apps/docs/changelog/v0.7.4.md)** - 2026-06-27
* **[0.7.3](apps/docs/changelog/v0.7.3.md)** - 2026-06-27
* **[0.7.2](apps/docs/changelog/v0.7.2.md)** - 2026-06-26
* **[0.7.1](apps/docs/changelog/v0.7.1.md)** - 2026-06-26
* **[0.7.0](apps/docs/changelog/v0.7.0.md)** - 2026-06-26
* **[0.6.8](apps/docs/changelog/v0.6.8.md)** - 2026-06-25
* **[0.6.7](apps/docs/changelog/v0.6.7.md)** - 2026-06-10
* **[0.6.6](apps/docs/changelog/v0.6.6.md)** - 2026-06-09
* **[0.6.5](apps/docs/changelog/v0.6.5.md)** - 2026-06-08
* **[0.6.4](apps/docs/changelog/v0.6.4.md)** - 2026-06-07
* **[0.6.3](apps/docs/changelog/v0.6.3.md)** - 2026-06-06
* **[0.6.2](apps/docs/changelog/v0.6.2.md)** - 2026-06-05
* **[0.6.1](apps/docs/changelog/v0.6.1.md)** - 2026-06-05
* **[0.6.0](apps/docs/changelog/v0.6.0.md)** - 2026-06-04
* **[0.5.7](apps/docs/changelog/v0.5.7.md)** - 2026-06-03
* **[0.5.6](apps/docs/changelog/v0.5.6.md)** - 2026-06-03
* **[0.5.5](apps/docs/changelog/v0.5.5.md)** - 2026-06-02
* **[0.5.4](apps/docs/changelog/v0.5.4.md)** - 2026-06-02
* **[0.5.3](apps/docs/changelog/v0.5.3.md)** - 2026-06-01
* **[0.5.2](apps/docs/changelog/v0.5.2.md)** - 2026-06-01
* **[0.5.1](apps/docs/changelog/v0.5.1.md)** - 2026-05-31
* **[0.5.0](apps/docs/changelog/v0.5.0.md)** - 2026-05-31
* **[0.4.1](apps/docs/changelog/v0.4.1.md)** - 2026-05-30
* **[0.4.0](apps/docs/changelog/v0.4.0.md)** - 2026-05-30
* **[0.3.1](apps/docs/changelog/v0.3.1.md)** - 2026-05-29
* **[0.3.0](apps/docs/changelog/v0.3.0.md)** - 2026-05-29
* **[0.2.2](apps/docs/changelog/v0.2.2.md)** - 2026-05-28
* **[0.2.1](apps/docs/changelog/v0.2.1.md)** - 2026-05-28
* **[0.2.0](apps/docs/changelog/v0.2.0.md)** - 2026-05-28
* **[0.1.1](apps/docs/changelog/v0.1.1.md)** - 2026-05-27
* **[0.1.0](apps/docs/changelog/v0.1.0.md)** - 2026-05-26

