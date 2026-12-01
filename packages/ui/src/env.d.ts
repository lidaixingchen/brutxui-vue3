// 说明：本包不再声明 `*.vue` 通配 shim——.vue 的 props/emits/slots 类型检查由 vue-tsc 接管
// （见 scripts 中的 `vue-tsc --noEmit`）。宽泛的 `DefineComponent<object, object, unknown>` shim
// 会让所有 props 静默通过编译，仅应在不启用 Volar/vue-tsc 的纯 tsc 环境中作为兜底。

// embla-carousel@8.6.0 自带完整类型声明（EmblaOptionsType / EmblaPluginType / EmblaCarouselType），
// 此处不再手写覆盖，避免与真实 API 漂移：手写声明丢失选项/事件名类型校验，
// 且 containerNode/rootNode 真实返回类型为 `HTMLElement | null`。
