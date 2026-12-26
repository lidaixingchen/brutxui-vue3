import { cva } from 'class-variance-authority'
import { brutalDestructiveTextClasses } from '@/lib/semantic-text-variants'

export const formWizardRootVariants = cva(
    [
        'form-wizard flex flex-col gap-6 wrap-anywhere',
    ],
)

export const formWizardNavigationVariants = cva(
    [
        'form-wizard-navigation grid items-center gap-4 pt-4 border-t-3 border-brutal',
    ],
)

export const formWizardStepInfoVariants = cva(
    [
        'form-wizard-step-info min-w-0 text-center wrap-anywhere',
    ],
)

export const formWizardStepCounterVariants = cva(
    [
        'text-sm font-medium text-brutal-muted-foreground',
    ],
)

export const formWizardActionVariants = cva('h-auto min-h-11 min-w-0 max-w-full whitespace-normal wrap-anywhere', {
    variants: {
        direction: {
            previous: 'form-wizard-previous justify-self-start',
            next: 'form-wizard-next justify-self-end',
        },
    },
})

export const formWizardErrorPanelVariants = cva(
    [
        'mt-4 p-4 border-3 border-brutal bg-brutal-destructive/10',
        brutalDestructiveTextClasses,
    ],
)

export const formWizardErrorTitleVariants = cva(
    [
        'font-bold',
    ],
)
