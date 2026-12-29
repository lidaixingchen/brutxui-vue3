<script lang="ts">
import { formWizardContextKey } from './form-context'
import type { FormStep, FormWizardContext, FormWizardProps } from './form-wizard-types'

export { formWizardContextKey }
export type { FormStep, FormWizardContext, FormWizardProps }
export { useFormWizard } from './form-wizard-utils'
</script>

<script setup lang="ts">
import { ref, computed, nextTick, onBeforeUnmount, provide, watch } from 'vue'
import { cancelAnimationFrame, getComputedStyle, getResizeObserverCtor, requestAnimationFrame } from '@/lib/env'
import { cn } from '@/lib/utils'
import { clampStepIndex } from '@/lib/step-index'
import {
    formWizardRootVariants,
    formWizardNavigationVariants,
    formWizardStepInfoVariants,
    formWizardStepCounterVariants,
    formWizardErrorPanelVariants,
    formWizardErrorTitleVariants,
    formWizardActionVariants,
} from './form-wizard-variants'
import Stepper from '../stepper/Stepper.vue'
import type { StepperStep } from '../stepper/Stepper.vue'
import Button from '../button/Button.vue'
import { useLocale } from '@/composables/useLocale'

const { t } = useLocale()

const props = withDefaults(defineProps<FormWizardProps>(), {
    initialStep: 0,
    validateOnNext: true,
    showIndicator: true,
    linear: true,
    modelValue: () => ({}),
    class: undefined,
})

const emit = defineEmits<{
    'update:modelValue': [values: Record<string, unknown>]
    'step-change': [step: number, previousStep: number]
    complete: [values: Record<string, unknown>]
    'validation-error': [step: number, errors: Record<string, string>]
    'navigation-blocked': [targetStep: number, blockedStep: number]
}>()

interface ValuePatch {
    values: Record<string, unknown>
    stepId: string | undefined
}

interface ValueBatch {
    patches: ValuePatch[]
    actions: Array<() => void>
    sourceStepId?: string
}

let pendingValueBatch: ValueBatch | undefined

const stepIds = computed(() => props.steps.map(step => step.id))
const activeStepId = ref(props.steps[clampStepIndex(props.initialStep, props.steps.length)]?.id)
const completedSteps = ref(new Set<string>())
const stepErrors = ref(new Map<string, Record<string, string>>())
const currentStep = computed({
    get: () => activeStepId.value === undefined ? 0 : Math.max(stepIds.value.indexOf(activeStepId.value), 0),
    set: goToStep,
})

const stepperSteps = computed<StepperStep[]>(() =>
    props.steps.map((step) => ({
        id: step.id,
        title: step.title,
        description: step.description,
    }))
)

const isFirstStep = computed(() => currentStep.value === 0)
const isLastStep = computed(() => currentStep.value === props.steps.length - 1)
const currentStepConfig = computed(() => props.steps.find(step => step.id === activeStepId.value))
const currentStepErrors = computed(() => activeStepId.value === undefined ? undefined : stepErrors.value.get(activeStepId.value))
const canGoNext = computed(() => !props.linear || !props.validateOnNext || !currentStepErrors.value)

let navigationTarget: string | undefined
const wizard = ref<HTMLDivElement | null>(null)
const ACTIVE_STEP_ATTR = 'data-active-step'
const NEXT_ACTION_ATTR = 'data-wizard-next'
const stepContent = ref<HTMLDivElement | null>(null)
const navigation = ref<HTMLDivElement | null>(null)
const editableFieldSelector = [
    'input:not([type="hidden"], [type="button"], [type="image"], [type="submit"], [type="reset"])',
    'select',
    'textarea',
    '[contenteditable="true"]',
    '[contenteditable=""]',
    '[contenteditable="plaintext-only"]',
    '[role="combobox"]',
    '[role="slider"]',
    '[role="spinbutton"]',
    '[role="checkbox"]',
    '[role="radio"]',
    '[role="switch"]',
].join(', ')

function focusActivePanel() {
    const panel = stepContent.value?.querySelector<HTMLElement>(`:scope > [${ACTIVE_STEP_ATTR}]`)
    if (!panel) return

    for (const field of panel.querySelectorAll<HTMLElement>(editableFieldSelector)) {
        if (field.matches(':disabled, [readonly], [aria-readonly="true"], [tabindex="-1"]') ||
            field.closest('[aria-disabled="true"], [aria-hidden="true"], [inert]')) continue

        field.focus()
        if (panel.ownerDocument.activeElement === field) return
    }

    panel.focus()
}

watch([activeStepId, canGoNext], async ([stepId, canAdvance], [previousId, couldAdvance]) => {
    const stepChanged = stepId !== previousId
    const didNavigate = stepChanged && stepId !== undefined && stepId === navigationTarget
    navigationTarget = undefined

    const root = wizard.value
    if (!root || stepId === undefined) return

    const { ownerDocument } = root
    const previousFocus = ownerDocument.activeElement
    const replacedFocusedStep = stepChanged && root.contains(previousFocus)
    const blockedNext = !stepChanged && !canAdvance && couldAdvance &&
        Boolean(navigation.value?.querySelector(`[${NEXT_ACTION_ATTR}]:focus`))
    if (!didNavigate && !replacedFocusedStep && !blockedNext) return

    // 步骤面板的 v-show 与导航按钮的禁用状态更新后才能转移焦点。
    await nextTick()
    if (activeStepId.value !== stepId || (blockedNext && canGoNext.value)) return

    const { activeElement, body } = ownerDocument
    if (activeElement === body || ((didNavigate || blockedNext) && activeElement === previousFocus)) {
        focusActivePanel()
    }
})

watch(() => props.steps.map(({ id, validator }) => [id, validator] as const), (steps, previousSteps) => {
    const validators = new Map(steps)
    for (const [id, validator] of previousSteps) {
        if (validators.has(id) && validators.get(id) === validator) continue
        completedSteps.value.delete(id)
        stepErrors.value.delete(id)
    }

    const activeId = activeStepId.value
    if (activeId !== undefined && validators.has(activeId)) return
    const previousIndex = previousSteps.findIndex(([id]) => id === activeId)
    const ids = stepIds.value
    activeStepId.value = ids[clampStepIndex(previousIndex, ids.length)]
})

watch(() => props.modelValue, () => {
    // 已确认的字段可影响任一步骤的规则。
    stepErrors.value.clear()

    // 同批回退时，仍从发起编辑的步骤重置完成进度。
    const sourceId = pendingValueBatch?.sourceStepId
    const sourceIndex = sourceId === undefined ? -1 : stepIds.value.indexOf(sourceId)
    for (const id of stepIds.value.slice(sourceIndex < 0 ? currentStep.value : sourceIndex)) {
        completedSteps.value.delete(id)
    }
}, { deep: true })

function validateStep(step: FormStep, index: number, values: Record<string, unknown>): boolean {
    if (!step.validator) return true

    const result = step.validator(values)
    if (!result.valid) {
        stepErrors.value.set(step.id, result.errors)
        emit('validation-error', index, result.errors)
        return false
    }

    stepErrors.value.delete(step.id)
    return true
}

function setCurrentStep(index: number, stepId: string) {
    if (stepId === activeStepId.value) return

    const previousStep = currentStep.value
    navigationTarget = stepId
    activeStepId.value = stepId
    emit('step-change', index, previousStep)
}

function navigateToStep(index: number, advance: boolean) {
    const target = props.steps[index]
    if (!target || target.id === activeStepId.value) return

    const from = currentStep.value
    const values = props.modelValue
    if (advance) {
        const current = currentStepConfig.value
        if (!current || (props.validateOnNext && !validateStep(current, from, values))) return
        completedSteps.value.add(current.id)
    }

    if (props.linear && index > from) {
        for (let i = 0; i < index; i++) {
            const prerequisite = props.steps[i]
            if (prerequisite.optional || (advance && i === from)) continue
            if (!completedSteps.value.has(prerequisite.id) ||
                (props.validateOnNext && !validateStep(prerequisite, i, values))) {
                emit('navigation-blocked', index, i)
                return
            }
        }
    }

    setCurrentStep(index, target.id)
}

function requestNavigation(index: number, advance = false) {
    const targetId = stepIds.value[index]
    if (targetId === undefined || targetId === activeStepId.value) return

    if (advance || (props.linear && index > currentStep.value)) {
        withConfirmedValues(() => {
            const targetIndex = advance ? currentStep.value + 1 : stepIds.value.indexOf(targetId)
            navigateToStep(targetIndex, advance)
        })
    } else {
        navigateToStep(index, advance)
    }
}

function goToStep(step: number) {
    requestNavigation(step)
}

function nextStep() {
    requestNavigation(currentStep.value + 1, true)
}

function previousStep() {
    requestNavigation(currentStep.value - 1)
}

function complete() {
    withConfirmedValues(() => {
        const values = props.modelValue
        if (props.validateOnNext) {
            for (const [index, step] of props.steps.entries()) {
                if (!step.validator) continue
                if (!validateStep(step, index, values)) {
                    setCurrentStep(index, step.id)
                    return
                }
                completedSteps.value.add(step.id)
            }
        }
        emit('complete', values)
    })
}

onBeforeUnmount(() => {
    pendingValueBatch = undefined
})

function updateValues(values: Record<string, unknown>) {
    const patch = { values: { ...values }, stepId: activeStepId.value }
    if (pendingValueBatch) {
        pendingValueBatch.patches.push(patch)
        return
    }

    const batch: ValueBatch = { patches: [], actions: [] }
    pendingValueBatch = batch
    void dispatchValueUpdates(batch, patch)
}

async function dispatchValueUpdates(batch: ValueBatch, firstPatch: ValuePatch) {
    let patch: ValuePatch | undefined = firstPatch
    while (patch) {
        batch.sourceStepId = patch.stepId
        emit('update:modelValue', { ...props.modelValue, ...patch.values })

        // 每个补丁都等待父组件回传本次更新，下一次合并使用回传后的值。
        await Promise.resolve()
        await nextTick()
        if (pendingValueBatch !== batch) return
        patch = batch.patches.shift()
    }

    pendingValueBatch = undefined
    for (const action of batch.actions) action()
}

function withConfirmedValues(action: () => void) {
    if (!pendingValueBatch) {
        action()
        return
    }

    const stepId = activeStepId.value
    pendingValueBatch.actions.push(() => {
        if (stepId === activeStepId.value) action()
    })
}

function getStepErrors(step: number): Record<string, string> | undefined {
    const id = stepIds.value[step]
    return id === undefined ? undefined : stepErrors.value.get(id)
}

provide(formWizardContextKey, {
    currentStep,
    steps: computed(() => props.steps),
    values: computed(() => props.modelValue),
    updateValues,
    nextStep,
    previousStep,
    goToStep,
    complete,
    getStepErrors,
    isFirstStep,
    isLastStep,
    canGoNext,
})

const rootClasses = computed(() =>
    cn(formWizardRootVariants(), props.class)
)

const WIDE_NAVIGATION_MIN_WIDTH_REM = 24
const wideNavigation = ref(false)

watch(navigation, (element, _, onCleanup) => {
    if (!element) return

    const updateLayout = () => {
        const rootStyle = getComputedStyle(element.ownerDocument.documentElement)
        if (!rootStyle) return
        wideNavigation.value = element.clientWidth >= WIDE_NAVIGATION_MIN_WIDTH_REM * Number.parseFloat(rootStyle.fontSize)
    }
    updateLayout()

    // 底栏按实测宽度排版，向导内容参与宿主的固有宽度计算。
    const ResizeObserverCtor = getResizeObserverCtor()
    if (!ResizeObserverCtor) return
    let frame: number | null = null
    const observer = new ResizeObserverCtor(() => {
        if (frame !== null) return
        frame = requestAnimationFrame(() => {
            frame = null
            updateLayout()
        })
    })
    onCleanup(() => {
        observer.disconnect()
        if (frame !== null) cancelAnimationFrame(frame)
    })
    observer.observe(element)
}, { flush: 'post' })

const navigationClasses = formWizardNavigationVariants()
const stepInfoClasses = formWizardStepInfoVariants()
const stepCounterClasses = formWizardStepCounterVariants()
const previousActionClasses = formWizardActionVariants({ direction: 'previous' })
const nextActionClasses = formWizardActionVariants({ direction: 'next' })
const errorPanelClasses = formWizardErrorPanelVariants()
const errorTitleClasses = formWizardErrorTitleVariants()
</script>

<template>
    <div ref="wizard" :class="rootClasses" role="form" :aria-label="t('formWizard.label')">
        <!-- Step Indicator -->
        <Stepper
            v-if="showIndicator"
            :steps="stepperSteps"
            :model-value="currentStep"
            @update:model-value="goToStep"
        />

        <!-- Step Content -->
        <div ref="stepContent" class="min-h-50">
            <template v-for="(step, index) in steps" :key="step.id">
                <div
                    v-show="step.id === activeStepId"
                    v-bind="{ [ACTIVE_STEP_ATTR]: step.id === activeStepId ? '' : undefined }"
                    role="tabpanel"
                    :aria-label="step.title"
                    tabindex="-1"
                >
                    <slot :name="`step-${step.id}`" :step="step" :index="index" />
                </div>
            </template>

            <div v-if="currentStepErrors" :class="errorPanelClasses" role="alert">
                <p :class="errorTitleClasses">
                    {{ t('formWizard.validationErrors') }}
                </p>
                <ul class="mt-2 list-disc ps-5">
                    <li v-for="(error, field) in currentStepErrors" :key="field">
                        {{ error }}
                    </li>
                </ul>
            </div>
        </div>

        <!-- Navigation -->
        <div ref="navigation" :class="navigationClasses" v-bind="{ 'data-wide': wideNavigation ? '' : undefined }">
            <div :class="stepInfoClasses">
                <span :class="stepCounterClasses">
                    {{ t('formWizard.stepOf', { current: currentStep + 1, total: steps.length }) }}
                </span>
            </div>

            <Button
                v-if="!isFirstStep"
                :class="previousActionClasses"
                variant="default"
                type="button"
                @click="previousStep"
            >
                {{ t('formWizard.previousStep') }}
            </Button>

            <Button
                v-if="!isLastStep"
                v-bind="{ [NEXT_ACTION_ATTR]: '' }"
                :class="nextActionClasses"
                variant="primary"
                type="button"
                :disabled="!canGoNext"
                @click="nextStep"
            >
                {{ t('formWizard.nextStep') }}
            </Button>
            <Button
                v-else
                :class="nextActionClasses"
                variant="success"
                type="button"
                @click="complete"
            >
                {{ t('formWizard.complete') }}
            </Button>
        </div>
    </div>
</template>

<style scoped>
.form-wizard-navigation {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    grid-template-areas: "counter counter" "previous next";
}

.form-wizard-step-info {
    grid-area: counter;
}

.form-wizard-previous {
    grid-area: previous;
}

.form-wizard-next {
    grid-area: next;
}

.form-wizard-navigation[data-wide] {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    grid-template-areas: "previous counter next";
}
</style>
