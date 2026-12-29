---
title: Color Picker
description: A neo-brutalist style color picker component supporting HEX/RGB/HSL formats, transparency, preset colors, and color history.
translated: true
---

# Color Picker

A neo-brutalist style color picker component built on reka-ui Popover. Supports HEX/RGB/HSL color formats, an alpha channel, a preset color palette, and locally stored color history.

## Demo

<ComponentPreview>
  <ColorPickerDemo />
</ComponentPreview>

The color picker provides a saturation/brightness selection area, a hue slider, an opacity slider, an input for HEX, RGB, or HSL values, preset colors, and history.

## Installation

<InstallationTabs componentName="color-picker" />

## Usage

### Basic Usage

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { ColorPicker } from 'brutx-ui-vue'

const color = ref<string | null>(null)
</script>

<template>
    <ColorPicker v-model="color" aria-label="Theme color" placeholder="Select color" />
</template>
```

### Trigger Accessible Name

The trigger and popup panel share the first available name from `ariaLabelledby`, explicit `ariaLabel`, an associated native `<label>`, then a localized `title` fallback. When both ARIA name props are unset, the component sets `title` to the localized placeholder text. It can supply the accessible name when no native label is associated, and the browser may show its native tooltip. An associated label remains the name source; `title` is separate from the visible placeholder or color value. The color input inside the panel keeps the format as its name.

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { ColorPicker, Label } from 'brutx-ui-vue'

const color = ref<string | null>(null)
const id = useId()
</script>

<template>
    <div class="grid gap-2">
        <Label :for="id">Brand color</Label>
        <ColorPicker :id="id" v-model="color" />
    </div>
</template>
```

### Specifying Color Format

The input in the panel uses the current format as its accessible name. A standalone `ColorPickerInput` restores the bound color on Enter or blur for invalid input. Set `:confirm-on-blur="false"` to keep the text for correction. Provide a visible `<label>` or `ariaLabel`. The localized format name in `title` serves as a fallback.

Supports `hex` (default), `rgb`, and `hsl` formats. `modelValue` outputs in the corresponding format.

Each picker fills its column. In a narrow column, the value moves below the swatch and controls. Use a responsive grid to place multiple pickers side by side on wide screens and stack them on narrow screens.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { ColorPicker } from 'brutx-ui-vue'

const rgbColor = ref<string | null>('rgb(239, 71, 111)')
const hslColor = ref<string | null>('hsl(165, 94%, 43%)')
</script>

<template>
    <div class="@container w-full">
        <div class="grid gap-4 @lg:grid-cols-2">
            <ColorPicker v-model="rgbColor" format="rgb" aria-label="RGB color" />
            <ColorPicker v-model="hslColor" format="hsl" aria-label="HSL color" />
        </div>
    </div>
</template>
```

### Alpha Channel

When `showAlpha` is enabled, the panel displays an opacity slider and the output value includes the alpha channel:

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { ColorPicker } from 'brutx-ui-vue'

const color = ref<string | null>('#4A90D999')
</script>

<template>
    <ColorPicker v-model="color" show-alpha aria-label="Overlay color" />
</template>
```

### Preset Colors

Includes the Tailwind CSS default color palette out of the box, or you can customize presets:

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { ColorPicker } from 'brutx-ui-vue'

const color = ref<string | null>(null)
const presets = [
    '#FF6B6B',
    '#4ECDC4',
    '#FFE66D',
    '#EF476F',
    '#7FB069',
]
</script>

<template>
    <ColorPicker v-model="color" :presets="presets" aria-label="Project palette" />
</template>
```

Presets also support an object format with labels (optional `disabled` field to disable individual swatches):

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { ColorPicker } from 'brutx-ui-vue'

const color = ref<string | null>(null)
const presets = [
    { label: 'Coral Red', value: '#FF6B6B' },
    { label: 'Mint Green', value: '#4ECDC4' },
    { label: 'Retired', value: '#999999', disabled: true },
]
</script>

<template>
    <ColorPicker v-model="color" :presets="presets" aria-label="Brand palette" />
</template>
```

### Color History

When `showHistory` is enabled, user-selected colors are automatically recorded to history, stored in localStorage by default:

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { ColorPicker } from 'brutx-ui-vue'

const color = ref<string | null>(null)
const historyLimit = 20
</script>

<template>
    <ColorPicker
        v-model="color"
        aria-label="Recent colors"
        show-history
        :history-max="historyLimit"
        history-storage-key="my-app-color-history"
    />
</template>
```

### Clearable

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { ColorPicker } from 'brutx-ui-vue'

const color = ref<string | null>('#EF476F')
</script>

<template>
    <ColorPicker v-model="color" clearable aria-label="Background color" />
</template>
```

### Disabled State

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { ColorPicker } from 'brutx-ui-vue'

const color = ref<string | null>('#EF476F')
</script>

<template>
    <ColorPicker v-model="color" disabled aria-label="Fixed color" />
</template>
```

### Sizes

| Size | Description |
|------|-------------|
| `sm` | Small size |
| `default` | Default size |
| `lg` | Large size |

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { ColorPicker } from 'brutx-ui-vue'

const color = ref<string | null>('#EF476F')
</script>

<template>
    <div class="grid gap-4">
        <ColorPicker v-model="color" size="sm" aria-label="Small color picker" />
        <ColorPicker v-model="color" aria-label="Default color picker" />
        <ColorPicker v-model="color" size="lg" aria-label="Large color picker" />
    </div>
</template>
```

## Data Types

| Format | Example | Description |
|--------|---------|-------------|
| `hex` | `#FF6B6B` / `#FF6B6B80` | Hexadecimal (two extra digits when alpha is included) |
| `rgb` | `rgb(255, 107, 107)` / `rgba(255, 107, 107, 0.5)` | RGB function notation |
| `hsl` | `hsl(0, 100%, 71%)` / `hsla(0, 100%, 71%, 0.5)` | HSL function notation |

## Composables

The `ColorPicker` component's popup panel triggering, color format normalization, clearing, and confirmation logic has been extracted into a standalone `useColorPicker` composable. It can be used independently when you need to build a fully custom trigger or color palette. It manages panel open/close state, display value synchronization with `modelValue`, normalization to the target format, and triggers `open` / `close` / `change` / `update:modelValue` events through the provided `emit`.

Read the reactive color prop in `<script setup lang="ts">`.

```ts
import { useColorPicker } from 'brutx-ui-vue'

const props = defineProps<{ modelValue?: string | null }>()

const emit = defineEmits<{
    'update:modelValue': [value: string | null]
    'change': [value: string | null]
    'open': []
    'close': []
}>()

const {
    open,                  // Whether the panel is open
    displayValue,          // Current displayed value in the panel
    normalizedDisplay,     // Display string normalized to the target format
    swatchStyle,           // Inline style for the trigger swatch
    handlePanelUpdate,     // Panel value update callback
    handlePanelConfirm,    // Panel confirm callback
    handlePanelClear,      // Panel clear callback
    handleClearClick,      // Trigger clear button click callback
    handleTriggerKeydown,  // Trigger keyboard event callback
} = useColorPicker({
    modelValue: () => props.modelValue,
    format: 'hex',
    showAlpha: false,
    disabled: false,
    emit,
})
```

### Options

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `modelValue` | `MaybeRefOrGetter<string \| null \| undefined>` | `undefined` | Selected color. Omit it to use internal state. |
| `format` | `MaybeRefOrGetter<'hex' \| 'rgb' \| 'hsl'>` | `'hex'` | Color format |
| `showAlpha` | `MaybeRefOrGetter<boolean>` | `false` | Whether to support the alpha channel |
| `disabled` | `MaybeRefOrGetter<boolean>` | `false` | Whether disabled |
| `openProp` | `MaybeRefOrGetter<boolean \| undefined>` | `undefined` | Externally controlled open state |
| `emitUpdateOpen` | `(value: boolean) => void` | — | Notifies the parent when the picker requests an open state change |
| `emit` | `ColorPickerEmit` | — | Event emitter function (required, type matches the component's emits) |

### Return Values

| Property | Type | Description |
|----------|------|-------------|
| `open` | `Ref<boolean>` | Whether the panel is open |
| `displayValue` | `Readonly<Ref<string \| null>>` | Current displayed value in the panel |
| `normalizedDisplay` | `ComputedRef<string \| null>` | Display string normalized by `format` (`null` if unparseable) |
| `swatchStyle` | `ComputedRef<{ backgroundColor: string }>` | Inline style for the trigger swatch |
| `handlePanelUpdate(value)` | `(value: string \| null) => void` | Called when panel value updates; syncs `displayValue` and triggers `update:modelValue` |
| `handlePanelConfirm(value)` | `(value: string \| null) => void` | Publishes a value that has not already been previewed, emits `change`, and closes the panel |
| `handlePanelClear()` | `() => void` | Called on panel clear; triggers `update:modelValue(null)` / `change(null)` |
| `handleClearClick(event)` | `(event: Event) => void` | Trigger clear button click callback; stops event propagation and clears |
| `handleTriggerKeydown(event)` | `(event: KeyboardEvent) => void` | Trigger keyboard event callback; `Enter` / `Space` opens the panel (no response when disabled) |

The `emit` function must support the four events shown above.

## Programmatic Control

`ColorPicker` exposes a writable boolean property named `open`. Read it to check the panel state or assign a new value to open or close the panel.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, ColorPicker } from 'brutx-ui-vue'

const color = ref<string | null>('#06D6A0')
const pickerRef = ref<InstanceType<typeof ColorPicker> | null>(null)

function setPickerOpen(open: boolean) {
    if (pickerRef.value) pickerRef.value.open = open
}
</script>

<template>
    <div class="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
        <ColorPicker ref="pickerRef" v-model="color" class="h-full" aria-label="Accent color" />
        <div class="grid gap-2">
            <Button type="button" size="sm" variant="primary" class="px-2"
                :disabled="pickerRef?.open" aria-haspopup="dialog" @click="setPickerOpen(true)">
                Open
            </Button>
            <Button type="button" size="sm" variant="outline" class="px-2"
                :disabled="!pickerRef?.open" @click="setPickerOpen(false)">
                Close
            </Button>
        </div>
    </div>
</template>
```


## API Reference

<span id="exposed-api"></span>

<ComponentApi name="color-picker" />

## Accessibility

### Trigger

| Key | Action |
|-----|--------|
| `Enter` / `Space` | Open the panel (no response when disabled) |
| `Escape` | Close the panel |

The picker skips key events during text composition, canceled key events, and modified shortcuts for color adjustments and confirmation. Hold `Shift` with an arrow key for larger steps.

Entering a valid color in the panel emits a live `update:modelValue` preview. Press Enter in the text field or on a slider, click Confirm, or select a swatch to commit the selection and emit one `change`. Clearing commits `null`. Moving focus out of the text field formats valid input. Confirming an incomplete color keeps the text and focuses the field. Finish typing, adjust a slider or the color area, pick a swatch, or clear the color. Escape closes the panel without emitting `change` or writing history. The parent retains any preview it has accepted through `v-model`.

When vertical space is limited, the panel scrolls as a whole. Scroll down to reach the input and Confirm button, or use `Tab` and `Shift` + `Tab` to move between controls. The focused control scrolls into view.

### Saturation/Brightness Area

The color area exposes both saturation and brightness through `aria-valuetext`. Pressing Up or Down updates the brightness percentage in the accessible value.

| Key | Action |
|-----|--------|
| `Left` / `Right` | Adjust saturation (step 1, Shift step 10) |
| `Up` / `Down` | Adjust brightness (step 1, Shift step 10) |
| `Home` / `End` | Set saturation to 0% / 100% while keeping brightness |

### Hue Slider

| Key | Action |
|-----|--------|
| `Left` / `Down`, `Right` / `Up` | Decrease or increase hue around the color wheel by 1° or 15° with `Shift` |
| `Home` / `End` | Move to the left (0°) or right (360°) end of the hue track |

### Opacity Slider

| Key | Action |
|-----|--------|
| `Left` / `Down`, `Right` / `Up` | Decrease or increase opacity by 0.01 or 0.1 with `Shift` |
| `Home` / `End` | Set full transparency or full opacity |

### Preset & History Swatches

Use `Tab` to focus a preset or history swatch, then press `Enter` or Space to select it. A square marker and `aria-pressed` identify the selected color. An outer ring follows keyboard focus. In forced colors mode, the swatches, color area, and slider gradients retain their colors. Borders and focus outlines use system colors.

History filters out invalid colors. Invalid presets are dimmed and disabled, and keyboard navigation skips them.

## FAQ

**Q: What happens to the previous `modelValue` format when switching `format`?**

A: The component automatically normalizes the existing color value to the format corresponding to the current `format`. For example, when switching from `hex` to `rgb`, the previous `#FF6B6B` is automatically converted to `rgb(255, 107, 107)`. No manual format conversion is needed.

**Q: Where is color history stored? How do I clear it?**

A: Color history is stored in the browser's `localStorage` by default, with the key controlled by the `historyStorageKey` prop (default: `'brutx-color-history'`). It can be cleared via the browser developer tools' Application panel, or programmatically with `localStorage.removeItem('brutx-color-history')`. Changes to `historyStorageKey` or `historyMax` update an open panel immediately. Disabling `showHistory` suspends history display and writes.

**Q: How does the output format change when `showAlpha` is enabled?**

A: When the alpha channel is enabled, the output value includes alpha information. The `hex` format becomes 8 digits (e.g., `#FF6B6B80`), `rgb` becomes `rgba()`, and `hsl` becomes `hsla()`. With `showAlpha` disabled, both the output and swatches use opaque colors. Preset and history selection states compare those opaque colors.
