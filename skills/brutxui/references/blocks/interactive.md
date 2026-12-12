# 上传附件

用 [Card](../components/layout.md#card) 放置标题和限制说明，在卡片内用 [Upload](../components/form.md#upload) 管理文件列表。CLI 项目按[组件索引](../components.md)添加 `card` 和 `upload`。

```vue
<script setup lang="ts">
import { Card, CardContent, CardHeader, CardTitle } from 'brutx-ui-vue/card'
import { Upload, UploadTrigger, UploadFileList, type UploadRequestOptions } from 'brutx-ui-vue/upload'

defineProps<{ sendFile: (request: UploadRequestOptions) => Promise<void> }>()
const maxMiB = 10
const bytesPerMiB = 1024 ** 2
</script>

<template>
  <Card>
    <CardHeader><CardTitle>上传图片</CardTitle></CardHeader>
    <CardContent>
      <p>每张图片最多 {{ maxMiB }} MiB</p>
      <Upload accept="image/*" :max-size="maxMiB * bytesPerMiB" :http-request="sendFile">
        <template #trigger="{ selectFiles, drag, accept, multiple }">
          <UploadTrigger :drag="drag" :accept="accept" :multiple="multiple" @select="selectFiles" />
        </template>
        <template #file-list="{ files, listType, remove, retry }">
          <UploadFileList :files="files" :list-type="listType" @remove="remove" @retry="retry" />
        </template>
      </Upload>
    </CardContent>
  </Card>
</template>
```

`Upload` 管理文件状态。`trigger` 插槽渲染文件选择器，`file-list` 插槽展示进度、移除和重试操作。`max-size` 使用字节。

父组件提供 `sendFile`，把 `request.file` 发送到业务接口，并向请求传递 `request.signal`。有实际进度时调用 `request.onProgress`，成功时调用 `request.onSuccess`，失败时让 Promise 拒绝。上传失败后验证文件列表中的重试操作。
