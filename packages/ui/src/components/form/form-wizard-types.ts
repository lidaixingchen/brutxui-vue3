import type { Component, Ref, ComputedRef } from 'vue'

export interface FormStep {
    /** 向导内唯一且稳定的步骤标识 */
    id: string
    title: string
    description?: string
    icon?: Component
    /** 入参为全量 values（跨步骤共享的扁平字段集合），约定只返回当前步骤相关字段的错误 */
    validator?: (values: Record<string, unknown>) => ValidationResult
    /** 可直接跨过的线性前置步骤，通过下一步离开和完成表单时仍执行已启用的校验 */
    optional?: boolean
}

export interface ValidationResult {
    valid: boolean
    errors: Record<string, string>
}

export interface FormWizardProps {
    steps: FormStep[]
    modelValue?: Record<string, unknown>
    initialStep?: number
    validateOnNext?: boolean
    showIndicator?: boolean
    linear?: boolean
    class?: string
}

export interface FormWizardContext {
    /** 当前步骤索引，赋值与调用 goToStep 采用同一导航规则 */
    currentStep: Ref<number>
    steps: ComputedRef<FormStep[]>
    values: ComputedRef<Record<string, unknown>>
    /** 逐次将补丁浅合并到父组件确认的值。同批的线性前进、nextStep 和 complete 等待补丁处理 */
    updateValues: (values: Record<string, unknown>) => void
    nextStep: () => void
    previousStep: () => void
    /** 请求跳转到指定索引，目标为当前步骤或越界时保持当前步骤 */
    goToStep: (step: number) => void
    /** 启用 validateOnNext 时在提交前校验所有带 validator 的步骤，全部通过后触发 complete */
    complete: () => void
    /** undefined 表示该步骤未校验或已通过；非 undefined 表示存在校验失败记录（errors 可能为空对象） */
    getStepErrors: (step: number) => Record<string, string> | undefined
    isFirstStep: ComputedRef<boolean>
    isLastStep: ComputedRef<boolean>
    /** linear 模式：当前步骤无校验失败记录（validateOnNext=false 时恒为 true）；非线性模式恒为 true */
    canGoNext: ComputedRef<boolean>
}
