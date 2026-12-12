# Performance Optimization Guide

Reproduce the issue in a production build. Compare the same route, dataset, and interactions each time you change a setting.

| Symptom | What to measure | Next step |
| --- | --- | --- |
| A slow initial download | Initial scripts and stylesheets in the Network panel | [Imports and lazy loading](#loading) |
| Sluggish table updates | Request duration, rows per page, and component updates | [Pagination](#pagination) |
| Dropped frames in long lists | DOM nodes, row heights, and viewport size | [Virtual scrolling](#virtual-scroll) |
| Duplicate search requests | Timing of input events, clicks, and requests | [Event frequency](#events) |

## Imports and lazy loading {#loading}

With the npm package, use named imports from the root entry or a component subpath. A subpath can narrow the modules reachable from an import. Inspect what the bundler keeps and measure the cost of the shared stylesheet separately. Load the stylesheet once in the app entry. See the [FAQ](../faq) for Node.js and SSR dependencies.

```ts
import { Button } from 'brutx-ui-vue/button'
import 'brutx-ui-vue/style.css'
```

Load a route component with `() => import('@/views/SettingsView.vue')` when the user visits that route. Within a page, defer the dialog content until the first open. The trigger comes from `reka-ui` and the content from `brutx-ui-vue/dialog`. Keeping `hasOpened` true after the first open lets the dialog handle closing and focus restoration.

<<< @/.vitepress/examples/lazy-dialog.vue

Inspect the scripts requested on the first open. A synchronous import elsewhere may already include this module in the initial bundle. Press Esc to close the dialog. Focus should return to Settings, and Enter should reopen it.

## Pagination {#pagination}

When one request returns all rows, pass `fetchRows` and `pageSize` from the parent. After loading the data, `useDataTablePagination` computes the page count from the number of rows. `goToPage` changes the current page, and the table receives only that page's rows.

<<< @/.vitepress/examples/paginated-table.vue

- Use `shallowRef` for batches of data you replace as a whole. To edit one row, create an updated row and replace the array. Use `ref` when edits depend on deep reactivity.
- For server pagination, request the selected page and pass the returned rows directly to `DataTable`. Calculate the page count from the server's total and the page size.
- Check that the button can retry a failed load. Use at least two pages of data and verify that the first row ID changes on navigation.

## Virtual scrolling {#virtual-scroll}

When DOM updates dominate the cost of scrolling a long list, install `@tanstack/vue-virtual` and use `VirtualScroll`. The default size limits the viewport height. With `size="full"`, give the parent a definite height.

Pass the initial `items` from the parent and handle `load-more` there. Set `loading` while fetching, append the new rows, update `hasMore`, and clear `loading` when the request finishes. The button lets users load more when the list still fits in the viewport.

<<< @/.vitepress/examples/virtual-list.vue

- Return stable IDs from `item-key`. For fixed rows, pass the height in pixels and omit `dynamic-height`. For variable rows, enable measurement and pass a typical height as `estimatedHeight`.
- `overscan` controls the number of rows rendered outside the viewport. If gaps appear during fast scrolling, increase it gradually and monitor node count and frame times.
- `scroll-end` fires when scrolling into the end region. Check request counts while loading and confirm that loading stops after the last batch.

## Event frequency {#events}

Update the input immediately. The parent supplies a delay in `delayMs` and handles `search`. Clicking Search cancels the pending debounced callback and submits the current text. Type several characters and click immediately to verify that the parent receives the final value once.

<<< @/.vitepress/examples/debounced-search.vue

For periodic updates during scrolling, use the `throttled` function returned by `useThrottle(handler, intervalMs)`. The first call runs immediately by default. Further calls during the window trigger a trailing call with the latest arguments. Pass `{ trailing: false }` for leading calls only. For async submissions, also disable the button while a request is pending.

## Reduce repeated rendering {#rendering}

Find frequently updated components in Vue Devtools. If most rows stay unchanged during an interaction, measure the effect of `v-memo`. Include every changing value that affects the row in the dependency array. Change the name, expanded state, and detail independently to verify each update.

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

Use `markRaw` to preserve a chart instance or dynamic component definition stored in a reactive object. Keep selection and filter values in separate reactive state.

## Reproduce repository benchmarks {#bench}

Collect results for the target and candidate branches in the same environment. Run the first command on the target branch with the output name `bench-main.json`. Then run both commands on the candidate branch with both JSON files in the same repository root.

```bash
pnpm --filter brutx-ui-vue bench:json ../../bench-pr.json --run
node scripts/bench-diff.mjs bench-main.json bench-pr.json
```

Compare the same scenarios with identical row or node counts. Repeat measurements when results vary substantially. See the [benchmark workflow](https://github.com/lidaixingchen/brutxui-vue3/blob/main/.github/workflows/bench.yml) for the automated process.
