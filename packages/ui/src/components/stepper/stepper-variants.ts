import { cva, type VariantProps } from 'class-variance-authority';

export type StepperStepStatus = 'completed' | 'active' | 'upcoming';

export const stepperDotVariants = cva(
    [
        'flex-shrink-0 flex items-center justify-center',
        'border-3 border-brutal rounded-brutal font-black',
        'stepper-dot',
    ],
    {
        variants: {
            state: {
                completed: 'bg-brutal-success text-brutal-success-foreground shadow-brutal',
                active: [
                    'shadow-brutal-lg',
                    'forced-colors:forced-color-adjust-none forced-colors:[box-shadow:none]',
                    'forced-colors:border-[ButtonText] forced-colors:bg-[Highlight] forced-colors:text-[HighlightText]',
                ],
                upcoming: 'bg-brutal-bg text-brutal-muted-foreground shadow-brutal-sm',
            },
            size: {
                sm: 'w-6 h-6 text-xs',
                default: 'w-8 h-8 text-sm',
                lg: 'w-10 h-10 text-base',
            },
            variant: {
                default: 'bg-brutal-bg text-brutal-fg',
                primary: 'bg-brutal-primary text-brutal-primary-foreground',
                accent: 'bg-brutal-accent text-brutal-accent-foreground',
            },
        },
        defaultVariants: {
            state: 'upcoming',
            size: 'default',
        },
    }
);

export const stepperConnectorVariants = cva(
    [
        'transition-colors duration-300 motion-reduce:transition-none',
        'forced-colors:forced-color-adjust-none',
    ],
    {
        variants: {
            orientation: {
                horizontal: 'stepper-horizontal-line',
                vertical: 'w-[var(--brutal-border-width,3px)] flex-1 my-2',
            },
            completed: {
                true: 'bg-brutal-success forced-colors:bg-[Highlight]',
                false: 'bg-brutal-fg opacity-20 forced-colors:bg-[CanvasText] forced-colors:opacity-50',
            },
        },
        defaultVariants: {
            orientation: 'horizontal',
            completed: false,
        },
    }
);

export const stepperStepLabelVariants = cva('', {
    variants: {
        orientation: {
            horizontal: 'w-full min-w-0 text-balance',
            vertical: '',
        },
        state: {
            completed: '',
            active: '',
            upcoming: 'text-brutal-muted-foreground',
        },
    },
    defaultVariants: {
        orientation: 'vertical',
        state: 'upcoming',
    },
});

export const stepperNavButtonIconVariants = cva('', {
    variants: {
        direction: {
            prev: 'mr-1',
            next: 'ml-1',
        },
    },
});

export type StepperDotVariantProps = VariantProps<typeof stepperDotVariants>;
export type StepperConnectorVariantProps = VariantProps<typeof stepperConnectorVariants>;
export type StepperStepLabelVariantProps = VariantProps<typeof stepperStepLabelVariants>;
export type StepperNavButtonIconVariantProps = VariantProps<typeof stepperNavButtonIconVariants>;
