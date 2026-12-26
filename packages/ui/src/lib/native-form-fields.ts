import { defineComponent, h, withDirectives } from 'vue'
import { VisuallyHidden } from 'reka-ui'
import { getFormValueEntries, vNativeFormValue } from './native-form-reset'

/** 表单提交和校验由原生字段提供，名称、值和焦点由可见控件提供。 */
export const NativeFormFields = defineComponent({
    name: 'NativeFormFields',
    inheritAttrs: false,
    props: {
        name: { type: String, required: true },
        value: { type: null, default: undefined },
        required: Boolean,
        disabled: Boolean,
        step: { type: Number, default: undefined },
    },
    setup(props, { attrs }) {
        return () => getFormValueEntries(props.name, props.value, props.required).map(([name, value]) =>
            withDirectives(h(VisuallyHidden, {
                key: name,
                as: 'input',
                feature: 'fully-hidden',
                type: props.step === undefined ? 'text' : 'number',
                step: props.step,
                name,
                value,
                required: props.required,
                disabled: props.disabled,
                form: attrs.form,
                onFocus: attrs.onFocus,
                'aria-hidden': 'true',
            }), [[vNativeFormValue, { current: value, initial: value, bubble: true }]])
        )
    },
})
