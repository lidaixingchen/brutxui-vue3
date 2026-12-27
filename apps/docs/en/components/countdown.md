---
title: Countdown
description: Countdown timer based on absolute timestamp differences, with a stable SSR first frame, formatting, millisecond refreshes, sleep calibration, and finish notifications.
---

# Countdown

Pass a deadline to `Countdown`. The remaining time is calculated against the clock and refreshed when the page regains focus or becomes visible again. Long readings wrap between time units where possible.

## Preview

<ComponentPreview>
  <CountdownDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="countdown" />

## Usage

```vue
<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Countdown } from 'brutx-ui-vue'

const MILLISECONDS_PER_SECOND = 1000
const DURATION_MS = 24 * 60 * 60 * MILLISECONDS_PER_SECOND
const deadline = ref<number | null>(null)

onMounted(() => {
    deadline.value = Date.now() + DURATION_MS
})
</script>

<template>
    <div class="grid min-w-0 grid-cols-1 gap-4">
        <Countdown title="Time left" :value="deadline" />
        <Countdown
            title="Preorders close in"
            :value="deadline"
            format="DD [d] HH [h] mm [m] ss [s]"
            variant="card"
        />
    </div>
</template>
```

### SSR First Frame and Custom Content

The server and the initial hydration pass render `placeholder`, which defaults to `-`. Before mount, `isReady` and `isFinished` are `false` and `remaining` is zero. The clock is read after mount. An empty or invalid deadline keeps the placeholder.

```vue
<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Countdown } from 'brutx-ui-vue'

const MILLISECONDS_PER_SECOND = 1000
const DURATION_MS = 60 * MILLISECONDS_PER_SECOND
const deadline = ref<number | null>(null)

onMounted(() => {
    deadline.value = Date.now() + DURATION_MS
})
</script>

<template>
    <Countdown title="Prep time" :value="deadline" placeholder="--:--" format="mm:ss">
        <template #default="{ formatted, isReady }">
            <span>{{ isReady ? formatted : 'Preparing' }}</span>
        </template>
    </Countdown>
</template>
```

### Millisecond Refresh and Escaping

The seconds display rounds up, so the last millisecond still shows `00:00:01`. It reaches `00:00:00` at the deadline. The `remaining` slot value and `change` event provide actual milliseconds. The standalone `formatCountdown` function counts whole seconds.

`S`, `SS` and `SSS` show one to three fractional digits and enable about 30 refreshes per second. Square brackets escape literal text. For example, `ss [SSS]` prints `SSS` as text.

```vue
<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Countdown } from 'brutx-ui-vue'

const MILLISECONDS_PER_SECOND = 1000
const DURATION_MS = 60 * MILLISECONDS_PER_SECOND
const deadline = ref<number | null>(null)

onMounted(() => {
    deadline.value = Date.now() + DURATION_MS
})
</script>

<template>
    <Countdown title="Exposure time" :value="deadline" format="mm:ss.SSS" variant="card" />
</template>
```

### Finish and Change Events

Each countdown emits `finish` once at the deadline. Set a new future timestamp to start another round. This example uses `change` to update progress.

```vue
<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Countdown, Progress } from 'brutx-ui-vue'

const MILLISECONDS_PER_SECOND = 1000
const DURATION_MS = 5 * MILLISECONDS_PER_SECOND
const deadline = ref<number | null>(null)

const remaining = ref(DURATION_MS)
const finished = ref(false)

onMounted(() => {
    deadline.value = Date.now() + DURATION_MS
})
</script>

<template>
    <div class="grid min-w-0 grid-cols-1 gap-3">
        <Countdown
            title="Print setup"
            :value="deadline"
            format="mm:ss"
            @change="remaining = $event"
            @finish="finished = true"
        />
        <Progress
            aria-label="Setup progress"
            :max="DURATION_MS"
            :model-value="DURATION_MS - remaining"
        />
        <p v-if="finished">Ready to print</p>
    </div>
</template>
```

## Variants

Use `default` inside an existing panel. `card` adds a heavy outline and hard shadow, `bordered` uses the outline alone, and `subtle` adds a tinted surface.

```vue
<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Countdown } from 'brutx-ui-vue'

const MILLISECONDS_PER_SECOND = 1000
const DURATION_MS = 60 * MILLISECONDS_PER_SECOND
const deadline = ref<number | null>(null)

onMounted(() => {
    deadline.value = Date.now() + DURATION_MS
})
</script>

<template>
    <div class="flex min-w-0 flex-wrap items-start gap-4">
        <Countdown title="Default" :value="deadline" format="mm:ss" variant="default" />
        <Countdown title="Card" :value="deadline" format="mm:ss" variant="card" />
        <Countdown title="Bordered" :value="deadline" format="mm:ss" variant="bordered" />
        <Countdown title="Tinted" :value="deadline" format="mm:ss" variant="subtle" />
    </div>
</template>
```

## Sizes

`size` sets the preferred title and number sizes. In narrow columns the digits shrink to body text size and then wrap by time unit.

```vue
<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Countdown } from 'brutx-ui-vue'

const MILLISECONDS_PER_SECOND = 1000
const DURATION_MS = 60 * MILLISECONDS_PER_SECOND
const deadline = ref<number | null>(null)

onMounted(() => {
    deadline.value = Date.now() + DURATION_MS
})
</script>

<template>
    <div class="flex min-w-0 flex-wrap items-start gap-4">
        <Countdown title="Small" :value="deadline" format="mm:ss" size="sm" variant="card" />
        <Countdown title="Default" :value="deadline" format="mm:ss" size="default" variant="card" />
        <Countdown title="Large" :value="deadline" format="mm:ss" size="lg" variant="card" />
    </div>
</template>
```

## Exported Types

The component exports variant helper functions and format parsing utilities:

```ts
import type {
    CountdownProps,
    CountdownValue,
    CountdownEmits,
    CountdownVariantProps,
} from 'brutx-ui-vue'
import {
    countdownVariants,
    parseCountdownTarget,
    formatCountdown,
} from 'brutx-ui-vue'
```

## API Reference

<ComponentApi name="countdown" />

## Accessibility

- The clock uses `role="timer"` and `aria-live="off"`. A separate `status` region updates once at the deadline.
- Give each timer a distinct title. Place named start and reset buttons beside the timer when needed.
