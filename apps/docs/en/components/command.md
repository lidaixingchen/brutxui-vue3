---
title: Command
description: Command palette component supporting keyboard shortcuts, grouped filtering, and quick command execution.
translated: true
---

# Command

A neo-brutalist style command palette component for search and navigation. Built on reka-ui's Listbox primitive with built-in search filtering.

## Item interaction

Result highlighting is separate from command execution. While the search input owns focus, keyboard navigation gives the current result an inset focus indicator. Confirmation runs the command. Classic uses lemon yellow with black text; other presets retain their own highlight pairs. See [theme customization](/en/guide/theme#collection-item-highlighting).

## Demo

<ComponentPreview>
  <CommandDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="command" />

## Usage

```vue
<script setup>
import { Command, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandItem, CommandSeparator, CommandShortcut } from 'brutx-ui-vue'
</script>

<template>
    <Command>
        <CommandInput placeholder="Type a command or search..." />
        <CommandEmpty>No results found.</CommandEmpty>
        <CommandList>
            <CommandGroup title="Suggestions">
                <CommandItem value="calendar">Calendar</CommandItem>
                <CommandItem value="search">Search Emoji</CommandItem>
                <CommandItem value="calculator">Calculator</CommandItem>
            </CommandGroup>
            <CommandSeparator />
            <CommandGroup title="Settings">
                <CommandItem value="profile">
                    Profile
                    <CommandShortcut>⌘P</CommandShortcut>
                </CommandItem>
                <CommandItem value="billing">
                    Billing
                    <CommandShortcut>⌘B</CommandShortcut>
                </CommandItem>
                <CommandItem value="settings">
                    Settings
                    <CommandShortcut>⌘S</CommandShortcut>
                </CommandItem>
            </CommandGroup>
        </CommandList>
    </Command>
</template>
```

## Search Filtering

`CommandInput` filters `CommandItem` elements by their visible slot text and matches again when that text changes. Items without visible text use `value`. Place `CommandEmpty` next to `CommandList`. It displays and announces the empty state when no items match. Groups without matches are hidden. Place `CommandSeparator` between adjacent groups to keep a single divider between visible groups as results change.

During server rendering, a preset query matches against `value`. An item that matches only by its slot text appears after hydration.

```vue
<Command>
    <CommandInput />
    <CommandEmpty />
    <CommandList>
        <CommandGroup title="Suggestions">
            <CommandItem value="calendar">Calendar</CommandItem>
            <CommandItem value="search">Search Emoji</CommandItem>
        </CommandGroup>
        <CommandGroup title="Settings">
            <CommandItem value="profile">Profile</CommandItem>
        </CommandGroup>
    </CommandList>
</Command>
```

### Disable Internal Filtering

When an external component handles filtering logic (e.g., Combobox), use `disable-filter` to disable Command's internal search filtering to avoid double-filtering conflicts:

```vue
<Command disable-filter>
    <CommandInput v-model="searchQuery" />
    <CommandEmpty />
    <CommandList>
        <CommandGroup>
            <CommandItem
                v-for="item in filteredItems"
                :key="item.value"
                :value="item.value"
            >
                {{ item.label }}
            </CommandItem>
        </CommandGroup>
    </CommandList>
</Command>
```

### Search Widget Recipe

New code can compose `Command disable-filter` directly for search input, grouped results, recent searches, and loading states.

```vue
<script setup>
import { computed, ref } from 'vue'
import {
    Command,
    CommandInput,
    CommandList,
    CommandEmpty,
    CommandGroup,
    CommandItem,
} from 'brutx-ui-vue'

const query = ref('')
const suggestions = [
    { label: 'Button', value: 'button', group: 'Components' },
    { label: 'Theming', value: 'theming', group: 'Docs' },
]

const filteredItems = computed(() =>
    suggestions.filter(item => item.label.toLowerCase().includes(query.value.toLowerCase()))
)
</script>

<template>
    <Command disable-filter class="w-full max-w-lg border-3 border-brutal shadow-brutal">
        <CommandInput v-model="query" placeholder="Search components or docs..." />
        <CommandEmpty />
        <CommandList>
            <CommandGroup title="Search Results">
                <CommandItem v-for="item in filteredItems" :key="item.value" :value="item.value">
                    {{ item.label }}
                </CommandItem>
            </CommandGroup>
        </CommandList>
    </Command>
</template>
```

## Command Dialog

Use `CommandDialog` to create a modal command palette. Note that `CommandDialog` is a **fully controlled component**: you must bind `v-model:open` (or listen to `update:open`), otherwise user interactions (such as `Escape` or clicking the overlay) will not change the open/close state.

```vue
<script setup>
import { ref } from 'vue'
import { CommandDialog, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandItem } from 'brutx-ui-vue'

const open = ref(false)
</script>

<template>
    <button @click="open = true">Open Command Palette</button>
    <CommandDialog v-model:open="open">
        <CommandInput placeholder="Type a command..." />
        <CommandEmpty />
        <CommandList>
            <CommandGroup title="Actions">
                <CommandItem value="new">New File</CommandItem>
                <CommandItem value="open">Open File</CommandItem>
            </CommandGroup>
        </CommandList>
    </CommandDialog>
</template>
```

## Sub-components

| Component | Description |
|------|------|
| `Command` | Root container, manages filter state, built on `ListboxRoot` |
| `CommandDialog` | Modal dialog wrapper, built on `DialogRoot` |
| `CommandInput` | Search input field, automatically filters items on input |
| `CommandList` | Scrollable list container, built on `ListboxContent`, must be used inside `Command` |
| `CommandEmpty` | Displayed when there are no matching results |
| `CommandGroup` | Grouped section with title, automatically hidden when filtered empty |
| `CommandItem` | Selectable item, built on `ListboxItem`, supports `@select` event |
| `CommandSeparator` | Visual separator between groups |
| `CommandShortcut` | Keyboard shortcut hint |

## Programmatic Control

`Command` exposes a `filterSearch` reactive reference via `defineExpose`, allowing parent components to programmatically read or set the search keyword, thereby triggering item filtering without relying on `CommandInput`. When a `CommandInput` is present, writing `filterSearch` externally is also reflected back into the input; if the written value differs from the input's current display, `CommandInput` also synchronously emits `update:modelValue`, keeping the parent's `v-model` in sync with the input display (the parent-driven `v-model` write-back path does not re-emit, so there is no loop).

> Note: Writing to `filterSearch` only triggers filtering logic when internal filtering is enabled (i.e., `disable-filter` is not set); when `disableFilter` is `true`, internal filtering is disabled and writes will not affect item display.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, Command, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandItem } from 'brutx-ui-vue'

const commandRef = ref<InstanceType<typeof Command> | null>(null)

function setSearch(query: string) {
    if (commandRef.value) commandRef.value.filterSearch = query
}
</script>

<template>
    <Command ref="commandRef">
        <CommandInput />
        <CommandEmpty />
        <CommandList>
            <CommandGroup title="Suggestions">
                <CommandItem value="calendar">Calendar</CommandItem>
                <CommandItem value="search">Search Emoji</CommandItem>
                <CommandItem value="calculator">Calculator</CommandItem>
            </CommandGroup>
        </CommandList>
    </Command>

    <Button @click="setSearch('cal')">Trigger search "cal" externally</Button>
    <Button @click="setSearch('')">Clear search</Button>
</template>
```

## API Reference

<span id="exposed-api"></span>
<span id="command-1"></span>
<span id="commandinput"></span>
<span id="commanditem"></span>
<span id="commandgroup"></span>
<span id="commandlist"></span>
<span id="commandempty"></span>
<span id="commandseparator"></span>
<span id="commandshortcut"></span>
<span id="commanddialog"></span>
<span id="commandinput-1"></span>
<span id="commanditem-1"></span>
<span id="commanddialog-1"></span>

<ComponentApi name="command" />

## Accessibility

- `CommandInput` forwards attributes such as `id` and `aria-describedby` to the native input. Pair a visible `Label` with its `id` using `for`, or provide `ariaLabel` or `ariaLabelledby`. The default name comes from `command.searchLabel`.
- The input uses `aria-controls` to reference the mounted `CommandList`. Press `↑` or `↓` to move the highlight while focus stays in the input. Press `Enter` to run the command or `Escape` to close a `CommandDialog`.
- While typing, press `Shift + Home` or `Shift + End` to select text. With an empty search field, `Shift + ↑` and `Shift + ↓` also move the highlight. IME composition and modified Enter shortcuts leave the selection unchanged.
- Listen for `@keydown` on `CommandInput` to handle a shortcut before navigation or command execution. Call `event.preventDefault()` to take over that key.
- With the search field focused, use `Page Up` or `Page Down` to browse long lists. Paging or scrolling the highlighted row out of view clears the highlight. Press `↓` to resume at the first visible enabled result or `↑` to resume at the last. Press `Enter` to confirm a highlighted result.
- **ARIA Attributes**: CommandDialog supports `title` and `description` props for accessibility
- **Focus Management**: Focus is trapped within the component when the dialog is open; focus is restored when closed
