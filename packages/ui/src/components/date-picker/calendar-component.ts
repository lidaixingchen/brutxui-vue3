import { defineAsyncComponent, defineComponent, h, type Component } from 'vue'
import Skeleton from '../skeleton/Skeleton.vue'

// 首次定位就给日历留出一页的空间，避免异步加载后将弹层从触发器一侧移到另一侧。
const CalendarLoading = defineComponent({
    inheritAttrs: false,
    setup: () => () => h(Skeleton, { class: 'h-60 w-52 max-w-full' }),
})

function calendarUnavailable() {
    console.warn('[BrutxUI] Calendar component requires v-calendar. Install it: pnpm add v-calendar')
    return {
        name: 'CalendarUnavailable',
        render: () => h('div', { class: 'p-4 text-sm font-bold text-brutal-destructive' },
            '[BrutxUI] v-calendar is not installed: pnpm add v-calendar'),
    }
}

export function defineAsyncCalendar<T extends Component>(load: () => Promise<T>) {
    return defineAsyncComponent({
        delay: 0,
        loadingComponent: CalendarLoading,
        loader: () => load().catch(calendarUnavailable),
    })
}

export const CalendarComponent = defineAsyncCalendar(() => import('./CalendarComponent.vue').then(module => module.default))
