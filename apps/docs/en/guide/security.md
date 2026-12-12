---
title: Supply Chain Security & Compliance
description: Choose a registry signature policy for the CLI, inspect local changes, and export a project inventory
translated: true
---

# Supply Chain Security & Compliance

When you install component source with `brutx-vue`, you can require a valid registry signature. After installation, use `doctor` to inspect local files and a software bill of materials (SBOM) to review installed components and dependencies.

## Choose a registry signature policy

The registry manifest identifies its published content with `integrity`. An Ed25519 signature associates this digest with a publisher's key. The CLI uses `keyId` to select a trusted public key. Matching a digest alone cannot establish the publisher's identity.

| Remote manifest | Default mode | Strict mode |
| --- | --- | --- |
| Valid signature from a trusted key | Continue | Continue |
| Missing signature or `keyId` | Skip signature verification | Reject the manifest |
| Unknown `keyId` or invalid signature | Warn and allow the operation to continue | Reject the manifest |

### Require a signature for your project or CI

Use the global option for a single command. In CI, set `BRUTX_REQUIRE_SIGNATURE=1` in the environment that runs the CLI.

```bash
pnpm dlx brutx-vue@latest --require-signature add button
```

To apply this setting to the project, add `"requireSignature": true` at the top level of your [existing `components.json`](./cli.md#configuration-file-components-json). Keep the version, style, Tailwind settings, and aliases from initialization. Run `pnpm dlx brutx-vue@latest doctor --category config`, then preview an installation from the intended registry to verify its signature.

If you see `REGISTRY_SIGNATURE_INVALID`, check the registry, release version, manifest signature, and trusted public keys. Confirm which source the command actually used.

## Configure public keys for a private registry

Add the publisher's public key to `trustedPublicKeys` in `components.json` under its `keyId`. Merge the following field into the existing object. Replace the placeholder with the complete Base64 encoding of the SPKI DER public key.

```json
{
  "trustedPublicKeys": [
    { "keyId": "team-registry", "publicKey": "<SPKI_BASE64>" }
  ]
}
```

The CLI uses a nonempty project list if provided. Otherwise it reads a JSON array from `BRUTX_REGISTRY_PUBLIC_KEYS`. It merges the selected list with its built-in keys. Built-in keys take precedence when a `keyId` matches. Give private registry keys distinct IDs.

When rotating keys, distribute the new public key to consumers while keeping any keys needed for existing releases. After the publisher switches signing keys, check current and pinned releases in strict mode. Review the effective project, CI, and built-in keys before retiring an old key.

## Export a project SBOM

Export the BrutxUI components recorded in the project's `.brutx/manifest.json`:

```bash
# Outputs to ./brutx-sbom.json by default
pnpm dlx brutx-vue@latest doctor --sbom

# Specify custom output path
pnpm dlx brutx-vue@latest doctor --sbom --sbom-output ./reports/brutx-sbom.json

# Preview the destination without writing a file
pnpm dlx brutx-vue@latest doctor --sbom --dry-run
```

`metadata.component` identifies the project by name and any version available in `package.json`. `metadata.tools.components` identifies the CLI that generated the document. Top-level `components` lists registered BrutxUI components and the direct npm dependencies found in their installation targets. npm versions come from installed package metadata, and package scopes appear in `group`. The export skips npm targets that are still pending and includes a component version's content digest in `hashes` when available. The inventory covers BrutxUI components and their direct dependencies.

The CLI resolves dependencies from the workspace and member recorded at installation. It supports `node_modules` and pnpm PnP layouts with packages on disk. Dependencies installed through a local path or an alias appear under their installed package name and version.

The top-level `dependencies` array links entries through `ref` and `dependsOn`. In this example, `project:storefront@1.0.0` is the `bom-ref` of `metadata.component`, and the other references identify entries in `components`:

```json
{
  "dependencies": [
    { "ref": "brutx:dialog", "dependsOn": ["npm:reka-ui@2.9.0"] },
    { "ref": "project:storefront@1.0.0", "dependsOn": ["brutx:dialog"] }
  ]
}
```

### Compare the registry SBOM
Registry builds produce `registry-sbom.json` using the [CycloneDX 1.5 JSON Schema](https://cyclonedx.org/schema/bom-1.5.schema.json). It lists registry components, declared npm dependencies, and their relationships. The top-level `properties` entry with `name` set to `brutx:registry:manifestIntegrity` gives the digest of the corresponding `registry-manifest.json`. The `value` of `brutx:registry:sbomIntegrity` holds the SBOM digest. Release verification checks both properties.

Use the project inventory to review installed packages and the registry SBOM to review declared dependencies. Check your asset platform's supported formats, versions, and import scope before submitting an inventory.

## Inspect local changes and audit records

```bash
pnpm dlx brutx-vue@latest doctor --ci --fail-on drift
pnpm dlx brutx-vue@latest diff button
```

`--fail-on drift` fails on diagnostic errors and unsuccessful `integrity` checks. Review `diff` alongside version control to identify intended customizations and files to restore. Preview repairs with `doctor --fix --dry-run`. See [diagnostics and repairs](./cli.md#brutx-vue-doctor).

`add`, `update`, `remove`, and `diff` append JSON lines to `.brutx/audit.log`. Records contain `timestamp`, `command`, `components`, `cwd`, `success`, and `dryRun`. A failed command can also include `error`. Global dry runs skip log writes. A log write failure leaves the main operation running.

The `integrity.audit-log` check in `doctor` summarizes recent failures and shows the latest command, timestamp, and available error message. Confirm the installation outcome using the command's exit status, `list`, and file differences.
