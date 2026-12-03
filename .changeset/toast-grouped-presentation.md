---
"brutx-ui-vue": patch
---

分组 Toast 在离场时收到新提示会重新计时。默认容器和自定义插槽会保留新提示，自定义插槽将 `key` 绑定到每项的最外层节点，将 `revision` 通过 `presentation-revision` 传给 `Toast`，并绑定当前展示的 `close` 回调。
