---
"brutx-vue": patch
---

组件安装会交付 Vue 内联样式及外部 CSS 和 PostCSS 样式表中静态引用的本地资源。CLI 根据组件、样式表和资源的实际安装目录重写相对路径，并保留查询参数和片段。

跨安装根的样式资源使用同一次 Release 中交付的 CLI 和 Registry。CLI 0.11.4 的项目可将 `--registry` 固定为 `https://github.com/lidaixingchen/brutxui-vue3/releases/download/v0.11.4`。迁移现有组件时，升级 CLI 后使用 `brutx-vue update <组件> --across-versions --registry <新 Release 的完整地址>`。
