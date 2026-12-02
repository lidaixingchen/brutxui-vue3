import { expectTypeOf } from 'vitest'
import type * as Root from 'brutx-ui-vue'
import type * as DateSubpath from 'brutx-ui-vue/date-picker'
import type * as SelectSubpath from 'brutx-ui-vue/select'

type PropsOf<C extends abstract new (...args: never[]) => { $props: unknown }> = InstanceType<C>['$props']

type SelectModel = { modelValue?: string }
expectTypeOf<Pick<Root.SelectProps, 'modelValue'>>().toEqualTypeOf<SelectModel>()
expectTypeOf<Pick<PropsOf<typeof Root.Select>, 'modelValue'>>().toEqualTypeOf<Readonly<SelectModel>>()
expectTypeOf<Pick<PropsOf<typeof SelectSubpath.Select>, 'modelValue'>>().toEqualTypeOf<Readonly<SelectModel>>()
expectTypeOf<Parameters<NonNullable<PropsOf<typeof Root.Select>['onUpdate:modelValue']>>>()
    .toEqualTypeOf<[value: string | undefined]>()
expectTypeOf<Parameters<NonNullable<PropsOf<typeof SelectSubpath.Select>['onUpdate:modelValue']>>>()
    .toEqualTypeOf<[value: string | undefined]>()

type PanelProps = { open?: boolean }
type OpenPayload = [value: boolean]
type DateBinding<
    DeclaredProps extends PanelProps,
    DeclaredEmits extends { 'update:open': OpenPayload },
    ActualProps extends PanelProps & { 'onUpdate:open'?: (value: boolean) => unknown },
> = [
    Pick<DeclaredProps, 'open'>,
    DeclaredEmits['update:open'],
    Pick<ActualProps, 'open'>,
    Parameters<NonNullable<ActualProps['onUpdate:open']>>,
]
type ExpectedBinding = [PanelProps, OpenPayload, Readonly<PanelProps>, OpenPayload]

expectTypeOf<DateBinding<Root.DatePickerProps, Root.DatePickerEmits, PropsOf<typeof Root.DatePicker>>>()
    .toEqualTypeOf<ExpectedBinding>()
expectTypeOf<DateBinding<Root.DateTimePickerProps, Root.DateTimePickerEmits, PropsOf<typeof Root.DateTimePicker>>>()
    .toEqualTypeOf<ExpectedBinding>()
expectTypeOf<DateBinding<Root.WeekPickerProps, Root.WeekPickerEmits, PropsOf<typeof Root.WeekPicker>>>()
    .toEqualTypeOf<ExpectedBinding>()
expectTypeOf<DateBinding<Root.MonthPickerProps, Root.MonthPickerEmits, PropsOf<typeof Root.MonthPicker>>>()
    .toEqualTypeOf<ExpectedBinding>()
expectTypeOf<DateBinding<Root.YearPickerProps, Root.YearPickerEmits, PropsOf<typeof Root.YearPicker>>>()
    .toEqualTypeOf<ExpectedBinding>()

expectTypeOf<DateBinding<DateSubpath.DatePickerProps, DateSubpath.DatePickerEmits, PropsOf<typeof DateSubpath.DatePicker>>>()
    .toEqualTypeOf<ExpectedBinding>()
expectTypeOf<DateBinding<DateSubpath.DateTimePickerProps, DateSubpath.DateTimePickerEmits, PropsOf<typeof DateSubpath.DateTimePicker>>>()
    .toEqualTypeOf<ExpectedBinding>()
expectTypeOf<DateBinding<DateSubpath.WeekPickerProps, DateSubpath.WeekPickerEmits, PropsOf<typeof DateSubpath.WeekPicker>>>()
    .toEqualTypeOf<ExpectedBinding>()
expectTypeOf<DateBinding<DateSubpath.MonthPickerProps, DateSubpath.MonthPickerEmits, PropsOf<typeof DateSubpath.MonthPicker>>>()
    .toEqualTypeOf<ExpectedBinding>()
expectTypeOf<DateBinding<DateSubpath.YearPickerProps, DateSubpath.YearPickerEmits, PropsOf<typeof DateSubpath.YearPicker>>>()
    .toEqualTypeOf<ExpectedBinding>()

type RangeModel = { modelValue?: readonly [Date, Date] | null }
expectTypeOf<Pick<Root.DatePickerRangeProps, 'modelValue'>>().toEqualTypeOf<RangeModel>()
expectTypeOf<Pick<DateSubpath.DatePickerRangeProps, 'modelValue'>>().toEqualTypeOf<RangeModel>()
expectTypeOf<Pick<PropsOf<typeof Root.DatePickerRange>, 'modelValue'>>().toEqualTypeOf<Readonly<RangeModel>>()
expectTypeOf<Pick<PropsOf<typeof DateSubpath.DatePickerRange>, 'modelValue'>>().toEqualTypeOf<Readonly<RangeModel>>()
expectTypeOf<Root.DatePickerRangeEmits['update:modelValue']>().toEqualTypeOf<[value: readonly [Date, Date] | null]>()
expectTypeOf<DateSubpath.DatePickerRangeEmits['update:modelValue']>().toEqualTypeOf<[value: readonly [Date, Date] | null]>()

type RangePropKeys = keyof Root.DatePickerRangeProps
    | keyof DateSubpath.DatePickerRangeProps
    | keyof PropsOf<typeof Root.DatePickerRange>
    | keyof PropsOf<typeof DateSubpath.DatePickerRange>
type RangeEmitKeys = keyof Root.DatePickerRangeEmits | keyof DateSubpath.DatePickerRangeEmits
expectTypeOf<Extract<'open' | 'onUpdate:open', RangePropKeys>>().toEqualTypeOf<never>()
expectTypeOf<Extract<'update:open', RangeEmitKeys>>().toEqualTypeOf<never>()
