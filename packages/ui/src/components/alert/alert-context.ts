import type { InjectionKey, Ref } from 'vue'

export const alertDescriptionIdsKey: InjectionKey<Set<Readonly<Ref<string>>>> = Symbol('alert-description-ids')
