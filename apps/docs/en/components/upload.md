---
title: Upload
description: File upload system with drag-and-drop support, file list management, and progress tracking.
---

# Upload

A complete file upload system built with Neo-Brutalism design, featuring drag-and-drop, file list management, progress tracking, and error handling.

## Preview

<ComponentPreview>
  <UploadDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="upload" />

## Usage

The preview simulates progress locally. Set `UPLOAD_ENDPOINT` in the example below to your own upload endpoint. Removing a file cancels the request. Failed uploads can be retried.

Selection errors have an empty file ID and appear below the trigger. The list shows request errors next to the file that failed.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Upload, UploadTrigger, UploadFileList, type UploadFile, type UploadRequestOptions } from 'brutx-ui-vue'

const fileList = ref<UploadFile[]>([])
const error = ref('')
const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const UPLOAD_ENDPOINT = '/api/upload'

async function handleUpload({ file, signal, onError, onSuccess }: UploadRequestOptions) {
    const body = new FormData()
    body.append('file', file)
    const response = await fetch(UPLOAD_ENDPOINT, { method: 'POST', body, signal })
    if (!response.ok) {
        onError({ message: 'Upload failed. Please retry.', status: response.status })
        return
    }
    onSuccess(response)
}
</script>

<template>
    <Upload
        v-model:file-list="fileList"
        :http-request="handleUpload"
        :max-size="MAX_IMAGE_BYTES"
        accept="image/*"
        :on-error="(reason, file) => { if (!file.id) error = reason.message }"
        @file-remove="error = ''"
    >
        <template #trigger="{ selectFiles, drag, accept, multiple }">
            <UploadTrigger
                :drag="drag"
                :accept="accept"
                :multiple="multiple"
                @select="files => { error = ''; selectFiles(files) }"
            >
                <template #hint>Images up to 5 MB</template>
            </UploadTrigger>
            <p v-if="error" role="alert" class="wrap-anywhere">{{ error }}</p>
        </template>
        <template #file-list="{ files, listType, remove, retry }">
            <UploadFileList :files="files" :list-type="listType" @remove="remove" @retry="retry" />
        </template>
    </Upload>
</template>
```

### Picture Card Type

Each card shows the full file name, size, and progress or failure reason below a square thumbnail. Cards grow with their content and keep the actions visible. Supply a custom cover through `file.url`. A failed cover shows the file type icon.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Upload, UploadTrigger, UploadFileList, type UploadFile } from 'brutx-ui-vue'

const fileList = ref<UploadFile[]>([])
const error = ref('')
const IMAGE_LIMIT = 5
</script>

<template>
    <Upload
        v-model:file-list="fileList"
        :auto-upload="false"
        list-type="picture-card"
        :limit="IMAGE_LIMIT"
        accept="image/*"
        :on-error="reason => error = reason.message"
        @file-remove="error = ''"
    >
        <template #trigger="{ selectFiles, drag, accept, multiple }">
            <UploadTrigger
                :drag="drag"
                :accept="accept"
                :multiple="multiple"
                @select="files => { error = ''; selectFiles(files) }"
            >
                <template #hint>Choose up to {{ IMAGE_LIMIT }} images locally</template>
            </UploadTrigger>
            <p v-if="error" role="alert" class="wrap-anywhere">{{ error }}</p>
        </template>
        <template #file-list="{ files, listType, remove }">
            <UploadFileList :files="files" :list-type="listType" @remove="remove" />
        </template>
    </Upload>
</template>
```

### With Hooks

For a batch selection, the component calls `beforeUpload` in selection order. With auto-upload enabled, each file starts uploading once it passes validation and remains in the list after the parent syncs it. Earlier files can upload while later checks are pending. Returning `false` skips the file. Throwing or rejecting reports a validation failure through `onError`. The component then continues with the next file.

Concurrent selections validate independently. The component checks the remaining quota and updates the list in the order files reach admission after validation. When you call `retryUpload` from `file-change`, the request starts once the file is retained in the list.

When a controlled list supplies a new `raw` file for the same `id`, the preview and subsequent uploads use the new file. An in-flight request continues with its original file, and its reports affect only the original entry.

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Checkbox, Label, Upload, UploadTrigger, UploadFileList, type UploadFile } from 'brutx-ui-vue'

const fileList = ref<UploadFile[]>([])
const error = ref('')
const removalId = useId()
const allowRemoval = ref<boolean | 'indeterminate'>(false)

function beforeUpload(file: File) {
    if (!file.type.startsWith('image/')) {
        throw new Error('Please select an image.')
    }
    return true
}

function beforeRemove() {
    if (allowRemoval.value !== true) error.value = 'Enable removal before deleting a file.'
    return allowRemoval.value === true
}
</script>

<template>
    <div class="flex items-center gap-2">
        <Checkbox :id="removalId" v-model:checked="allowRemoval" @update:checked="error = ''" />
        <Label :for="removalId">Allow file removal</Label>
    </div>
    <Upload
        v-model:file-list="fileList"
        :auto-upload="false"
        :before-upload="beforeUpload"
        :before-remove="beforeRemove"
        :on-error="reason => error = reason.message"
        @file-remove="error = ''"
    >
        <template #trigger="{ selectFiles, drag, accept, multiple }">
            <UploadTrigger
                :drag="drag"
                :accept="accept"
                :multiple="multiple"
                @select="files => { error = ''; selectFiles(files) }"
            >
                <template #hint>Local preview · Images only</template>
            </UploadTrigger>
            <p v-if="error" role="alert" class="wrap-anywhere">{{ error }}</p>
        </template>
        <template #file-list="{ files, listType, remove }">
            <UploadFileList :files="files" :list-type="listType" @remove="remove" />
        </template>
    </Upload>
</template>
```

## Sub-components

| Component | Description |
| --- | --- |
| `Upload` | Root component, manages file list and upload logic |
| `UploadTrigger` | Trigger area for file selection (drag/click) |
| `UploadFileList` | File list container |
| `UploadFileItem` | Single file item with preview, progress, and delete |

## API Reference

<span id="upload-1"></span>
<span id="uploadtrigger"></span>
<span id="uploadfilelist"></span>
<span id="upload-2"></span>
<span id="uploadtrigger-1"></span>
<span id="exposed-methods"></span>
<span id="upload-3"></span>
<span id="upload-4"></span>
<span id="uploadtrigger-2"></span>

<ComponentApi name="upload" />

## Types

### UploadFile

```typescript
interface UploadFile {
    id: string
    name: string
    size: number
    type: string
    status: 'ready' | 'uploading' | 'success' | 'error' | 'canceled'
    progress: number
    url?: string
    raw?: File
    error?: UploadError
    retryCount?: number
    abortController?: AbortController
}
```

### UploadError

```typescript
interface UploadError {
    message: string
    code?: string
    status?: number
}
```

### UploadRequestOptions

```typescript
interface UploadRequestOptions {
    file: File
    signal: AbortSignal
    onProgress: (percent: number) => void
    onSuccess: (response: unknown) => void
    onError: (error: UploadError) => void
}
```

## Accessibility

- **Keyboard**: Trigger area is focusable and activatable with `Enter` / `Space`
- Removing a file moves focus to a neighboring remove button. Removing the last file returns focus to the control used to add files. If a custom `trigger` slot has several buttons, mark the add button with `data-upload-trigger` to set a focus target for preloaded files.
- **ARIA Attributes**: Hidden file input is properly labeled
- **Screen Readers**: File status and progress are announced
