---
"brutx-ui-vue": patch
---

修复 npm 包在 TypeScript `NodeNext` 项目中的类型解析。组件和组合式函数可通过原有公开入口获得完整类型，声明映射保留到 TypeScript 和 Vue 源码的对应位置。
