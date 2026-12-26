import { buttonAttributes, elementAttributes } from '../api-native-attributes'
import type { ApiContent } from '../api-types'

const content = {
    complete: true,
    members: {
        Popover: {
            props: {
                defaultOpen: { zh: '非受控模式下首次渲染时的打开状态；省略时由 Reka UI 原语使用其默认关闭状态。', en: 'The initial open state in uncontrolled mode; when omitted, the Reka UI primitive starts closed.' },
                open: { zh: '受控的打开状态；监听 `update:open` 并回写该属性以保持同步。', en: 'The controlled open state. Listen for `update:open` and update this prop to keep it in sync.' },
                modal: { zh: '启用模态行为时禁用外部元素交互，并将屏幕阅读器关注限制在弹出内容中。', en: 'Enables modal behavior, disabling interaction with outside elements and limiting screen-reader focus to the popover content.' },
            },
            events: {
                'update:open': { zh: '打开状态变化时发出新布尔值，用于受控模式更新。', en: 'Emits the new boolean open state for controlled usage.' },
            },
            slots: { default: { zh: 'Popover 内部的触发器、内容面板及其他 Reka UI 子原语。', en: 'The trigger, content panel, and other Reka UI primitives inside the popover.' } },
        },
        PopoverContent: {
            props: {
                ...elementAttributes,
                forceMount: { zh: '在关闭状态也保留内容节点，适合由调用方接管显示和动画。', en: 'Keeps the content mounted while closed for custom visibility and animation control.' },
                side: { zh: '面板相对锚点的首选方向。默认避让时，左右均放不下的面板会转到上方或下方。', en: 'Sets the preferred side of the anchor. With default collision handling, a panel too wide for either side moves above or below.' },
                sideFlip: { zh: '避让边界时允许换到锚点的另一侧。', en: 'Allows the panel to flip to the opposite side when it would cross a boundary.' },
                alignOffset: { zh: '沿对齐方向移动面板，单位为像素。', en: 'Shifts the panel along the alignment axis in pixels.' },
                alignFlip: { zh: '允许碰撞避让时翻转起始和结束对齐。', en: 'Allows collision handling to swap start and end alignment.' },
                avoidCollisions: { zh: '根据可用空间翻转或移动面板，使内容留在边界内。', en: 'Lets the panel flip or shift to fit within the available space.' },
                collisionBoundary: { zh: '指定一个或多个用于判断面板是否越界的元素。', en: 'Sets one or more elements as boundaries for collision handling.' },
                arrowPadding: { zh: '箭头与面板边缘之间保留的最小像素间距。', en: 'Sets the minimum gap in pixels between the arrow and the panel edge.' },
                hideShiftedArrow: { zh: '面板避让后，箭头无法指向锚点中心时将其隐藏。', en: 'Hides the arrow when a shift leaves it unable to point at the center of the anchor.' },
                sticky: { zh: '`partial` 在锚点部分可见时约束面板，`always` 在锚点移出边界后仍约束面板。', en: '`partial` constrains the panel while the anchor is partly visible. `always` also constrains it once the anchor leaves the boundary.' },
                hideWhenDetached: { zh: '定位锚点被完全遮挡时隐藏面板。', en: 'Hides the panel when its anchor is completely obscured.' },
                positionStrategy: { zh: '选择浮层定位容器的 CSS 定位方式。', en: 'Selects the CSS positioning mode of the floating wrapper.' },
                updatePositionStrategy: { zh: '`optimized` 按需更新位置。`always` 逐帧跟踪移动的锚点。', en: '`optimized` updates positioning as needed. `always` tracks a moving anchor every frame.' },
                disableUpdateOnLayoutShift: { zh: '关闭由布局偏移触发的位置刷新。', en: 'Turns off position updates triggered by layout shifts.' },
                prioritizePosition: { zh: '优先将面板保留在视口内，空间不足时可能覆盖锚点。', en: 'Keeps the panel in the viewport even if it must overlap the anchor.' },
                reference: { zh: '使用指定的元素或虚拟元素代替默认锚点进行定位。', en: 'Uses an element or a virtual element as the positioning reference in place of the default anchor.' },
                onOpenAutoFocus: { zh: '通过 `@open-auto-focus` 监听初始聚焦。调用 `preventDefault()` 可自行选择焦点。', en: 'Use `@open-auto-focus` to handle initial focus. Call `preventDefault()` to choose a focus target.' },
                onCloseAutoFocus: { zh: '通过 `@close-auto-focus` 监听面板关闭时的焦点恢复。', en: 'Use `@close-auto-focus` to observe focus restoration when the panel closes.' },
                onEscapeKeyDown: { zh: '通过 `@escape-key-down` 处理 Escape。阻止默认行为可保持面板打开。', en: 'Use `@escape-key-down` to handle Escape. Prevent the default action to keep the panel open.' },
                onPointerDownOutside: { zh: '通过 `@pointer-down-outside` 监听面板外部的指针按下。', en: 'Use `@pointer-down-outside` to handle a pointer press outside the panel.' },
                onFocusOutside: { zh: '通过 `@focus-outside` 监听焦点移到面板外部。', en: 'Use `@focus-outside` to handle focus moving outside the panel.' },
                onInteractOutside: { zh: '通过 `@interact-outside` 统一监听面板外的指针或焦点交互。', en: 'Use `@interact-outside` to handle both pointer and focus interactions outside the panel.' },
                as: { zh: '内容面板渲染的 HTML 标签或 Vue 组件，默认为 div。', en: 'The HTML tag or Vue component rendered for the panel. Defaults to div.' },
                asChild: { zh: '将面板的属性、名称与交互行为绑定到唯一的子元素。', en: 'Applies the panel attributes, accessible name, and interactions to its single child element.' },
                align: { zh: '内容面板相对于触发器的对齐位置。', en: 'The content panel alignment relative to its trigger.' },
                sideOffset: { zh: '内容面板与触发器之间的间距，单位为像素。', en: 'The pixel gap between the content panel and its trigger.' },
                collisionPadding: { zh: '浮层避让边界的内缩量；可传统一数值或按上、右、下、左分别设置。', en: 'The inset used for floating-content collision handling; accepts one number or per-side top/right/bottom/left values.' },
                class: { zh: '追加到 Reka UI 浮层内容元素的 CSS 类。', en: 'CSS classes added to the Reka UI floating content element.' },
            },
            slots: { default: { zh: '弹出面板中的内容。', en: 'The content rendered inside the popover panel.' } },
        },
        PopoverTrigger: {
            props: {
                ...buttonAttributes,
                id: { zh: '触发器 ID，同时作为弹出内容的名称引用；省略时自动生成。', en: 'The trigger ID, also used to label the popover content. An ID is generated when omitted.' },
                asChild: { zh: '将触发器的属性和交互行为合并到唯一子元素上。', en: 'Merges the trigger props and interaction behavior into its single child element.' },
                as: { zh: '选择触发器渲染的 HTML 标签或组件；`asChild` 启用时由子元素决定渲染目标。', en: 'Selects the HTML tag or component rendered as the trigger; the child determines the target when `asChild` is enabled.' },
            },
            slots: { default: { zh: '触发器的子内容，通常是按钮或链接。', en: 'The trigger content, usually a button or link.' } },
        },
    },
} satisfies ApiContent

export default content
