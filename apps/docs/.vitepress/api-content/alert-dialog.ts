import { buttonAttributes, textElementAttributes } from '../api-native-attributes'
import { panelAttributes } from '../api-panel-attributes'
import type { ApiContent } from '../api-types'

const alertButtonAttributes = {
    as: {
        zh: '选择根元素的标签或组件；asChild 为真时使用默认插槽中的子元素。',
        en: 'Selects the root tag or component; asChild uses the child from the default slot instead.',
        fallback: {
            'zh-CN': '默认渲染原生 button。',
            en: 'Renders a native button by default.',
        },
    },
    asChild: {
        zh: '将根属性、样式和关闭交互合并到默认插槽中的单个子元素，子元素需保留可访问的按钮交互。',
        en: 'Merges root props, styles, and closure behavior into the single default-slot child, which must retain accessible button interaction.',
        fallback: {
            'zh-CN': '未提供时，底层 Primitive 使用 false。',
            en: 'When omitted, the underlying Primitive uses false.',
        },
    },
    ...buttonAttributes,
    type: {
        zh: '设置原生按钮的行为：普通按钮、提交表单或重置表单。',
        en: 'Selects native button behavior: a regular button, form submission, or form reset.',
        fallback: {
            'zh-CN': '未提供且 Reka 原语的 as 为 button 时，底层 DialogClose 使用 type="button"。',
            en: 'When omitted and the Reka primitive uses as="button", the underlying DialogClose supplies type="button".',
        },
    },
    autofocus: { zh: '向浏览器请求自动聚焦，面板打开时仍会执行焦点管理。', en: 'Requests browser autofocus. The panel also manages initial focus on open.' },
}

const content = {
    complete: true,
    members: {
        AlertDialogContent: {
            props: {
                ...panelAttributes,
                onOpenAutoFocus: { zh: '打开时优先聚焦取消按钮，按钮缺失或无法聚焦时停在面板上。可调用 preventDefault() 并指定面板内的焦点。', en: 'Focuses Cancel on open, falling back to the panel when Cancel is missing or cannot receive focus. Call preventDefault() and focus a target in the panel to override this.' },
                class: { zh: '合并到对话框内容面板的补充 CSS 类名。', en: 'Additional CSS classes merged into the dialog content panel.' },
                overlayClass: { zh: '合并到遮罩层的补充 CSS 类名，用于定制遮罩样式。', en: 'Additional CSS classes merged into the overlay for styling its backdrop.' },
            },
            slots: { default: { zh: '对话框面板内容，通常组合标题、描述和操作按钮；内容通过内置 Portal 渲染。', en: 'The dialog panel content, usually composing a title, description, and action buttons; it is rendered through the built-in Portal.' } },
        },
        AlertDialogAction: {
            props: {
                variant: { zh: '确认按钮的颜色、边框和交互状态样式变体。', en: 'The action button’s color, border, and interaction-state style variant.' },
                class: { zh: '合并到确认按钮根元素的补充 CSS 类名。', en: 'Additional CSS classes merged into the action button root.' },
                ...alertButtonAttributes,
                onClick: {
                    zh: '监听确认按钮的原生激活点击，通常由鼠标、触摸或键盘触发；Reka 的点击处理器同时请求关闭对话框。',
                    en: 'Handles native activation clicks, typically from a mouse, touch, or keyboard; Reka’s click handler also requests dialog closure.',
                    notes: {
                        'zh-CN': ['异步回调不会使 AlertDialogAction 等待操作完成；需要业务控制关闭时，通过 AlertDialogRoot 的受控 open 状态管理。'],
                        en: ['An asynchronous callback does not make AlertDialogAction wait for completion; use controlled open state on AlertDialogRoot when application logic must manage closure.'],
                    },
                },
            },
            slots: { default: { zh: '确认按钮的文字或图标；asChild 为真时提供承接属性和交互的单个子元素。', en: 'The action button’s text or icon; with asChild, provide a single child that receives the props and interaction behavior.' } },
        },
        AlertDialogCancel: {
            props: {
                class: { zh: '合并到取消按钮根元素的补充 CSS 类名；按钮使用 outline 变体。', en: 'Additional CSS classes merged into the cancel button root, which uses the outline variant.' },
                ...alertButtonAttributes,
                onClick: {
                    zh: '监听取消操作。激活按钮时，原语同时请求关闭对话框。',
                    en: 'Listens for cancellation. Activating the button also requests dialog closure.',
                },
            },
            slots: { default: { zh: '取消按钮内容。打开时优先聚焦此按钮，激活后请求关闭对话框。', en: 'Content of the cancel button. It receives initial focus when available and requests closure when activated.' } },
        },
        AlertDialogDescription: {
            props: { ...textElementAttributes, class: { zh: '合并到对话框描述元素的补充 CSS 类名。', en: 'Additional CSS classes merged into the dialog description element.' } },
            slots: { default: { zh: '解释待确认操作及其后果的描述内容，由 Reka 关联为对话框的无障碍描述。', en: 'Content explaining the operation and its consequences, associated by Reka with the dialog’s accessible description.' } },
        },
        AlertDialogFooter: {
            props: { class: { zh: '合并到操作按钮底部容器的补充 CSS 类名。', en: 'Additional CSS classes merged into the footer container for action buttons.' } },
            slots: { default: { zh: '底部操作内容，通常放置取消和确认按钮；未提供此插槽时不渲染底部容器。', en: 'Footer actions, usually cancel and confirmation buttons; the footer container is omitted when this slot is not provided.' } },
        },
        AlertDialogHeader: {
            props: { class: { zh: '合并到标题和描述头部容器的补充 CSS 类名。', en: 'Additional CSS classes merged into the header container for the title and description.' } },
            slots: { default: { zh: '头部内容，通常组合 AlertDialogTitle 和 AlertDialogDescription。', en: 'Header content, usually combining AlertDialogTitle and AlertDialogDescription.' } },
        },
        AlertDialogTitle: {
            props: { ...textElementAttributes, class: { zh: '合并到对话框标题元素的补充 CSS 类名。', en: 'Additional CSS classes merged into the dialog title element.' } },
            slots: {
                default: {
                    zh: '对话框标题，由 Reka 关联为无障碍名称；应提供说明待确认操作的标题。',
                    en: 'The dialog title, associated by Reka with its accessible name; supply a title describing the operation to confirm.',
                    fallback: {
                        'zh-CN': '插槽为空或仅包含空白时使用 dialog.alertTitle，默认显示“操作确认”。',
                        en: 'An empty or whitespace-only slot uses dialog.alertTitle, which is “Alert” in the English locale.',
                    },
                },
            },
        },
    },
} satisfies ApiContent

export default content
