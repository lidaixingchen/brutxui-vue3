---
title: 供应链安全与合规
description: 为 CLI 选择注册表签名策略，检查本地变更并导出项目物料清单
---

# 供应链安全与合规

使用 `brutx-vue` 将组件源码装入项目时，可以要求注册表提供有效签名。安装后，用 `doctor` 检查本地文件，用软件物料清单（SBOM）查看项目实际使用的组件与依赖。

## 选择注册表签名策略

注册表清单中的 `integrity` 标识发布内容。Ed25519 签名把这份摘要与发布方的密钥关联起来。CLI 根据 `keyId` 选择受信任的公钥。只检查内容是否匹配摘要，无法确认发布者身份。

| 读取远程清单时 | 默认模式 | 严格模式 |
| --- | --- | --- |
| 签名和受信任的公钥匹配 | 继续 | 继续 |
| 清单缺少签名或 `keyId` | 跳过验签 | 拒绝该清单 |
| `keyId` 未知或签名无效 | 输出警告，允许继续 | 拒绝该清单 |

### 在项目或 CI 中要求签名

单次执行可使用全局选项。CI 可在运行 CLI 的环境中设置 `BRUTX_REQUIRE_SIGNATURE=1`。

```bash
pnpm dlx brutx-vue@latest --require-signature add button
```

项目级设置可在[已有的 `components.json`](./cli.md#配置文件-components-json) 顶层加入 `"requireSignature": true`。保留初始化生成的版本、样式、Tailwind 和别名字段。配置完成后运行 `pnpm dlx brutx-vue@latest doctor --category config`。配置检查通过后，使用目标注册表预览组件安装，确认该来源的签名可通过验证。

收到 `REGISTRY_SIGNATURE_INVALID` 时，核对目标注册表、发布版本、清单签名和项目受信任的公钥。查看命令输出确认实际使用的来源。

## 为私有注册表配置公钥

将发布方提供的公钥按 `keyId` 登记在 `components.json` 的 `trustedPublicKeys` 数组中。下方展示的是要合并的字段。将占位符替换为完整的 SPKI DER 公钥的 Base64 编码。

```json
{
  "trustedPublicKeys": [
    { "keyId": "team-registry", "publicKey": "<SPKI_BASE64>" }
  ]
}
```

项目提供非空公钥列表时使用该列表，否则读取环境变量 `BRUTX_REGISTRY_PUBLIC_KEYS` 中的 JSON 数组。CLI 再合并内置公钥，遇到同名 `keyId` 时保留内置公钥。为私有注册表分配独立的 `keyId`。

轮换时，先向消费项目分发新公钥并保留仍需使用的旧公钥。发布方切换签名后，在严格模式下检查当前版本和项目仍依赖的固定版本。移除旧公钥前，确认项目配置、CI 环境和内置列表中的实际生效项。

## 导出项目软件物料清单

在项目根目录根据 `.brutx/manifest.json` 导出已登记的组件和已安装的直接依赖。

```bash
# 默认生成至当前目录下的 ./brutx-sbom.json
pnpm dlx brutx-vue@latest doctor --sbom

# 指定自定义输出路径
pnpm dlx brutx-vue@latest doctor --sbom --sbom-output ./reports/brutx-sbom.json

# 预览目标路径，不写入文件
pnpm dlx brutx-vue@latest doctor --sbom --dry-run
```

`metadata.component` 记录项目名称以及 `package.json` 提供的版本，`metadata.tools.components` 记录生成清单的 CLI。顶层 `components` 包含已登记的 BrutxUI 组件和实际找到的直接 npm 依赖。npm 版本来自安装目标中的包元数据，包作用域记录在 `group`。安装尚未完成的 npm 目标会被跳过，组件所用版本的有效内容摘要以 `hashes` 记录。该清单覆盖 BrutxUI 组件及其直接依赖。

CLI 按安装时登记的工作区和成员查找依赖，支持 `node_modules` 与包存储在磁盘上的 pnpm PnP 布局。通过本地路径或别名安装的包，在清单中使用实际包名和版本。

依赖关系通过顶层 `dependencies` 的 `ref` 和 `dependsOn` 引用物料。例如 `project:storefront@1.0.0` 是 `metadata.component` 的 `bom-ref`，其余引用对应 `components` 中的物料：

```json
{
  "dependencies": [
    { "ref": "brutx:dialog", "dependsOn": ["npm:reka-ui@2.9.0"] },
    { "ref": "project:storefront@1.0.0", "dependsOn": ["brutx:dialog"] }
  ]
}
```

### 对照注册表发布清单
Registry 构建会生成遵循 [CycloneDX 1.5 JSON Schema](https://cyclonedx.org/schema/bom-1.5.schema.json) 的 `registry-sbom.json`，列出注册表组件、声明的 npm 依赖及其关系。顶层 `properties` 中，查找 `name` 为 `brutx:registry:manifestIntegrity` 的条目即可取得 `registry-manifest.json` 的摘要，`brutx:registry:sbomIntegrity` 条目的 `value` 则记录这份 SBOM 的摘要。发布校验会核对这两个属性。

使用项目清单核对本次交付的安装结果，用注册表清单查看发布时声明的依赖。接入团队的资产平台前，核对平台支持的清单格式、版本和导入范围。

## 检查本地变更和操作记录

```bash
pnpm dlx brutx-vue@latest doctor --ci --fail-on drift
pnpm dlx brutx-vue@latest diff button
```

`--fail-on drift` 将诊断错误和未通过的 `integrity` 检查计为失败。用 `diff` 查看具体文件，结合版本控制记录区分项目定制和需要恢复的改动。恢复前用 `doctor --fix --dry-run` 预览，参阅[诊断与修复](./cli.md#brutx-vue-doctor)。

`add`、`update`、`remove` 和 `diff` 在项目的 `.brutx/audit.log` 中按行追加 JSON。记录包含 `timestamp`、`command`、`components`、`cwd`、`success` 和 `dryRun`，失败时可包含 `error`。全局预览模式跳过写入。日志追加失败不会中断主操作。

`doctor` 的 `integrity.audit-log` 检查会汇总近期失败，列出最近一次失败的命令、时间和可用的错误信息。判断实际安装结果时，同时查看命令退出状态、`list` 与文件差异。
