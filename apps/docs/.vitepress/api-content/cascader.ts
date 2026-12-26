import type { ApiContent } from '../api-types'

const describe = (items: Record<string, [string, string]>) => Object.fromEntries(
    Object.entries(items).map(([name, [zh, en]]) => [name, { zh, en }]),
)

const content = {
    complete: true,
    members: {
        Cascader: {
            props: describe({
                options: ['级联选择的嵌套选项树；每个选项通过 value、label 和可选 children 描述。', 'The nested option tree for cascading selection; each option uses value and label and may include children.'],
                modelValue: ['当前选择的路径；单选为单条 CascaderValue 路径，多选为路径数组，通过 v-model 绑定。', 'The selected paths, bound with v-model. Single mode uses one CascaderValue path; multiple mode uses an array of paths.'],
                open: ['下拉面板的受控展开状态；通过 v-model:open 同步。', 'The controlled open state of the dropdown panel, synchronized with v-model:open.'],
                multiple: ['允许同时选择多个选项路径；开启后 modelValue 为路径数组。', 'Allows selecting multiple option paths; modelValue is an array of paths when enabled.'],
                clearable: ['有选中值且控件可用时显示独立的清除按钮，可移除所有绑定路径，包括暂时缺失的路径。', 'Shows a separate clear button when a value is selected and the control is enabled. It removes all bound paths, including temporarily unavailable ones.'],
                checkStrictly: ['允许独立选择有子项的父节点，而不要求选择到叶子节点。', 'Allows parent nodes with children to be selected without requiring a leaf node.'],
                separator: ['设置触发器中同一路径各级标签之间显示的分隔符。', 'Sets the separator displayed between labels in a path on the trigger.'],
                maxDisplay: ['多选时触发器最多直接显示的路径数量，超出后显示当前可匹配的选中路径总数。', 'In multiple mode, the maximum number of paths shown directly in the trigger. Above this limit, the trigger shows the total number of currently matching selected paths.'],
                size: ['设置触发器按钮的尺寸变体。', 'Sets the trigger button size variant.'],
                placeholder: ['当前没有可匹配的选中路径时，触发器显示的文字。', 'Text shown in the trigger when no selected path matches the current options.'],
                disabled: ['禁用选择器并关闭下拉面板。恢复可用时保持关闭。', 'Disables the cascader and closes its dropdown. The dropdown stays closed when the cascader is enabled again.'],
                id: ['原生触发按钮的 DOM ID，可通过 Label 的 for 属性关联可见名称。', 'The DOM ID of the native trigger button, allowing a visible label to be associated through its for attribute.'],
                dropdownClass: ['追加到级联下拉面板的 CSS 类。', 'CSS classes added to the cascader dropdown panel.'],
                class: ['追加到选择器触发按钮的 CSS 类。', 'CSS classes added to the select trigger button.'],
                ariaLabelledby: ['关联名称元素的 ID；优先于 ariaLabel、可见 Label 和占位文案回退。', 'The ID of the associated name element; it takes precedence over ariaLabel, a visible label, and the placeholder fallback.'],
                ariaLabel: ['触发器的显式无障碍名称；ariaLabelledby 优先，其次为关联的可见 Label，最后使用占位文案回退。', 'The explicit accessible name of the trigger; ariaLabelledby takes precedence, followed by an associated visible label, then the placeholder fallback.'],
            }),
            events: describe({
                'update:modelValue': ['选择路径变化时发出新的路径值；配合 v-model 更新受控值。', 'Emits the updated path value when selection changes, for synchronizing the controlled value with v-model.'],
                'update:open': ['下拉面板展开状态变化时发出新布尔值，可用于 v-model:open。', 'Emits the new boolean when the dropdown open state changes and can be used with v-model:open.'],
                change: ['用户提交新的单选路径或多选路径集合时发出选择结果。', 'Emits the selected single path or set of paths when the user changes the selection.'],
                'open-change': ['下拉面板打开或关闭时发出当前展开状态。', 'Emits the current open state when the dropdown panel opens or closes.'],
            }),
        },
    },
} satisfies ApiContent

export default content
