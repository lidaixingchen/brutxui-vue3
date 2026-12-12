# Tailwind v4 机制说明

本文解释组件规则依赖的 CSS 生成与类名合并行为。适用版本见 [UI 包清单](../../packages/ui/package.json)，`cn()` 的实现见 [类名合并工具](../../packages/ui/src/lib/utils.ts)。

## §1 焦点样式与元素级 outline 变量

Tailwind 用 `@property` 注册 `--tw-outline-style`，设置 `inherits: false` 和 `initial-value: solid`。在同一元素上，`outline-none` 将变量设为 `none`，`outline-<n>` 读取该变量并设置宽度。颜色工具类仅设置轮廓颜色。

BrutxUI 用 Ring 绘制焦点。Ring 与硬阴影在 `box-shadow` 中分层；`outline-hidden` 在常规模式隐藏浏览器默认轮廓，并为 `forced-colors: active` 提供轮廓。在 `focus-within` 容器承载焦点样式时，内部的 input 或 textarea 可以用 `outline-none` 隐藏自身默认轮廓。焦点承载元素的类名见 [视觉系统 R7](VISUAL_SYSTEM.md#r7-焦点指示体系-focus-ring)。

## §2 同组过渡类的合并

`cn()` 将 `clsx()` 的结果交给 `tailwind-merge`。当两个过渡类属于同组且修饰条件相同，后写的类覆盖前面的类，时长类保留。可在 `packages/ui/` 运行：

```bash
node --input-type=module -e "import { twMerge } from 'tailwind-merge'; console.log(twMerge('transition-all duration-150','transition-[transform,box-shadow]'))"
```

输出为 `duration-150 transition-[transform,box-shadow]`。同一交互元素只声明一份过渡。需要覆盖共享变体时，将实际变化的属性完整写在过渡类中。Tailwind 位移工具类设置独立的 `translate` 属性，编写过渡列表时按生成的 CSS 选择属性。

## §3 自定义工具类的变体支持

由 `@theme` 派生或经 `@utility` 注册的工具类可生成 `hover:`、`focus:` 和 `data-[...]:` 等变体。普通 `@layer utilities` 声明只提供原始选择器。需要变体时必须使用 `@theme` 或 `@utility`。

- `shadow-brutal*` 由普通 `@theme` 派生，进入 Tailwind 的阴影组装通道，与 Ring 分层显示。
- `border-3` 和 `rounded-brutal` 通过 `@theme inline` 注册，在应用工具类的元素上读取 `--brutal-border-width` 和 `--brutal-radius`。
- `border-brutal`、`border-brutal-dashed` 及纹理工具类通过 `@utility` 注册。

## §4 源码扫描与完整类名

[组件库样式](../../packages/ui/src/styles.css) 使用 `@source` 扫描 Vue 和 TypeScript 源码。扫描器按完整字面量识别类名。例如 `h-[var(--sep-thickness)]` 可以扫描，而在 `h-[var(--sep-thickness,${DEFAULT_THICKNESS})]` 中插入数值无法生成展开后的样式。可从封闭常量表选择完整类名后交给 `cn()`。产物 CSS 需要的类名应保留在非测试源码中。

```bash
pnpm --filter brutx-ui-vue check:class-literals
```

## §5 设计令牌与生成范围

令牌在无外部依赖的 [设计令牌源文件](../../packages/shared/src/design-tokens.ts) 中维护。文件映射与同步流程见 [生成与构建机制](../architecture/生成与构建机制.md)。

颜色、边框宽度与圆角通过 `@theme inline` 在消费元素所在作用域解析运行时令牌，支持局部主题和组件级覆盖。字体、层级、阴影和缓动通过普通 `@theme` 生成。CLI 为没有 Tailwind v4 的项目提供相同令牌的 CSS 工具类。其标准阴影、悬停、焦点与激活态规则均从 `SHADOW_DEFINITIONS` 生成，并在消费元素上求值。

修改令牌源后运行生成命令。生成的 CSS、类名分组常量与 CLI 模板块由生成器维护。

```bash
pnpm generate:tokens
pnpm check:generated
pnpm check:contracts
```

## §6 颜色与层级类的覆盖

`cn()` 通过 `extendTailwindMerge` 将 `BRUTAL_COLOR_NAMES` 注册到 `theme.color`，将 `BRUTAL_Z_INDEX_NAMES` 注册到 `classGroups.z`。两份名单均由设计令牌派生，并同步到 UI 的类名合并工具与 CLI 分发模板。

| 合并表达式 | 保留的类 |
| --- | --- |
| `cn('bg-brutal-primary', 'bg-red-500')` | `bg-red-500` |
| `cn('text-brutal-fg', 'text-blue-600')` | `text-blue-600` |
| `cn('z-dialog', 'z-50')` | `z-50` |
| `cn('z-popover', 'z-dialog')` | `z-dialog` |

组件浮层的语义层级按 [视觉系统 R9](VISUAL_SYSTEM.md#r9-层级与浮层体系-z-index) 选择。
