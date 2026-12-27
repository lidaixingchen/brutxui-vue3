import { textElementAttributes } from '../api-native-attributes'
import type { ApiContent } from '../api-types'

const content = {
    complete: true,
    members: {
        Watermark: {
            props: {
                ...textElementAttributes,
                width: { zh: '图片的绘制宽度，也是文本换行的参考宽度，单位为像素。', en: 'Image width and text wrapping width in pixels.' },
                height: { zh: '图片的绘制高度，也是文字图案的最小高度，单位为像素。', en: 'Image height and minimum text pattern height in pixels.' },
                rotate: { zh: '图案绕中心旋转的角度。负值逆时针旋转，图块随旋转后的轮廓调整。', en: 'Rotation in degrees about the center. Negative values turn counterclockwise. Tiles expand to fit the rotated pattern.' },
                zIndex: { zh: '设置水印在组件内部的层级。外部浮层的层级由宿主决定。', en: 'Controls the watermark layer within its host. The host determines its stacking order relative to outside overlays.' },
                image: { zh: '图片 URL 或 Data URL。加载期间或加载失败时显示 content。跨域图片需允许匿名加载。', en: 'Image URL or data URL. The content text appears while loading or if the request fails. Cross-origin images must allow anonymous requests.' },
                content: { zh: '水印文字。数组的每一项单独起行，长词按完整字符折行。空白内容隐藏文字图层。', en: 'Watermark text. Each array item starts a new line. Long words wrap at grapheme boundaries. Blank text hides the text layer.' },
                font: { zh: '配置文字颜色、字号、字重、字形和字体族。默认以 14px sans-serif 和 15% 不透明度绘制主题前景色。', en: 'Configures the text color, size, weight, style, and family. Defaults to 14px sans-serif in the theme foreground color at 15% opacity.' },
                gap: { zh: '设置相邻水印图块在水平方向和垂直方向的间距，顺序为 [gapX, gapY]。', en: 'Sets horizontal and vertical spacing between watermark tiles as [gapX, gapY].' },
                offset: { zh: '设置水印平铺起点在水平和垂直方向上的偏移，顺序为 [offsetX, offsetY]。', en: 'Offsets the starting point of the watermark tiling horizontally and vertically as [offsetX, offsetY].' },
                seal: { zh: '启用复古印章装饰，在图块中绘制双圆环和中心五角星。', en: 'Adds a vintage seal treatment with two circular rings and a centered five-point star in each tile.' },
            },
            slots: {
                default: { zh: '水印覆盖的宿主内容；组件在其上方平铺装饰性水印。', en: 'The host content covered by the watermark; the component tiles the decorative watermark over it.' },
            },
        },
    },
} satisfies ApiContent

export default content
