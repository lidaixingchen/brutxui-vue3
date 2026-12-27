import { afterEach, describe, expect, it } from 'vitest'
import { h } from 'vue'
import { mount } from './browser-mount'
import BrutalistHero from '@/components/brutalist-hero/BrutalistHero.vue'
import ChatBubble from '@/components/chat-bubble/ChatBubble.vue'
import ChatContainer from '@/components/chat-bubble/ChatContainer.vue'
import CodeBlock from '@/components/code-block/CodeBlock.vue'
import Command from '@/components/command/Command.vue'
import CommandInput from '@/components/command/CommandInput.vue'
import ColorPicker from '@/components/color-picker/ColorPicker.vue'
import type { FooterLinkGroup } from '@/components/footer-section/types'
import FooterSection from '@/components/footer-section/FooterSection.vue'
import DatePicker from '@/components/date-picker/DatePicker.vue'
import NumberInput from '@/components/number-input/NumberInput.vue'
import PricingSection from '@/components/pricing-section/PricingSection.vue'
import Transfer from '@/components/transfer/Transfer.vue'
import TreeView from '@/components/tree-view/TreeView.vue'
import Upload from '@/components/upload/Upload.vue'
import UploadFileItem from '@/components/upload/UploadFileItem.vue'
import UploadFileList from '@/components/upload/UploadFileList.vue'
import type { UploadFile } from '@/components/upload/upload-types'
import '../../dist/styles.css'

let wrapper: ReturnType<typeof mount> | undefined
const plans = [{ name: '标准版', price: '￥25', description: '个人使用', features: ['全部主题'] }]
const linkGroups: FooterLinkGroup[] = [{ title: '产品', links: [{ label: '组件库', href: '#' }] }]
const message = { id: 'draft', name: '排版室', content: '本期海报已送印' }
const file: UploadFile = { id: 'print', name: 'poster.pdf', type: 'application/pdf', size: 1024, progress: 100, status: 'success' }
const files = [file]
const fileList = () => h(UploadFileList, { files })
const layouts = [
    { display: 'inline-flex' },
    { display: 'inline-grid' },
    { display: 'inline-block' },
    { width: 'fit-content' },
    { display: 'inline-block', maxWidth: '100%' },
]
const narrowColumn = '14rem'

afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
})

describe('由内容决定宽度的父级', () => {
    it.each([
        ['文件树', () => h(TreeView, { nodes: [{ id: 'proof', label: '印刷品' }] })],
        ['命令面板', () => h(Command, {}, () => h(CommandInput))],
        ['聊天气泡', () => h(ChatBubble, { message })],
        ['聊天记录', () => h(ChatContainer, { messages: [message] })],
        ['代码块', () => h(CodeBlock, { code: 'const count = 1' })],
        ['文件项', () => h(UploadFileItem, { file })],
        ['文件列表', fileList],
        ['上传区域', () => h(Upload, { fileList: files }, { 'file-list': fileList })],
        ['日期输入框', () => h(DatePicker)],
        ['数字输入框', () => h(NumberInput, { modelValue: 12 })],
        ['颜色选择器', () => h(ColorPicker)],
        ['穿梭框', () => h(Transfer, { data: [] })],
        ['定价区', () => h(PricingSection, { plans })],
        ['首屏', () => h(BrutalistHero)],
        ['页脚', () => h(FooterSection, { logoText: 'BrutxUI', linkGroups })],
    ] as const)('%s 能撑开父级并随可用宽度收窄', (_, render) => {
        wrapper = mount({
            render: () => h('section', layouts.map(layout =>
                h('div', { style: layout }, [render()]))),
        })
        const root = wrapper.element as HTMLElement
        for (const box of root.children) {
            const control = box.firstElementChild!
            expect(box.clientWidth).toBeGreaterThan(0)
            expect(box.clientWidth).toBeLessThanOrEqual(root.clientWidth)
            expect(control.getBoundingClientRect().width).toBe(box.clientWidth)
        }
        root.style.width = narrowColumn
        for (const box of root.children) {
            expect(box.clientWidth).toBe(root.clientWidth)
            expect(box.firstElementChild!.getBoundingClientRect().width).toBe(box.clientWidth)
        }
    })
})
