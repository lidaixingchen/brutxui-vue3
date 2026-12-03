---
"brutx-ui-vue": minor
---

修复多应用的命令式浮层归属，并校正表单重置、数值步进、树交互及虚拟滚动事件。

#### 破坏性变更 · 应用运行上下文中的浮层挂载时机

**影响范围**  已安装 `BrutxUIPlugin` 的应用中，通过 `app.runWithContext()` 创建浮层并在同一回调中读取其 DOM 的调用方。

**变更原因**  浮层在最外层应用回调结束后、该次 `app.runWithContext()` 返回前挂载，使浮层及其后代能读取所属应用和浮层内部的注入值。

**迁移步骤**

升级前，可以在回调内查询同步挂载的元素。以下代码用于已安装插件的应用入口：

```ts
import { h, type App } from 'vue'
import { mountOverlay } from 'brutx-ui-vue'

const Notice = () => h('output', { id: 'save-status' }, '保存成功')

function openStatus(app: App) {
  return app.runWithContext(() => {
    const overlay = mountOverlay(Notice, {}, { modal: false })
    const status = document.getElementById('save-status')
    status?.scrollIntoView()
    return overlay
  })
}
```

升级后，在最外层调用返回后操作 DOM：

```ts
import { h, type App } from 'vue'
import { mountOverlay } from 'brutx-ui-vue'

const Notice = () => h('output', { id: 'save-status' }, '保存成功')

function openStatus(app: App) {
  const overlay = app.runWithContext(() => mountOverlay(Notice, {}, { modal: false }))
  const status = document.getElementById('save-status')
  status?.scrollIntoView()
  return overlay
}
```

回调内仍可用返回的句柄调用 `close()` 或 `destroy()`。嵌套调用时，DOM 操作要等到最外层 `app.runWithContext()` 返回。

**自动迁移可行性**  需按调用处移动 DOM 操作并检查嵌套上下文。
