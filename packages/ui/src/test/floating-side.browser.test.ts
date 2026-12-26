import { afterEach, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import { h, ref } from 'vue'
import { DropdownMenuRoot, DropdownMenuTrigger, TooltipRoot, TooltipTrigger } from 'reka-ui'
import { Button } from '@/components/button'
import { DropdownMenuContent, DropdownMenuItem } from '@/components/dropdown-menu'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/popover'
import { TooltipContent, TooltipProvider } from '@/components/tooltip'
import { mount } from './browser-mount'
import '../../dist/styles.css'

const NARROW_WIDTH = 320
const WIDE_WIDTH = 1920
const HEIGHT = 640
const ANCHOR_WIDTH = '52vw'
const MESSAGE = '将当前查看的筛选条件保存到项目，供其他成员随时使用。'
const surfaces = ['tooltip', 'popover', 'dropdown'] as const
type Surface = typeof surfaces[number]
let unmount: (() => void) | undefined

afterEach(() => {
    unmount?.()
    unmount = undefined
})

function openSurface(surface: Surface, side: 'left' | 'right') {
    const avoidCollisions = ref<boolean>()
    const trigger = () => h(Button, { 'data-anchor': '', style: { width: ANCHOR_WIDTH } }, () => '筛选')
    const renderSurface = () => {
        const collision = avoidCollisions.value === undefined ? {} : { avoidCollisions: avoidCollisions.value }
        const position = { side, ...collision }
        const marker = { 'data-panel': '' }
        if (surface === 'tooltip') {
            return h(TooltipProvider, { content: { side } }, () => h(TooltipRoot, { open: true }, () => [
                h(TooltipTrigger, { asChild: true }, trigger),
                h(TooltipContent, { ...marker, ...collision }, () => MESSAGE),
            ]))
        }
        if (surface === 'popover') {
            return h(Popover, { open: true }, () => [
                h(PopoverTrigger, { asChild: true }, trigger),
                h(PopoverContent, { ...marker, ...position }, () => MESSAGE),
            ])
        }
        return h(DropdownMenuRoot, { open: true }, () => [
            h(DropdownMenuTrigger, { asChild: true }, trigger),
            h(DropdownMenuContent, { ...marker, ...position }, () => h(DropdownMenuItem, {}, () => MESSAGE)),
        ])
    }
    const wrapper = mount({
        render: () => h('div', { style: { position: 'fixed', inset: 0, display: 'grid', placeItems: 'center' } }, [renderSurface()]),
    })
    unmount = wrapper.unmount
    return {
        avoidCollisions,
        content: () => document.querySelector<HTMLElement>('[data-panel]'),
        anchor: () => document.querySelector<HTMLElement>('[data-anchor]')!,
    }
}

describe.each(surfaces)('%s 横向定位', surface => {
    it.each(['left', 'right'] as const)('两边都放不下时改用垂直空间，放宽后恢复 %s', async side => {
        await page.viewport(NARROW_WIDTH, HEIGHT)
        const { content, anchor } = openSurface(surface, side)
        await expect.poll(() => content()?.dataset.side).toMatch(/^(top|bottom)$/)
        await expect.poll(() => {
            const rect = content()!.getBoundingClientRect()
            const button = anchor().getBoundingClientRect()
            return rect.width > 0 && rect.left >= 0 && rect.right <= NARROW_WIDTH
                && (rect.top >= button.bottom || rect.bottom <= button.top)
        }).toBe(true)
        await page.viewport(WIDE_WIDTH, HEIGHT)
        await expect.poll(() => content()?.dataset.side).toBe(side)
    })

    it.each(['left', 'right'] as const)('避让参数从默认切换为固定 %s 后可恢复', async side => {
        await page.viewport(NARROW_WIDTH, HEIGHT)
        const { content, avoidCollisions } = openSurface(surface, side)
        await expect.poll(() => content()?.dataset.side).toMatch(/^(top|bottom)$/)
        avoidCollisions.value = false
        await expect.poll(() => content()?.dataset.side).toBe(side)
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        expect(content()?.dataset.side).toBe(side)
        avoidCollisions.value = undefined
        await expect.poll(() => content()?.dataset.side).toMatch(/^(top|bottom)$/)
    })
})
