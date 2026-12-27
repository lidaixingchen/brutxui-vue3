---
title: TypewriterText Typewriter Text
description: A typewriter animation component that displays text character by character, supporting loop playback, cursor blinking, and accessibility.
translated: true
---

# TypewriterText Typewriter Text

Reveal a message one character at a time while reserving space for the full sentence. Pick a speed, pause on a character, or replay the note when it finishes.

## Demo

<ComponentPreview>
    <TypewriterTextDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="typewriter-text" />

## Usage

```vue
<script setup lang="ts">
import { TypewriterText } from 'brutx-ui-vue'
</script>

<template>
    <TypewriterText text="Write a postcard while the ink is still wet." :speed="90" weight="bold" />
</template>
```

### Loop Playback

Use `paused` to pause typing and the cursor. `delay` sets the initial wait and the pause between repeats in milliseconds.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, TypewriterText } from 'brutx-ui-vue'

const paused = ref(false)
</script>

<template>
    <div class="grid min-w-0 grid-cols-1 gap-4">
        <TypewriterText text="Next stop, the print fair." :speed="100" :delay="800" :paused="paused" loop />
        <Button class="justify-self-start motion-reduce:hidden" @click="paused = !paused">
            {{ paused ? 'Resume' : 'Pause' }}
        </Button>
    </div>
</template>
```

### Event Listening

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { TypewriterText } from 'brutx-ui-vue'

const finished = ref(false)
</script>

<template>
    <div class="grid min-w-0 grid-cols-1 gap-2">
        <TypewriterText
            text="Welcome to the independent press."
            :speed="80" @start="finished = false" @complete="finished = true"
        />
        <p class="text-sm font-bold">{{ finished ? 'Complete' : 'Setting type' }}</p>
    </div>
</template>
```

## Variants

| Variant | CSS Class |
|------|--------|
| `normal` | `font-normal` |
| `medium` | `font-medium` |
| `bold` | `font-bold` |
| `black` | `font-black` |

## Sizes

Choose `sm`, `default`, `lg`, `xl`, or `2xl` with `size`. The cursor follows the text size and color. Set `:cursor="false"` to hide it.

```vue
<script setup lang="ts">
import { TypewriterText } from 'brutx-ui-vue'
</script>

<template>
    <TypewriterText text="Daily note" size="2xl" weight="black" :speed="140" :cursor="false" />
</template>
```

## API Reference

<ComponentApi name="typewriter-text" />

## Accessibility

- Server rendering includes the complete text. Assistive technology receives the whole sentence while the changing prefix and cursor remain visual.
- Reduced motion displays the full message immediately and skips the delay and loop. Hide playback controls with `motion-reduce:hidden`.
- Typing pauses offscreen, in background tabs, and in cached views. It resumes when visible again.

## FAQ

**What happens when the text changes?**

New text starts from the first character. Clearing the text cancels playback. Combined emoji, flags, and accented characters appear as whole graphemes.

**When do events fire?**

Each pass emits `start` at the first character and `complete` when the text is complete. The full message remains visible for at least one character interval. Turning off looping cancels the next pass.
