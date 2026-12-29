import { elementAttributes } from '../api-native-attributes'
import type { ApiContent } from '../api-types'

const content = {
    complete: true,
    members: {
        Form: {
            props: {
                autocomplete: { zh: '指定表单字段默认使用的浏览器自动填充策略。', en: 'Sets the default browser autocomplete policy for the fields in this form.' },
                novalidate: { zh: '跳过浏览器提交前的原生约束验证，表单配置的校验规则仍然生效。', en: 'Skips browser constraint validation on submit. Configured form validation rules still apply.' },
                onInput: { zh: '监听表单内字段冒泡的原生输入事件。', en: 'Handles native input events bubbling from fields in this form.' },
                onReset: elementAttributes.onReset,
                inline: { zh: '让表单项在可换行的横向布局中排列。', en: 'Arranges form items in a wrapping horizontal layout.' },
                labelPosition: { zh: 'left 与 right 将标签放在控件左侧并分别左对齐或右对齐；top 将标签放在控件上方。', en: 'left and right place labels to the left of controls with the corresponding alignment; top places labels above controls.' },
                labelWidth: { zh: '横向标签布局的标签列宽度；数值按像素处理，字符串按 CSS 宽度处理，top 布局不使用此值。', en: 'The label-column width in horizontal label layouts. Numbers are pixels and strings are CSS widths; top layouts do not use this value.' },
                scrollToError: { zh: '校验失败时按页面顺序滚动到首个可见的错误控件。提交失败且用户仍停留在原处时，同时聚焦该控件。', en: 'Scrolls to the first visible invalid control in page order. A failed submission also focuses it if focus has stayed in place.' },
                size: { zh: '为表单项间距、标签、说明和错误消息提供统一尺寸，并通过 FormControl 插槽向控件提供 size。', en: 'Provides a shared size for item spacing, labels, descriptions, and errors, and exposes size to controls through the FormControl slot.' },
                class: { zh: '合并到原生 form 根元素的自定义 CSS 类。', en: 'Custom CSS classes merged onto the native form root.' },
                initialValues: { zh: '传给 vee-validate 的表单初始字段值；属性引用改变且表单尚未被用户修改时，使用新值重置表单。', en: 'Initial field values passed to vee-validate. A changed prop reference resets the form with the new values while the form is pristine.' },
                validationSchema: {
                    zh: 'vee-validate 校验模式，支持字段规则映射或转换后的 Zod schema。表单挂载后可设置、替换或移除校验模式，字段值保持不变。提供校验模式时使用其中的规则，移除后使用字段自身注册的规则。',
                    en: 'A vee-validate schema, such as a field rule map or a converted Zod schema. Set, replace, or remove the schema after mounting while preserving field values. When present, the schema determines validation rules. Removing it restores rules registered on individual fields.',
                },
            },
            events: {
                submit: { zh: '表单提交且 vee-validate 验证通过后发出字段值。', en: 'Emits field values after form submission passes vee-validate validation.' },
            },
            slots: { default: { zh: '表单字段、说明与提交操作，子组件可读取 Form 提供的验证和布局上下文。', en: 'Form fields, descriptions, and submission controls. Descendants can access the validation and layout context provided by Form.' } },
            exposes: {
                validate: { zh: '验证全部字段并异步返回是否有效；失败且 scrollToError 开启时滚动到首个可见的错误控件。', en: 'Validates all fields and asynchronously returns their validity. On failure, scrolls to the first visible invalid control when scrollToError is enabled.' },
                validateField: { zh: '按路径验证单个字段，支持仅在校验模式中定义的路径，并异步返回该字段是否有效。', en: 'Validates one field by path, including paths defined only in the schema, and asynchronously returns whether it is valid.' },
                resetFields: { zh: '将字段和校验状态恢复到初始状态。原生重置按钮和 HTMLFormElement.reset() 在 reset 事件未被取消时使用同一流程。', en: 'Restores field values and validation state to their initial state. Native reset buttons and HTMLFormElement.reset() use the same flow when the reset event is allowed.' },
                clearValidate: { zh: '清除指定字段的验证错误；未传参数或传空数组时清除全部错误，保留当前字段值。', en: 'Clears validation errors for the specified fields. Omission or an empty array clears all errors while preserving current field values.' },
                scrollToField: { zh: '按字段路径定位 FormControl 关联的可见控件或同名原生控件，并滚动到其顶部。开启减少动态效果时直接定位。同名单选组取第一个可见控件。', en: 'Finds a visible control associated with the field path through FormControl or a native control with a matching name, then scrolls to its top. Scrolling is instant when reduced motion is enabled. Radio groups use the first visible control.' },
            },
        },
        FormConditional: {
            props: {
                when: {
                    zh: '接收当前表单的完整值对象，返回是否挂载条件内容。请在 Form 内使用，并优先传入稳定的具名函数。',
                    en: 'Receives all current form values and returns whether to mount the conditional content. Use it inside Form and prefer a stable named function.',
                    notes: {
                        'zh-CN': ['直接从参数读取字段，例如 `values.type`。如果字段名为 `value`，通过 `values.value` 读取该字段。'],
                        en: ['Read fields directly from the argument, for example `values.type`. If a field is named `value`, read it as `values.value`.'],
                    },
                },
                class: { zh: '条件为真时合并到包裹内容的 div 元素上的 CSS 类。', en: 'CSS classes merged onto the content wrapper div when the condition is true.' },
            },
            slots: { default: { zh: '条件为真时挂载的字段或其他内容；条件为假时卸载整个内容区域。', en: 'Fields or other content mounted when the condition is true. The entire region is unmounted when it becomes false.' } },
        },
        FormControl: {
            props: { class: { zh: '与表单控件布局样式合并，并通过 as-child 应用到默认插槽唯一根控件的 CSS 类。', en: 'CSS classes merged with form-control layout styles and applied through as-child to the single root control in the default slot.' } },
            slots: { default: { zh: '放置唯一根控件。提供与 FormItem 关联的 id、class、ariaDescribedby、ariaInvalid 和 Form 的 size，可显式绑定到控件；描述关系随辅助说明和错误段落的挂载与卸载同步。', en: 'Contains one root control. Provides the FormItem-linked id, class, ariaDescribedby, ariaInvalid, and Form size for explicit binding. The description references update as guidance and error paragraphs mount or unmount.' } },
        },
        FormDescription: {
            props: { class: { zh: '合并到字段辅助说明段落的 CSS 类；段落使用 FormItem 提供的描述 ID。', en: 'CSS classes merged onto the field description paragraph, which uses the description ID provided by FormItem.' } },
            slots: { default: { zh: '字段的辅助说明；未提供此插槽时不渲染说明段落。', en: 'Supporting guidance for the field. The description paragraph is not rendered when this slot is omitted.' } },
        },
        FormField: {
            props: { name: { zh: '向 vee-validate 注册的字段名称，在组件生命周期内应保持稳定；更换名称需要处理旧字段值和错误残留。', en: 'The field name registered with vee-validate. Keep it stable during the component lifetime; changing it requires handling retained values and errors for the previous name.' } },
            slots: { default: {
                zh: '通过 v-bind 传递字段名、值、更新和失焦校验事件。componentField 保留原始值。textField 供字符串控件使用，其他类型显示为空串，编辑前保留原值。',
                en: 'Bind the name, value, updates, and focusout validation with v-bind. componentField preserves the raw value. For string controls, textField displays other values as an empty string and keeps the original value until edited.',
            } },
        },
        FormItem: {
            props: { class: { zh: '合并到字段布局容器的 CSS 类，容器按 Form 的标签位置、宽度和尺寸布局。', en: 'CSS classes merged onto the field layout container, which follows the Form label position, width, and size.' } },
            slots: { default: { zh: '字段标签、控件、说明及错误消息，共享此 FormItem 自动生成的关联 ID。', en: 'The field label, control, description, and error message, sharing the IDs generated by this FormItem.' } },
        },
        FormLabel: {
            props: { class: { zh: '合并到字段标签的 CSS 类；存在非空错误消息时自动使用错误颜色。', en: 'CSS classes merged onto the field label. Meaningful error text automatically applies the error color.' } },
            slots: { default: { zh: '字段标签内容，通过 for 关联 FormItem 的控件 ID。', en: 'The field label content, linked through for to the FormItem control ID.' } },
        },
        FormMessage: {
            props: { class: { zh: '合并到验证错误段落的 CSS 类；仅当字段错误去除空白后非空时渲染，并使用 role="alert"。', en: 'CSS classes merged onto the validation error paragraph. It renders with role="alert" only when the field error is non-empty after trimming.' } },
        },
        FormWizard: {
            props: {
                steps: { zh: '步骤配置列表，包含稳定 id、标题及可选 validator。id 决定 step-{id} 插槽名称。validator 变化时清除该步骤的校验错误和完成状态。', en: 'The step configuration list with stable IDs, titles, and optional validators. Each ID determines its step-{id} slot name. Changing a validator clears that step’s errors and completion status.' },
                modelValue: { zh: '跨步骤共享的扁平字段记录，通过 v-model 控制；useFormWizard().updateValues() 会浅合并字段补丁后发出更新。', en: 'The flat field record shared across steps and controlled through v-model. useFormWizard().updateValues() emits updates after shallowly merging field patches.' },
                initialStep: { zh: '初始步骤从 0 开始计数。创建时取整数部分，并将索引调整到现有步骤范围。', en: 'The zero-based starting step. At creation, the wizard truncates the fractional part and keeps the index within the available steps.' },
                validateOnNext: { zh: '使用父组件确认的值执行步骤校验。点击下一步时校验当前步骤，线性前进时重新验证必选前置步骤，完成时验证全部带 validator 的步骤。', en: 'Uses parent-accepted values to validate the current step on Next, revalidate required preceding steps during linear advancement, and validate every step with a validator on completion.' },
                showIndicator: { zh: '显示顶部步骤指示器，用户可通过指示器请求导航。', en: 'Shows the top step indicator, which users can use to request navigation.' },
                linear: { zh: '向前导航要求目标前的必选步骤已完成，并通过已启用的校验。可直接跨过 optional 步骤或向后导航。', en: 'Forward navigation requires all preceding required steps to be complete and pass any enabled validation. Optional steps can be skipped, and backward navigation is unrestricted.' },
                class: { zh: '合并到带 role="form" 的向导根容器的 CSS 类。', en: 'CSS classes merged onto the wizard root container with role="form".' },
            },
            events: {
                'update:modelValue': { zh: '通过向导上下文更新字段时，发出与现有数据浅合并后的完整字段记录。', en: 'Emits the complete field record after shallowly merging a field update made through the wizard context.' },
                'step-change': { zh: '实际切换步骤时发出一次，依次提供目标索引与先前的步骤索引，均从 0 开始。', en: 'Emits once when the active step changes, with the target and previous zero-based indices.' },
                complete: { zh: '完成操作通过已启用的步骤验证后发出全部表单数据。', en: 'Emits all form data when the completion action passes the enabled step validation.' },
                'validation-error': { zh: '步骤 validator 返回无效结果时发出步骤索引及其字段错误记录。', en: 'Emits the step index and field error record when a step validator returns an invalid result.' },
                'navigation-blocked': { zh: '线性前进遇到未完成或校验失败的必选前置步骤时，发出目标索引和阻塞步骤索引。', en: 'Emits the target and blocking indices when linear advancement encounters a required preceding step that is incomplete or fails validation.' },
            },
        },
    },
    supplements: {
        FormWizard: [{
            name: 'step-{id}',
            kind: 'slots',
            type: '{ step: FormStep; index: number }',
            origin: 'supplement',
            source: { file: 'packages/ui/src/components/form/FormWizard.vue', line: 395 },
            description: {
                'zh-CN': '按步骤 id 命名的动态插槽，接收步骤配置与从 0 开始的索引。全部步骤内容保持挂载，通过 v-show 切换当前面板。',
                en: 'A dynamic slot named after the step ID, receiving its configuration and zero-based index. All step content remains mounted, with v-show selecting the current panel.',
            },
        }],
    },
} satisfies ApiContent

export default content
