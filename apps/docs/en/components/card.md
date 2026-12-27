---
title: Card
description: Card container component with multiple padding options and composable header, title, description, and footer blocks.
translated: true
---

# Card

Use a bold outline and a hard shadow to group a heading, content and actions. A card can have a primary action and independent controls such as a Save button.

## Demo

<ComponentPreview>
  <CardDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="card" />

## Usage

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from 'brutx-ui-vue/card'
import { Button } from 'brutx-ui-vue/button'

const saved = ref(false)
</script>

<template>
    <Card>
        <CardHeader>
            <CardTitle>Poster printing</CardTitle>
            <CardDescription>Studio handbook</CardDescription>
        </CardHeader>
        <CardContent class="pb-4">
            <p>Print a proof to check the colors and trim marks.</p>
        </CardContent>
        <CardFooter>
            <Button type="button" :pressed="saved" @click="saved = !saved">
                {{ saved ? 'Saved' : 'Save' }}
            </Button>
        </CardFooter>
    </Card>
</template>
```

## Variants

| Variant | Effect |
| --- | --- |
| `default` | Standard hard shadow |
| `elevated` | Larger shadow for emphasis |
| `flat` | Outline only |
| `interactive` | Lift on hover, press feedback and an `activate` event |
| `primary` / `secondary` | Themed outline and shadow |
| `primary-subtle` / `secondary-subtle` / `accent-subtle` | Subtle backgrounds in the theme colors |
| `destructive-subtle` / `success-subtle` / `info-subtle` | Subtle status backgrounds. Include text to identify the status. |

## Texture & Decoration

Use `texture="grid"` for a grid or `texture="dots"` for a halftone pattern. Add `deco="hud"` for corner crosshairs. Both are off by default and work well together on short cards.

```vue
<script setup lang="ts">
import { Card, CardTitle, CardDescription } from 'brutx-ui-vue/card'
</script>

<template>
    <Card texture="grid" deco="hud">
        <CardTitle>Printer status</CardTitle>
        <CardDescription>Paper and ink ready</CardDescription>
    </Card>
</template>
```

## Padding

| Padding | Value |
|--------|----|
| `none` | `p-0` |
| `sm` | `p-3` |
| `default` | `p-5` |
| `lg` | `p-8` |

## Template Recipes

Combine the same parts for an expandable article, a file preview or a quotation.

### Article Card

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from 'brutx-ui-vue/card'
import { Button } from 'brutx-ui-vue/button'

const open = ref(false)
</script>

<template>
    <Card variant="primary-subtle">
        <CardHeader>
            <CardTitle>Proofreading a print</CardTitle>
            <CardDescription>Print studio · Basics</CardDescription>
        </CardHeader>
        <CardContent v-show="open" class="pb-4">
            Check the colors in daylight and measure the final size along the trim marks.
        </CardContent>
        <CardFooter>
            <Button type="button" variant="link" :expanded="open" @click="open = !open">
                {{ open ? 'Hide article' : 'Read article' }}
            </Button>
        </CardFooter>
    </Card>
</template>
```

### File Card

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from 'brutx-ui-vue/card'
import { Button } from 'brutx-ui-vue/button'

const preview = ref(false)
</script>

<template>
    <Card>
        <CardHeader>
            <CardTitle>poster.txt</CardTitle>
            <CardDescription>Plain text · Poster copy</CardDescription>
        </CardHeader>
        <CardContent v-show="preview" class="pb-4">
            <p>Open studio on Saturday. Bring your prints.</p>
        </CardContent>
        <CardFooter>
            <Button type="button" variant="outline" :expanded="preview" @click="preview = !preview">
                {{ preview ? 'Close preview' : 'Preview file' }}
            </Button>
        </CardFooter>
    </Card>
</template>
```

### Testimonial Card

```vue
<script setup lang="ts">
import { Card, CardContent, CardFooter } from 'brutx-ui-vue/card'
</script>

<template>
    <Card variant="elevated">
        <CardContent class="pb-4">
            <blockquote class="font-bold">“The first proof made the type alignment issue easy to spot.”</blockquote>
        </CardContent>
        <CardFooter>
            <span class="text-sm font-black">Lin Xi · Editor</span>
        </CardFooter>
    </Card>
</template>
```

## Sub-components

| Component | Description |
|------|------|
| `Card` | Root container, supports variant and padding props |
| `CardHeader` | Header area with bottom padding |
| `CardTitle` | Bold title text with letter spacing |
| `CardDescription` | Muted description text |
| `CardContent` | Main content area |
| `CardFooter` | Footer area with flex layout |

## API Reference

<span id="card-1"></span>
<span id="card-events"></span>
<span id="cardtitle"></span>
<span id="cardheader-carddescription-cardcontent-cardfooter"></span>

<ComponentApi name="card" />

## Accessibility

- `CardTitle` defaults to `h3`. Pick a level with `as` to fit the document outline.
- The `interactive` prop and variant both enable the primary action. Press Enter or release Space to emit `activate` once.
- With static content the surface acts as a button. Links, buttons or inputs in the slot get a separate primary button alongside them. Its name defaults to the heading. Supply `aria-label` or `aria-labelledby` for a custom name.
- `disabled` removes the primary action from the tab order. Controls inside keep their own enabled state.

### Clickable Card

Activate the title or empty space to toggle the details. The Save button only changes the saved state.

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Card, CardHeader, CardTitle, CardDescription, CardFooter } from 'brutx-ui-vue/card'
import { Button } from 'brutx-ui-vue/button'

const detailsId = useId()
const expanded = ref(false)
const saved = ref(false)
</script>

<template>
    <Card
        interactive
        aria-label="Event details"
        :aria-controls="detailsId"
        :aria-expanded="expanded"
        @activate="expanded = !expanded"
    >
        <CardHeader>
            <CardTitle>Open studio</CardTitle>
            <CardDescription>{{ expanded ? 'Hide details' : 'Show details' }}</CardDescription>
        </CardHeader>
        <p v-show="expanded" :id="detailsId" class="pb-4">Saturday afternoon · Print room</p>
        <CardFooter>
            <Button type="button" :pressed="saved" @click="saved = !saved">
                {{ saved ? 'Saved' : 'Save' }}
            </Button>
        </CardFooter>
    </Card>
</template>
```
