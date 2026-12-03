import { h, ref } from 'vue';
import { Button as RootButton, useKanban as useRootKanban } from 'brutx-ui-vue';
import { Button } from 'brutx-ui-vue/button';
import { useCanvasInteraction } from 'brutx-ui-vue/useCanvasInteraction';
import { useDatePicker } from 'brutx-ui-vue/useDatePicker';
import { useKanban } from 'brutx-ui-vue/useKanban';

const button: typeof RootButton = Button;
type ButtonProps = InstanceType<typeof button>['$props'];
const props: ButtonProps = { variant: 'primary' };
// @ts-expect-error 按钮变体是有限集合。
const invalidProps: ButtonProps = { variant: 'not-a-variant' };
h(button, props);

const canvas: Parameters<typeof useCanvasInteraction>[0] = {
    containerRef: ref(null),
    canvasRef: ref(null),
    brushRadius: ref(12),
    percentage: ref(50),
    fadeDuration: ref(160),
    prefersReducedMotion: ref(false),
    onCompleted() {},
    onProgress(percent) {
        percent.toFixed();
        // @ts-expect-error 进度是数值。
        percent.substring(0);
    },
    drawOverlay(context, width, height) {
        context.fillRect(0, 0, width, height);
        // @ts-expect-error 画布上下文不接受字符串坐标。
        context.fillRect('0', 0, width, height);
    },
};
const { drawOverlay, ...missingCallback } = canvas;
// @ts-expect-error drawOverlay 是必填回调。
useCanvasInteraction(missingCallback);

const kanban: typeof useRootKanban = useKanban;
const result = kanban({ columns: [] }).moveCard('card', 'column');
switch (result.status) {
    case 'moved':
        if (result.change.kind === 'card-move') result.change.cardId.toUpperCase();
        break;
    case 'unchanged':
        // @ts-expect-error 只有移动成功时才包含变更。
        result.change;
        break;
    case 'invalid':
        result.reason satisfies string;
        break;
    default:
        result satisfies never;
}

declare const emit: Parameters<typeof useDatePicker>[0]['emit'];
emit('change', new Date());
// @ts-expect-error 日期变更事件接受 Date 或 null。
emit('change', '2026-12-03');
