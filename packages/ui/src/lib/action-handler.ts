import { camelize, getCurrentInstance, onBeforeUnmount, onBeforeUpdate, onUpdated, readonly, ref, toHandlerKey, type ComponentInternalInstance } from 'vue'

// Vue 会跳过只有已声明事件监听器变化的子组件更新。共用所属父组件的更新钩子，
// 让入口跟随最新绑定，并在子组件卸载时移除对应的同步函数。
const bindings = new WeakMap<ComponentInternalInstance, Set<() => void>>()

function observeBindings(parent: ComponentInternalInstance, sync: () => void) {
    let observers = bindings.get(parent)
    if (!observers) {
        const group = new Set<() => void>()
        bindings.set(parent, group)
        onUpdated(() => group.forEach(refresh => refresh()), parent)
        observers = group
    }
    observers.add(sync)
    onBeforeUnmount(() => observers.delete(sync))
}

export function useActionHandler<Args extends unknown[]>(event: string, emit: (...args: Args) => void) {
    const instance = getCurrentInstance()
    const original = toHandlerKey(event)
    const handler = toHandlerKey(camelize(event))
    const once = `${handler}Once`
    let consumed = false

    function hasListener(): boolean {
        const props = instance?.vnode.props
        return Boolean(props?.[original] || props?.[handler] || (props?.[once] && !consumed))
    }

    const available = ref(hasListener())
    function sync() {
        available.value = hasListener()
    }
    onBeforeUpdate(sync)
    if (instance?.parent) observeBindings(instance.parent, sync)

    function trigger(...args: Args): boolean {
        const handled = hasListener()
        if (instance?.vnode.props?.[once]) {
            consumed = true
            sync()
        }
        emit(...args)
        return handled
    }

    return { available: readonly(available), trigger }
}
