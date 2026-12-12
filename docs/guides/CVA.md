# CVA 变体声明规范

## 文件组织

1. 在与组件同目录的 `*-variants.ts` 用 `cva()` 定义变体。公共样式放在 base，颜色、尺寸等差异放在 `variants`，默认选择放在 `defaultVariants`。
2. 跨组件复用的选项放在 `shared-*-variants.ts`。组件展开共享的 `variants` 和 `defaultVariants`，再定义组件专用选项。
3. 在组件中使用 `computed(() => cn(...))`，将消费方的 `class` 放在合并表达式最后，模板绑定计算结果。变体映射的每个类都必须能作为完整字面量被扫描。见 [组件开发指南](COMPONENT_GUIDE.md)。

## 按钮示例

以下示例摘取 [按钮变体](../../packages/ui/src/components/button/button-variants.ts) 的文件结构和 `effect` 维度。颜色、尺寸与装饰形态由 [共享按钮变体](../../packages/ui/src/components/button/shared-button-variants.ts) 提供。

```ts
import { cva } from 'class-variance-authority'
import { baseButtonVariants } from './shared-button-variants'
import { FOCUS_RING_CLASSES } from '@/lib/utils'

export const buttonVariants = cva(
    [
        'inline-flex items-center justify-center gap-2',
        'border-3 border-brutal',
        'rounded-brutal',
        'font-black tracking-wide',
        'transition-all duration-150 motion-reduce:transition-none',
        FOCUS_RING_CLASSES,
        'disabled:opacity-50 disabled:pointer-events-none',
    ],
    {
        variants: {
            ...baseButtonVariants.variants,
            effect: {
                none: '',
                glitch: 'glitch-button relative',
            },
        },
        defaultVariants: {
            ...baseButtonVariants.defaultVariants,
            effect: 'none',
        },
    },
)
```

`danger` 使用危险语义色及其前景令牌。透明的 `outline`、`ghost` 和 `link` 变体通过 `text-current` 继承当前容器前景。悬停时 `outline` 反转背景与前景，`ghost` 使用柔和背景与基础前景，`link` 通过下划线反馈。

## 应用共享交互

- 有实体阴影的按钮通过共享按钮变体使用 [共享交互类](../../packages/ui/src/lib/brutal-interaction-variants.ts)。`ghost` 与 `link` 按 [视觉系统 R4](VISUAL_SYSTEM.md#r4-按压反馈-press-feedback) 的低强调规则处理。
- 集合选项行通过 `collectionItemVariants()` 实现稳定的行几何和行内焦点。组件变体管理密度、缩进、选择标记与业务状态。
- Switch 的外框与硬阴影保持固定，由内部滑钮位移和轨道变色表达状态。边框、阴影、颜色与焦点等规则统一见 [视觉系统指南](VISUAL_SYSTEM.md)。
