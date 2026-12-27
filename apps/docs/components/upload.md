---
title: Upload 上传
description: 文件上传系统，支持拖拽上传、文件列表管理和进度追踪。
---

# Upload 上传

完整的文件上传系统，采用新粗野主义设计，支持拖拽上传、文件列表管理、进度追踪和错误处理。

## 预览

<ComponentPreview>
  <UploadDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="upload" />

## 用法

预览在本地模拟进度。下方示例需要将 `UPLOAD_ENDPOINT` 指向自己的上传接口。移除文件会中止请求，失败后可以重试。

选取阶段的错误对应空文件 ID，在入口下方提示。请求错误显示在对应文件行。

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
        onError({ message: '上传失败，请重试。', status: response.status })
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
                <template #hint>图片最大 5 MB</template>
            </UploadTrigger>
            <p v-if="error" role="alert" class="wrap-anywhere">{{ error }}</p>
        </template>
        <template #file-list="{ files, listType, remove, retry }">
            <UploadFileList :files="files" :list-type="listType" @remove="remove" @retry="retry" />
        </template>
    </Upload>
</template>
```

### 图片卡片类型

照片墙在方形缩略图下显示完整文件名、大小及进度或失败原因。卡片高度随内容变化，操作区始终可见。自定义封面可以传入 `file.url`，加载失败时显示文件类型图标。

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
                <template #hint>本地选择，最多 {{ IMAGE_LIMIT }} 张图片</template>
            </UploadTrigger>
            <p v-if="error" role="alert" class="wrap-anywhere">{{ error }}</p>
        </template>
        <template #file-list="{ files, listType, remove }">
            <UploadFileList :files="files" :list-type="listType" @remove="remove" />
        </template>
    </Upload>
</template>
```

### 使用钩子函数

批量选择时，组件按选择顺序调用 `beforeUpload`。自动上传会在每个文件通过校验、父组件同步后仍保留该文件时启动，因此早先通过校验的文件可以在后续校验期间继续上传。钩子返回 `false` 时直接跳过该文件，抛出异常或 Promise 拒绝时通过 `onError` 报告校验失败。随后组件继续处理下一个文件。

并发选择各自执行校验。通过校验的文件按进入准入队列的顺序检查剩余额度并更新列表。在 `file-change` 中调用 `retryUpload` 时，组件会在文件获准保留后启动请求。

受控列表为同一 `id` 提供新的 `raw` 文件时，预览和后续上传使用新文件。进行中的请求继续使用原文件，其回报只影响原条目。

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
        throw new Error('请选择图片文件。')
    }
    return true
}

function beforeRemove() {
    if (allowRemoval.value !== true) error.value = '请先勾选允许移除文件。'
    return allowRemoval.value === true
}
</script>

<template>
    <div class="flex items-center gap-2">
        <Checkbox :id="removalId" v-model:checked="allowRemoval" @update:checked="error = ''" />
        <Label :for="removalId">允许移除文件</Label>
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
                <template #hint>本地预览，仅限图片</template>
            </UploadTrigger>
            <p v-if="error" role="alert" class="wrap-anywhere">{{ error }}</p>
        </template>
        <template #file-list="{ files, listType, remove }">
            <UploadFileList :files="files" :list-type="listType" @remove="remove" />
        </template>
    </Upload>
</template>
```

## 子组件

| 组件 | 说明 |
| --- | --- |
| `Upload` | 根组件，管理文件列表和上传逻辑 |
| `UploadTrigger` | 触发区域，支持拖拽/点击选择文件 |
| `UploadFileList` | 文件列表容器 |
| `UploadFileItem` | 单个文件项，支持预览、进度和删除 |

## API 参考

<span id="upload"></span>
<span id="uploadtrigger"></span>
<span id="uploadfilelist"></span>
<span id="事件"></span>
<span id="upload-1"></span>
<span id="uploadtrigger-1"></span>
<span id="暴露的方法"></span>
<span id="upload-2"></span>
<span id="插槽"></span>
<span id="upload-3"></span>
<span id="uploadtrigger-2"></span>

<ComponentApi name="upload" />

## 类型定义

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

## 可访问性

- **键盘操作**：触发区域可通过 `Enter` / `Space` 键激活
- 移除文件后，焦点移到相邻文件的删除按钮。移除最后一项时优先回到上次添加文件的控件。自定义 `trigger` 插槽包含多个按钮时，可以在添加按钮上标注 `data-upload-trigger`，让预填文件也有明确的返回位置。
- **ARIA 属性**：隐藏的文件输入框有正确的标签
- **屏幕阅读器**：文件状态和进度会被播报
