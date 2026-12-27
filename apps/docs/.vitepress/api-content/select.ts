import { elementAttributes } from '../api-native-attributes'
import type { ApiContent } from '../api-types'

const triggerLabels = {
    'aria-label': { zh: '触发器的显式名称，与 ariaLabel 对应。', en: 'Names the trigger, equivalent to ariaLabel.' },
    'aria-labelledby': { zh: '关联触发器的名称，与 ariaLabelledby 对应。', en: 'Labels the trigger by ID, equivalent to ariaLabelledby.' },
    'aria-describedby': { zh: '补充说明的元素 ID，与 ariaDescribedby 对应。', en: 'References descriptive text, equivalent to ariaDescribedby.' },
    ariaDescribedby: { zh: '以空格分隔的说明元素 ID。错误状态下先关联错误信息，再保留各项说明。', en: 'Space-separated description IDs. In the error state, the trigger references the error message first and retains the other descriptions.' },
}

const content = {
    complete: true,
    members: {
        Select: {
            props: {
                dir: { zh: '同时设置触发器与浮层的排版方向。默认使用 ConfigProvider 的方向，未配置时跟随父容器。', en: 'Sets the direction of both the trigger and the popup. Defaults to the ConfigProvider direction, then the parent layout.' },
                options: { zh: '一体化选择器的选项列表；每项提供 label 和非空 value，可选 disabled，并可带用于分组的自定义字段。', en: 'The unified select option list. Each option has a label and non-empty value, may be disabled, and can include custom fields used for grouping.' },
                groupField: { zh: '按指定字段分组，分组顺序取决于首次出现的位置。缺失或空白的组名会将该选项放在各组之后。', en: 'Groups options by this field in order of first appearance. Entries with missing or blank group names follow the groups.' },
                groupLabel: { zh: '从每组首个选项的指定字段读取标题。缺失或空白的标题使用组名。', en: 'Reads the heading from this field on the first option in each group. Missing or blank headings use the group name.' },
                placeholder: { zh: '尚未选择选项时显示的占位文字；未提供时使用当前语言的 select.placeholder 文案。', en: 'Placeholder text shown before an option is selected; when omitted, the localized select.placeholder message is used.' },
                emptyText: { zh: '一体化列表为空时的提示，默认使用当前语言的 select.emptyText。', en: 'Message for an empty options list. Defaults to the localized select.emptyText message.' },
                open: { zh: '受控的下拉面板展开状态。使用 v-model:open 回写展开或关闭请求。', en: 'Controls the dropdown. Use v-model:open to apply requests to open or close it.' },
                defaultOpen: { zh: '设置由组件管理开关时的初始展开状态。', en: 'Sets the initial open state of an uncontrolled dropdown.' },
                disabled: { zh: '禁用选择器并关闭下拉面板。恢复可用时保持关闭。', en: 'Disables the select and closes its dropdown. The dropdown stays closed when the select is enabled again.' },
                required: { zh: '将选择器标记为必填；一体化触发器在 required 为真时不显示清除操作。', en: 'Marks the select as required; the unified trigger hides its clear action while required is true.' },
                name: { zh: '传递给 SelectRoot 的表单字段名称。', en: 'The form field name passed to SelectRoot.' },
                id: { zh: '默认触发器的 DOM ID；自定义 trigger 插槽时由插槽内容自行提供 ID。', en: 'The DOM ID for the built-in trigger. With a custom trigger slot, the slot content supplies its own ID.' },
                ...triggerLabels,
                ariaLabelledby: { zh: '默认触发器关联名称元素的 ID；优先于 ariaLabel。自定义 trigger 插槽时由插槽内容自行绑定。', en: 'The ID of the name element associated with the built-in trigger; it takes precedence over ariaLabel. With a custom trigger slot, bind it on the slot content.' },
                ariaLabel: { zh: '默认触发器的显式无障碍名称；ariaLabelledby 优先，其次为关联的可见 Label，最后使用当前占位文案回退。', en: 'The explicit accessible name of the built-in trigger; ariaLabelledby takes precedence, followed by an associated visible label, then the current placeholder fallback.' },
                size: { zh: '默认触发器的尺寸变体。', en: 'The size variant of the built-in trigger.' },
                variant: { zh: '默认触发器的边框及状态变体。', en: 'The border and state variant of the built-in trigger.' },
                errorMessage: { zh: '传递给默认触发器的错误消息，用于错误提示语义。', en: 'The error message passed to the built-in trigger for its error-state semantics.' },
                clearable: { zh: '有选中值时显示独立的清除按钮。必填或禁用时隐藏。', en: 'Shows a separate clear button when a value is selected. Required and disabled selects hide it.' },
                position: { zh: '设置选项浮层相对触发器的定位模式。', en: 'Sets how the options panel is positioned relative to the trigger.' },
                class: { zh: '与 triggerClass 一起合并到默认触发器上的自定义 CSS 类。', en: 'Custom CSS classes merged onto the built-in trigger together with triggerClass.' },
                triggerClass: { zh: '追加到默认触发器的自定义 CSS 类。', en: 'Custom CSS classes added to the built-in trigger.' },
                contentClass: { zh: '追加到选项浮层的自定义 CSS 类。', en: 'Custom CSS classes added to the options panel.' },
                itemVariant: { zh: '应用到 options 自动生成的每个 SelectItem 的变体。', en: 'The variant applied to each SelectItem generated from options.' },
                modelValue: { zh: '当前选中的字符串值，通过 v-model 受控绑定；未选择时可为 undefined。', en: 'The currently selected string value, controlled with v-model; it may be undefined when nothing is selected.' },
            },
            events: {
                'update:open': { zh: '请求更改展开状态时触发。禁用已展开的面板会请求关闭一次。', en: 'Emitted when the dropdown requests a state change. Disabling an open dropdown requests a single close.' },
                'update:modelValue': { zh: '选择值变化时发出新值；在默认清除操作中发出 undefined。', en: 'Emits the new value when the selection changes; the built-in clear action emits undefined.' },
            },
            slots: {
                default: { zh: '接管整个 Select 内容。提供时组件不渲染默认触发器或由 options 生成的浮层，插槽需自行组合原语。', en: 'Replaces the entire Select content. When provided, the component renders neither its built-in trigger nor the options panel, so the slot must compose the primitives itself.' },
                trigger: { zh: '替换默认触发器；选项浮层仍由 options 自动生成，插槽没有参数。', en: 'Replaces the built-in trigger while the options panel is still generated from options. The slot receives no arguments.' },
            },
        },
        SelectContent: {
            props: {
                'aria-label': elementAttributes['aria-label'],
                'aria-labelledby': elementAttributes['aria-labelledby'],
                'aria-describedby': elementAttributes['aria-describedby'],
                onKeydown: elementAttributes.onKeydown,
                onWheel: elementAttributes.onWheel,
                position: { zh: '控制内容浮层相对触发器的定位方式。', en: 'Controls how the content panel is positioned relative to its trigger.' },
                class: { zh: '追加到浮动内容面板的自定义 CSS 类。', en: 'Custom CSS classes added to the floating content panel.' },
            },
            slots: { default: { zh: '渲染选项、分组和其他内容面板子项。', en: 'Renders options, groups, and other content-panel children.' } },
        },
        SelectItem: {
            props: {
                value: { zh: '此选项的非空唯一字符串值，用作选择结果。', en: 'The non-empty, unique string value of this option, used as the selection result.' },
                disabled: { zh: '阻止用户选择此选项。', en: 'Prevents the user from selecting this option.' },
                variant: { zh: '此选项的视觉变体。', en: 'The visual variant for this option.' },
                class: { zh: '追加到选项根元素的自定义 CSS 类。', en: 'Custom CSS classes added to the option root element.' },
                indicatorClass: { zh: '追加到选中状态指示器的自定义 CSS 类。', en: 'Custom CSS classes added to the selected-state indicator.' },
                iconClass: { zh: '追加到选中勾选图标的自定义 CSS 类。', en: 'Custom CSS classes added to the selected check icon.' },
                iconSize: { zh: '设置选中勾选图标的尺寸。', en: 'Sets the size of the selected check icon.' },
            },
            slots: { default: { zh: '显示在选项文字区域中的内容。', en: 'The content displayed in the option text area.' } },
        },
        SelectLabel: {
            props: { class: { zh: '追加到分组标题元素的自定义 CSS 类。', en: 'Custom CSS classes added to the group heading element.' } },
            slots: { default: { zh: '分组标题文本或其他标题内容。', en: 'The group heading text or other heading content.' } },
        },
        SelectScrollDownButton: {
            props: {
                class: { zh: '追加到向下滚动提示控件的自定义 CSS 类。', en: 'Custom CSS classes added to the scroll-down indicator control.' },
                iconSize: { zh: '设置向下滚动箭头图标的尺寸。', en: 'Sets the size of the scroll-down arrow icon.' },
            },
        },
        SelectScrollUpButton: {
            props: {
                class: { zh: '追加到向上滚动提示控件的自定义 CSS 类。', en: 'Custom CSS classes added to the scroll-up indicator control.' },
                iconSize: { zh: '设置向上滚动箭头图标的尺寸。', en: 'Sets the size of the scroll-up arrow icon.' },
            },
        },
        SelectSeparator: {
            props: {
                class: { zh: '追加到分隔线元素的自定义 CSS 类。', en: 'Custom CSS classes added to the separator element.' },
            },
        },
        SelectTrigger: {
            props: {
                size: { zh: '触发器的尺寸变体，同时决定下拉图标的尺寸映射。', en: 'The trigger size variant, which also determines the mapped dropdown icon size.' },
                variant: { zh: '触发器的边框及状态变体。', en: 'The trigger border and state variant.' },
                errorMessage: { zh: '错误态消息，错误状态下用于关联触发器的错误提示。', en: 'The error-state message associated with the trigger when it is invalid.' },
                disabled: { zh: '禁用触发器和清除操作。', en: 'Disables the trigger and its clear action.' },
                id: { zh: '原生触发按钮的 DOM ID。', en: 'The DOM ID of the native trigger button.' },
                title: { zh: '触发器的悬停提示；未提供显式 ARIA 名称时，默认使用当前语言的 select.placeholder 文案作为无障碍名称回退。', en: 'The trigger hover tooltip. When no explicit ARIA name is provided, the localized select.placeholder text is used as the accessible-name fallback.' },
                ...triggerLabels,
                ariaLabelledby: { zh: '关联名称元素的 ID；优先于 ariaLabel、可见 Label 和 title 回退。', en: 'The ID of the associated name element; it takes precedence over ariaLabel, a visible label, and the title fallback.' },
                ariaLabel: { zh: '触发器的显式无障碍名称；未设置或为空时使用关联的可见 Label 或 title 回退。', en: 'The explicit accessible name of the trigger; when omitted or blank, an associated visible label or the title fallback is used.' },
                clearable: { zh: '有选中值时显示可通过 Tab 访问的清除按钮。必填或禁用时隐藏。', en: 'Shows a keyboard-accessible clear button for a selected value unless the select is required or disabled.' },
                modelValue: { zh: '当前值，仅用于判断是否存在可清除的选中内容。', en: 'The current value, used to determine whether there is a selection to clear.' },
                class: { zh: '追加到触发按钮的自定义 CSS 类。', en: 'Custom CSS classes added to the trigger button.' },
                iconClass: { zh: '追加到下拉指示图标的自定义 CSS 类。', en: 'Custom CSS classes added to the dropdown indicator icon.' },
            },
            events: { clear: { zh: '用户执行清除操作时发出；该事件本身不承载参数。', en: 'Emitted when the user activates the clear action; the event carries no payload.' } },
            slots: { default: { zh: '触发器显示内容，通常包含 SelectValue。', en: 'The trigger content, usually including SelectValue.' } },
        },
    },
} satisfies ApiContent

export default content
