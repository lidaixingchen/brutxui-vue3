import { h, type FunctionalComponent } from 'vue'
import { ImageOff, LoaderCircle } from '@lucide/vue'
import { imageFeedbackIconVariants, imageFeedbackLabelVariants } from './image-feedback-variants'
import './image-feedback.css'

interface ImageFeedbackProps {
    state: 'loading' | 'error'
    label: string
    alt?: string
}

/** 缩略图与图卡共用的状态提示，紧凑布局保留完整的辅助名称。 */
export const ImageFeedback: FunctionalComponent<ImageFeedbackProps> = ({ state, label, alt }) => {
    const failed = state === 'error'
    const name = failed && alt?.trim() ? `${alt} · ${label}` : label
    return h('div', {
        class: 'brutx-image-feedback pointer-events-none grid size-full max-h-[stretch] place-items-center overflow-hidden bg-brutal-bg text-brutal-fg select-none',
        'data-state': state,
        role: failed ? 'img' : 'status',
        'aria-label': name,
    }, [
        h(failed ? ImageOff : LoaderCircle, {
            class: imageFeedbackIconVariants({ state }),
            'aria-hidden': true,
        }),
        h('span', { class: imageFeedbackLabelVariants({ state }), 'aria-hidden': true }, label),
    ])
}
