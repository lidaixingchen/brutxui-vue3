import type { InjectionKey } from 'vue'

export const breadcrumbPartTag: InjectionKey<'li' | 'span'> = Symbol('breadcrumb-part-tag')
