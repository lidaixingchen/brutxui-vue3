# 性能优化建议

先在生产构建中复现遇到的问题。记录同一条路由、同一批数据和同一组操作的结果，每次只调整一个因素。

| 现象 | 先观察什么 | 下一步 |
| --- | --- | --- |
| 首屏下载时间长 | 网络面板中的初始脚本和样式表 | [检查导入和懒加载](#loading) |
| 表格加载或翻页卡顿 | 请求耗时、每页行数、组件更新次数 | [控制每次渲染的数据量](#pagination) |
| 列表滚动掉帧 | DOM 节点数、行高和滚动容器尺寸 | [虚拟滚动](#virtual-scroll) |
| 搜索接口重复请求 | 输入、点击与发出请求的先后顺序 | [控制事件频率](#events) |

## 检查导入和懒加载 {#loading}

使用 npm 包时，从根入口具名导入组件，或直接使用组件子路径。子路径可以缩小单次导入所涉及的模块范围。检查打包器实际保留的代码，并单独统计应用入口加载的 `brutx-ui-vue/style.css`。Node.js 直接加载和 SSR 的依赖条件见[常见问题](../faq)。

```ts
import { Button } from 'brutx-ui-vue/button'
import 'brutx-ui-vue/style.css'
```

路由组件可通过 `() => import('@/views/SettingsView.vue')` 在进入页面时加载。页面中的对话框则可以在用户第一次打开时再加载内容。下面的触发器来自 `reka-ui`，内容来自 `brutx-ui-vue/dialog`。`hasOpened` 在第一次打开后保持为真，让对话框处理关闭和焦点恢复。

<<< @/.vitepress/examples/lazy-dialog.vue

在网络面板中检查首次打开时请求的脚本。若其他入口已同步加载同一模块，打包器可能把它放入初始资源。按 Esc 关闭后焦点应回到 Settings 按钮，按 Enter 可以再次打开。

## 控制每次渲染的数据量 {#pagination}

当一次请求返回全部行时，父组件传入 `fetchRows` 和每页条数 `pageSize`。点击加载后，`useDataTablePagination` 根据行数计算总页数，`goToPage` 切换页码，表格只接收当前页。

<<< @/.vitepress/examples/paginated-table.vue

- `shallowRef` 适合整批替换的数据。编辑单行时，可创建新行并替换数组。逐字段编辑且依赖深层响应时使用 `ref`。
- 服务端分页时，按当前页码请求数据，将响应中的行直接交给 `DataTable`。用服务端返回的总条数和每页条数计算总页数。
- 首次加载失败时确认按钮能再次请求。准备两页以上的数据，检查翻页后第一行的标识是否变化。

## 虚拟滚动 {#virtual-scroll}

列表项很多且渲染耗时集中在 DOM 更新时，可安装 `@tanstack/vue-virtual` 并使用 `VirtualScroll`。组件默认限制最大高度。使用 `size="full"` 时，为父容器设置确定高度。

父组件传入首批 `items`，监听 `load-more` 加载下一批。开始请求时设置 `loading`，将新数据追加到列表后更新 `hasMore`，并在请求结束时清除 `loading`。列表尚未填满视口时，也可点击按钮加载。

<<< @/.vitepress/examples/virtual-list.vue

- `item-key` 返回稳定标识。固定行高时传入行高像素值，可省略 `dynamic-height`。多行内容使用动态测量，`estimatedHeight` 传入典型行高。
- `overscan` 控制视口外预渲染的条目数。快速滚动出现空白时逐步增加，观察节点数量和帧时间。
- 滚动进入列表末端区域时触发 `scroll-end`。检查加载期间的请求数，并确认最后一批返回后停止加载。

## 控制事件频率 {#events}

输入框的值立即更新。父组件通过 `delayMs` 提供等待时间，监听 `search` 发起请求。点击搜索时先取消待执行的防抖回调，再提交当前值。连续输入后立即点击，应只收到一次当前值。

<<< @/.vitepress/examples/debounced-search.vue

持续滚动时需要定期更新位置，可以使用 `useThrottle(handler, intervalMs)` 返回的 `throttled` 函数。默认在时间窗口开始时调用，窗口内继续触发时会在末尾使用最后一次参数。只需首次调用时传入 `{ trailing: false }`。异步提交还要用请求状态控制按钮是否可用。

## 减少重复渲染 {#rendering}

在 Vue Devtools 中查看更新频繁的组件。列表中大部分行在一次交互后保持原样时，可试用 `v-memo` 并比较更新耗时。依赖数组要包含影响该行渲染的所有可变值。分别修改名称、展开状态和详情，确认每项都能更新。

```vue
<div
    v-for="item in items"
    :key="item.id"
    v-memo="[item.name, item.expanded, item.detail]"
>
    <span>{{ item.name }}</span>
    <p v-if="item.expanded">{{ item.detail }}</p>
</div>
```

第三方图表实例或动态组件定义需要存入响应式对象时，可用 `markRaw` 保留原对象。把驱动界面变化的选中项和筛选条件保存在独立的响应式状态中。

## 复现仓库基准 {#bench}

在相同运行环境下分别采集目标分支和候选分支的数据。在目标分支运行第一条命令时将输出名改为 `bench-main.json`，在候选分支执行以下命令。两份 JSON 文件应位于同一仓库根目录。

```bash
pnpm --filter brutx-ui-vue bench:json ../../bench-pr.json --run
node scripts/bench-diff.mjs bench-main.json bench-pr.json
```

按相同行数或节点数比较同一场景，出现较大波动时重复采样。自动化流程见[基准测试工作流](https://github.com/lidaixingchen/brutxui-vue3/blob/main/.github/workflows/bench.yml)。
