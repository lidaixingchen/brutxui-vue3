import { expectTypeOf } from 'vitest'
import type { PopoverContentEmits } from 'reka-ui'
import type { ButtonHTMLAttributes, HTMLAttributes } from 'vue'
import { Button, PopoverContent } from 'brutx-ui-vue'
import { Button as StandaloneButton } from 'brutx-ui-vue/button'
import { PopoverContent as StandaloneContent, PopoverTrigger } from 'brutx-ui-vue/popover'

type ButtonProps = InstanceType<typeof Button | typeof StandaloneButton>['$props']
type TriggerProps = InstanceType<typeof PopoverTrigger>['$props']
type PanelProps = InstanceType<typeof PopoverContent | typeof StandaloneContent>['$props']

expectTypeOf<ButtonProps['onClick']>().toEqualTypeOf<ButtonHTMLAttributes['onClick']>()
expectTypeOf<ButtonProps['form']>().toEqualTypeOf<ButtonHTMLAttributes['form']>()
expectTypeOf<ButtonProps['type']>().toEqualTypeOf<'button' | 'reset' | 'submit' | undefined>()
expectTypeOf<TriggerProps['aria-label']>().toEqualTypeOf<HTMLAttributes['aria-label']>()
expectTypeOf<TriggerProps['onClick']>().toEqualTypeOf<ButtonHTMLAttributes['onClick']>()
expectTypeOf<PanelProps['aria-label']>().toEqualTypeOf<HTMLAttributes['aria-label']>()
expectTypeOf<PanelProps['aria-labelledby']>().toEqualTypeOf<HTMLAttributes['aria-labelledby']>()
expectTypeOf<NonNullable<PanelProps['onOpenAutoFocus']>>().parameters.toEqualTypeOf<PopoverContentEmits['openAutoFocus']>()
expectTypeOf<PanelProps['side']>().toEqualTypeOf<'top' | 'bottom' | 'left' | 'right' | undefined>()
expectTypeOf<PanelProps>().not.toHaveProperty('disableOutsidePointerEvents')
expectTypeOf<PanelProps['align']>().toEqualTypeOf<'start' | 'center' | 'end' | undefined>()
