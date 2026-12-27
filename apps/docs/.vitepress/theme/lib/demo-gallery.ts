import { computed } from 'vue'
import { withBase } from 'vitepress'
import { useI18n } from './i18n'

export function useDemoGallery() {
    const { text } = useI18n()
    const prints = computed(() => ({
        tram: {
            src: withBase('/gallery/tram.webp'),
            title: text('海边电车', 'Coastal tram'),
            alt: text('黄色电车沿着坡道驶向海边', 'A yellow tram on a steep street by the sea'),
        },
        lighthouse: {
            src: withBase('/gallery/lighthouse.webp'),
            title: text('海角灯塔', 'On the headland'),
            alt: text('蓝色海浪拍打红白灯塔下的礁石', 'Blue waves breaking below a red and white lighthouse'),
        },
        camp: {
            src: withBase('/gallery/camp.webp'),
            title: text('山湖营地', 'Lakeside camp'),
            alt: text('弯月下，橙色帐篷旁的湖面映出雪山', 'Snowy peaks reflected in a lake beside an orange tent at dusk'),
        },
    }))

    return { prints, gallery: computed(() => Object.values(prints.value)) }
}
