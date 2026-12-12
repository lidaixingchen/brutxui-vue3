# 新粗野主义视觉系统

开发组件时按 R1–R9 选择样式与反馈。`packages/shared/src/design-tokens.ts` 维护亮色、暗色、主题预设与层级令牌，生成结果见 [组件库样式](../../packages/ui/src/styles.css)。应用中的覆盖方式见 [主题定制](../../apps/docs/guide/theme.md)。

## 视觉规则（R1–R9）

### R1 边框体系 (Border)
- **主边框规则**：主边框必须使用 `border-3 border-brutal`，主边框的宽度和颜色随主题令牌变化。
- **虚线边框**：虚线指示边框必须使用 `border-brutal-dashed`（`border-brutal` 强制 solid，不可与 `border-dashed` 混用）。`border-brutal-dashed` 仅设定 style 与 color，必须与宽度类配对（如 `border-t-4 border-brutal-dashed`）。
- **例外**：
  - *次级交互边框*：Transfer 选项行等状态指示器允许使用 1px 占位细边框 `border border-transparent`（选中态切换为 `border-brutal` 同宽换色，防止布局跳变）。

### R2 阴影体系 (Shadow)
- **核心规则**：仅使用 `shadow-brutal` 系工具类（`shadow-brutal`、`shadow-brutal-sm`、`shadow-brutal-lg`、`shadow-brutal-xl`、`shadow-brutal-primary`、`shadow-brutal-secondary`、`shadow-brutal-destructive`、`shadow-brutal-stacked`、`shadow-brutal-inset`）。阴影边缘保持清晰，颜色与偏移使用主题令牌。
- **例外**：
  - *局部偏移覆盖*：偏移不在 sm/base/lg/xl 档位时，使用 `shadow-brutal [--brutal-shadow-offset-x:Npx] [--brutal-shadow-offset-y:Npx]` 本地覆盖；若手写偏移数字，颜色必须走 `var(--brutal-shadow-color, #000000)` 以跟随主题。
  - *危险态半透明红阴影*：统一使用 `shadow-brutal-destructive`（引用 `--brutal-destructive` 30% 透明 `color-mix` 派生，随主题预设联动）。
- **多层阴影**：`shadow-brutal-stacked` 的三层偏移由 X/Y 阴影令牌按 0.25、1 和 1.5 倍派生。中间层使用主色，其余两层使用边框色。用于主要行动按钮与推荐卡等需要强强调的元素。
- **内阴影**：`shadow-brutal-inset` 的凹槽偏移与 sm 档共用 0.5 倍系数。只用于输入控件内槽、Slider 轨道、Progress 底槽、Kbd 按压态等需要表达凹陷的场景。
- **验证**：`check:deprecated` 检查含 `rgba()` 的任意值阴影。新增档位时在 `SHADOW_DEFINITIONS` 注册，生成 UI 与 CLI 样式后用 `pnpm check:generated` 检查产物。

### R3 圆角体系 (Radius)
- **核心规则**：统一使用 `rounded-brutal`。需明确取消圆角时使用 `rounded-none`。

### R4 按压反馈 (Press Feedback)
- **核心动作**：`active:translate-x-[var(--brutal-shadow-offset-x,4px)] active:translate-y-[var(--brutal-shadow-offset-y,4px)] active:shadow-none`。
- **位移与阴影**：元素负责实体按压反馈时，按下后沿 X/Y 轴分别移动当前阴影偏移量，同时收起阴影。位移从 `--brutal-shadow-offset-x` 和 `--brutal-shadow-offset-y` 派生。
- **代码复用**：完整类名串复用 `@/lib/brutal-interaction-variants` 的 `brutalPress`（遵循完整字面量契约）。
- **stacked 档位按压**：承载 `shadow-brutal-stacked` 的元素必须复用同文件的 `brutalPressStacked`。位移按最外层 1.5 倍偏移派生并收起阴影。
- **集合选项行**：集合行按压延续当前高亮与选择标记，位置、字重和阴影保持稳定，反馈规则见 R5。
- **例外**：
  - *内部滑钮开关*：Switch 通过滑钮的横向位移和轨道变色表达状态；外框与 `shadow-brutal-sm` 在悬停、按住及选中态保持固定，焦点指示独立即时显示。
  - *折叠面板标题*：Accordion 标题栏与外框保持对齐，按压通过颜色和焦点提示反馈；内容展开动画独立控制高度，标题与面板不附加平移。
  - *低强调变体*：`ghost` / `link` 变体豁免位移与阴影（`shadow-none` + 仅背景或下划线悬浮反馈）。
  - *分段选择与嵌入式触发器*：分段选择控件（`TabsTrigger`）以及外壳由父级 Item/容器承担的触发器（`AccordionTrigger`）豁免瞬态按压物理位移与去影，使用稳定几何位置的成对背景色/前景色与边框反馈，避免容器内相对晃动或与展开动效冲突。
  - *私有与紧凑设计*：无阴影组件、整宽单元格等小尺度私有设计允许使用轻量字面量（如 `active:translate-y-[2px]`）。
- **过渡协同与减弱动画**：按 [组件开发指南](COMPONENT_GUIDE.md)「视觉与交互行为」节选择过渡属性。交互过渡与动效必须分别配套 `motion-reduce:transition-none` 或 `motion-reduce:animate-none`。

### R5 悬停反馈 (Hover Feedback)
- **核心动作**：`hover:shadow-brutal-lg hover:-translate-x-0.5 hover:-translate-y-0.5`（微上浮并放大硬阴影）。
- **集合选项行**：Select、Command、Combobox、Cascader、TreeSelect、TreeView、Transfer 和 DropdownMenu 使用成对高亮色与稳定几何反馈。行的位置、尺寸、边框宽度、字重和阴影在交互中保持稳定；触发器与弹层外壳继续遵循各自规则。
- **例外**：嵌在列表或卡片内部的次级触发器（如 `TabsTrigger`、`AccordionTrigger`）悬停保持位置与阴影稳定，通过背景叠色提供交互提示，悬浮反馈归属于外层卡片整体（如 `AccordionItem` 的 `interactive` 变体）。
- **内部滑钮开关**：Switch 悬停时沿用 R4 的固定外框与阴影，通过滑钮和轨道表达状态。
- **结构稳定性**：Accordion 与 Breadcrumb 悬停时保持布局位置，通过底色或阴影变化反馈。Breadcrumb 实体标签按压时文字、底色和边框作为整体移动。

### R6 颜色体系 (Colors)
- **核心规则**：一律使用 `--brutal-*` CSS 变量（语义色及其 `*-foreground` 前景家族、`--brutal-status-*` 状态色家族）。
- **前景与翻转**：文本必须通过对应的主题前景令牌取得颜色，例如基础背景搭配 `--brutal-fg`，主色背景搭配 `--brutal-primary-foreground`。禁止硬编码颜色或使用 Tailwind 默认色板替代语义令牌。
- **状态色与叠色**：
  - 状态指示必须使用 `--brutal-status-*` 家族；
  - `bg-black/5` 5% 叠色为浅层覆盖显式豁免；
  - 状态型半透明阴影仅允许通过 `shadow-brutal-destructive` 实现（alpha 值仅允许在此类状态阴影中出现）；
  - *磨砂玻璃材质豁免*：悬浮顶栏、浮动工具条、DropdownMenu 等磨砂材质允许 `bg-brutal-bg/85` 形态的 alpha 修饰符（透出下层内容层次是材质语义的一部分），且必须搭配实体 `border-3 border-brutal` 与硬阴影保持外壳轮廓。语义色透明度修饰限于上述场景。
- **对比度检查**：
  - 全部语义前景色与背景色组合必须满足 WCAG 2.1 AA 标准（对比度比率 $\ge 4.5:1$）；
  - 色彩通道解析、Alpha 混合（Alpha Over Blending）与对比度计算算法统一收敛于 `brutx-shared-vue`（`parseColorChannels`, `blendAlpha`, `calculateContrastRatio`, `isContrastCompliant`），禁止在各子包中重复手写私有公式。

### R7 焦点指示体系 (Focus Ring)
- **核心规则**：统一采用 Ring 表达——引用 `@/lib/utils` 的 `FOCUS_RING_CLASSES`（`focus-visible:ring-2 focus-visible:ring-brutal-ring focus-visible:ring-offset-2 focus-visible:ring-offset-brutal-bg focus-visible:outline-hidden`）。
- **集合行焦点**：集合选项变体引用 `@/lib/collection-item-variants`，以行内 Ring 保持滚动边界的焦点完整。真实焦点使用 `:focus-visible`，虚拟焦点或内部控件焦点通过 `data-focus-visible` 投射到行；`data-highlighted` 使用所属颜色变体的前景色绘制焦点，普通行使用 `brutal-ring`。强制颜色模式使用系统色 outline 与行内偏移，保留选择标记形状。共享类及对应颜色白名单由 `check:deprecated` 检查。
- **机制与 forced-colors 兼容**：
  - Ring 与硬阴影通过 Tailwind 的 `box-shadow` 组装通道分层，可在同一元素上显示。
  - 配套的 `focus-visible:outline-hidden` 在普通模式下抑制 UA 默认焦点环（避免双环），在 `forced-colors` 高对比度模式下由其自带恢复块配合 UA 强制渲染系统焦点环（满足 WCAG 2.4.7）。
- **焦点承载元素**：
  - 承载焦点指示的元素禁止使用 `outline-none`，以保留强制颜色模式的焦点轮廓。
  - `focus-within` 容器方案必须同配 `focus-within:outline-hidden`；
  - 容器包裹的内层 input/textarea 允许保留 `outline-none` 抑制自身 UA 焦点环。
- **Docs 作用域规范**：
  - `apps/docs` 属独立 Tailwind 作用域，不扫描跨包 TS 常量，须在站点源码中书写等值的完整类名 `focus-visible:ring-2 focus-visible:ring-brutal-ring focus-visible:ring-offset-2 focus-visible:ring-offset-brutal-bg focus-visible:outline-hidden`。
- **验证**：
  - `packages/ui/src` 与 `apps/docs` 内非标 `ring-*` 类由 CI 门禁 `check:deprecated`（白名单模式）拦截。

### R8 排版体系 (Typography)
- **核心规则**：组件按下列语义选择字重、字距与行高。
  - **展示级大标题（Display）**：`font-black tracking-tight leading-none`（用于 Hero 标题、主 Section 大标题）；
  - **结构标题（Structural Heading）**：`font-bold tracking-tight leading-snug`（用于 CardTitle、AlertTitle、DialogTitle、Accordion 标题）；
  - **主控交互（Primary Interactive）**：`font-black tracking-wide`（用于 Button、Toggle、Pagination 激活按钮等核心操作）；
  - **次级标签（Secondary Interactive）**：`font-bold tracking-wide`（用于 Badge、TabsTrigger、Tag、Switch/Checkbox 旁附标签）；
  - **数据与代码（Technical/Data）**：`font-mono font-bold tracking-normal`（用于 Kbd、CodeBlock、Counter、Metric、PinInput）；
  - **正文与辅助描述（Body/Muted）**：`font-medium text-brutal-muted-foreground leading-relaxed`（用于 CardDescription、FormDescription、辅助提示）。

### R9 层级与浮层体系 (Z-Index)
- **核心规则**：全库浮层、弹窗、提示及遮罩必须使用语义 `z-*` 类名，禁止硬编码 `z-50` 或任意值 `z-[9999]`。
- **阶梯标度契约**：
  - **Level 1（行内与导航）**：`z-sticky`、`z-header`、`z-floating` 用于吸顶区域、导航栏和浮动控件。
  - **Level 2（浮动内容）**：`z-dropdown`、`z-popover`、`z-tooltip` 用于下拉菜单、气泡与工具提示。
  - **Level 3（模态内容）**：`z-dialog` 用于 Dialog、AlertDialog、Drawer、Sheet 与 MessageBox 的遮罩和内容。
  - **Level 4（系统覆盖层）**：`z-tour-canvas`、`z-tour-popover`、`z-preview-overlay`、`z-preview-control`、`z-loading`。
  - **Level 5（通知）**：`z-toast` 与 `z-message` 用于全局通知与消息。
- **消费端覆盖与嵌套浮层**：语义层级令牌通过 CSS 变量解析；组件根节点保留消费端的令牌覆盖、同名行内样式及语义 `z-*` 类。经 Teleport 挂载的模态后代按所属内容节点的当前计算层级派生，遮罩与内容保持同层，祖先 class/style 更新会同步影响后代浮层。
- **类名合并**：`cn()` 将语义层级类和数字层级类视为同组，后传入的同组类覆盖前者。机制见 [Tailwind v4 机制说明](TAILWIND_V4_MECHANISMS.md) `6。

## 样式工具与主题作用域

组件变体的组织见 [CVA 变体声明规范](CVA.md)。纹理类如 `bg-pattern-dots`、`bg-pattern-grid`、`bg-pattern-hazard` 由生成器注册为 `@utility`，可以使用 `hover:`、`dark:` 等修饰符。颜色、阴影、边框和圆角的生成机制见 [Tailwind v4 机制说明](TAILWIND_V4_MECHANISMS.md)。

组件子树使用 `provideTheme({ target })`。嵌入式应用可通过插件指定各自的主题容器。目标会变化时传入模板 ref，组件内通过 `useTheme()` 读取当前作用域。目标释放后恢复宿主最近声明的预设、颜色模式和自定义变量，保留内联变量的优先级。预设、应用挂载与水合初始化见 [主题定制](../../apps/docs/guide/theme.md)。

[文档主题实验室](../../apps/docs/guide/theme-playground.md) 在文档站生成 `.theme-custom` CSS、预览主题、检查对比度与令牌覆盖率。沉淀为可安装组件须有明确需求。
