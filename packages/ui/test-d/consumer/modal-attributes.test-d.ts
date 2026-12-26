import { expectTypeOf } from 'vitest'
import type { DialogContentEmits } from 'reka-ui'
import type { HTMLAttributes } from 'vue'
import { AlertDialogContent, DialogContent, DialogEnhanced, SheetContent } from 'brutx-ui-vue'
import { DialogContent as DialogPanel, DialogEnhanced as EnhancedPanel } from 'brutx-ui-vue/dialog'
import { AlertDialogContent as AlertPanel } from 'brutx-ui-vue/alert-dialog'
import { SheetContent as SheetPanel } from 'brutx-ui-vue/sheet'

type Panel = typeof AlertDialogContent | typeof DialogContent | typeof DialogEnhanced | typeof SheetContent
    | typeof AlertPanel | typeof DialogPanel | typeof EnhancedPanel | typeof SheetPanel
type Props = InstanceType<Panel>['$props']
type EnhancedProps = InstanceType<typeof DialogEnhanced | typeof EnhancedPanel>['$props']

expectTypeOf<Props['id']>().toEqualTypeOf<HTMLAttributes['id']>()
expectTypeOf<Props['dir']>().toEqualTypeOf<HTMLAttributes['dir']>()
expectTypeOf<Props['aria-label']>().toEqualTypeOf<HTMLAttributes['aria-label']>()
expectTypeOf<Props['aria-labelledby']>().toEqualTypeOf<HTMLAttributes['aria-labelledby']>()
expectTypeOf<Props['aria-describedby']>().toEqualTypeOf<HTMLAttributes['aria-describedby']>()
expectTypeOf<Props['onKeydown']>().toEqualTypeOf<HTMLAttributes['onKeydown']>()
expectTypeOf<NonNullable<Props['onOpenAutoFocus']>>().parameters.toEqualTypeOf<DialogContentEmits['openAutoFocus']>()
expectTypeOf<NonNullable<Props['onCloseAutoFocus']>>().parameters.toEqualTypeOf<DialogContentEmits['closeAutoFocus']>()
expectTypeOf<NonNullable<Props['onEscapeKeyDown']>>().parameters.toEqualTypeOf<DialogContentEmits['escapeKeyDown']>()
expectTypeOf<NonNullable<Props['onPointerDownOutside']>>().parameters.toEqualTypeOf<DialogContentEmits['pointerDownOutside']>()
expectTypeOf<Props>().not.toHaveProperty('disableOutsidePointerEvents')
expectTypeOf<Props>().not.toHaveProperty('trapFocus')
expectTypeOf<EnhancedProps['draggable']>().toEqualTypeOf<boolean | undefined>()
expectTypeOf<NonNullable<EnhancedProps['onClose']>>().parameters.toEqualTypeOf<[]>()
expectTypeOf<EnhancedProps['beforeClose']>().toEqualTypeOf<(() => boolean | Promise<boolean>) | undefined>()
