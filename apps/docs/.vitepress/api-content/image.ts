import { elementAttributes } from '../api-native-attributes'
import type { ApiContent } from '../api-types'

const { onLoad: _load, onError: _error, ...frameAttributes } = elementAttributes

const content = {
    complete: true,
    members: {
        Image: {
            props: {
                ...frameAttributes,
                class: { zh: '合并到图片外框的自定义 CSS 类。默认最大宽度为父容器的宽度。原生属性与事件也传给外框。', en: 'Custom classes merged onto the frame. Its maximum width defaults to the parent width. The frame also receives native attributes and listeners.' },
                src: { zh: '主图地址。传入空白地址时直接使用备用图，两者均为空时显示错误插槽。预览列表为空时仅预览当前图片。', en: 'The primary URL. A blank value uses the fallback, or shows the error slot if both are blank. An empty preview list displays only the current image.' },
                alt: { zh: '传递给原生 img 的替代文本；应说明图片内容以供辅助技术读取。', en: 'Alternative text passed to the native img element; describe the image for assistive technology.' },
                fit: { zh: '设置图片的 CSS object-fit 填充模式。', en: 'Sets the image’s CSS object-fit mode.' },
                previewSrcList: { zh: '预览列表，可混用 URL 和 { src, alt }。匹配主图的项目沿用缩略图说明，其他项目未提供说明时读出位置。列表缩短时保留有效位置，超出时显示末项，空列表显示主图。', en: 'Accepts URLs and { src, alt } entries. A matching source can reuse the thumbnail description. Other entries without a description announce their position. Shorter lists keep a valid position or show the last item. An empty list shows the primary image.' },
                initialIndex: { zh: '从 0 开始的预览位置，限于列表范围。打开时优先匹配主图。切换位置或替换当前地址时恢复初始视角。', en: 'A zero-based index clamped to the list. Opening prefers an entry matching src. Changing the index or the current URL resets the view.' },
                hideOnClickModal: { zh: '启用后，点击预览遮罩关闭预览；关闭时焦点会归还到打开预览前的元素。', en: 'When enabled, clicking the preview backdrop closes the viewer and returns focus to the element that opened it.' },
                zoomRate: { zh: '每次缩放的倍率，需为大于 1 的有限数值。无效值使用默认倍率 1.2。', en: 'The multiplier for each zoom step. Values must be finite and greater than one. Invalid values use 1.2.' },
                preview: { zh: '打开带缩放、旋转和切图功能的预览。放大后可拖动或按 Shift 加方向键平移。点按倍率可重置视图。', en: 'Enables preview with zoom, rotation and navigation. Drag or use Shift with the arrow keys to pan after zooming in. Press the zoom percentage to reset the view.' },
                fallback: { zh: '主图加载失败后尝试的备用图片 URL。主图与备用图指向同一 URL 时共用加载结果。主图失败后更换备用 URL 会加载新的备用图。', en: 'A fallback image URL used after the primary image fails. The primary and fallback share a load result when both resolve to the same URL. Changing the fallback URL after the primary fails loads the new fallback.' },
                loading: { zh: '选择 eager 立即加载或 lazy 在元素接近视口时通过 IntersectionObserver 延迟加载。', en: 'Selects eager loading or lazy loading, which uses IntersectionObserver to defer loading until the image approaches the viewport.' },
            },
            events: {
                close: { zh: '预览器关闭时发出；关闭时组件会尝试将焦点恢复到打开预览前的活动元素。', en: 'Emitted when the preview viewer closes; the component then attempts to restore focus to the previously active element.' },
                error: { zh: '当前图片加载失败且已无其他备用地址可尝试时，携带该图片的错误事件发出。', en: 'Emitted with the current image’s error event when loading fails and there is no other fallback URL to try.' },
                load: { zh: '图片成功加载时携带原生图片事件发出；备用图片加载成功也会触发。', en: 'Emitted with the native image event when an image loads successfully, including a successful fallback image.' },
                show: { zh: '预览器打开时发出。', en: 'Emitted when the preview viewer opens.' },
                switch: { zh: '使用预览按钮或方向键切换图片时，携带新的有效列表索引发出。', en: 'Emitted with the new valid list index when preview buttons or arrow keys switch images.' },
            },
            slots: {
                placeholder: { zh: '图片加载期间渲染自定义占位。默认提示在紧凑空间显示加载图标。', en: 'Overrides the loading placeholder. The default switches to an icon in compact frames.' },
                error: { zh: '图片加载失败后渲染自定义错误内容。默认提示在紧凑空间使用图标，辅助名称保留图片说明和失败状态。', en: 'Overrides the failure message. The default uses an icon in compact frames and keeps the image description and failure state in its accessible name.' },
            },
        },
    },
} satisfies ApiContent

export default content
