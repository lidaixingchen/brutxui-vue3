---
"brutx-ui-vue": minor
---

`useLocale().locale` 提供深只读视图，保护默认语言包和上层组件提供的文案。此前直接修改 `locale.value` 嵌套字段的调用方，应在上层组件的 `setup` 中通过从 `brutx-ui-vue` 导入的 `provideLocale` 提供语言包，并使用 `brutx-ui-vue/locales` 的 `mergeLocale` 合并覆盖内容。动态更新时替换提供方持有的语言包 ref 的值。
