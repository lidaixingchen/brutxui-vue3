---
"brutx-ui-vue": patch
---

MessageBox 的无参关闭与服务端渲染返回 `{ action: 'cancel' }`，强制销毁与全局清理返回 `{ action: 'destroy' }`。已确认的结果在离场清理期间保留。
