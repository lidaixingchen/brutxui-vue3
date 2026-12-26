import { createContext } from 'reka-ui'
import type { ComputedRef } from 'vue'

export const [injectTagsInputLabel, provideTagsInputLabel] = createContext<ComputedRef<string>>('TagsInput')
