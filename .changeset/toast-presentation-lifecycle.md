---
"brutx-ui-vue": minor
---

修复 Toast 的离场结算和同类提示合并。关闭事件随实际离场动效结算，关闭动效停用时直接结算。自定义列表可通过展示轮次复用外层节点和焦点，关闭分组的提示保持独立。

自定义 ToastContainer 插槽应把列表项的 `key` 用在外层渲染节点，并把 `revision` 传给 Toast 的 `presentation-revision`。这样，同 ID 的新提示可以在上一轮关闭过程中重新展示。
