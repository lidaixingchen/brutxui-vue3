import { defineAsyncComponent, h } from 'vue'

export const CalendarComponent = defineAsyncComponent(async () => {
    try {
        const { default: Calendar } = await import('./CalendarComponent.vue')
        return Calendar
    } catch {
        console.warn('[BrutxUI] Calendar component requires v-calendar. Install it: pnpm add v-calendar')
        return {
            name: 'CalendarUnavailable',
            render: () => h('div', { class: 'p-4 text-sm font-bold text-brutal-destructive' },
                '[BrutxUI] v-calendar is not installed: pnpm add v-calendar'),
        }
    }
})
