import { defineComponent, h, withDirectives, type InputHTMLAttributes, type PropType } from 'vue'
import { VisuallyHidden } from 'reka-ui'
import { getFormValueEntries, vNativeFormValue } from './native-form-reset'

type FormInput = Pick<InputHTMLAttributes, 'name' | 'value' | 'step' | 'checked' | 'required' | 'disabled' | 'readonly' | 'onFocus'> & {
    type: 'text' | 'number' | 'checkbox'
}

export function nativeFormId(form: unknown) {
    return form == null ? undefined : String(form)
}

/** 表单归属来自可见控件，隐藏字段只接收提交、重置和校验所需的原生属性。 */
export function nativeFormInputAttrs(form: unknown, field: FormInput) {
    return {
        as: 'input',
        feature: 'fully-hidden',
        'aria-hidden': 'true',
        form: nativeFormId(form),
        ...field,
    } as const
}

/** 表单提交和校验由原生字段提供，名称、值和焦点由可见控件提供。 */
export const NativeFormFields = defineComponent({
    name: 'NativeFormFields',
    inheritAttrs: false,
    props: {
        name: { type: String, required: true },
        value: { type: null, default: undefined },
        form: { type: String, default: undefined },
        onFocus: { type: Function as PropType<FormInput['onFocus']>, default: undefined },
        required: Boolean,
        disabled: Boolean,
        step: { type: Number, default: undefined },
    },
    setup(props) {
        return () => getFormValueEntries(props.name, props.value, props.required).map(([name, value]) =>
            withDirectives(h(VisuallyHidden, {
                key: name,
                ...nativeFormInputAttrs(props.form, {
                    type: props.step === undefined ? 'text' : 'number',
                    step: props.step,
                    name,
                    value,
                    required: props.required,
                    disabled: props.disabled,
                    onFocus: props.onFocus,
                }),
            }), [[vNativeFormValue, { current: value, initial: value, bubble: true }]])
        )
    },
})
