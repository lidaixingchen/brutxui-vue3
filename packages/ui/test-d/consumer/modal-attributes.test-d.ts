import { expectTypeOf } from 'vitest'
import type { DialogContentEmits, PrimitiveProps } from 'reka-ui'
import type { ButtonHTMLAttributes, HTMLAttributes } from 'vue'
import { AlertDialogAction, AlertDialogCancel, AlertDialogContent, DialogContent, DialogEnhanced, MessageBox, type MessageBoxOptions, SheetContent } from 'brutx-ui-vue'
import { DialogContent as DialogPanel, DialogEnhanced as EnhancedPanel } from 'brutx-ui-vue/dialog'
import { AlertDialogAction as Action, AlertDialogCancel as Cancel, AlertDialogContent as AlertPanel } from 'brutx-ui-vue/alert-dialog'
import { MessageBox as MessagePanel, type MessageBoxOptions as MessageOptions } from 'brutx-ui-vue/message-box'
import { SheetContent as SheetPanel } from 'brutx-ui-vue/sheet'

type Panel = typeof AlertDialogContent | typeof DialogContent | typeof DialogEnhanced | typeof SheetContent
    | typeof AlertPanel | typeof DialogPanel | typeof EnhancedPanel | typeof SheetPanel | typeof MessageBox | typeof MessagePanel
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
type BoxProps = InstanceType<typeof MessageBox | typeof MessagePanel>['$props']
type BoxOptions = MessageBoxOptions | MessageOptions
expectTypeOf<NonNullable<BoxProps['onCancel']>>().parameters.toEqualTypeOf<[]>()
expectTypeOf<NonNullable<BoxOptions['onInteractOutside']>>().parameters.toEqualTypeOf<DialogContentEmits['interactOutside']>()
expectTypeOf<BoxOptions['title']>().toEqualTypeOf<string | undefined>()
expectTypeOf<EnhancedProps['draggable']>().toEqualTypeOf<boolean | undefined>()
expectTypeOf<NonNullable<EnhancedProps['onClose']>>().parameters.toEqualTypeOf<[]>()
expectTypeOf<EnhancedProps['beforeClose']>().toEqualTypeOf<(() => boolean | Promise<boolean>) | undefined>()

type AlertControl = typeof AlertDialogCancel | typeof AlertDialogAction | typeof Cancel | typeof Action
type AlertControlProps = InstanceType<AlertControl>['$props']
expectTypeOf<AlertControlProps['as']>().toEqualTypeOf<PrimitiveProps['as']>()
expectTypeOf<AlertControlProps['asChild']>().toEqualTypeOf<PrimitiveProps['asChild']>()
expectTypeOf<AlertControlProps['disabled']>().toEqualTypeOf<ButtonHTMLAttributes['disabled']>()
expectTypeOf<AlertControlProps['type']>().toEqualTypeOf<ButtonHTMLAttributes['type']>()
expectTypeOf<AlertControlProps['name']>().toEqualTypeOf<ButtonHTMLAttributes['name']>()
expectTypeOf<AlertControlProps['aria-label']>().toEqualTypeOf<ButtonHTMLAttributes['aria-label']>()
expectTypeOf<AlertControlProps['onClick']>().toEqualTypeOf<ButtonHTMLAttributes['onClick']>()
expectTypeOf<InstanceType<typeof Cancel>['$props']>().not.toHaveProperty('variant')
