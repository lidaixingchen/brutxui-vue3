import { expectTypeOf } from 'vitest'
import {
    Cascader, ColorPicker, Combobox, DatePicker, DatePickerRange, DateTimePicker,
    MonthPicker, Select, TreeSelect, WeekPicker, YearPicker,
} from 'brutx-ui-vue'

type SelectProps = InstanceType<typeof Select>['$props']
type ComboboxProps = InstanceType<typeof Combobox>['$props']
type CascaderProps = InstanceType<typeof Cascader>['$props']
type TreeSelectProps = InstanceType<typeof TreeSelect>['$props']

expectTypeOf<SelectProps['id']>().toEqualTypeOf<string | undefined>()
expectTypeOf<SelectProps['ariaLabelledby']>().toEqualTypeOf<string | undefined>()
expectTypeOf<SelectProps['ariaLabel']>().toEqualTypeOf<string | undefined>()

expectTypeOf<ComboboxProps['id']>().toEqualTypeOf<string | undefined>()
expectTypeOf<ComboboxProps['ariaLabelledby']>().toEqualTypeOf<string | undefined>()
expectTypeOf<ComboboxProps['ariaLabel']>().toEqualTypeOf<string | undefined>()
expectTypeOf<ComboboxProps['aria-label']>().toEqualTypeOf<string | undefined>()
expectTypeOf<ComboboxProps['aria-labelledby']>().toEqualTypeOf<string | undefined>()

expectTypeOf<CascaderProps['id']>().toEqualTypeOf<string | undefined>()
expectTypeOf<CascaderProps['ariaLabelledby']>().toEqualTypeOf<string | undefined>()
expectTypeOf<CascaderProps['ariaLabel']>().toEqualTypeOf<string | undefined>()

expectTypeOf<TreeSelectProps['id']>().toEqualTypeOf<string | undefined>()
expectTypeOf<TreeSelectProps['ariaLabelledby']>().toEqualTypeOf<string | undefined>()
expectTypeOf<TreeSelectProps['ariaLabel']>().toEqualTypeOf<string | undefined>()

type PickerProps = InstanceType<
    | typeof ColorPicker
    | typeof DatePicker
    | typeof DatePickerRange
    | typeof DateTimePicker
    | typeof MonthPicker
    | typeof WeekPicker
    | typeof YearPicker
>['$props']

expectTypeOf<PickerProps['ariaLabelledby']>().toEqualTypeOf<string | undefined>()
expectTypeOf<PickerProps['ariaLabel']>().toEqualTypeOf<string | undefined>()
expectTypeOf<PickerProps['aria-label']>().toEqualTypeOf<string | undefined>()
expectTypeOf<PickerProps['aria-labelledby']>().toEqualTypeOf<string | undefined>()
