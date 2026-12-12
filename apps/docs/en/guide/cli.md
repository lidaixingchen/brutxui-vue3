---
title: CLI
description: Learn how to use the brutx-vue command-line tool, workflows, and configuration specifications
translated: true
---

# CLI

`brutx-vue` installs BrutxUI component source files into Vue 3 projects. It can also create projects, update installed components, and check project configuration.

## Overview

| Task | Command |
| :--- | :--- |
| Install for the first time | Use [`create`](#brutx-vue-create) for a new project. For an existing project, run [`init`](#brutx-vue-init) and then [`add button`](#brutx-vue-add). |
| Upgrade and merge local changes | Run `update button --dry-run` to preview the merge, then run [`update`](#brutx-vue-update) and resolve any conflicts. |
| Resume a partial installation | Use [`list --json`](#brutx-vue-list) to find pending files and dependencies, then run [`update button`](#brutx-vue-update) to continue. If dependency installation failed, you can also rerun the original [`add`](#brutx-vue-add). |
| Diagnose configuration or styles | Run [`doctor --category config`](#brutx-vue-doctor) to check project configuration or `doctor --category tailwind` to check the global stylesheet and tokens. |

Run the CLI without adding it to your project:

```bash
pnpm dlx brutx-vue@latest <command>
```

To use a project-local version, install it as a development dependency and run `pnpm exec brutx-vue`:

```bash
pnpm add -D brutx-vue
```

---

## Project Setup

### brutx-vue create

Scaffold a brand-new Vue 3 project pre-configured with BrutxUI from scratch:

```bash
pnpm dlx brutx-vue@latest create <project-name>
```

The create command downloads the template, sets up the directory layout, installs required dependencies, and executes `init` automatically.

#### Examples

Create a default Vite + Vue 3 + TypeScript project:

```bash
pnpm dlx brutx-vue@latest create my-app
```

Use the Nuxt template and specify bun as the package manager:

```bash
pnpm dlx brutx-vue@latest create my-nuxt-app --template nuxt --package-manager bun
```

#### Options

| Flag | Description | Default |
| :--- | :--- | :--- |
| `-t, --template <template>` | Project template (`default`, `nuxt`) | `default` |
| `--package-manager <pm>` | Package manager for installing project dependencies and initializing BrutxUI (`pnpm`, `npm`, `yarn`, `bun`) | `pnpm` |
| `-c, --cwd <path>` | Target working directory | Current directory |
| `-y, --yes` | Skip confirmation prompts and use defaults | `false` |

---

### brutx-vue init

Initialize BrutxUI configuration in an existing Vue 3 project:

```bash
pnpm dlx brutx-vue@latest init
```

The init command executes the following setup steps automatically:

1. Detects project framework (Vite + Vue, Nuxt, etc.) and Tailwind CSS version (v4 / v3)
2. Discovers global CSS entry files and aliases declared in `compilerOptions.paths` in `tsconfig.json`
3. Installs core dependencies (`reka-ui`, `class-variance-authority`, `clsx`, `tailwind-merge`, `@lucide/vue`)
4. Generates the `cn()` utility. A default Vite project gets `src/components/brutx/shared/utils.ts`. For an existing project, the [configuration determines the path](#configuration-file-components-json)
5. Injects Neo-Brutalist design tokens and utility markers into your stylesheet
6. Creates the `components.json` configuration file and components directory
7. Detects Monorepo workspaces (pnpm / lerna / turbo) with support for root-level shared dependencies

For Vite projects, `init` looks for global CSS loaded by enabled, all-media stylesheet links in the root `index.html` and by local static module dependencies. If the app loads multiple stylesheets and exactly one loads Tailwind's main or utilities stylesheet directly or through local CSS imports, `init` selects that stylesheet. When it cannot identify a single entry, it checks conventional paths and lets you specify the file in the interactive prompt. An existing `tailwind.css` setting in `components.json` takes precedence.

`init` looks for the package manager starting from each dependency installation directory and walking up. In each directory it checks `packageManager` in `package.json` first, then lockfiles and `pnpm-workspace.yaml`. It recognizes `bun.lock` and `bun.lockb` for Bun and `package-lock.json` and `npm-shrinkwrap.json` for npm. It falls back to npm when it finds no package manager.

#### Options

| Flag | Description | Default |
| :--- | :--- | :--- |
| `-y, --yes` | Skip confirmation prompts and use detected defaults | `false` |
| `-d, --defaults` | Use official default configuration | `false` |
| `-c, --cwd <path>` | Set working directory | Current directory |
| `-f, --force` | Reconfigure the project and refresh managed design tokens | `false` |
| `-s, --silent` | Silent output | `false` |
| `--vscode` | Generate VS Code intelligent snippets | `false` |
| `--workspace-root <path>` | Explicitly specify monorepo workspace root directory | Auto-detected |

Preview the initialization plan with the global flag or `BRUTX_DRY_RUN=1`. The preview lists file and directory changes and dependency commands for each target, without writing files or starting a package manager.

```bash
pnpm dlx brutx-vue@latest --dry-run init --yes --vscode
```

When initializing a workspace subpackage, the shared dependencies go to the workspace root and the component dependencies go to the subpackage. If dependency installation fails, `init` exits with an error. Rerun the same command to complete the remaining steps. A standard `init` reuses valid configuration and fills in missing setup. Use `--force` to refresh managed design tokens and requested snippets. If an existing configuration fails validation, correct `components.json` before rerunning `init`.

---

## Component Lifecycle Management

### brutx-vue add

Add components to your project. The CLI installs the selected components and their registry dependencies, then rewrites imports to match the project configuration.

```bash
pnpm dlx brutx-vue@latest add [components...]
```

With no names, the CLI opens an interactive checklist. With `--yes`, supply component names or `--all`.

#### Examples

Add single or multiple components:

```bash
# Add a single component
pnpm dlx brutx-vue@latest add button

# Add multiple components
pnpm dlx brutx-vue@latest add button card dialog input
```

Add all available components:

```bash
pnpm dlx brutx-vue@latest add --all
```

By default, `add` keeps existing files that differ from the registry and reports them as pending. Check `pendingFiles` with `list --json`, then preview the remaining merge with `update button --dry-run`. Use `add --merge` to attempt a merge or `add --overwrite` to replace existing files. With a custom remote `--registry`, `--all` requires a component list from that source. Supply component names if the list is unavailable.

#### Options

| Flag | Description | Default |
| :--- | :--- | :--- |
| `-a, --all` | Use the built-in component list. With an explicit `--registry`, use the list from that source | `false` |
| `-y, --yes` | Skip confirmation prompts | `false` |
| `-o, --overwrite` | Overwrite existing component files | `false` |
| `-m, --merge` | When component already exists, merge with 3-way merge | `false` |
| `-p, --path <path>` | Custom installation directory within the project | Alias resolved path |
| `-c, --cwd <path>` | Set working directory | Current directory |
| `-s, --silent` | Silent output | `false` |
| `--dry-run` | Preview the component files and dependencies to install | `false` |
| `-r, --registry <url>` | Override registry path or URL | Configured source or official default |
| `--no-cache` | Skip local registry cache, forcing remote fetch | `false` |
| `--offline` | Offline mode: read only local cache, disable network requests | `false` |
| `--vscode` | Update VS Code snippets library | `false` |
| `--filter <package>` | **Monorepo**: Target workspace package in a monorepo | — |
| `--shared` | **Monorepo**: Target the shared UI package in a monorepo | `false` |

#### Workspace installation targets

Initialize the target package with `pnpm dlx brutx-vue@latest init --cwd apps/web`. You can then run `add button --filter apps/web` from the workspace root or `add button` from `apps/web`. Both use the target package's `components.json`, TypeScript aliases, and installation manifest. Run `list`, `info`, `update`, and `remove` from the target package or pass `--cwd apps/web` to those commands.

Target selection checks `--shared`, `--filter`, and `workspace.targetPackage` from the caller's configuration in that order. Without one of these selections, a workspace member uses itself. An invocation from the workspace root can select a detected shared UI package.

Component files always go into the target package. npm dependencies default to the target package (`targetPackage`). Set `workspace.installDependenciesTo` to `caller` to use the calling package or to `both` to install in both. The CLI checks the caller's installation policy first, then the target's. When invoked from the workspace root, `caller` means the root's `package.json`. If the caller and the target are the same package, the CLI installs dependencies once.

The manifest records the dependency destinations selected by explicit `add` commands for each component. When another calling package adds the same shared component with the `caller` policy, the CLI installs its dependencies for that caller and adds it to the existing destinations. Later, `update` from the target package installs new dependencies in all recorded destinations. Use `update --dry-run` to preview the installation commands. Older manifest entries without a recorded destination continue to use the target package for new dependencies.

For pnpm projects, each preview or retry command identifies the workspace root and member directory and can be run on its own. If the member is also a workspace root, running `update` there reuses the outer workspace recorded at installation. Relative locations remain valid when the whole workspace moves. Manifest entries with registered dependency targets (`npmDependencyTargets`) must also record the workspace root used for installation (`npmDependencyWorkspace`). When workspace dependency installation fails, the manifest also records the workspace root and target package identities it can establish.

If a dependency installation fails, rerun the original `add` or run `update` from the target package to install the remaining dependencies. If a recorded workspace member is removed, moved, or renamed, the CLI reports the original location and keeps that installation pending. Restore the member at the recorded location, then rerun `update`. If a pending entry contains only workspace member paths, explicitly select the original workspace and target package to register them before retrying.

#### Version Pinning with `@version` Syntax

With a custom GitHub Raw registry configured, the following command installs from the `v1.2.0` tag and records the resolved source.

```bash
pnpm dlx brutx-vue@latest add button@1.2.0
```

- **Custom Registries**. Include the artifact directory in the GitHub Raw base URL, such as `https://raw.githubusercontent.com/{owner}/{repo}/main/registry`. For `button@1.2.0`, the CLI reads `registry/button.json` from the `v1.2.0` tag.
- **Default source**. The official registry uses the `latest` GitHub Release assets.
- When the registry URL already points to a release tag, such as a URL ending in `/releases/download/v1.2.0`, `add button` records that tag. To follow the latest version, pass the base URL with `--registry` when running `update button --across-versions`.
- **Version Mismatch Warning**: If an already-installed component's version differs from the requested version, the CLI emits a non-blocking warning.
- **Completing a Pinned Installation**: If the pinned component is partially installed, `update button` resumes the merge at the pinned version. Pass `--across-versions` to update it to a different version. For a component pinned to a custom HTTP(S) registry without a recorded base URL (`registryBaseSource`), also pass the base URL with `--registry <url>`.

---

### brutx-vue list

List all installed components in your project along with file counts and runtime dependencies:

```bash
pnpm dlx brutx-vue@latest list
```

The Status column shows `partial` for partially installed components. With `--json`, check `pendingFiles` for files and `pendingNpmDependencies` for pending dependency installations.

#### Check for Updates

Pass `--check-updates` to verify component integrity against the remote registry and flag outdated components:

```bash
pnpm dlx brutx-vue@latest list --check-updates
```

#### Options

| Flag | Description | Default |
| :--- | :--- | :--- |
| `-c, --cwd <path>` | Set working directory | Current directory |
| `--check-updates` | Check remote registry integrity to display available updates | `false` |
| `--json` | Output structured JSON format | `false` |
| `-r, --registry <url>` | Specify registry path or URL for update checks | Installed or configured source |
| `--no-cache` | Skip cache when checking updates | `false` |
| `--offline` | Use only cached data for checking updates | `false` |
| `-s, --silent` | Silent output | `false` |

---

### brutx-vue info

Inspect metadata for a specific component (dependency tree, files, category, examples, and local installation status):

```bash
pnpm dlx brutx-vue@latest info <component>
```

Queries use the registry recorded during installation when available and the project registry otherwise. Use `button@1.2.0` to query a specific version.

#### Options

| Flag | Description | Default |
| :--- | :--- | :--- |
| `-c, --cwd <path>` | Set working directory | Current directory |
| `--json` | Output component details in JSON format | `false` |
| `-r, --registry <url>` | Override the registry path or URL | Installation or project registry |
| `--offline` | Offline mode (reads from cache) | `false` |
| `-s, --silent` | Silent output | `false` |

---

### brutx-vue diff

Compare local component implementations against registry files. Queries use the registry recorded during installation when available and the project registry otherwise. Use `button@1.2.0` to compare against a specific version. When an installation manifest exists, `removed` applies only to registered files absent from the registry version being compared. Project-owned neighbors are preserved.

```bash
pnpm dlx brutx-vue@latest diff [components...]
```

#### Examples

Compare one or multiple components:

```bash
pnpm dlx brutx-vue@latest diff button
pnpm dlx brutx-vue@latest diff button card dialog
```

Compare all installed components:

```bash
pnpm dlx brutx-vue@latest diff --all
```

#### Options

| Flag | Description | Default |
| :--- | :--- | :--- |
| `--all` | Compare all installed components | `false` |
| `--cwd <path>` | Set working directory | Current directory |
| `-r, --registry <url>` | Override the registry path or URL | Installation or project registry |
| `--json` | Output JSON report with complete file patches | `false` |
| `--no-cache` | Skip cache and pull latest remote files | `false` |
| `--offline` | Compare using cached data only | `false` |
| `-s, --silent` | Silent output | `false` |

---

### brutx-vue update

Update components through a three-way merge of the installation baseline, local files, and upstream files. Pinned components stay at their recorded version. A regular `update` can resume work at that version when files, dependencies, or conflicts are pending. Use `--across-versions` to switch versions.

```bash
pnpm dlx brutx-vue@latest update [components...]
```

#### Examples

Preview the merge for locally modified components, then apply the updates:

```bash
pnpm dlx brutx-vue@latest update button card --dry-run
pnpm dlx brutx-vue@latest update button card
```

Update all outdated components:

```bash
pnpm dlx brutx-vue@latest update --all
```

With no component names, the CLI checks all installed components. `--all` skips component selection. In scripts, use `--yes` to confirm the selected updates.

Simulate updates without writing to disk:

```bash
pnpm dlx brutx-vue@latest update --all --dry-run
```

#### Conflict Strategy Options

By default, `update` writes conflict markers when local edits overlap upstream changes. A tracked file deleted locally stays absent. If upstream changed the file or its baseline is unavailable, the CLI reports an unresolved conflict. Files awaiting a merge retain their individual baselines and sources. The CLI records unresolved paths and continues applying changes to other files. It reports unresolved paths again on subsequent runs, including when a newer upstream version is available. Use `--dry-run` to preview the results. With `--ci`, both preview and execution exit with code 1 while conflicts remain. An actual run still applies changes it can merge.

After resolving the markers or restoring a missing file manually, run `update` again to record the resolution and merge any subsequent upstream changes. You can also rerun with `--ours` to keep the local side of a conflict or preserve a deletion, or `--theirs` to accept the upstream side or restore a file in conflict. These options are mutually exclusive and both preserve edits that can be merged independently. Resolve existing markers manually if the upstream content corresponding to those markers is unavailable. `--force` replaces local changes with files from the registry.

| Flag | Description | Default |
| :--- | :--- | :--- |
| `-a, --all` | Update all outdated installed components | `false` |
| `-y, --yes` | Skip confirmation prompts | `false` |
| `-c, --cwd <path>` | Set working directory | Current directory |
| `--dry-run` | Simulate update without writing to disk | `false` |
| `--across-versions` | Allow pinned components to update to a different version | `false` |
| `--ours` | **Conflict Strategy**: Accept all local changes in conflicts | `false` |
| `--theirs` | **Conflict Strategy**: Accept all remote changes in conflicts | `false` |
| `-f, --force` | **Overwrite Mode**: Force full overwrite, ignoring local changes | `false` |
| `--ci` | **CI Gate**: Run in CI mode, exit with code 1 on unresolved conflicts | `false` |
| `-r, --registry <url>` | Specify registry path or URL | Installed or configured source |
| `--no-cache` | Skip cache and download latest assets | `false` |
| `--offline` | Use only cached data | `false` |
| `-s, --silent` | Silent output | `false` |

When upgrading an existing CLI project, repair invalid v1 configuration by hand using the [configuration reference](#configuration-file-components-json), then verify it with `brutx-vue doctor --category config`. Missing per-file install records or unavailable baselines require checking the original install or version control before recovering a file. See [file recovery](#fix-id-reference-table) for the records used by the CLI.

---

### brutx-vue remove

Remove selected components and check for shared files that can be cleaned up.

```bash
pnpm dlx brutx-vue@latest remove <components...>
```

`remove` uses ownership in the installation manifest. It preserves project-owned and unregistered files, along with other components' pending merge paths. When removing the last registered owner of a shared file, the CLI checks project imports before offering to clean it up. Use `list`, `info`, or `diff` to inspect manually installed components. The project manages those files itself.

#### Options

| Flag | Description | Default |
| :--- | :--- | :--- |
| `-y, --yes` | Skip confirmation prompts | `false` |
| `-c, --cwd <path>` | Set working directory | Current directory |
| `--dry-run` | Show which files would be removed without deleting | `false` |
| `-s, --silent` | Silent output | `false` |

---

## Maintenance & Diagnostics

### brutx-vue doctor

Check project configuration, Tailwind styles, directories, and installed components. Review the findings before applying a repair.

```bash
pnpm dlx brutx-vue@latest doctor [options]
```

#### Diagnostic Categories
- **env**: Runtime environment and package manager detection
- **config**: checks that `components.json` exists and meets the v1 configuration format
- **tailwind**: Tailwind CSS version, global stylesheet, and BrutxUI tokens
- **structure**: Component directories and the `cn()` utility
- **integrity**: Installed files, registry dependencies, and the audit log
- **custom**: User-defined or third-party diagnostic rule plugins

#### Diagnostic and CI Gate Options

| Flag | Description | Default |
| :--- | :--- | :--- |
| `--fix` | Apply available repairs for the reported issues | `false` |
| `--fix-only <fixId>` | Apply only the specified fix (see Fix ID table below) | — |
| `--dry-run` | With `--fix` or `--fix-only`, preview the repair plan and file diffs | `false` |
| `--ci` | CI mode: Defaults to `github` reporter when running in CI | `false` |
| `--reporter <type>` | Reporter format (`pretty`, `github`, `json`, `sarif`, `junit`) | `pretty` |
| `--fail-on <level>` | Exit with code 1 on errors. `warn` also fails on warnings. `drift` also fails when an `integrity` check does not pass | `error` |
| `--output-file <path>` | Write diagnostic report to specified file path (e.g. SARIF / JUnit) | — |
| `--category <category>` | Filter checks by category (`env`, `config`, `tailwind`, `structure`, `integrity`, `custom`) | All |
| `--rule <ruleId>` | Run specific diagnostic rule by ID | All |
| `--json` | Output JSON report (equivalent to `--reporter json`) | `false` |
| `--offline` | Skip remote registry network reachability probes | `false` |
| `--sbom` | Generate CycloneDX 1.5 SBOM for installed components and exit (see [Security Guide](./security.md)) | `false` |
| `--sbom-output <path>` | Output path for generated SBOM file | `./brutx-sbom.json` |
| `--cwd <path>` | Set working directory | Current directory |
| `-y, --yes` | Skip confirmation prompts for fixes | `false` |
| `-s, --silent` | Silent output | `false` |

With the JSON, SARIF, or JUnit reporter, stdout contains one complete report. Repair plans, file diffs, and execution summaries from `--fix` go to stderr. `--silent` suppresses those messages. A dry run displays the report. An actual run also writes the requested `--output-file`.

#### Fix ID Reference Table

Pass these IDs to `--fix-only <fixId>`:

| Fix ID | Scenario | Repair |
| :--- | :--- | :--- |
| `inject-css-tokens` | BrutxUI design tokens are missing or the separate token file is outside the global CSS import graph | Injects tokens according to `tailwind.tokensFile` and updates the global CSS entry |
| `create-components-dir` | Components directory does not exist | Creates components target directory |
| `create-utils-file` | The configured utility file is missing | Generates the utility file with `cn()` at the resolved path |
| `add-cn-function` | Missing `cn()` export in utils file | Appends `cn()` export to utils file |
| `restore-integrity` | Installed files are missing or differ from the installed snapshot | Restores the last installed contents one file at a time. |
| `remove-orphans` | Baseline records identify formerly managed files with no remaining owner or source imports | Removes confirmed orphan files and preserves project-owned files |

`integrity.registry-deps` checks registry dependencies against the installation manifest. Bare names and `@latest` check whether the component is installed. An explicit version also checks the recorded version.

Run `brutx-vue doctor --rule integrity.manifest-files --fix` to restore missing files. Preview repairs to existing files with `brutx-vue doctor --rule integrity.hash-drift --fix --dry-run` and remove `--dry-run` to apply them.

The CLI uses each file’s recorded content source (`installedFiles`) to restore its original path, imports, asset paths, and any local edits accepted at update time. It uses the merge baseline when the installed contents match it and a separate snapshot when they differ. When a file has no content record or its contents are unavailable, the diagnostic lists the paths for manual recovery. Rerun the command after a partial repair to handle the remaining files.

#### Dry-Run Repair Plan Preview (`--fix --dry-run`)

A dry run previews the affected files and their unified diffs while preserving the files on disk. `doctor` reports configuration errors so you can correct the file manually.

```bash
pnpm dlx brutx-vue@latest doctor --fix --dry-run
```

---

### brutx-vue cache

Manage local component and registry metadata caches:

```bash
pnpm dlx brutx-vue@latest cache clear [--max-age <days>]
```

#### Examples

Clear all local caches:

```bash
pnpm dlx brutx-vue@latest cache clear
```

Keep active cache entries from the last 7 days and clear older entries:

```bash
pnpm dlx brutx-vue@latest cache clear --max-age 7
```

---

### brutx-vue registry

Manage the `registries` list in `components.json`. The CLI tries sources in the configured order. Use `--dry-run` with `registry add` or `registry remove` to preview changes to the list.

#### List resolved sources and reachability

```bash
pnpm dlx brutx-vue@latest registry list
```

`registry list` and `doctor` use `BRUTX_REGISTRY_TOKEN` or `BRUTX_REGISTRY_HEADERS` when probing HTTP(S) sources explicitly configured in `components.json`. A valid JSON headers object takes precedence over the Bearer token. Same-origin redirects keep credentials. Once a redirect crosses origins, the rest of the chain is anonymous. Probes for default sources are also anonymous. Use `--offline` to skip network probes.

#### Add a registry source

```bash
pnpm dlx brutx-vue@latest registry add https://mirror.example.com/registry
```

#### Remove a registry source (reverts to official default if all custom sources removed)

```bash
pnpm dlx brutx-vue@latest registry remove https://mirror.example.com/registry
```

---

## Configuration File: `components.json`

`init` creates `components.json` in the target project root. This example is for a standalone Vite project that uses Tailwind CSS v4, maps `@/` to `src/` in TypeScript and Vite, and loads global styles from `src/index.css`. Adapt the stylesheet path and aliases to your project.

<<< @/.vitepress/examples/cli-config.json{json}

### Configuration Field Reference

| Field | Type | Description |
| :--- | :--- | :--- |
| `$schema` | `string` | JSON Schema URL for IDE validation and autocompletion |
| `$version` | `number` | Must be the number `1` |
| `style` | `string` | Theme style, currently locked to `brutalism` |
| `tailwind.config` | `string` | Tailwind configuration file path (empty string for Tailwind v4) |
| `tailwind.css` | `string` | Global CSS entry file path |
| `tailwind.tokensFile` | `string` | *(Optional)* Path to a separate design token stylesheet. When set, the global CSS entry must load it through `@import` |
| `aliases.components` | `string` | Component import alias (default: `@/components`) |
| `aliases.utils` | `string` | Utility alias (default: `@/lib/utils`). With `sharedBase` omitted, it determines the utility file location and imports from installed components |
| `aliases.composables`| `string` | Composables import alias (default: `@/composables`) |
| `aliases.locales` | `string` | *(Optional)* Locales dictionary import alias |
| `aliases.directives` | `string` | *(Optional)* Vue custom directives import alias |
| `sharedBase` | `string` | *(Optional)* Alias or project-relative path that determines the location and imports for utilities, shared composables, and other shared files |
| `workspace` | `object` | *(Optional)* Monorepo workspace configuration |
| `workspace.mode` | `string` | Workspace mode: `standalone` / `shared-package` / `app-local` / `hybrid` |
| `workspace.targetPackage` | `string` | Default workspace package name or package path relative to the workspace root |
| `workspace.installDependenciesTo` | `string` | Dependency installation target: `targetPackage` / `caller` / `both` |
| `registries` | `string[]` | *(Optional)* Multi-registry list with ordered fallback |
| `requireSignature` | `boolean` | *(Optional)* Enforce strict Ed25519 signature verification |
| `trustedPublicKeys` | `array` | *(Optional)* Project-level trusted Ed25519 SPKI public keys |
| `rules` | `object` | *(Optional)* Diagnostic rule severity overrides (`"off"` / `"warn"` / `"error"`) |
| `plugins` | `string[]` | *(Optional)* Custom diagnostic rule plugins (relative path or npm package) |

The CLI resolves aliases using explicit mappings in TypeScript's `compilerOptions.paths` first. Declare custom import prefixes in the project's `tsconfig.json` or in a configuration it extends, and use the same mapping in your build tool. See [Vite styles and aliases](./installation-vite.md#configure-tailwind).

This configuration writes `cn()` to `src/components/brutx/shared/utils.ts`. Components installed by the CLI import it from `@/components/brutx/shared/utils`. If an existing configuration omits `sharedBase`, the CLI uses `aliases.utils`. For example, with the same `@/` mapping, `@/lib/utils` resolves to `src/lib/utils.ts`.

You can also use paths relative to the project root. For example, set `aliases.components` to `src/components` or `./src/components`. For these paths, the CLI generates module imports relative to the importing file. Check existing installed files and imports before changing path fields in an existing project.

---

## Programmatic API

Use `brutx-vue/api` to integrate the CLI into a tool. Load the project's v1 configuration and file paths with `ProjectContext.load(cwd)`, then pass the context to `writeComponentFiles(context, items, options)`.

After writing, call `await result.transaction?.commit()` to keep the files or `await result.rollback()` to undo the writes. Closing the transaction releases the project write lock. To write multiple batches in one transaction, pass the same transaction as `options.transaction` on each call.

For Nuxt, call `injectNuxtConfig(content, { cssPath, componentsRelDir })`. It returns `status`, `changed`, and `content`. Write the returned content when the status is `injected`, and ask for manual configuration when it is `manual-required`.

When building a `ComponentMutationPlan`, use the resolved `itemSnapshots` to keep each item and its registry source together, including transitive dependencies.

---

## Global Options & Environment Variables

### Global Flags
Place global options before the subcommand as shown below. You can also pass `--dry-run` after the subcommand.

```bash
pnpm dlx brutx-vue@latest [global-options] <command> [command-options]
```

- `--dry-run`: Preview planned writes. `create` shows the template, directory, and initialization steps. `registry add`, `registry remove`, and `cache clear` show the sources or cache entries they would change.
- `--require-signature`: Strict signature verification mode, failing immediately on invalid signatures
- `--verbose-level <1|2|3>`: Verbose level (`1`=steps, `2`=details/network, `3`=trace/stacks)
- `-v` / `-vv` / `-vvv`: Equivalent to `--verbose-level 1 / 2 / 3`
- `--verbose`: Show full error stacks (equivalent to `-v`)

### Environment Variable Matrix

Configure global CLI behaviors via environment variables in CI, Docker, or scripts:

| Variable | Allowed Values | CLI Flag | Description |
| :--- | :--- | :--- | :--- |
| `BRUTX_OFFLINE` | `1` | `--offline` | Resolve registry entries from the local cache |
| `BRUTX_NO_CACHE` | `1` | `--no-cache` | Skip the local registry cache |
| `BRUTX_DRY_RUN` | `1` | `--dry-run` | Preview the changes planned by the command |
| `BRUTX_VERBOSE` | `1` / `2` / `3` | `-v` / `-vv` / `-vvv` | Set logging verbosity level |
| `BRUTX_REQUIRE_SIGNATURE` | `1` | `--require-signature` | Require registry signature verification |
| `BRUTX_REGISTRY_PUBLIC_KEYS` | JSON string | — | Provide Ed25519 keys when the project has no trusted key list |
| `BRUTX_CACHE_DIR` | Directory string | — | Custom directory for local registry cache (default: `.brutx/cache`) |
| `BRUTX_CACHE_MAX` | Positive integer | — | Maximum number of cached items before LRU eviction (default: `200`) |
| `BRUTX_CACHE_MAX_BYTES` | Integer bytes | — | Maximum total byte size for the cache directory |

---

## CI/CD Pipeline Integration

The workflow runs in the project root with a pnpm version in `package.json`’s `packageManager` field. Install the CLI with `pnpm add -D brutx-vue` and commit `package.json` and `pnpm-lock.yaml`. The workflow installs locked dependencies, generates and uploads the project SBOM, then runs diagnostics.

### GitHub Actions Workflow Example

Save the example as `.github/workflows/brutx-check.yml`.

<<< @/.vitepress/examples/cli-workflow.yml{yaml}

---

## Supply Chain Security & Compliance Overview

The CLI supports registry signature verification, CycloneDX 1.5 SBOM export, and a local log of project write operations in `.brutx/audit.log`. See the [Supply Chain Security & Compliance Guide](./security.md) for private registry key configuration and options.

---

## Error Codes & Troubleshooting Reference

When an operation fails, the CLI provides standardized error codes with actionable guidance:

| Error Code | Root Cause | Recommended Action |
| :--- | :--- | :--- |
| `CONFIG_NOT_FOUND` | Missing `components.json` file | Run `brutx-vue init` in your project root |
| `CONFIG_INVALID` | Invalid JSON or configuration values in `components.json` | Correct the reported problem in the indicated file and retry |
| `COMPONENT_NOT_FOUND` | Component name not found in registry | Check the component name and registry source. Use `brutx-vue info <component>` to look up a specific component |
| `REGISTRY_FETCH_FAILED` | Cannot reach remote registry | Verify network connectivity or specify mirror with `--registry` |
| `REGISTRY_OFFLINE_UNAVAILABLE` | Component is missing from cache in offline mode | Run online once to warm up cache or disable `--offline` |
| `REGISTRY_SIGNATURE_INVALID` | Manifest signature failed trusted key validation | Check the registry signature and trusted key configuration |
| `REGISTRY_INTEGRITY_FAILED` | Manifest canonical hash check mismatch | Refetch with `--no-cache` or rebuild custom registry |
| `REGISTRY_VERSION_UNSUPPORTED`| `@version` used with non-raw registry URL | Remove `@version` or point `--registry` to a GitHub raw URL |
| `PATH_UNSAFE` | Target path is outside the permitted project location | Check aliases in `components.json` and the command’s `--path` |
| `WRITE_FAILED` | File system write operation failed | Check target directory write permissions and ensure files are unlocked |
| `DOCTOR_FAILED` | Doctor check failed `--fail-on` criteria | Use the report to correct the configuration or run `doctor --fix --dry-run` to preview available repairs |
