import type { InjectionKey } from 'vue'

export const uploadTriggerFocusKey: InjectionKey<() => void> = Symbol('upload-trigger-focus')
