import { expectTypeOf } from 'vitest'
import type { HTMLAttributes, InputHTMLAttributes } from 'vue'
import { Checkbox, RadioGroup, RadioGroupItem, Switch, Toggle, ToggleGroup, ToggleGroupItem } from 'brutx-ui-vue'
import type { RadioGroupItem as RadioOption } from 'brutx-ui-vue/radio-group'
import type { ToggleGroupItem as ToggleOption } from 'brutx-ui-vue/toggle-group'

type CheckboxProps = InstanceType<typeof Checkbox>['$props']
type ToggleProps = InstanceType<typeof Toggle>['$props']
type ToggleGroupProps = InstanceType<typeof ToggleGroup>['$props']

expectTypeOf<CheckboxProps['id']>().toEqualTypeOf<string | undefined>()
expectTypeOf<CheckboxProps['tabindex']>().toEqualTypeOf<HTMLAttributes['tabindex']>()
expectTypeOf<CheckboxProps['onClick']>().toEqualTypeOf<HTMLAttributes['onClick']>()
expectTypeOf<CheckboxProps['checked']>().toEqualTypeOf<boolean | 'indeterminate' | undefined>()
expectTypeOf<NonNullable<CheckboxProps['onUpdate:checked']>>().parameters.toEqualTypeOf<[boolean]>()
expectTypeOf<CheckboxProps['ariaLabelledby']>().toEqualTypeOf<string | undefined>()
expectTypeOf<ToggleProps['defaultValue']>().toEqualTypeOf<boolean | undefined>()
expectTypeOf<ToggleProps['name']>().toEqualTypeOf<string | undefined>()
expectTypeOf<ToggleProps['required']>().toEqualTypeOf<boolean | undefined>()
expectTypeOf<ToggleGroupProps['defaultValue']>().toEqualTypeOf<string | string[] | undefined>()
expectTypeOf<ToggleGroupProps['name']>().toEqualTypeOf<string | undefined>()
expectTypeOf<ToggleGroupProps['required']>().toEqualTypeOf<boolean | undefined>()

type FormChoiceProps = InstanceType<typeof Checkbox | typeof Switch | typeof Toggle | typeof ToggleGroup>['$props']

expectTypeOf<FormChoiceProps['form']>().toEqualTypeOf<InputHTMLAttributes['form']>()

type ChoiceProps = InstanceType<
    | typeof Checkbox | typeof RadioGroup | typeof RadioGroupItem | typeof RadioOption
    | typeof Switch | typeof Toggle | typeof ToggleGroup | typeof ToggleGroupItem | typeof ToggleOption
>['$props']

expectTypeOf<ChoiceProps['id']>().toEqualTypeOf<HTMLAttributes['id']>()
expectTypeOf<ChoiceProps['aria-label']>().toEqualTypeOf<HTMLAttributes['aria-label']>()
expectTypeOf<ChoiceProps['aria-labelledby']>().toEqualTypeOf<HTMLAttributes['aria-labelledby']>()
expectTypeOf<ChoiceProps['aria-describedby']>().toEqualTypeOf<HTMLAttributes['aria-describedby']>()
