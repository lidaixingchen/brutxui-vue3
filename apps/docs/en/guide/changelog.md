---
title: Changelog
description: Entry point for BrutxUI version release history.
translated: true
---

# Changelog

::: warning Chinese-only
The changelog is maintained in **Chinese only** — the root `CHANGELOG.md` and all archived version pages are written in Chinese. For the complete release history, please view the [Chinese changelog](../../changelog/).
:::

All notable changes to this project are documented in [CHANGELOG.md](https://github.com/lidaixingchen/brutxui-vue3/blob/main/CHANGELOG.md).

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and version numbers follow [Semantic Versioning](https://semver.org/).

---

## Viewing the Changelog

BrutxUI uses a "root CHANGELOG + archive directory" strategy to prevent a single file from growing indefinitely.

### Latest Versions

The root [`CHANGELOG.md`](https://github.com/lidaixingchen/brutxui-vue3/blob/main/CHANGELOG.md) keeps **the most recent 3 versions** with full change records (Breaking Changes, Features, Bug Fixes, etc.).

::: tip Direct Links
- Repository file: [CHANGELOG.md](https://github.com/lidaixingchen/brutxui-vue3/blob/main/CHANGELOG.md)
- Per-package CHANGELOGs:
  - [`packages/ui/CHANGELOG.md`](https://github.com/lidaixingchen/brutxui-vue3/blob/main/packages/ui/CHANGELOG.md) (`brutx-ui-vue`)
  - [`packages/cli/CHANGELOG.md`](https://github.com/lidaixingchen/brutxui-vue3/blob/main/packages/cli/CHANGELOG.md) (`brutx-vue`)
:::

### Archived Versions

Earlier versions are archived under the [`/changelog/`](../../changelog/) directory, one file per version for easy reference.

::: tip Browse Archive
- Archive index: [Archive Index](../../changelog/)
- Archive directory: [`apps/docs/changelog/`](https://github.com/lidaixingchen/brutxui-vue3/tree/main/apps/docs/changelog)
:::

> Note: Archived content is currently in Chinese only, matching the root `CHANGELOG.md`.

---

## Release & Archive Mechanism

- Follow the [release guide](https://github.com/lidaixingchen/brutxui-vue3/blob/main/docs/guides/RELEASE.md) for the release process.
- **Archive policy**: root CHANGELOG keeps the latest 3 versions in full; older versions are moved to `apps/docs/changelog/v<version>.md`
- The archive sidebar groups versions by major release. The development server updates it when archive files are added or removed. [Sidebar implementation](https://github.com/lidaixingchen/brutxui-vue3/blob/main/apps/docs/.vitepress/changelog-sidebar.ts)
