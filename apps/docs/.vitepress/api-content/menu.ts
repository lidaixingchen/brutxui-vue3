import type { ApiContent } from '../api-types'

const describe = (items: Record<string, [string, string]>) => Object.fromEntries(
    Object.entries(items).map(([name, [zh, en]]) => [name, { zh, en }]),
)

const content = {
    complete: true,
    members: {
        Menu: {
            props: describe({
                mode: ['设置菜单项的排列方向，可选水平或垂直。', 'Sets the menu item layout direction to horizontal or vertical.'],
                defaultActive: ['设置初始高亮菜单项的 index；该值也用于初始化当前激活项。', 'Sets the index of the initially highlighted menu item and initializes the active item.'],
                router: ['启用后，通过 Vue Router 导航至菜单项的 route 或 index，导航成功后更新高亮。', 'Navigates to each item’s route or index through Vue Router and updates the highlight after successful navigation.'],
                class: ['追加到菜单根元素的 CSS 类。', 'CSS classes added to the menu root element.'],
            }),
            events: describe({ select: ['用户激活菜单项时发出其 index。', 'Emits the item’s index when the user activates it.'] }),
            slots: describe({ default: ['菜单内容，通常包含 MenuItem 和 SubMenu。', 'Menu content, typically MenuItem and SubMenu components.'] }),
        },
        MenuItem: {
            props: describe({
                index: ['菜单项唯一标识，用于高亮和 select 事件。路由模式下可用作默认导航目标。', 'Unique item identifier for highlighting and the select event. It also serves as the default navigation target in router mode.'],
                disabled: ['禁用该菜单项的选择和导航交互。', 'Disables selection and navigation for this menu item.'],
                route: ['路由模式下点击此项要导航到的路径或路由对象。', 'The path or route object to navigate to when this item is clicked in router mode.'],
                inset: ['缩进菜单项内容，使其与含图标的项对齐。', 'Indents the item content to align it with items that include icons.'],
                class: ['追加到菜单项根元素的 CSS 类。', 'CSS classes added to the menu item root element.'],
            }),
            slots: describe({ default: ['菜单项的标签内容，可包含图标。', 'The menu item label, optionally including an icon.'] }),
        },
        SubMenu: {
            props: describe({
                index: ['子菜单唯一标识，用于菜单状态和嵌套层级标识。', 'Unique identifier for this submenu, used by menu state and nested hierarchy tracking.'],
                title: ['子菜单触发器标题；提供 title 插槽时由插槽内容呈现。', 'The submenu trigger title; the title slot provides the rendered content when supplied.'],
                disabled: ['禁用子菜单触发器，阻止展开交互。', 'Disables the submenu trigger and prevents it from opening.'],
                inset: ['缩进子菜单触发器内容，使其与含图标的菜单项对齐。', 'Indents the submenu trigger content to align it with menu items that include icons.'],
                class: ['追加到子菜单根容器的 CSS 类。', 'CSS classes added to the submenu root container.'],
                triggerClass: ['追加到子菜单标题触发器的 CSS 类。', 'CSS classes added to the submenu title trigger.'],
            }),
            slots: describe({
                title: ['自定义子菜单触发器内容；提供时优先于 title 属性。', 'Customizes the submenu trigger content and takes precedence over the title prop.'],
                default: ['子菜单内容，可包含 MenuItem 或继续嵌套 SubMenu。', 'Submenu content, which can contain MenuItem or further nested SubMenu components.'],
            }),
        },
    },
} satisfies ApiContent

export default content
