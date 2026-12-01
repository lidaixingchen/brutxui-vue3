---
"brutx-ui-vue": minor
---

无限滚动会随目标元素变化重新观察，旧请求的回报只影响对应的加载。组合式函数的 `isLoading` 现在是只读状态。原先直接写入 `isLoading.value = false` 的调用方请使用 `resetLoading()`，它会结束加载并复查当前目标。暂停自动加载时使用 `disabled` 选项。
