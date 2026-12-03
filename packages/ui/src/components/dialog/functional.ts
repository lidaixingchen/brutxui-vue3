import { h, defineComponent, isVNode, type Component, type FunctionalComponent, type VNode, type VNodeChild, type AppContext } from 'vue'
import { DialogRoot } from 'reka-ui'
import DialogEnhanced from './DialogEnhanced.vue'
import DialogHeader from './DialogHeader.vue'
import DialogTitle from './DialogTitle.vue'
import DialogDescription from './DialogDescription.vue'
import DialogFooter from './DialogFooter.vue'
import { mountOverlay, type OverlayInstanceHandle } from '@/lib/render-imperative'

export type RenderableContent = string | Component | VNode | (() => string | Component | VNode | null)

export type DialogSize = 'sm' | 'default' | 'lg' | 'xl' | 'full'

const DIALOG_SIZE_CLASSES: Record<DialogSize, string> = {
    sm: 'max-w-sm',
    default: 'max-w-md',
    lg: 'max-w-lg',
    xl: 'max-w-xl',
    full: '',
}

export type DialogAction = 'confirm' | 'cancel' | 'close' | 'destroy'

export interface DialogResult<T = unknown> {
    action: DialogAction
    data?: T
}

export interface ShowDialogOptions<T = unknown> {
    title?: string
    description?: string
    content?: RenderableContent
    footer?: RenderableContent | ((context: { close: (result?: DialogResult<T>) => void }) => RenderableContent)
    draggable?: boolean
    dragHandle?: string | HTMLElement
    bounds?: 'parent' | 'viewport' | { top: number; left: number; right: number; bottom: number }
    initialPosition?: { x: number; y: number }
    resizable?: boolean
    minWidth?: number
    minHeight?: number
    maxWidth?: number
    maxHeight?: number
    aspectRatio?: number
    showCloseButton?: boolean
    forceMount?: boolean
    fullscreen?: boolean
    beforeClose?: () => boolean | Promise<boolean>
    destroyOnClose?: boolean
    zIndex?: number
    class?: string
    size?: DialogSize
    appContext?: AppContext
    transitionDuration?: number
    onCancel?: () => void
}

export type DialogInstance<T = unknown> = OverlayInstanceHandle<DialogResult<T> | undefined>

type DialogRenderValue = VNodeChild | Component
type DialogRenderFunction = (
    props: Record<string, unknown>,
    context: Parameters<FunctionalComponent>[1],
) => DialogRenderValue

const slotComponents = new WeakMap<DialogRenderFunction, FunctionalComponent>()

function asSlotComponent(render: DialogRenderFunction): FunctionalComponent {
    const existing = slotComponents.get(render)
    if (existing) return existing

    // Vue 读取原函数的静态声明，包装函数保留渲染上下文参数并处理工厂返回值。
    const component: FunctionalComponent = (props, context) => renderSlot(render(props, context))
    Object.setPrototypeOf(component, render)
    slotComponents.set(render, component)
    return component
}

function renderSlot<T>(value: DialogRenderValue | ShowDialogOptions<T>['footer'], props?: Record<string, unknown>): VNodeChild {
    if (typeof value === 'string') {
        return value ? h('div', { class: 'text-sm font-medium leading-relaxed' }, value) : null
    }
    if (typeof value === 'function') {
        const component = '__vccOpts' in value ? value as Component : asSlotComponent(value as DialogRenderFunction)
        return h(component, props)
    }
    if (value && typeof value === 'object' && !isVNode(value) && !Array.isArray(value)) {
        return h(value)
    }
    return value
}

function getDialogEnhancedProps<T>(options: ShowDialogOptions<T>): Record<string, unknown> {
    const keys: Array<keyof ShowDialogOptions<T>> = [
        'draggable',
        'dragHandle',
        'bounds',
        'initialPosition',
        'resizable',
        'minWidth',
        'minHeight',
        'maxWidth',
        'maxHeight',
        'aspectRatio',
        'showCloseButton',
        'forceMount',
        'fullscreen',
        'beforeClose',
        'destroyOnClose',
        'zIndex',
        'class',
    ]
    const props: Record<string, unknown> = {}
    for (const key of keys) {
        if (options[key] !== undefined) {
            props[key] = options[key]
        }
    }

    const size = options.size
    if (size === 'full') {
        props.fullscreen = true
    } else if (size) {
        const sizeClass = DIALOG_SIZE_CLASSES[size]
        const existingClass = (props.class as string) || ''
        props.class = existingClass ? `${existingClass} ${sizeClass}` : sizeClass
    }

    return props
}

/**
 * 命令式展示通用 Dialog 容器
 */
export function showDialog<T = unknown>(options: ShowDialogOptions<T> = {}): DialogInstance<T> {
    let overlayContext: {
        close: (result?: DialogResult<T>) => void
    } | null = null
    const footerProps = {
        close: (result: DialogResult<T> = { action: 'close' }) => overlayContext?.close(result),
    }

    const DialogImperativeWrapper = defineComponent({
        name: 'DialogImperativeWrapper',
        props: {
            open: { type: Boolean, default: true },
        },
        emits: ['update:open'],
        setup(props, { emit }) {
            return () => {
                return h(
                    DialogRoot,
                    {
                        open: props.open,
                        'onUpdate:open': (val: boolean) => {
                            emit('update:open', val)
                        },
                    },
                    {
                        default: () =>
                            h(
                                DialogEnhanced,
                                {
                                    ...getDialogEnhancedProps(options),
                                },
                                {
                                    default: () => [
                                        options.title
                                            ? h(DialogHeader, null, {
                                                  default: () =>
                                                      h(DialogTitle, null, {
                                                          default: () => options.title,
                                                      }),
                                              })
                                            : null,
                                        options.description
                                            ? h(DialogDescription, null, {
                                                  default: () => options.description,
                                              })
                                            : null,
                                        options.content
                                            ? h('div', { class: 'py-4' }, [
                                                  renderSlot(options.content),
                                              ])
                                            : null,
                                        options.footer
                                            ? h(DialogFooter, null, {
                                                  default: () => renderSlot(options.footer, footerProps),
                                              })
                                            : null,
                                    ],
                                }
                            ),
                    }
                )
            }
        },
    })

    const handle = mountOverlay<Record<string, unknown>, DialogResult<T> | undefined>(
        DialogImperativeWrapper,
        (context) => {
            overlayContext = context
            return {
                open: context.isOpen.value,
                'onUpdate:open': (val: boolean) => {
                    if (!val) context.close({ action: 'cancel' })
                },
            }
        },
        {
            appContext: options.appContext,
            transitionDuration: options.transitionDuration,
            modal: false,
            defaultResults: { close: undefined, destroy: { action: 'destroy' } },
            onSettle: (result) => {
                if (result?.action === 'cancel') options.onCancel?.()
            },
        }
    )

    return {
        ...handle,
        close: (result = { action: 'close' }) => handle.close(result),
    }
}
