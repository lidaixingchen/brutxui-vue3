# 公开 API 迁移指南

升级 npm 包时，按当前版本和目标版本之间的 [UI 变更日志](../../packages/ui/CHANGELOG.md)核对项目用到的 API。通过 CLI 安装组件源码时，先看 [CLI 变更日志](../../packages/cli/CHANGELOG.md)，再用 [CLI 更新流程](../../apps/docs/guide/cli.md#brutx-vue-update)预览受影响的组件和文件。

- 升级至 0.12.0 的 CLI 项目先核对[项目配置和安装清单](#cli-项目配置与安装清单)。
- 升级至 0.12.0 的 UI 项目按需核对[运行时入口](#ui-运行时入口与-form-依赖)、[浮层挂载时机](#应用运行上下文中的浮层挂载时机)、[DataTable](#datatable-每页条数与行键)和 [NumberInput](#numberinput-的空值)。
- 升级至 0.11.4 时，查看[主题与首帧变更](#0114-升级迁移)。

## 表单字段与可见名称接入

Input、Textarea 和 HardcoreInput 将原生表单属性传给实际输入控件。传入 `name` 后字段进入原生表单提交；传入 `required` 后参与浏览器必填校验。`v-model` 继续负责应用中的状态绑定。

NumberInput、Checkbox 及选择器支持通过 `ariaLabelledby` 引用名称元素。名称优先级为 `ariaLabelledby`、显式 `ariaLabel`、关联或包裹式 Label、默认文案。Combobox、Cascader、TreeSelect 的 `id` 绑定到触发器；PopoverTrigger 的 `id` 同时用于弹出内容的名称引用。保留 `combobox` 角色的触发器以本地化 `title` 提供默认名称，并带有浏览器原生悬停提示。

Toggle 仅在开启且可交互时提交已命名字段，提交值为字符串 `true`；ToggleGroup 保持单选和多选的既有值序列化，禁用时省略字段。Toggle 和 ToggleGroup 的非受控初始值通过 `defaultValue` 设置。

## Switch 开关参数与表单接入

**影响范围**：Switch 的初始值配置、形态参数、关联标签，以及使用变体函数组合外观的调用方。

Switch 通过 `v-model` 管理受控状态，通过 `defaultValue` 设置非受控初值。`defaultChecked` 统一迁移为 `defaultValue`；外观统一为滑动开关，删除调用中的 `shape` 参数。

升级前：

```vue
<Switch default-checked shape="rocker" />
```

升级后：

```vue
<Switch :default-value="true" aria-label="接收通知" />
```

自定义组合在根节点设置颜色和尺寸。滑钮尺寸和行程由轨道尺寸、边框及间距派生。

升级前：

```ts
import { switchRootVariants, switchThumbVariants } from 'brutx-ui-vue/switch'

const rootClass = switchRootVariants({ variant: 'primary', shape: 'rocker', size: 'sm' })
const thumbClass = switchThumbVariants({ shape: 'rocker', size: 'sm' })
```

升级后：

```ts
import { switchRootVariants, switchThumbVariants } from 'brutx-ui-vue/switch'

const rootClass = switchRootVariants({ variant: 'primary', size: 'sm' })
const thumbClass = switchThumbVariants()
```

可见名称通过 `id` 与 `Label for` 关联，或使用包裹式 Label；默认 locale 名称只在缺少显式名称和关联标签时生效。`ariaLabelledby` 可引用其他名称元素。需要原生表单提交时设置 `name`，通过 `value` 指定开启时的提交值（默认 `on`），通过 `required` 参与必填校验。

非受控开关随所属表单重置到挂载时的初值。受控状态由绑定值决定，应用在表单 `reset` 处理器中更新绑定值。

**自动迁移可行性**：可将 `default-checked` 替换为 `default-value`，删除 `shape` 和滑钮变体函数的尺寸参数；标签名称及受控表单的重置方式按业务语义确认。

## 0.11.4 升级迁移

从早期版本升级至 0.11.4 时，按项目用到的主题、集合选项、Countdown 和 Calendar 核对以下变更。

### 自定义主题高亮色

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

### 集合选项样式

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

### Countdown 首帧与 Calendar 语言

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

### 开发环境

仓库开发和构建要求 Node.js `^22.13.0 || ^24.0.0 || >=26.0.0`。维护本仓库的开发与发布流水线时，按该范围选择运行时并重新安装依赖。

## CLI 项目配置与安装清单

### 手动补齐项目配置

**影响范围**  缺少 v1 必填字段的项目，以及调用旧配置修复项的脚本。

**变更原因**  CLI 使用项目明确声明的配置版本、路径和导入别名。

过去可用 `brutx-vue doctor --fix` 补写部分字段。升级后从自动化移除 `add-schema`、`add-config-version` 和 `set-style`。已有配置无效时，`init --force` 与 `doctor --fix` 都保留原文件。按项目实际情况补齐字段，并用 `brutx-vue doctor --category config` 检查。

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

**自动迁移可行性**  可统一补齐 `$schema`、`$version` 和 `style`。保留项目原有选项，核对 `tailwind.css` 与别名。Tailwind v4 项目无配置文件时，`tailwind.config` 填空字符串。

### 按已登记来源维护已安装组件

**影响范围**  用 CLI 修复文件、重试工作区依赖、跨版本更新或卸载源码组件的项目。

**变更原因**  恢复所依据的内容和卸载可以处理的路径都来自逐文件记录。依赖安装使用原工作区根。

- 只有组件级 `installedContentHash` 或仅用文件名记录基线的项目需手动核对原安装内容。用版本控制或原安装副本恢复缺失文件，保留本地定制。CLI 依据 `installedFiles` 中项目相对路径对应的 `baseline` 或 `snapshot` 来源修复。普通 `update` 保留本地删除。缺少基线或上游修改该文件造成冲突时，用 `update <组件> --ours` 保留删除，或用 `update <组件> --theirs` 接受上游内容。
- 对含 `npmDependencyTargets` 的条目，将安装时的工作区根补到同一条目的 `npmDependencyWorkspace`。例如目标包位于根目录下的 `packages/ui`，根包名为 `my-workspace` 时，添加 `"npmDependencyWorkspace": { "path": "../..", "packageName": "my-workspace" }`。根未命名时省略 `packageName`。成员路径为 `.` 时其包名须与根一致。仅有待安装状态的条目仍可读取。如果待办只记录了工作区成员路径，需明确选择原工作区和目标包重新登记后再重试。
- 自定义 HTTP(S) 注册表锁定到某一版本且清单缺少 `registryBaseSource` 时，跨版本需显式提供基础地址。若自定义仓库在各版本标签的 `registry/` 目录发布产物，基础地址应包含该目录。下例需替换 GitHub 组织名和仓库名，并确认目标标签的 `registry/` 下包含条目 JSON。

```bash
# 升级前
brutx-vue update button@1.2.0 --across-versions
```

```bash
# 升级后
brutx-vue update button@1.2.0 --across-versions --registry https://raw.githubusercontent.com/my-org/ui-registry/main/registry
```

CLI 会把 `main` 替换为 `v1.2.0`，从 `https://raw.githubusercontent.com/my-org/ui-registry/v1.2.0/registry/button.json` 读取条目。使用官方发布产物时，可直接指定目标版本的 Release 资产目录，例如 `--registry https://github.com/lidaixingchen/brutxui-vue3/releases/download/v0.11.4`，并使用匹配的 `button@0.11.4`。

- `remove` 依据清单归属删除文件。未登记的手动组件仍可用 `list`、`info` 和 `diff` 查看。确认引用关系后，由项目自行移除这些文件。编程调用可读取 `prepareRemoveComponents` 的 `unmanaged` 字段识别这些组件。

**自动迁移可行性**  需核实逐文件内容、原工作区根和注册表基地址。按清单归属预览卸载可使用 `brutx-vue remove button --dry-run`。

### 统一编程写入的项目上下文

**影响范围**  集成 `brutx-vue` 或 `brutx-vue/api` 的工具。

**变更原因**  写入服务通过上下文使用同一套配置、文件系统和路径解析。

```ts
// 升级前
await writeComponentFiles(items, config, cwd, options)
```

```ts
// 升级后
import { ProjectContext, writeComponentFiles } from 'brutx-vue/api'

const context = await ProjectContext.load(cwd, { configOverride: config })
const result = await writeComponentFiles(context, items, options)
await result.transaction?.commit()
```

配置已落盘时直接用 `ProjectContext.load(cwd)`。集成自定义文件系统时向 `ProjectContext.load` 传入 `fs`。需要撤销本批写入时，调用 `await result.rollback()` 结束事务。

### Nuxt 配置注入与注册表计划

将 `injectNuxtConfig(content, cssPath, componentsRelDir)` 改为传入选项对象，并按返回结果决定是否写回。

```ts
import { injectNuxtConfig } from 'brutx-vue/api'

const result = injectNuxtConfig(content, { cssPath, componentsRelDir })
```

返回的 `ConfigInjectionResult` 包含 `status`、`changed` 和 `content`。当 `status` 为 `injected` 时，`changed` 为 `true`，可写回 `result.content`。当状态为 `unchanged` 时，配置已覆盖所需路径。当状态为 `manual-required` 时，提示用户手动配置。后两种状态的 `changed` 为 `false`，`content` 为原文。

`ComponentMutationPlan` 用必填的 `itemSnapshots` 取代 `registrySources`、`registryBaseSources` 和 `versionByName`。`ResolvedComponentPlan.itemSnapshots` 也改为必填，保留用于读取命中来源的 `hitSources`。构造计划时优先复用注册表解析出的 `itemSnapshots`。自建计划时按组件名提供每个已解析组件（含传递依赖）的快照。每个值包含条目 `item` 和实际命中地址 `source`，以及有记录时的基础地址 `baseSource` 和选定版本 `version`。

**自动迁移可行性**  可按调用点重写参数和导入。核对 Nuxt 的手动配置分支，以及自建计划的来源和版本是否对应同一快照。

## UI 运行时入口与 Form 依赖

**影响范围**  自建 Toast 队列或自定义展示、共享运行时销毁、Dialog 几何、Carousel 自动播放、命令式浮层，以及 Form 使用者。

**变更原因**  使用明确的作用域和语义更直接的运行时入口。Form 字段校验以 vee-validate 4.15.1 的表单上下文为基础。

| 升级前 | 升级后 |
| --- | --- |
| `createToast(false, { grouping: true })` | `createToast({ grouping: true })`，在 Vue 作用域中创建时随作用域释放 |
| `createToast(true, options)` 用作应用级队列 | `app.use(BrutxUIPlugin, { toast: options })`，组件使用 `useToast()` |
| `toast.clearAllTimers()` | 删除调用。要清空队列时调用 `toast.clearToasts()` |
| `destroyBrutxFallbacks` | `destroyBrutxUI`，从根入口、`brutx-ui-vue/composables` 或 `brutx-ui-vue/destroyFallbacks` 导入 |
| `destroyMessageSystem` | 根入口或 `brutx-ui-vue/composables` 的 `destroyMessageFallback`。从 `brutx-ui-vue/useMessage` 导入时使用 `destroyFallback` |
| `brutx-ui-vue/useDialogEnhanced` 的 `useDialogEnhanced`、`UseDialogEnhancedOptions`、`UseDialogEnhancedReturn` | `brutx-ui-vue/useDialogGeometry` 的 `useDialogGeometry`、`UseDialogGeometryOptions`、`UseDialogGeometryReturn`。几何辅助函数 `isInteractiveElement` 也由此子路径导入 |
| `useCarousel({ autoplay: true, autoplayDelay: DEFAULT_AUTOPLAY_DELAY })` | `useCarousel({ autoplay: true })` 使用内置默认值。业务自定义时长可传给 `Carousel` 的 `autoplay-delay`，或 `useCarousel`、`useCarouselEnhanced` 的 `autoplayDelay` |
| `renderImperative(Notice, props)` | 从根入口导入 `mountOverlay`，调用 `mountOverlay(Notice, props, { modal: false })` 延续原本的非模态行为 |
| `RenderImperativeOptions`、`RenderImperativeReturn`、`enableEsc` | 使用 `MountOverlayOptions` 描述普通选项。通过 `overlay.promise` 读取结果，句柄类型由调用推导。移除 `enableEsc`，Escape 由无头原语处理 |
| Form 依赖 `vee-validate@^4.0.0` | 运行 `pnpm add 'vee-validate@^4.15.1'` 更新依赖和锁文件 |

Message 清理函数的名称取决于导入入口，按现有入口替换：

```ts
import { destroyMessageFallback } from 'brutx-ui-vue'
```

```ts
import { destroyFallback } from 'brutx-ui-vue/useMessage'
```

自定义 `ToastContainer` 原来可通过普通默认插槽渲染 `useToast().toasts`，用 `:key="toast.id"` 标识节点并通过 `@close="removeToast(toast.id)"` 移除队列项。升级后，从默认作用域插槽取稳定的渲染 `key`，绑定当前展示的 `revision` 与 `close`。外层有包装节点时，把 `key` 绑定到包装节点，把 `revision` 通过 `presentation-revision` 传给 `Toast`。分组合并时沿用现有节点，取消上一轮离场并重启倒计时，上一轮关闭回调失效。

```vue
<ToastContainer v-slot="{ toasts }">
  <div v-for="{ toast, key, revision, close } in toasts" :key="key">
    <Toast
      :title="toast.title"
      :duration="toast.duration"
      :count="toast.count"
      :presentation-revision="revision"
      @close="close"
    />
  </div>
</ToastContainer>
```

`mountOverlay` 的 `close(result)` 播放离场动画，`destroy(result)` 立即卸载。普通选项使用 `MountOverlayOptions`。未提供默认结果时，无参关闭或销毁以 `undefined` 结算。显式指定 `mountOverlay<Props, R>` 时，此分支的结果类型为 `Promise<R | undefined>`。

```ts
import { mountOverlay, type MountOverlayOptions } from 'brutx-ui-vue'

const options: MountOverlayOptions = { modal: false }
const overlay = mountOverlay(Notice, { title: '保存成功' }, options)
overlay.destroy()
```

使用 `MountOverlayOptions<R>` 时同时设置关闭与销毁的默认值，此时句柄为 `OverlayInstanceHandle<R>`。

```ts
import { mountOverlay, type MountOverlayOptions } from 'brutx-ui-vue'

type Result = 'dismissed' | 'destroyed'
const options: MountOverlayOptions<Result> = {
  modal: false,
  defaultResults: { close: 'dismissed', destroy: 'destroyed' },
}
const overlay = mountOverlay(Notice, { title: '保存成功' }, options)
overlay.close()
const result: Result = await overlay.promise
```

Node.js 直接加载 npm ESM 根入口时，确保能够解析 `@lucide/vue`、`vee-validate` 和 `embla-carousel-vue`。根入口静态加载包含图标、Form 和 Carousel 的模块。仅使用主题组合式函数时可导入 `brutx-ui-vue/useTheme` 以缩小加载范围。打包项目应按实际使用的功能和构建保留的导入链配置依赖。

**自动迁移可行性**  可批量替换已知导入、类型和参数。核对应用级 Toast 队列、自定义插槽、模态配置及业务结果类型。

使用 Zod 4 校验独立字段时，安装 `zod@^4.6.7`，按 [Form 示例](../../apps/docs/components/form.md#用法) 将 `safeParse()` 的结果映射为字段规则。迁移 `@vee-validate/zod` 的 `toTypedSchema()` 调用时，保留对象级的跨字段校验，并核对默认值和提交时的数据转换。字段规则只返回校验结果。完成全部调用迁移后，运行 `pnpm remove @vee-validate/zod`。

## 应用运行上下文中的浮层挂载时机

已安装 `BrutxUIPlugin` 的应用中，`app.runWithContext()` 创建的浮层在最外层回调结束后、该次调用返回前挂载。需要读取 DOM 时，将操作移到最外层调用之后。回调内可使用句柄关闭或销毁浮层。

```ts
import { mountOverlay } from 'brutx-ui-vue'

const overlay = app.runWithContext(() => mountOverlay(Notice, props, { modal: false }))
const status = document.getElementById('save-status')
status?.scrollIntoView()
```

## DataTable 每页条数与行键

只需设置每页初值时，把 `page-size` 改为 `default-page-size`。由父组件管理时用 `v-model:page-size`，或绑定 `:page-size` 并处理 `update:pageSize`。表格以父组件确认的值切片。用户在页尺寸选择器中的请求仍通过 `page-size-change` 发出，程序化调用 `pagination.setPageSize()` 通过 `update:pageSize` 请求更新。

直接使用 `useDataTablePagination` 时，可写 ref 或 computed 的实际回写值决定每页条数。直接使用 `useDataTableSelection` 时，把原来作为配置 getter 的 `rowKey: () => keyField.value` 改成 `rowKey: computed(() => keyField.value)`，已有字段 ref 也可直接传。直接传入的函数按行取键，如 `rowKey: (row) => row.id`。

## NumberInput 的空值

清空后按 Enter 或失焦会提交 `null`。把原来使用 `ref(1)` 的绑定改为 `ref<number | null>(1)`，并将 `update:modelValue` 的参数类型改为 `number | null`。原生表单字段值为空字符串，设置 `required` 时校验失败。按应用接口约定处理空值的序列化。表单重置时，非受控字段恢复初值，受控字段恢复父组件提供的当前值。

## 公开入口与类型

BrutxUI 的 npm 根入口、组件子路径与组合式函数子路径见[公开导出清单](../../packages/ui/exports-manifest.json)。组件 Props 通过组件类型推导，业务输入类型使用公开具名类型。对话框由 `reka-ui` 的 `DialogRoot`、`DialogTrigger` 与 `brutx-ui-vue/dialog` 的 `DialogContent` 等带样式部件组合。

```ts
import { Button, type ComboboxOption, type TransferDataItem } from 'brutx-ui-vue'
import { TreeSelect, type TreeNode, type SelectionMode } from 'brutx-ui-vue/tree-select'
import { Loading, vLoading } from 'brutx-ui-vue/loading'
import { useReducedMotion } from 'brutx-ui-vue/useReducedMotion'

type ButtonProps = InstanceType<typeof Button>['$props']
```

## 选择器辅助函数

`useClearableSelection`、`useSelectableTrigger`、`useSelectionDisplayText`、`useTransferPanelSelection` 属于组件内部实现，从根入口、组合式函数聚合入口和 npm 子路径移除。应用使用 Combobox、Cascader、TreeSelect、Transfer 的 props、v-model、事件和插槽完成选择交互。应用自定义的选择逻辑由应用维护，这四个函数没有一对一公共替代入口。

`ComboboxOption`、`CascaderOption`、`CascaderValue`、`TreeNode`、`SelectionMode`、`TransferDataItem` 继续公开。`useClearable`、`useDialogGeometry` 等已登记组合式函数保持公开。

CLI 源码安装仍包含上述内部 helper；组件 index 仅导出契约登记的符号。配置 `sharedBase` 时，共享类型安装在其 `types/` 子目录。其余项目的共享类型目录与 `aliases.composables` 解析出的目录同级。用 `diff` 和 `update --dry-run` 查阅变更与待处理的冲突。

## 按钮特效

`Button` 保留 `effect="glitch"`。`effect="none"` 下，即使设置 `glitch-trigger="autoplay"` 或调用实例 `play()`，也不会启动特效。需要播放时先启用 `effect="glitch"`。禁用、loading、减少动态效果及 KeepAlive 停用都会约束播放，卸载释放资源。

独立使用 `useGlitchEffect` 时，显式 `play()` 的强制播放语义保持不变。`useReducedMotion({ enabled })` 支持响应式启停媒体监听；缺省启用。

## 样式消费

按子路径导入可以缩小 JavaScript 依赖闭包。样式仍通过 `brutx-ui-vue/style.css` 聚合交付，应单独计入成本。生产资源与字节口径见 [第三批验收报告](../reports/audits/第三批架构交付契约验收报告.md)。
