import type { ApiContent } from '../api-types'

const describe = (items: Record<string, [string, string]>) => Object.fromEntries(
    Object.entries(items).map(([name, [zh, en]]) => [name, { zh, en }]),
)

const selectDescription: [string, string] = [
    '通过鼠标或键盘选择菜单项时触发。调用事件的 preventDefault() 可保持菜单打开。',
    'Fires when the item is selected by pointer or keyboard. Call preventDefault() on the event to keep the menu open.',
]

const disabledDescription: [string, string] = ['阻止用户选择此菜单项。', 'Prevents the user from selecting this menu item.']

const dangerToneDescription: [string, string] = [
    '通过 data-tone="danger" 为危险动作指定高亮色对。',
    'Use data-tone="danger" to apply the destructive highlight color pair.',
]

const collisionPaddingDescription: [string, string] = [
    '为面板与碰撞边界预留间距，支持统一像素值或按方向指定。',
    'Reserves space between the panel and its collision boundary, in pixels or per side.',
]

const content = {
    complete: true,
    members: {
        DropdownMenuContent: {
            props: describe({
                side: ['设置菜单相对触发器的首选方向。默认避让时，左右均放不下的菜单会转到上方或下方。', 'Sets the preferred side of the trigger. With default collision handling, a menu too wide for either side moves above or below.'],
                avoidCollisions: ['根据边界空间调整方向与位置。设为 false 可保留指定方向。', 'Adjusts placement to fit the collision boundary. Set to false to keep the requested side.'],
                prioritizePosition: ['优先把菜单移入可见范围，空间不足时可能覆盖触发器。', 'Prioritizes keeping the menu in view, even if it overlaps the trigger.'],
                sideOffset: ['设置内容面板与触发器之间的像素间距。', 'Sets the pixel offset between the content panel and its trigger.'],
                collisionPadding: collisionPaddingDescription,
                align: ['设置内容面板相对触发器的水平对齐方式。', 'Sets the horizontal alignment of the content panel relative to its trigger.'],
                to: ['设置弹出面板传送到的目标选择器或元素；未设置时挂载到 body。', 'Sets the selector or element used as the teleport target for the popup; it defaults to body.'],
                class: ['追加到下拉菜单内容面板的 CSS 类。', 'CSS classes added to the dropdown menu content panel.'],
            }),
            slots: describe({ default: ['菜单项、标签、分隔线或子菜单等菜单内容。', 'Menu content such as items, labels, separators, or submenus.'] }),
        },
        DropdownMenuCheckboxItem: {
            props: describe({
                dataTone: dangerToneDescription,
                disabled: disabledDescription,
                modelValue: ['复选框项的受控选中状态，支持 indeterminate；使用 update:modelValue 事件同步。', 'The controlled checked state of the checkbox item, including indeterminate; synchronize it with update:modelValue.'],
                defaultChecked: ['未传入 modelValue 时使用的初始选中状态。', 'The initial checked state used when modelValue is not provided.'],
                class: ['追加到复选框菜单项根元素的 CSS 类。', 'CSS classes added to the checkbox menu item root.'],
                iconSize: ['设置选中指示图标的尺寸。', 'Sets the size of the checked-state indicator icon.'],
            }),
            events: describe({
                select: selectDescription,
                'update:modelValue': ['选择时发出布尔值，半选状态在激活后变为选中。', 'Emits a boolean on activation. An indeterminate item becomes checked.'],
            }),
            slots: describe({ default: ['复选框菜单项的文字和其他内容。', 'The checkbox menu item’s label and other content.'] }),
        },
        DropdownMenuItem: {
            props: describe({
                dataTone: dangerToneDescription,
                inset: ['为菜单项增加缩进，使其与带图标或子菜单触发项对齐。', 'Adds indentation to align the item with icon-bearing items or submenu triggers.'],
                disabled: disabledDescription,
                textValue: ['设置用于键盘类型搜索的文本值；适用于项内容无法直接推断文字时。', 'Sets the text used for keyboard typeahead, especially when the item’s text cannot be inferred from its content.'],
                closeOnSelect: ['控制选择该项后是否关闭菜单。', 'Controls whether selecting this item closes the menu.'],
                class: ['追加到菜单项根元素的 CSS 类。', 'CSS classes added to the menu item root.'],
            }),
            events: describe({ select: selectDescription }),
            slots: describe({ default: ['菜单项的标签及其可选图标或快捷键说明。', 'The menu item label and any optional icon or shortcut hint.'] }),
        },
        DropdownMenuLabel: {
            props: describe({ inset: ['为菜单标签增加缩进，使其与菜单项内容对齐。', 'Adds indentation to align the menu label with menu item content.'], class: ['追加到菜单标签元素的 CSS 类。', 'CSS classes added to the menu label element.'] }),
            slots: describe({ default: ['菜单分组或菜单内容的标题。', 'The heading for a menu group or menu content.'] }),
        },
        DropdownMenuRadioItem: {
            props: describe({ dataTone: dangerToneDescription, disabled: disabledDescription, value: ['此单选项在 RadioGroup 中对应的字符串值。', 'The string value represented by this radio item in its RadioGroup.'], class: ['追加到单选菜单项根元素的 CSS 类。', 'CSS classes added to the radio menu item root.'] }),
            events: describe({ select: selectDescription }),
            slots: describe({ default: ['单选菜单项的标签和可选内容。', 'The radio menu item’s label and optional content.'] }),
        },
        DropdownMenuSeparator: {
            props: describe({ class: ['追加到菜单分隔线元素的 CSS 类。', 'CSS classes added to the menu separator element.'] }),
        },
        DropdownMenuShortcut: {
            props: describe({ class: ['追加到快捷键说明元素的 CSS 类。', 'CSS classes added to the keyboard shortcut hint element.'] }),
            slots: describe({ default: ['显示的快捷键文本或符号。', 'The keyboard shortcut text or symbols to display.'] }),
        },
        DropdownMenuSubContent: {
            props: describe({
                sideOffset: ['设置子菜单面板与触发器之间的像素间距。', 'Sets the pixel offset between the submenu panel and its trigger.'],
                collisionPadding: collisionPaddingDescription,
                class: ['追加到子菜单内容面板的 CSS 类。', 'CSS classes added to the submenu content panel.'],
            }),
            slots: describe({ default: ['子菜单中的菜单项及其分组内容。', 'Menu items and grouped content inside the submenu.'] }),
        },
        DropdownMenuSubTrigger: {
            props: describe({
                dataTone: dangerToneDescription,
                inset: ['为子菜单触发项增加缩进，使其与同级菜单项对齐。', 'Adds indentation to align the submenu trigger with sibling menu items.'],
                disabled: ['阻止打开此子菜单。', 'Prevents this submenu from opening.'],
                class: ['追加到子菜单触发项根元素的 CSS 类。', 'CSS classes added to the submenu trigger root.'],
                iconSize: ['设置表示子菜单展开方向的图标尺寸。', 'Sets the size of the icon indicating the submenu direction.'],
            }),
            slots: describe({ default: ['子菜单触发项显示的标签内容。', 'The label content displayed by the submenu trigger.'] }),
        },
    },
} satisfies ApiContent

export default content
