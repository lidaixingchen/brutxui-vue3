---
"brutx-vue": patch
---

`doctor` 可以预览并恢复缺失的 Tailwind CSS 入口及令牌。初始化与诊断共用工具文件定位规则，诊断修复保留已有的工具实现、导入和转导出，并补齐缺失的 `cn` 或 `FOCUS_RING_CLASSES` 导出。

JavaScript 工具文件使用项目的 ESM 或 CommonJS 格式，生成的 `cn` 支持严格的 `checkJs`。
