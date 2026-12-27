<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue';
import { Check } from '@lucide/vue';
import { cancelAnimationFrame, getComputedStyle, getResizeObserverCtor, requestAnimationFrame } from '@/lib/env';
import { resolveFieldName, type ElementLabelAttributes } from '@/lib/field-attributes';
import { clampStepIndex, isStepIndex } from '@/lib/step-index';
import { revealHorizontalItem } from '@/lib/horizontal-visibility';
import { revealKeyboardFocus } from '@/lib/focus-visibility';
import { cn, FOCUS_RING_CLASSES } from '@/lib/utils';
import {
    stepperDotVariants,
    stepperConnectorVariants,
    stepperStepLabelVariants,
    type StepperStepStatus,
    type StepperDotVariantProps,
} from './stepper-variants';
import { useLocale } from '@/composables/useLocale';
import type { StepperStep } from './types';

export type { StepperStep };

const MIN_VERTICAL_CONNECTOR_HEIGHT = '2rem'
const STEPPER_ROOT_SELECTOR = '[data-stepper-root]'
const STEP_BUTTON_SELECTOR = 'button[data-step-button]'

interface StepperProps extends /* @vue-ignore */ ElementLabelAttributes {
    steps: StepperStep[];
    modelValue: number; // 0-indexed current step
    orientation?: 'horizontal' | 'vertical';
    size?: NonNullable<StepperDotVariantProps['size']>;
    variant?: NonNullable<StepperDotVariantProps['variant']>;
    clickable?: boolean;
    ariaLabel?: string;
    ariaLabelledby?: string;
    ariaDescribedby?: string;
    class?: string;
}

const props = withDefaults(defineProps<StepperProps>(), {
    orientation: 'horizontal',
    size: 'default',
    variant: 'default',
    clickable: true,
    ariaLabel: undefined,
    ariaLabelledby: undefined,
    ariaDescribedby: undefined,
    class: undefined,
});

const { t } = useLocale();
const listName = computed(() => resolveFieldName(props, t('stepper.progressSteps')))

const emit = defineEmits<{
    'update:modelValue': [step: number];
    'step-click': [index: number];
}>();

const totalSteps = computed(() => props.steps.length)
const currentStep = computed(() =>
    totalSteps.value ? clampStepIndex(props.modelValue, totalSteps.value) : -1
)
// 空列表没有当前项，也没有首末步骤。
const isFirstStep = computed(() => totalSteps.value > 0 && currentStep.value === 0)
const isLastStep = computed(() => totalSteps.value > 0 && currentStep.value === totalSteps.value - 1)

function goToStep(index: number) {
    if (isStepIndex(index, totalSteps.value)) {
        emit('update:modelValue', index)
    }
}

function nextStep() {
    // 空 steps 时 currentStep 为 -1，直接 emit(+1) 会发出 0 越界值，需先按总步数拦截
    if (totalSteps.value === 0) return
    if (!isLastStep.value) {
        emit('update:modelValue', currentStep.value + 1)
    }
}

function previousStep() {
    // 空 steps 时 currentStep 为 -1，直接 emit(-1) 会发出 -2 越界值，需先按总步数拦截
    if (totalSteps.value === 0) return
    if (!isFirstStep.value) {
        emit('update:modelValue', currentStep.value - 1)
    }
}

defineExpose({
    currentStep,
    totalSteps,
    goToStep,
    nextStep,
    previousStep,
    isFirstStep,
    isLastStep,
})

function getState(index: number): StepperStepStatus {
    if (index < currentStep.value) return 'completed';
    if (index === currentStep.value) return 'active';
    return 'upcoming';
}

function clickStep(index: number) {
    if (!props.clickable) return;
    emit('update:modelValue', index);
    emit('step-click', index);
}

const stepList = useTemplateRef<HTMLElement>('stepList')
const visibleSteps = ref(0)
const overflowing = computed(() => visibleSteps.value > 0 && visibleSteps.value < totalSteps.value)
const stepStyle = computed(() => overflowing.value
    ? { flexBasis: `${100 / visibleSteps.value}%`, flexShrink: 0 }
    : undefined)

function revealStep(index: number) {
    const list = stepList.value
    if (!list || props.orientation !== 'horizontal') return
    const item = list.children.item(index)
    if (item) revealHorizontalItem(list, item)
}

function onStepFocus(event: FocusEvent, index: number) {
    revealStep(index)
    revealKeyboardFocus(event, props.orientation === 'horizontal' ? stepList.value : undefined)
}

watch([stepList, () => props.orientation, totalSteps, () => props.steps[0]?.id], ([list], _, onCleanup) => {
    const item = list?.firstElementChild
    if (!list || props.orientation !== 'horizontal' || !item) {
        visibleSteps.value = 0
        return
    }
    const measure = () => {
        // 按整列分配可见宽度，字号变化时仍保留完整的节点和标签。
        const minimum = Number.parseFloat(getComputedStyle(item)?.minWidth ?? '')
        visibleSteps.value = minimum > 0 ? Math.max(1, Math.floor(list.clientWidth / minimum)) : 0
    }
    measure()
    const Observer = getResizeObserverCtor()
    if (!Observer) return
    // 列宽变化会使描述重新换行，下一帧再分列，避免在尺寸通知中改变轨道高度。
    let frame: number | null = null
    const observer = new Observer(() => {
        if (frame !== null) return
        frame = requestAnimationFrame(() => {
            frame = null
            measure()
        })
    })
    observer.observe(list)
    const button = item.querySelector(STEP_BUTTON_SELECTOR)
    if (button) observer.observe(button)
    onCleanup(() => {
        observer.disconnect()
        if (frame !== null) cancelAnimationFrame(frame)
    })
}, { flush: 'post' })

watch([visibleSteps, totalSteps], () => {
    const list = stepList.value
    if (!list || !overflowing.value) return
    const focused = list.ownerDocument.activeElement
    const index = Array.from(list.children).findIndex(item => item.contains(focused))
    revealStep(index >= 0 ? index : currentStep.value)
}, { flush: 'post' })

watch(currentStep, revealStep, { flush: 'post' })

function handleStepKeydown(event: KeyboardEvent) {
    if (!props.clickable || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return

    const { currentTarget: root, target } = event
    if (!(root instanceof HTMLElement) || !(target instanceof HTMLButtonElement)) return
    if (!target.matches(STEP_BUTTON_SELECTOR) || target.closest(STEPPER_ROOT_SELECTOR) !== root) return

    const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>(STEP_BUTTON_SELECTOR))
        .filter(button => button.closest(STEPPER_ROOT_SELECTOR) === root)
    const currentIndex = buttons.indexOf(target)

    let nextIndex: number | null = null
    switch (event.key) {
        case 'ArrowRight':
        case 'ArrowLeft':
            if (props.orientation === 'horizontal') {
                const rtl = getComputedStyle(root)?.direction === 'rtl'
                nextIndex = currentIndex + ((event.key === 'ArrowRight') !== rtl ? 1 : -1)
            }
            break
        case 'ArrowDown':
            if (props.orientation === 'vertical') {
                nextIndex = currentIndex + 1
            }
            break
        case 'ArrowUp':
            if (props.orientation === 'vertical') {
                nextIndex = currentIndex - 1
            }
            break
        case 'Home':
            nextIndex = 0
            break
        case 'End':
            nextIndex = buttons.length - 1
            break
    }

    if (nextIndex !== null && nextIndex >= 0 && nextIndex < buttons.length) {
        event.preventDefault()
        buttons[nextIndex].focus()
    }
}

const rootClass = computed(() =>
    cn(
        props.orientation === 'horizontal'
            ? 'flex flex-row items-start w-full min-w-0'
            : 'flex flex-col gap-0',
        props.class
    )
);

const trackClass = computed(() =>
    cn(
        props.orientation === 'horizontal'
            ? 'flex w-full min-w-0 items-start overflow-x-auto snap-x snap-mandatory scroll-my-1 py-1 scrollbar-brutal'
            : 'flex min-w-0 flex-col gap-[inherit]',
        !props.clickable && overflowing.value && FOCUS_RING_CLASSES
    )
)

const stepWrapClasses = computed(() =>
    cn(
        props.orientation === 'horizontal'
            ? 'flex flex-col items-center flex-1 min-w-16 snap-start'
            : 'flex flex-row items-start gap-3'
    )
)

const stepStates = computed(() =>
    props.steps.map((_, i) => getState(i))
)

const triggerClasses = computed(() =>
    cn(
        'stepper-trigger z-sticky relative block shrink-0 rounded-brutal forced-colors:bg-[ButtonFace]',
        FOCUS_RING_CLASSES,
        props.clickable ? 'cursor-pointer' : 'pointer-events-none'
    )
)

const connectorCompletedClasses = computed(() =>
    cn(stepperConnectorVariants({ orientation: props.orientation, completed: true }))
)

const connectorIncompleteClasses = computed(() =>
    cn(stepperConnectorVariants({ orientation: props.orientation, completed: false }))
)

const labelStateClasses = computed(() =>
    stepStates.value.map((state) => stepperStepLabelVariants({ state }))
)

const horizontalLabelClasses = computed(() =>
    stepStates.value.map((state) => cn(stepperStepLabelVariants({ state, orientation: 'horizontal' })))
)

const dotClasses = computed(() =>
    stepStates.value.map((state) => stepperDotVariants({ state, size: props.size, variant: state === 'active' ? props.variant : undefined }))
)

const connectorClasses = computed(() =>
    stepStates.value.map((state) =>
        state === 'completed' ? connectorCompletedClasses.value : connectorIncompleteClasses.value
    )
)
</script>

<template>
    <div
        :class="rootClass"
        v-bind="{ 'data-stepper-root': '' }"
        @keydown="handleStepKeydown"
    >
        <div
            ref="stepList"
            role="list"
            v-bind="{ ...listName, 'data-step-track': '' }"
            :aria-describedby="ariaDescribedby"
            :class="trackClass"
            :tabindex="overflowing ? (clickable ? -1 : 0) : undefined"
            @focus="revealKeyboardFocus"
        >
            <div
                v-for="(step, index) in steps"
                :key="step.id"
                :class="stepWrapClasses"
                :style="stepStyle"
                role="listitem"
                :aria-current="index === currentStep ? 'step' : undefined"
            >
                <div
                    :class="orientation === 'horizontal' ? 'relative flex w-full justify-center' : 'flex flex-col items-center'"
                >
                    <button
                        :class="triggerClasses"
                        type="button"
                        v-bind="{ 'data-step-button': '' }"
                        :disabled="!clickable"
                        :aria-label="t('stepper.step', { index: index + 1, title: step.title })"
                        @focus="onStepFocus($event, index)"
                        @click="clickStep(index)"
                    >
                        <span :class="dotClasses[index]" v-bind="{ 'data-step-dot': stepStates[index] }" aria-hidden="true">
                            <Check v-if="stepStates[index] === 'completed'" class="w-4 h-4" />
                            <span v-else>{{ index + 1 }}</span>
                        </span>
                    </button>

                    <div
                        v-if="index < steps.length - 1"
                        :class="connectorClasses[index]"
                        :style="orientation === 'vertical' ? { minHeight: MIN_VERTICAL_CONNECTOR_HEIGHT } : undefined"
                        aria-hidden="true"
                        v-bind="{ 'data-step-connector': '' }"
                    />
                </div>

                <!-- Horizontal: label below dot -->
                <div
                    v-if="orientation === 'horizontal'"
                    class="mt-2 text-center px-1"
                    :class="horizontalLabelClasses[index]"
                >
                    <p class="text-xs font-black tracking-wide wrap-anywhere">
                        {{ step.title }}
                    </p>
                    <p v-if="step.description" class="text-xs font-medium text-brutal-muted-foreground mt-0.5 wrap-anywhere">
                        {{ step.description }}
                    </p>
                </div>

                <!-- Vertical layout -->
                <template v-else>
                    <!-- Label right of dot -->
                    <div
                        class="pb-6 min-w-0 flex-1"
                        :class="labelStateClasses[index]"
                    >
                        <p class="text-sm font-black tracking-wide wrap-anywhere">
                            {{ step.title }}
                        </p>
                        <p v-if="step.description" class="text-xs font-medium text-brutal-muted-foreground mt-0.5 wrap-anywhere">
                            {{ step.description }}
                        </p>
                        <!-- Content slot for active vertical step -->
                        <div v-if="index === currentStep" class="mt-3">
                            <slot :name="`step-${step.id}`" />
                        </div>
                    </div>
                </template>
            </div>
        </div>
    </div>
</template>

<style scoped>
.stepper-dot {
    pointer-events: none;
    transition: translate 200ms, box-shadow 200ms, filter 200ms;
}

.stepper-dot[data-step-dot="completed"] {
    --stepper-press-depth: 1;
}

.stepper-dot[data-step-dot="active"] {
    --stepper-press-depth: 1.5;
}

.stepper-dot[data-step-dot="upcoming"] {
    --stepper-press-depth: 0.5;
}

@media (hover: hover) {
    .stepper-trigger:enabled:hover .stepper-dot {
        filter: brightness(0.95);
    }
}

.stepper-trigger:enabled:active .stepper-dot {
    translate: calc(var(--brutal-shadow-offset-x, 4px) * var(--stepper-press-depth))
        calc(var(--brutal-shadow-offset-y, 4px) * var(--stepper-press-depth));
    box-shadow: none;
}

.stepper-horizontal-line {
    position: absolute;
    inset-inline-start: 50%;
    inset-block-start: 50%;
    inline-size: 100%;
    block-size: var(--brutal-border-width, 3px);
    translate: 0 -50%;
    pointer-events: none;
}

@media (prefers-reduced-motion: reduce) {
    .stepper-dot {
        transition: none;
    }
}
</style>
