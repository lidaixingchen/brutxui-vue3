# brutx-ui-vue

## 0.12.0

### Minor Changes

- 202e174: DataTable 由父组件确认受控的每页条数。筛选状态支持等值回写，只在内容变化时发出 `filter`。
  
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
- 2b54f22: 无限滚动会随目标元素变化重新观察，旧请求的回报只影响对应的加载。组合式函数的 `isLoading` 现在是只读状态。原先直接写入 `isLoading.value = false` 的调用方请使用 `resetLoading()`，它会结束加载并复查当前目标。暂停自动加载时使用 `disabled` 选项。
- 2758e6b: `useLocale().locale` 提供深只读视图，保护默认语言包和上层组件提供的文案。此前直接修改 `locale.value` 嵌套字段的调用方，应在上层组件的 `setup` 中通过从 `brutx-ui-vue` 导入的 `provideLocale` 提供语言包，并使用 `brutx-ui-vue/locales` 的 `mergeLocale` 合并覆盖内容。动态更新时替换提供方持有的语言包 ref 的值。
- 47d9497: 完善 Switch 的实心滑钮、状态标签和原生表单交互。外框与硬阴影保持固定，支持自定义状态标签、可见 Label 命名、表单提交、必填校验与重置。
  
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
- 65b50fb: 修复 Toast 的离场结算和同类提示合并，统一队列的资源释放方式。
  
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
- 34f17b1: 修复多应用的命令式浮层归属，并校正表单重置、数值步进、树交互及虚拟滚动事件。
  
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
- 573f21e: 统一命令式浮层和运行时清理的公开入口，并将 Form 的 vee-validate 最低版本提高到 4.15.1。
  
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

### Patch Changes

- a422f9f: 修复 Alert 长标题、连续字符和链接描述的断行，保留完整文本及关闭按钮的独立操作区域，并使带图标布局中的关闭按钮保持自身尺寸和定位。
- fe34705: 轮播会随所属页面的可见性暂停与恢复自动播放，进度、手动停播和末页状态保持一致。
- 4327a86: 修复复制按钮和代码块的反馈竞态。界面只展示最近发起的复制结果，成功和失败反馈分别到期后均恢复默认状态。
- 3696d15: 提升代码块文件名在亮色、暗色及自定义主题中的对比度。
- aa18bb5: 统一受控绑定的组件声明与公开类型。SelectProps 包含字符串 modelValue，DatePicker、DateTimePicker、WeekPicker、MonthPicker 和 YearPicker 的 Props 与 Emits 包含布尔型 open 和 update:open。
- 293a0ec: 统一 Checkbox、Select、Combobox、Cascader、TreeSelect、ColorPicker、DatePicker 和 DateTimePicker 的无障碍名称优先级，支持可见 Label 与显式名称关联，并同步 Popover 触发器标识及弹层引用。
- ab860de: 修复倒计时结束前提前显示零秒的问题，毫秒读数与完成事件继续使用实际剩余时间。
- 8d57df3: DataTable 标题和描述支持长文案换行，保持窄视口下的布局稳定。
- b106642: 修复日期系列选择器清除后的键盘焦点恢复、触发器与清除按钮的位移对齐，以及只读范围选择器的 Tab 导航。
- bd956d7: 修复 DatePicker 与 DateTimePicker 清除按钮在悬停和按压时的相对位置偏移，使清除动作与触发器共享外壳位移，并保留焦点与禁用反馈。
- 00a467c: 日期范围面板仅在父组件写回当前预览时继续选择。单日期、日期范围和日期时间面板跟随外部日期跨月更新，四种日历面板的月份、星期及日期的可访问名称跟随语言切换。
- 0b1a538: 修复 Select 长选项在窄屏下撑大弹层，以及长 Tooltip 超出可用视口的问题。浮层按原语提供的可用空间限制尺寸，保留文本名称、选择交互与内部滚动。
- c58aa49: 修复原生表单重置后立即校验或提交时读取旧字段值的问题。显式校验会显示重置后初值的错误，重置前启动的校验保留调用结果并停止更新表单状态。
- 14ebdc5: 修复父级表单字段挂载后，单独校验嵌套路径误报通过的问题。
- c7b1917: 修复表单滚动到可见错误字段和原生重置时的值同步。树视图在替换节点或懒加载后会重新应用当前查询，表格列筛选会按顺序应用同一轮交互中的多选和日期修改。
- ff018dc: 修复 Image 切换等价图片地址或恢复备用图时的加载状态，并统一预览显示与导航使用的列表索引。
- 5e79bca: 修复 Input、Textarea、HardcoreInput 的原生表单属性透传，使字段名、必填校验和标签关联作用于实际输入控件；修复 NumberInput 的无障碍名称透传，并补齐类型、回归测试与使用文档。
- a4199fc: 修复垂直 Menu 长标签横向溢出，使长文本在菜单项宽度内换行并保留完整无障碍名称。
- 574ca9b: 修复 Tooltip、DropdownMenu 主菜单及子菜单的局部主题继承，支持主题实时更新与面板令牌覆盖，并保持浮层重开时各作用域独立。
- 5b5e583: MessageBox 的无参关闭与服务端渲染返回 `{ action: 'cancel' }`，强制销毁与全局清理返回 `{ action: 'destroy' }`。已确认的结果在离场清理期间保留。
- a293e67: 修复全局 Message 长标题和描述的换行布局，保留完整内容与关闭操作。
- f4b2ca4: 修复嵌套模态弹窗的点击与焦点顺序，以及浮层跨容器时的主题同步。日期选择面板会立即遵守只读设置，并在日历和表单中保留早年份。表格按钮内的图标点击与行点击独立，虚拟滚动支持在零阈值时触发到底事件。
- 1ac72a6: 修复数值输入框在原生表单重置后立即失焦时回写错误数值的问题。
  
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
- 11afc67: 饼图按实际显示的本地化百分比合计判断舍入提示，扇区仍使用原始占比。
- 9255ec6: 修复 Result 空状态图标的强调色前景配对，使明暗预设和局部自定义主题正确控制图标颜色。
- 01df4d9: 修复局部主题和组件级覆盖中的边框宽度与圆角解析，并使 CLI 静态阴影工具类在当前元素上读取运行时令牌。
- 4ecf1f0: 修复 Popover、Select 及 ColorPicker 弹层的局部主题继承，同步作用域内的主题预设、暗色模式与运行时令牌。
- 67d4203: 修复局部暗色与主题预设中的颜色工具类解析，使背景、前景和微妙背景随当前作用域的运行时令牌变化。同步 UI 与 CLI 的令牌生成管线，并补齐生成幂等及浏览器回归测试。
- aacc07f: 支持 Vue 子树和独立应用在指定容器中切换主题预设、亮暗模式与自定义变量，打开的弹层同步继承触发器主题。修复主题初始化忽略默认颜色模式及两种局部语言提供方式回退结果不一致的问题。
- 2b7c41a: 修复 Select 的原生表单重置，使提交值与选择状态同步。受控字段保留父级当前值，非受控字段恢复挂载初值，空的必填 Select 恢复原生必填校验。
- 0bec5ee: 嵌套步骤条的方向键、Home 和 End 只导航当前实例的步骤。
- 5aa31b6: 修复数字和数字字符串混合时，表格排序与分页结果随输入行顺序变化的问题。
- 62b308f: 修复数据模式标签页删除当前默认项时面板消失，以及重新插入时意外切换的问题。
- 55c0725: 修复窄屏下标签列表横向溢出时首尾标签无法完整显示的问题，同时保留空间充足时的居中布局。
- 854f912: 分组 Toast 在离场时收到新提示会重新计时。默认容器和自定义插槽会保留新提示，自定义插槽将 `key` 绑定到每项的最外层节点，将 `revision` 通过 `presentation-revision` 传给 `Toast`，并绑定当前展示的 `close` 回调。
- efcefc0: Toggle 在未传初始值时默认未按下，并提供明确的 aria-pressed 状态。
- 2f927ac: 修复 Toggle 的开启状态与原生表单提交值同步，确保 Toggle 和 ToggleGroup 禁用时不参与提交或必填校验，并补齐单选、多选和初始值的回归测试及使用文档。
- 2fa4910: 修复 Transfer 搜索框按回车误触发转移以及原生表单普通输入框回车提交失效的问题。
- 958b8ba: 修复 TreeView 和 TreeSelect 在重排、移动或移除聚焦树项后丢失键盘焦点的问题。
- 50339a7: 按 npm 公开契约生成 API 文档，补齐组合式函数引用的类型定义与导入路径，并收录 `mountOverlay` 等公开工具。
  语言子入口契约收录已公开的 `SelectLocale`、`BacktopLocale` 和 `ImageLocale` 类型，生成时核对实际导出。
- 302567a: 修复 npm 包在 TypeScript `NodeNext` 项目中的类型解析。组件和组合式函数可通过原有公开入口获得完整类型，安装后可通过声明映射跳转到包内对应的 TypeScript 和 Vue 源码。
- cbd902f: 上传列表根据父组件确认的结果取消请求并触发移除事件，保留文件时继续处理进度与成功回报。
- af44c15: Upload 在受控列表替换文件时同步预览和上传载荷，重试仅作用于列表已接纳的条目，同一条目的并发移除请求共用一次确认。

## 0.11.4

### Patch Changes

- 4c36e41: 修复剪贴板调用、表单字段绑定、上传状态同步、日期筛选与快捷项边界、树节点级联选择、通知计时、价格周期标签及轮播和毛刺动画计时。
  
  组件更新使用完整路径保存基线并保留完整文件清单，支持旧基线恢复和单文件布局差异检查。注册表依赖闭包复用真实模块解析路径，支持 JavaScript 扩展名引用 TypeScript 源文件。
- b385b08: 修复工作区安装的配置继承、语言包与指令别名解析、注册表组件依赖分发、缓存版本刷新、并发请求取消统计和并发删除回滚时序；同步 TreeView 父级节点的原地变更及异步加载结果，并补充回归与产物安装验证。
- b04d586: 统一集合选项的高亮、选择标记、禁用与键盘焦点反馈，保持行位置和字重稳定；同步源码安装的共享依赖与注册表分发。
  
  新增集合选项高亮背景和前景令牌。完整自定义主题需补齐 `itemHighlight` 与 `itemHighlightForeground`，自定义选项样式按 `data-highlighted` 和 `data-focus-visible` 适配。
  
  优化颜色选择器的响应式双栏布局，使清除按钮与输入框同步悬浮和按压；统一组合框触发器的悬浮反馈。
  
  完善跨包浏览器测试的源码类型检查，并补齐嵌套树选择项的指针高亮恢复验证。
- 80f9de9: 恢复 Combobox 和 Command 搜索框的方向键导航与回车选择，完善 TreeSelect 搜索展开后的可达焦点。
  
  日期选择器在动态禁用时关闭面板并停止提交值；Transfer 同步清理动态禁用的选择，保留搜索隐藏的有效选择。
  
  同步响应式断点变化后的嵌套弹窗、浮层及定位容器层级，并使 NumberInput 在窄屏 Grid 容器中正确收缩。
- d465a9f: 修复 Backtop 目标切换、Toast 动态暂停、Upload 请求清理和 VirtualScroll 行高更新；完善 DataTable 与图表的原地数据更新，并优化 TreeView、Combobox 和 Transfer 的派生状态计算。
- 51929d3: 完善组件视觉状态、表格固定列与吸顶表头、键盘焦点和减少动态效果行为；修复嵌套模态及浮层层级，保留消费端 CSS 层级令牌、行内样式和层级类覆盖，并同步定位容器。
  
  修复 Image 水合前图片加载完成后的状态同步及懒加载首帧，确定 Calendar 的语言来源，为 Rate 提供可访问名称，并保持 Marquee 的服务端与客户端轨道结构一致。
  
  Countdown 在挂载前显示占位文本，挂载后计算并运行倒计时；自定义默认插槽通过 `isReady` 判断数值是否已计算。Calendar 默认使用提供的语言包代码，单个组件可通过 `locale` 指定语言。

## 0.11.3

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

### Patch Changes

- 553091e: Button 的 effect 开关统一约束 autoplay 与实例 play()；关闭特效时释放媒体监听、定时器和文本同步。完善禁用、loading、减少动态效果及 KeepAlive 生命周期资源管理。
- a9c6631: 公开 API 移除 DialogTestFixture、NestedDialogTestFixture、SelectTestFixture 和 VirtualScrollTestFixture；内部测试继续通过源码路径使用夹具。组件 API 文档提供完整双语成员、类型定义、默认值及搜索定位。

  Accordion 标题与面板在交互时保持对齐，Breadcrumb 默认链接采用完整边框实体标签，按压时文字和边框整体移动；依赖旧视觉效果的调用方可通过 class 调整样式。

- 553091e: 通过显式契约生成公开入口与子路径，内部化 useClearableSelection、useSelectableTrigger、useSelectionDisplayText、useTransferPanelSelection。业务输入类型保持公开，组件 Props 通过组件类型推导；loading 子路径提供 Loading 与 vLoading。迁移说明见 docs/guides/API_MIGRATION.md。
- 906eaf8: 修复 TreeSelect 嵌套键盘事件重复处理及禁用节点焦点导航，完善 Upload 拖拽状态复位与单选限制。SubMenu 悬停切换采用可取消延迟，关闭、禁用和卸载时清理待处理动作。

## 0.11.2

### Patch Changes

- fix(deps): 升级依赖并配置 overrides 修复安全中心警报

## 0.11.1

### Patch Changes

- 重塑滑块与滚动条工控视觉，优化交互细节与类型导出，增强 CLI 稳定性

## 0.11.0

### Minor Changes

- UI 包与 CLI 包 v0.11.0 中版本发布：

  - **VFS 虚拟文件系统与深模块重构**：引入抽象文件系统与内存/物理适配器，CLI 与脚本全量消除裸 I/O 穿透；引入 ScaffoldEngine 原子事务与 AST 精准切片注入；封装 AuditLogStorage 深模块。
  - **设计令牌单一信源与多端生成**：下沉设计令牌至 `design-tokens.ts` 单一信源，自动生成 CSS 变量与多端样式；支持 Subtle 浅色衍生令牌与机械弹性动效；阴影与按压反馈改用盖影语义。
  - **全库组件无障碍 (a11y) 与交互加固**：全面强化焦点管理与键盘可访问性，修复 Form、DatePicker、Kanban、NumberInput、DashboardShell、Dialog、Message 等组件的状态残留、SSR 水合与事件边界。
  - **质量门禁与零 I/O 测试**：构建与扫描脚本收敛至单一事实源，建立全工程零 I/O 测试套件与双向一致性核对门禁。

## 0.10.2

### Patch Changes

- 修复审查发现的缺陷：主题组合式函数与编辑器内部状态收敛、carousel 交互调整、回退样式与令牌脚本加固，以及 CLI 令牌校验脚本修复

## 0.10.1

### Patch Changes

- 基于代码审查（open-code-review）逐轮修复多个组件的缺陷与可访问性问题：

  - **可访问性**：alert 关闭按钮阻止冒泡并自动关联 `aria-describedby`、移除冗余 `aria-live`；avatar 状态圆点改 sr-only 播报、默认 alt 语义化；auth-card 防重复提交与错误即时清除；badge 关闭图标显式 `aria-hidden`；breadcrumb 省略号 sr-only 仅在无自定义插槽时渲染、当前页去除 link 语义；before-after 焦点态改 outline 保留偏移投影；input 聚焦反馈改 `focus-within`、只读禁用后缀交互、`aria-invalid` 按变体推导。
  - **样式与类契约**：button 仅 `effect="glitch"` 按钮输出 glitch 类（消除普通按钮 DOM 污染）、关闭按钮透明度过渡改用 `transition-opacity`；accordion、breadcrumb、avatar 变体与结构收敛。
  - **i18n 一致性**：brutalist-hero 空字符串回退默认文案、CLI 终端演示抽为 `terminal` 插槽。
  - **组件契约**：backtop 非法选择器容错、MutationObserver 动态 target 支持销毁重建后重新绑定；before-after 值越界 clamp 归一；avatar `delayMs`/`asChild` 透传；input 新增 `autocomplete` prop 支持密码管理器识别。
  - **测试与文档**：各组件补充边界用例并同步中英文档。

## 0.10.0

### Minor Changes

- 发布 UI 与 CLI 的 0.10.0 中版本更新。

  - **brutx-ui-vue**：补齐 composables 聚合入口的类型导出；DataTable 列过滤改为增量 patch 合并，避免并发更新互相覆盖；composables 内部状态全库只读化重构（对外行为经 setter 收敛）；按代码审查逐轮修复 useDialogEnhanced、useThrottle、useTheme、useUpload、useToast、useDataTable\*、useKanban、useCarousel\*、useClipboard、useColorHistory、useAudioEngine、useCanvasInteraction、useReducedMotion、useAnimation、useMessage、useMessageBox 等交互与生命周期缺陷。

  - **brutx-vue**：registry 完整性哈希算法升级为覆盖 path/type/content 的顺序无关哈希并自校验，可发现字段互换篡改（旧哈希不再匹配，registry 产物已重建）；registry 产物改为发布时构建，入库机制拆除；按代码审查修复 manifest 签名验证与缓存安全加固、CSS 注入 markers 统一判据、组件移除依赖图校验、diff 类型改官方类型等稳定性问题。

## 0.9.12

### Patch Changes

- 06e3c6c: fix(ui): 焦点环改用主题令牌并补充透明 outline 降级；统一 createDarkModeToggle 与 createThemeVariables 的暗色模式状态（引用计数共享 store + 跨标签页同步）；tree 节点选中边框改由变体显式控制，消除级联顺序依赖

## 0.9.11

### Patch Changes

- 修复 AI 代码审查（.ocr-reports/ui-core.md）发现的 43 个问题，并沉淀 CLI 稳定性修复：

  - **brutx-ui-vue**：类型声明改用官方 embla 类型并移除 .vue 通配 shim（由 vue-tsc 接管）；v-loading 定位还原去除死代码并补 Spinner 兜底；清理 API 收敛为 `destroyBrutxUI` 统一入口；Transfer/Tour 公共类型抽取到独立 types 模块；语言包类型收窄（months 只读、占位符标注）与 mergeLocale 深合并语义；测试基础设施健壮性（定时器恢复、ResizeObserver mock、axe 检测）；工具类型支持函数式组件与内置类型守卫；主题对比度达标 WCAG AA 与 createCustomTheme 运行时校验；版权年份动态化与非文案默认值移出语言包
  - **brutx-vue**：本地 registry 组件列表过滤元数据文件、命令白名单与错误码单一数据源、cn 模板自包含、缓存原子写入与损坏防御、审计与 update 命令错误隔离等修复

## 0.9.10

### Patch Changes

- 修复代码审查与回归测试发现的组件缺陷：tree 键盘导航/搜索展开/节点回写、upload 卸载中止上传与拖拽高亮复位、tour steps 缩短时钳制 currentStep、watermark 防篡改重建归位节点、tags-input 删除按钮默认文案接入 i18n 并提供默认 aria-label、transfer 选中项变 disabled 后清除残留选中态、input/hardcore-input/textarea 组合结束兜底 emit 并通过标记去重、select 组件级归一化 options、slider currentValue 对齐归一化值、tabs 选中项移除时同步激活值、menu 子菜单选中项自动收起、infinite-scroll 重新观察哨兵、stepper/form-wizard 动态步骤钳制等

## 0.9.9

### Patch Changes

- 修复自动化审查报告（问题 76-100）与代码审查发现的缺陷：Button glitch 文本与禁用拦截、Card3D 指针坐标、DatePicker 系列 readonly/边界/重复事件/确认按钮、DataTable 过滤与固定列 sticky、ColorPicker 清空同步/受控 open、Menu 激活项子菜单自动展开、Counter 动画时长与朗读播报等

## 0.9.8

### Patch Changes

- fix(ui): 补齐组件依赖元数据，修复 variants 样式、组件逻辑与 composables 边界问题（含代码审查回归与测试补充）

## 0.9.7

### Patch Changes

- 同步版本号以匹配 CLI 基础设施闭环发布（无组件功能变更）。

## 0.9.6

### Patch Changes

- 修复 changelog 归档机制多项 bug，修复 CI typecheck 失败问题，更新依赖以解决安全漏洞，重构 CI/CD 流水线与构建缓存配置，完善组件与项目文档。

## 0.9.5

### Patch Changes

- ## brutx-ui-vue (0.9.4 → 0.9.5)

  ### ⚠️ Breaking Changes

  > 注：本次按 patch 发布，但包含 2 项面向用户的公共 API 变更。用户升级时需关注导入路径调整。

  - **ui/exports:** `brutx-ui-vue/calendar` 不再导出 `DatePicker`/`useDatePicker`，`brutx-ui-vue/carousel` 不再导出 `useCarousel`。请改用 `brutx-ui-vue/date-picker`、`brutx-ui-vue/useDatePicker`、`brutx-ui-vue/useCarousel` 子路径。
  - **ui/re-export:** 移除主入口 `index.ts` 中全部 reka-ui 值 re-export（Dialog/DialogTrigger/DialogPortal/DialogClose、AlertDialog 系列、Sheet 系列、Popover/PopoverTrigger/PopoverAnchor、Tooltip/TooltipTrigger、SelectGroup/SelectValue、DropdownMenu 系列、TabsRoot）。`import { Dialog, Popover, Tooltip, ... } from 'brutx-ui-vue'` 的代码需改为直接从 `reka-ui` 导入（reka-ui 仍作为 peerDependencies 保留）。

  ### 🐛 Bug Fixes

  - **ui/toast:** 修复 useToast 与 Toast.vue 双定时器冲突
  - **ui:** 修复 FormWizard/Dialog/TreeView 三处状态与 i18n 问题
  - **ui/dialog:** handleClose 并发守卫与 initSize rAF 取消
  - **ui/cascader:** 预选值未找到时不再错误高亮首页
  - **ui/data-table:** 重置 warnedColumns 并提取魔法数字为默认常量
  - **ui/lib:** date.ts 安全 WW token 解析与 render-imperative timer 跟踪
  - **ui/theme:** useTheme fallback 引用计数清理

  ## brutx-vue (0.7.4 → 0.8.0)

  ### ✨ Features

  - **cli/manifest:** Ed25519 签名校验基础设施 + 公钥轮换 + REGISTRY_SIGNATURE_INVALID
  - **cli/registry:** 多 registry 源与离线韧性（离线模式 + auth + reachability）
  - **cli/cache:** 缓存层升级（条件请求 + 并发去重 + LRU 上限 + registry 版本绑定）
  - **cli/doctor:** 消费 manifest 实现 integrity 漂移与孤儿检测
  - **cli/doctor:** 新增 `--sbom` 与签名默认 warn 严格模式
  - **cli/update:** 版本约束体系（version-pinned 默认锁定 + `--across-versions` 解锁）
  - **cli/deps:** 组件版本治理体系化（resolveDeps 去重 + 去硬编码 URL + manifest 版本契约）
  - **cli/audit:** CLI 操作审计日志与全局 dry-run（`BRUTX_DRY_RUN=1` 或 `--dry-run`）

  ### 🐛 Bug Fixes

  - **cli:** 修复打包后 doctor 命令找不到 package.json 的问题
  - **cli:** fetchWithSources 离线全失败时保留首个 CliError 作为 cause
