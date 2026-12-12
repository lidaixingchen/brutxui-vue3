# 组件与区块索引

按用途查第一列的用法。组名用于查找，导入时使用最后一列的部件名。组合式函数见[函数索引](./composables.md)。

- **npm** 从表中入口具名导入，如 `import { Button } from 'brutx-ui-vue/button'`。
- **CLI** 用安装名运行 `pnpm dlx brutx-vue@latest add button`。默认 Vite 项目从 `@/components/ui/<安装名>/<部件名>.vue` 默认导入，如 `@/components/ui/button/Button.vue`。自定义目录见[接入项目](./installation.md)。
- **组合组件** 按用法小节补齐所需的外部原语。例如 [Dialog](./components/feedback.md#dialog) 的根与触发器来自 `reka-ui`。

## 布局与容器组件

| 用途与用法 | CLI 安装名 | npm 入口 | 部件名 |
| --- | --- | --- | --- |
| [折叠面板 · Accordion](./components/layout.md#accordion) | `accordion` | `brutx-ui-vue/accordion` | `Accordion`、`AccordionContent`、`AccordionItem`、`AccordionTrigger` |
| [回到顶部 · Backtop](./components/layout.md#backtop) | `backtop` | `brutx-ui-vue/backtop` | `Backtop` |
| [面包屑 · Breadcrumb](./components/layout.md#breadcrumb) | `breadcrumb` | `brutx-ui-vue/breadcrumb` | `Breadcrumb`、`BreadcrumbEllipsis`、`BreadcrumbItem`、`BreadcrumbLink`、`BreadcrumbList`、`BreadcrumbPage`、`BreadcrumbSeparator` |
| [卡片 · Card](./components/layout.md#card) | `card` | `brutx-ui-vue/card` | `Card`、`CardContent`、`CardDescription`、`CardFooter`、`CardHeader`、`CardTitle` |
| [卡片窗口顶栏 · CardWindowHeader](./components/layout.md#cardwindowheader) | `card-window-header` | `brutx-ui-vue/card-window-header` | `CardWindowHeader` |
| [轮播图 · Carousel](./components/layout.md#carousel) | `carousel` | `brutx-ui-vue/carousel` | `Carousel`、`CarouselItem` |
| [导航菜单 · Menu](./components/layout.md#menu-导航菜单) | `menu` | `brutx-ui-vue/menu` | `Menu`、`MenuItem`、`SubMenu` |
| [滚动区域 · ScrollArea](./components/layout.md#scrollarea) | `scroll-area` | `brutx-ui-vue/scroll-area` | `ScrollArea`、`ScrollBar` |
| [分隔线 · Separator](./components/layout.md#separator) | `separator` | `brutx-ui-vue/separator` | `Separator` |
| [抽屉 · Sheet](./components/layout.md#sheet) | `sheet` | `brutx-ui-vue/sheet` | `SheetContent`、`SheetDescription`、`SheetFooter`、`SheetHeader`、`SheetTitle` |
| [步骤条 · Stepper](./components/layout.md#stepper) | `stepper` | `brutx-ui-vue/stepper` | `Stepper` |
| [标签页 · Tabs](./components/layout.md#tabs) | `tabs` | `brutx-ui-vue/tabs` | `Tabs`、`TabsContent`、`TabsList`、`TabsTrigger` |
| [时间线 · Timeline](./components/layout.md#timeline) | `timeline` | `brutx-ui-vue/timeline` | `Timeline`、`TimelineConnector`、`TimelineContent`、`TimelineDot`、`TimelineItem`、`TimelineSeparator` |
| [树形目录 · TreeView](./components/layout.md#treeview) | `tree-view` | `brutx-ui-vue/tree-view` | `TreeView`、`TreeViewNode` |
| [水印 · Watermark](./components/layout.md#watermark) | `watermark` | `brutx-ui-vue/watermark` | `Watermark` |

## 反馈与浮层组件

| 用途与用法 | CLI 安装名 | npm 入口 | 部件名 |
| --- | --- | --- | --- |
| [提示 · Alert](./components/feedback.md#alert) | `alert` | `brutx-ui-vue/alert` | `Alert`、`AlertDescription`、`AlertTitle` |
| [提示对话框 · AlertDialog](./components/feedback.md#alertdialog) | `alert-dialog` | `brutx-ui-vue/alert-dialog` | `AlertDialogAction`、`AlertDialogCancel`、`AlertDialogContent`、`AlertDialogDescription`、`AlertDialogFooter`、`AlertDialogHeader`、`AlertDialogTitle` |
| [命令面板 · Command](./components/feedback.md#command) | `command` | `brutx-ui-vue/command` | `Command`、`CommandDialog`、`CommandEmpty`、`CommandGroup`、`CommandInput`、`CommandItem`、`CommandList`、`CommandSeparator`、`CommandShortcut` |
| [对话框 · Dialog](./components/feedback.md#dialog) | `dialog` | `brutx-ui-vue/dialog` | `DialogContent`、`DialogDescription`、`DialogEnhanced`、`DialogFooter`、`DialogHeader`、`DialogOverlay`、`DialogTitle` |
| [下拉菜单 · DropdownMenu](./components/feedback.md#dropdownmenu) | `dropdown-menu` | `brutx-ui-vue/dropdown-menu` | `DropdownMenuCheckboxItem`、`DropdownMenuContent`、`DropdownMenuItem`、`DropdownMenuLabel`、`DropdownMenuRadioItem`、`DropdownMenuSeparator`、`DropdownMenuShortcut`、`DropdownMenuSubContent`、`DropdownMenuSubTrigger` |
| [无限滚动 · InfiniteScroll](./components/feedback.md#infinitescroll) | `infinite-scroll` | `brutx-ui-vue/infinite-scroll` | `InfiniteScroll` |
| [加载 · Loading](./components/feedback.md#loading) | `loading` | `brutx-ui-vue/loading` | `Loading` |
| [消息提示 · Message](./components/feedback.md#message) | `message` | `brutx-ui-vue/message` | `MessageContainer` |
| [消息对话框 · MessageBox](./components/feedback.md#messagebox) | `message-box` | `brutx-ui-vue/message-box` | `MessageBox` |
| [气泡确认框 · Popconfirm](./components/feedback.md#popconfirm) | `popconfirm` | `brutx-ui-vue/popconfirm` | `Popconfirm` |
| [弹出层 · Popover](./components/feedback.md#popover) | `popover` | `brutx-ui-vue/popover` | `Popover`、`PopoverContent`、`PopoverTrigger` |
| [结果 · Result](./components/feedback.md#result) | `result` | `brutx-ui-vue/result` | `Result` |
| [轻提示 · Toast](./components/feedback.md#toast) | `toast` | `brutx-ui-vue/toast` | `Toast`、`ToastContainer` |
| [工具提示 · Tooltip](./components/feedback.md#tooltip) | `tooltip` | `brutx-ui-vue/tooltip` | `TooltipContent`、`TooltipProvider` |
| [导览 · Tour](./components/feedback.md#tour) | `tour` | `brutx-ui-vue/tour` | `Tour` |

## 页面区块

| 用途与用法 | CLI 安装名 | npm 入口 | 部件名 |
| --- | --- | --- | --- |
| [认证卡片 · AuthCard](./blocks/pages.md#authcard) | `auth-card` | `brutx-ui-vue/auth-card` | `AuthCard` |
| [英雄区 · BrutalistHero](./blocks/marketing.md#brutalisthero) | `brutalist-hero` | `brutx-ui-vue/brutalist-hero` | `BrutalistHero` |
| [Cookie 同意 · CookieConsent](./blocks/feedback.md#cookieconsent) | `cookie-consent` | `brutx-ui-vue/cookie-consent` | `CookieConsent` |
| [仪表盘框架 · DashboardShell](./blocks/layout-nav.md#dashboardshell) | `dashboard-shell` | `brutx-ui-vue/dashboard-shell` | `DashboardShell` |
| [反馈表单 · FeedbackForm](./blocks/feedback.md#feedbackform) | `feedback-form` | `brutx-ui-vue/feedback-form` | `FeedbackForm` |
| [底部信息栏 · FooterSection](./blocks/layout-nav.md#footersection) | `footer-section` | `brutx-ui-vue/footer-section` | `FooterSection` |
| [顶部导航 · HeaderSection](./blocks/layout-nav.md#headersection) | `header-section` | `brutx-ui-vue/header-section` | `HeaderSection` |
| [定价区 · PricingSection](./blocks/marketing.md#pricingsection) | `pricing-section` | `brutx-ui-vue/pricing-section` | `PricingSection` |

## 数据展示组件

| 用途与用法 | CLI 安装名 | npm 入口 | 部件名 |
| --- | --- | --- | --- |
| [头像 · Avatar](./components/data.md#avatar) | `avatar` | `brutx-ui-vue/avatar` | `Avatar`、`AvatarFallback`、`AvatarImage` |
| [徽标 · Badge](./components/data.md#badge) | `badge` | `brutx-ui-vue/badge` | `Badge` |
| [对比滑块 · BeforeAfter](./components/data.md#beforeafter) | `before-after` | `brutx-ui-vue/before-after` | `BeforeAfter` |
| [聊天气泡 · ChatBubble](./components/data.md#chatbubble) | `chat-bubble` | `brutx-ui-vue/chat-bubble` | `ChatBubble`、`ChatContainer` |
| [代码块 · CodeBlock](./components/data.md#codeblock) | `code-block` | `brutx-ui-vue/code-block` | `CodeBlock` |
| [倒计时 · Countdown](./components/data.md#countdown) | `countdown` | `brutx-ui-vue/countdown` | `Countdown` |
| [数字滚动 · Counter](./components/data.md#counter) | `counter` | `brutx-ui-vue/counter` | `Counter` |
| [数据表格 · DataTable](./components/data.md#datatable) | `data-table` | `brutx-ui-vue/data-table` | `DataTable`、`DataTableColumnFilter` |
| [描述列表 · Descriptions](./components/data.md#descriptions) | `descriptions` | `brutx-ui-vue/descriptions` | `Descriptions`、`DescriptionsItem` |
| [图片 · Image](./components/data.md#image) | `image` | `brutx-ui-vue/image` | `Image` |
| [图片卡片 · ImageCard](./components/data.md#imagecard) | `image-card` | `brutx-ui-vue/image-card` | `ImageCard` |
| [键盘按键 · Kbd](./components/data.md#kbd) | `kbd` | `brutx-ui-vue/kbd` | `Kbd` |
| [跑马灯 · Marquee](./components/data.md#marquee) | `marquee` | `brutx-ui-vue/marquee` | `Marquee` |
| [分页 · Pagination](./components/data.md#pagination) | `pagination` | `brutx-ui-vue/pagination` | `Pagination` |
| [进度条 · Progress](./components/data.md#progress) | `progress` | `brutx-ui-vue/progress` | `Progress` |
| [骨架屏 · Skeleton](./components/data.md#skeleton) | `skeleton` | `brutx-ui-vue/skeleton` | `Skeleton`、`SkeletonAvatar`、`SkeletonCard`、`SkeletonTable`、`SkeletonText` |
| [加载指示器 · Spinner](./components/data.md#spinner) | `spinner` | `brutx-ui-vue/spinner` | `BarsSpinner`、`BlockSpinner`、`DotsSpinner`、`Spinner` |
| [统计数值 · Statistic](./components/data.md#statistic) | `statistic` | `brutx-ui-vue/statistic` | `Statistic` |
| [表格 · Table](./components/data.md#table) | `table` | `brutx-ui-vue/table` | `Table`、`TableBody`、`TableCaption`、`TableCell`、`TableFooter`、`TableHead`、`TableHeader`、`TableRow` |
| [虚拟滚动 · VirtualScroll](./components/data.md#virtualscroll) | `virtual-scroll` | `brutx-ui-vue/virtual-scroll` | `VirtualScroll` |

## 新粗野主义特色组件

| 用途与用法 | CLI 安装名 | npm 入口 | 部件名 |
| --- | --- | --- | --- |
| [粗野图腾 · BrutalShape](./components/brutal.md#brutalshape) | `brutal-shape` | `brutx-ui-vue/brutal-shape` | `BrutalShape` |
| [3D 悬浮卡片 · Card3D](./components/brutal.md#card3d) | `card-3d` | `brutx-ui-vue/card-3d` | `Card3D` |
| [颜色模式切换 · ColorModeSwitcher](./components/brutal.md#colormodeswitcher) | `color-mode-switcher` | `brutx-ui-vue/color-mode-switcher` | `ColorModeSwitcher` |
| [复制按钮 · CopyToClipboard](./components/brutal.md#copytoclipboard) | `copy-to-clipboard` | `brutx-ui-vue/copy-to-clipboard` | `CopyToClipboard` |
| [故障文本 · GlitchText](./components/brutal.md#glitchtext) | `glitch-text` | `brutx-ui-vue/glitch-text` | `GlitchText` |
| [看板 · KanbanBoard](./components/brutal.md#kanbanboard) | `kanban` | `brutx-ui-vue/kanban` | `KanbanBoard` |
| [噪点背景 · NoiseBackground](./components/brutal.md#noisebackground) | `noise-background` | `brutx-ui-vue/noise-background` | `NoiseBackground` |
| [刮刮卡 · ScratchCard](./components/brutal.md#scratchcard) | `scratch-card` | `brutx-ui-vue/scratch-card` | `ScratchCard` |
| [手绘图表 · SketchyChart](./components/brutal.md#sketchychart) | `sketchy-chart` | `brutx-ui-vue/sketchy-chart` | `SketchyChart` |
| [打字机文本 · TypewriterText](./components/brutal.md#typewritertext) | `typewriter-text` | `brutx-ui-vue/typewriter-text` | `TypewriterText` |

## 表单组件

| 用途与用法 | CLI 安装名 | npm 入口 | 部件名 |
| --- | --- | --- | --- |
| [按钮 · Button](./components/form.md#button) | `button` | `brutx-ui-vue/button` | `Button` |
| [日历 · Calendar](./components/form.md#calendar) | `calendar` | `brutx-ui-vue/calendar` | `Calendar` |
| [级联选择器 · Cascader](./components/form.md#cascader-级联选择器) | `cascader` | `brutx-ui-vue/cascader` | `Cascader` |
| [复选框 · Checkbox](./components/form.md#checkbox) | `checkbox` | `brutx-ui-vue/checkbox` | `Checkbox` |
| [颜色选择器 · ColorPicker](./components/form.md#colorpicker) | `color-picker` | `brutx-ui-vue/color-picker` | `ColorPicker`、`ColorPickerHistory`、`ColorPickerInput`、`ColorPickerPanel`、`ColorPickerSwatch` |
| [组合框 · Combobox](./components/form.md#combobox) | `combobox` | `brutx-ui-vue/combobox` | `Combobox` |
| [日期选择器 · DatePicker](./components/form.md#datepicker) | `date-picker` | `brutx-ui-vue/date-picker` | `DatePicker`、`DatePickerPanel`、`DatePickerPanelFooter`、`DatePickerRange`、`DatePickerRangePanel`、`DateTimePicker`、`DateTimePickerPanel`、`MonthPicker`、`MonthPickerPanel`、`TimePicker`、`WeekPicker`、`WeekPickerPanel`、`YearPicker`、`YearPickerPanel` |
| [表单 · Form](./components/form.md#form) | `form` | `brutx-ui-vue/form` | `Form`、`FormConditional`、`FormControl`、`FormDescription`、`FormField`、`FormItem`、`FormLabel`、`FormMessage`、`FormWizard` |
| [硬核输入框 · HardcoreInput](./components/form.md#hardcoreinput) | `hardcore-input` | `brutx-ui-vue/hardcore-input` | `HardcoreInput` |
| [输入框 · Input](./components/form.md#input) | `input` | `brutx-ui-vue/input` | `Input` |
| [标签 · Label](./components/form.md#label) | `label` | `brutx-ui-vue/label` | `Label` |
| [数字输入框 · NumberInput](./components/form.md#numberinput) | `number-input` | `brutx-ui-vue/number-input` | `NumberInput` |
| [单选组 · RadioGroup](./components/form.md#radiogroup) | `radio-group` | `brutx-ui-vue/radio-group` | `RadioGroup`、`RadioGroupItem` |
| [评分 · Rate](./components/form.md#rate-评分组件) | `rate` | `brutx-ui-vue/rate` | `Rate` |
| [选择器 · Select](./components/form.md#select) | `select` | `brutx-ui-vue/select` | `Select`、`SelectContent`、`SelectItem`、`SelectLabel`、`SelectScrollDownButton`、`SelectScrollUpButton`、`SelectSeparator`、`SelectTrigger` |
| [滑块 · Slider](./components/form.md#slider) | `slider` | `brutx-ui-vue/slider` | `Slider` |
| [开关 · Switch](./components/form.md#switch) | `switch` | `brutx-ui-vue/switch` | `Switch` |
| [标签输入 · TagsInput](./components/form.md#tagsinput) | `tags-input` | `brutx-ui-vue/tags-input` | `TagsInput`、`TagsInputInput`、`TagsInputItem`、`TagsInputItemDelete`、`TagsInputItemText` |
| [文本域 · Textarea](./components/form.md#textarea) | `textarea` | `brutx-ui-vue/textarea` | `Textarea` |
| [切换 · Toggle](./components/form.md#toggle) | `toggle` | `brutx-ui-vue/toggle` | `Toggle` |
| [切换组 · ToggleGroup](./components/form.md#togglegroup) | `toggle-group` | `brutx-ui-vue/toggle-group` | `ToggleGroup`、`ToggleGroupItem` |
| [穿梭框 · Transfer](./components/form.md#transfer-穿梭框) | `transfer` | `brutx-ui-vue/transfer` | `Transfer` |
| [树形选择器 · TreeSelect](./components/form.md#treeselect) | `tree-select` | `brutx-ui-vue/tree-select` | `TreeSelect`、`TreeSelectNode` |
| [上传 · Upload](./components/form.md#upload) | `upload` | `brutx-ui-vue/upload` | `Upload`、`UploadFileItem`、`UploadFileList`、`UploadTrigger` |
