import { expect, it, onTestFinished } from 'vitest'
import { Fragment, h, nextTick, ref } from 'vue'
import { mount } from './browser-mount'
import Button from '@/components/button/Button.vue'
import Descriptions from '@/components/descriptions/Descriptions.vue'
import DescriptionsItem from '@/components/descriptions/DescriptionsItem.vue'
import Table from '@/components/table/Table.vue'
import TableBody from '@/components/table/TableBody.vue'
import TableCell from '@/components/table/TableCell.vue'
import TableRow from '@/components/table/TableRow.vue'
import Timeline from '@/components/timeline/Timeline.vue'
import TimelineItem from '@/components/timeline/TimelineItem.vue'
import type { UploadFile } from '@/components/upload/upload-types'
import UploadFileList from '@/components/upload/UploadFileList.vue'
import '../../dist/styles.css'

const first = '晨间'
const middle = '午间'
const last = '晚间'
const action = (name: string) => h(Button, () => name)
const collections = {
    时间线: (keys: string[]) => h(Timeline, () => keys.map(key =>
        h(Fragment, { key }, [h(TimelineItem, { key: 'press' }, () => action(key))]),
    )),
    表格: (keys: string[]) => h(Table, () => h(TableBody, () => keys.map(key =>
        h(TableRow, { key }, () => h(TableCell, () => action(key))),
    ))),
    描述列表: (keys: string[]) => h(Descriptions, () => keys.map(key =>
        h(DescriptionsItem, { key, label: key }, () => action(key)),
    )),
    上传列表: (keys: string[]) => h(UploadFileList, {
        files: keys.map<UploadFile>(id => ({ id, name: id, size: 128, type: 'image/png', status: 'success', progress: 100 })),
    }),
}

it.each(Object.entries(collections))('%s重排后跟随原控件，并尊重业务焦点', async (_, render) => {
    const names = ref([first, middle, last])
    const view = mount({
        render: () => h('div', [action('继续'), render(names.value)]),
    })
    onTestFinished(view.unmount)
    const buttons = () => view.element.querySelectorAll('button')
    const outside = buttons()[0]
    const target = [...buttons()].at(-1)!
    target.focus()
    names.value = [last, first, middle]
    await nextTick()
    expect(buttons()[1]).toBe(target)
    expect(document.activeElement).toBe(target)
    names.value = [first, middle, last]
    outside.focus()
    await nextTick()
    await expect.element(outside).toHaveFocus()
})

it('横向移到可视区外的节点重新进入阅读范围', async () => {
    const names = ref([first, middle, last])
    const view = mount({
        render: () => h('div', { style: { width: '15rem' } }, [
            h(Timeline, { orientation: 'horizontal' }, () => names.value.map(key =>
                h(TimelineItem, { key }, () => action(key)),
            )),
        ]),
    })
    onTestFinished(view.unmount)
    const target = view.element.querySelector('button')!
    const list = view.element.querySelector('[role="list"]')!
    target.focus()
    names.value.push(names.value.shift()!)
    await nextTick()
    expect(document.activeElement).toBe(target)
    await expect.poll(() => target.getBoundingClientRect().right).toBeLessThanOrEqual(list.getBoundingClientRect().right)
})

it('更新期间由调用方移动的焦点留在目标控件', async () => {
    const names = ref([first, middle, last])
    const view = mount({
        render: () => h('div', [
            action('继续'),
            h(Descriptions, () => names.value.map((key, index) =>
                h(DescriptionsItem, {
                    key,
                    label: key,
                    onVnodeBeforeUpdate() {
                        if (key === last && index === 0) outside.focus()
                    },
                }, () => action(key)),
            )),
        ]),
    })
    onTestFinished(view.unmount)
    const outside = view.element.querySelector('button')!
    const target = [...view.element.querySelectorAll('button')].at(-1)!
    target.focus()
    names.value = [last, first, middle]
    await nextTick()
    expect(document.activeElement).toBe(outside)
})
