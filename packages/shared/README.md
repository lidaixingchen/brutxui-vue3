# 共享基础库（brutx-shared-vue）

> BrutxUI Vue 3 全 Monorepo 跨包共享核心库：统一虚拟文件系统、设计令牌单一事实来源与元数据工具。

---

## 📦 核心职责与导出子路径

`brutx-shared-vue` 为 `brutx-ui-vue`、`brutx-vue`（CLI）、`brutx-registry-vue`（注册表编译器）与 `apps/docs` 提供单一事实来源的共享抽象：

| 导出路径 | 职责 | 代表性导出 |
| --- | --- | --- |
| `brutx-shared-vue` | 组件元数据、注册表契约、主题与共享工具 | `ComponentCategory`、`RegistryItem`、`COMPONENT_METADATA`、`validateRegistryItem` |
| `brutx-shared-vue/fs` | 磁盘与内存文件系统适配 | `FileSystemAdapter`、`DiskFileSystemAdapter`、`MemoryFileSystemAdapter` |
| `brutx-shared-vue/design-tokens` | 基础主题、预设与 CSS 变量映射 | `BASE_THEME`、`THEME_PRESETS`、`ThemeTokens`、`TOKEN_TO_CSS_VAR`、`FONT_STACK` |
| `brutx-shared-vue/color-contrast` | 颜色解析与对比度计算 | `parseColorChannels`、`calculateContrastRatio`、`CONTRAST_RATIO_THRESHOLDS` |
| `brutx-shared-vue/tokens` | 令牌样式编译与图案工具类 | `TokenStyleCompiler`、`PATTERN_UTILITIES` |
| `brutx-shared-vue/scan` | 组件源文件扫描、清单覆盖与入口生成 | `scanComponentFiles`、`applyManifestOverrides`、`buildComponentIndexContent` |
| `brutx-shared-vue/ast` | Vue 和脚本的语法分析与转换 | `SfcAstEngine`、`extractClassifiedModuleSpecifiers` |
| `brutx-shared-vue/generation` | 生成产物检查、写入与互斥 | `compareGeneratedOutputs`、`writeGeneratedOutputs`、`withGenerateLock` |
| `brutx-shared-vue/api-contract` | 公开 API 契约、源码验证及入口投影 | `ApiContract`、`validateApiContractSourceExports`、`buildPublicEntryContent` |
| `brutx-shared-vue/module-resolver` | 源码、类型与资源模块解析 | `createModuleResolver`、`resolveModuleSpecifier` |
| `brutx-shared-vue/path` | 跨平台路径解析与规范化 | `resolvePortablePath`、`toPosixPath` |

---

## 🏗 架构分层

```
packages/shared/
├── src/
│   ├── fs/                     # 跨平台虚拟文件系统 Seam
│   │   ├── types.ts                 # FileSystemAdapter 核心契约与选项
│   │   ├── disk-fs.ts               # 基于 node:fs/promises 的原生磁盘适配器
│   │   ├── memory-fs.ts             # 具备深拷贝隔离与原子子树迁移的纯内存适配器
│   │   └── index.ts                 # fs 模块统一出口
│   ├── ast/                    # AST 解析与代码转换引擎单一信源
│   │   ├── types.ts                 # 语法树、描述符与模块契约定义
│   │   ├── source-parser.ts         # Vue SFC 与纯脚本容错解析器
│   │   ├── module-references.ts     # 模块导入/导出 AST 分析器
│   │   ├── import-transformer.ts    # 基于 MagicString 的原地代码转换器
│   │   ├── sfc-ast-engine.ts        # 高阶抽象引擎单一入口
│   │   └── index.ts                 # ast 模块导出
│   │
│   ├── design-tokens.ts        # 全工程设计令牌单一信源（禁止手动硬编码）
│   ├── scan.ts                 # 组件目录静态扫描器
│   ├── registry.ts             # 注册表契约与校验
│   └── index.ts                # 共享包根入口
│
└── tests/                      # VFS 与共享工具单元测试
    └── fs/
        ├── disk-fs.test.ts          # 物理磁盘适配器契约测试
        └── memory-fs.test.ts        # 内存适配器严格契约与异常测试
```

---

## 🛠 开发与测试

在 Monorepo 根目录下运行：

```bash
# 运行 shared 包测试
pnpm --filter brutx-shared-vue test

# 类型检查
pnpm --filter brutx-shared-vue typecheck

# 代码规范检查
pnpm --filter brutx-shared-vue lint
```

---

## 🔗 相关架构文档

- 虚拟文件系统与令牌信源：[生成与构建机制](../../docs/architecture/生成与构建机制.md)
- 跨包共享与分发契约：[分发与公开 API 契约](../../docs/architecture/分发与公开API契约.md)
- Monorepo 体系概览：[项目架构总览](../../docs/architecture/项目架构总览.md)
