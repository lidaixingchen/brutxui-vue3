import type { InputHTMLAttributes } from 'vue'
import { Input as SingleLine } from 'brutx-ui-vue/input'
import { NumberInput as Numeric } from 'brutx-ui-vue/number-input'
import { Textarea as MultiLine } from 'brutx-ui-vue/textarea'
import { HardcoreInput as Validated } from 'brutx-ui-vue/hardcore-input'
import { expectTypeOf } from 'vitest'
import { HardcoreInput, Input, NumberInput, Textarea } from 'brutx-ui-vue'

type InputProps = InstanceType<typeof Input>['$props']
type TextareaProps = InstanceType<typeof Textarea>['$props']
type HardcoreInputProps = InstanceType<typeof HardcoreInput>['$props']
type NumberInputProps = InstanceType<typeof NumberInput>['$props']

expectTypeOf<InputProps['name']>().toEqualTypeOf<string | undefined>()
expectTypeOf<InputProps['aria-controls']>().toEqualTypeOf<InputHTMLAttributes['aria-controls']>()
expectTypeOf<InputProps['onKeypress']>().toEqualTypeOf<InputHTMLAttributes['onKeypress']>()
expectTypeOf<NonNullable<InputProps['onCompositioncancel']>>().parameters.toEqualTypeOf<[CompositionEvent]>()
expectTypeOf<InputProps['required']>().toEqualTypeOf<boolean | undefined>()
expectTypeOf<TextareaProps['id']>().toEqualTypeOf<string | undefined>()
expectTypeOf<TextareaProps['name']>().toEqualTypeOf<string | undefined>()
expectTypeOf<TextareaProps['required']>().toEqualTypeOf<boolean | undefined>()
expectTypeOf<HardcoreInputProps['id']>().toEqualTypeOf<string | undefined>()
expectTypeOf<HardcoreInputProps['name']>().toEqualTypeOf<string | undefined>()
expectTypeOf<HardcoreInputProps['required']>().toEqualTypeOf<boolean | undefined>()
expectTypeOf<HardcoreInputProps['ariaDescribedby']>().toEqualTypeOf<string | undefined>()
expectTypeOf<HardcoreInputProps['ariaInvalid']>().toEqualTypeOf<boolean | 'grammar' | 'spelling' | undefined>()
expectTypeOf<NumberInputProps['ariaLabel']>().toEqualTypeOf<string | undefined>()
expectTypeOf<NumberInputProps['ariaLabelledby']>().toEqualTypeOf<string | undefined>()

type Field = typeof Input | typeof NumberInput | typeof Textarea | typeof HardcoreInput
    | typeof SingleLine | typeof Numeric | typeof MultiLine | typeof Validated
type FieldProps = InstanceType<Field>['$props']

expectTypeOf<FieldProps['dir']>().toEqualTypeOf<InputHTMLAttributes['dir']>()
expectTypeOf<FieldProps['form']>().toEqualTypeOf<InputHTMLAttributes['form']>()
expectTypeOf<FieldProps['aria-label']>().toEqualTypeOf<InputHTMLAttributes['aria-label']>()
expectTypeOf<FieldProps['aria-describedby']>().toEqualTypeOf<InputHTMLAttributes['aria-describedby']>()
expectTypeOf<FieldProps['onInput']>().toEqualTypeOf<InputHTMLAttributes['onInput']>()
expectTypeOf<FieldProps['onBlur']>().toEqualTypeOf<InputHTMLAttributes['onBlur']>()
expectTypeOf<FieldProps['onKeydown']>().toEqualTypeOf<InputHTMLAttributes['onKeydown']>()
expectTypeOf<InputProps['aria-invalid']>().toEqualTypeOf<boolean | undefined>()
expectTypeOf<TextareaProps['aria-required']>().toEqualTypeOf<boolean | undefined>()
expectTypeOf<FieldProps>().not.toHaveProperty('value')
