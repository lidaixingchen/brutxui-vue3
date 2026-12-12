# 共享基础库（brutx-shared-vue）

这个私有工作区包为 UI、CLI、Registry 和文档站提供设计令牌、组件元数据、文件系统适配与源码工具。工作区入口以 [`package.json` 的 `exports`](package.json) 为准。

## 按用途选择入口

| 用途 | 工作区入口 | 源码 |
| --- | --- | --- |
| 读取主题预设、设计令牌和 CSS 变量映射 | `brutx-shared-vue/design-tokens` | [设计令牌](src/design-tokens.ts) |
| 解析颜色和计算对比度 | `brutx-shared-vue/color-contrast` | [对比度工具](src/color-contrast.ts) |
| 编译令牌样式与图案工具类 | `brutx-shared-vue/tokens` | [样式编译器](src/tokens/) |
| 读写文件或在测试中使用内存文件系统 | `brutx-shared-vue/fs` | [文件系统适配器](src/fs/) |
| 解析 Vue SFC、提取模块引用和改写导入 | `brutx-shared-vue/ast` | [AST 工具](src/ast/) |
| 扫描组件文件、处理清单覆盖和生成组件入口 | `brutx-shared-vue/scan` | [扫描入口](src/scan.ts) |
| 核对公开符号和生成公开入口 | `brutx-shared-vue/api-contract` | [API 契约工具](src/api-contract.ts) |
| 比较、写入生成产物和协调生成任务 | `brutx-shared-vue/generation` | [生成工具](src/generation.ts) |
| 解析源码、声明文件和静态资源 | `brutx-shared-vue/module-resolver` | [模块解析](src/module-resolver.ts) |
| 解析和规范化跨平台路径 | `brutx-shared-vue/path` | [路径工具](src/path.ts) |
| 读取组件元数据和注册表契约 | `brutx-shared-vue` | [共享包根入口](src/index.ts) |

浏览器代码按需使用 `design-tokens` 和 `color-contrast` 子路径。根入口导出的 Node.js 工具供构建脚本和服务端使用。

## 开发与验证

在仓库根目录运行对应检查。

```bash
pnpm --filter brutx-shared-vue test <path>
pnpm --filter brutx-shared-vue typecheck
pnpm --filter brutx-shared-vue lint
```

修改 `design-tokens.ts` 后，运行 `pnpm generate:tokens` 同步 UI 样式、CLI 令牌和模板，再检查生成差异。调整组件扫描、公开契约或元数据时，按受影响的下游生成任务验收。[输入与生成产物对应关系](../../docs/architecture/生成与构建机制.md)
