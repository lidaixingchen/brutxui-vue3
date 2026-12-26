import { flushPromises, mount } from '@vue/test-utils'
import { nextTick, ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import Menu from './Menu.vue'
import MenuItem from './MenuItem.vue'
import SubMenu from './SubMenu.vue'

let wrapper: ReturnType<typeof mount> | null = null

afterEach(() => {
    if (wrapper) {
        wrapper.unmount()
        wrapper = null
    }
})

describe('Menu', () => {
    it('renders menu container with children', () => {
        wrapper = mount({
            components: { Menu, MenuItem, SubMenu },
            template: `
                <Menu default-active="1">
                    <MenuItem index="1">Item 1</MenuItem>
                    <MenuItem index="2" disabled>Item 2</MenuItem>
                    <SubMenu index="3" title="Sub 3">
                        <MenuItem index="3-1">Item 3-1</MenuItem>
                    </SubMenu>
                </Menu>
            `
        })
        expect(wrapper.find('[role="menubar"]').exists()).toBe(true)
        const items = wrapper.findAll('[role="menuitem"]')
        expect(items.length).toBeGreaterThanOrEqual(3)
    })

    it('declares the default vertical menubar orientation', () => {
        wrapper = mount({
            components: { Menu, MenuItem },
            template: '<Menu><MenuItem index="one">One</MenuItem></Menu>',
        })

        expect(wrapper.find('[role="menubar"]').attributes('aria-orientation')).toBe('vertical')
    })

    it('declares horizontal menubar orientation when configured', () => {
        wrapper = mount({
            components: { Menu, MenuItem },
            template: '<Menu mode="horizontal"><MenuItem index="one">One</MenuItem></Menu>',
        })

        expect(wrapper.find('[role="menubar"]').attributes('aria-orientation')).toBe('horizontal')
    })

    it('sets default active item and applies active classes', () => {
        wrapper = mount({
            components: { Menu, MenuItem },
            template: `
                <Menu default-active="2">
                    <MenuItem index="1">Item 1</MenuItem>
                    <MenuItem index="2">Item 2</MenuItem>
                </Menu>
            `
        })
        const items = wrapper.findAll('li')
        expect(items[0].classes()).not.toContain('bg-brutal-primary')
        expect(items[1].classes()).toContain('bg-brutal-primary')
        expect(items[1].attributes('aria-current')).toBe('true')
    })

    it('updates selection on item click', async () => {
        wrapper = mount({
            components: { Menu, MenuItem },
            template: `
                <Menu default-active="1">
                    <MenuItem index="1">Item 1</MenuItem>
                    <MenuItem index="2" id="target-item">Item 2</MenuItem>
                </Menu>
            `
        })
        const target = wrapper.find('#target-item')
        await target.trigger('click')
        await nextTick()
        expect(target.classes()).toContain('bg-brutal-primary')
        expect(wrapper.findAll('[aria-current="true"]').map(item => item.text())).toEqual(['Item 2'])
    })

    it('toggles submenu open state in vertical mode', async () => {
        wrapper = mount({
            components: { Menu, MenuItem, SubMenu },
            template: `
                <Menu default-active="1" mode="vertical">
                    <SubMenu index="sub1" title="SubMenu 1" id="sub-trigger">
                        <MenuItem index="sub1-1" id="sub-item">Sub Item 1-1</MenuItem>
                    </SubMenu>
                </Menu>
            `
        }, {
            attachTo: document.body
        })
        const subTrigger = wrapper.find('#sub-trigger [role="menuitem"]')
        expect(wrapper.find('#sub-item').isVisible()).toBe(false)
        
        await subTrigger.trigger('click')
        await nextTick()
        expect(wrapper.find('#sub-item').isVisible()).toBe(true)
        
        await subTrigger.trigger('click')
        await nextTick()
        expect(wrapper.find('#sub-item').isVisible()).toBe(false)
    })

    it('keeps horizontal submenu open on mouse leave and closes on outside click', async () => {
        wrapper = mount({
            components: { Menu, MenuItem, SubMenu },
            template: `
                <Menu mode="horizontal">
                    <SubMenu index="sub1" title="SubMenu 1" id="sub-trigger">
                        <MenuItem index="sub1-1" id="sub-item">Sub Item 1-1</MenuItem>
                    </SubMenu>
                </Menu>
            `
        }, {
            attachTo: document.body
        })
        const subTrigger = wrapper.find('#sub-trigger [role="menuitem"]')

        // 初始收起：水平面板为条件渲染，收起时子项不在 DOM 中
        expect(wrapper.find('#sub-item').exists()).toBe(false)

        // 点击 trigger 固定打开
        await subTrigger.trigger('click')
        await nextTick()
        expect(wrapper.find('#sub-item').exists()).toBe(true)

        // 鼠标移出后仍保持展开（点击固定不因悬停丢失而收起）
        await wrapper.find('#sub-trigger').trigger('mouseleave')
        await nextTick()
        expect(wrapper.find('#sub-item').exists()).toBe(true)

        // 点击面板外部后收起
        document.dispatchEvent(new MouseEvent('click'))
        await nextTick()
        expect(wrapper.find('#sub-item').exists()).toBe(false)
    })

    it('collapses horizontal submenu when trigger is clicked again', async () => {
        wrapper = mount({
            components: { Menu, MenuItem, SubMenu },
            template: `
                <Menu mode="horizontal">
                    <SubMenu index="sub1" title="SubMenu 1" id="sub-trigger">
                        <MenuItem index="sub1-1" id="sub-item">Sub Item 1-1</MenuItem>
                    </SubMenu>
                </Menu>
            `
        }, {
            attachTo: document.body
        })
        const subTrigger = wrapper.find('#sub-trigger [role="menuitem"]')

        await subTrigger.trigger('click')
        await nextTick()
        expect(wrapper.find('#sub-item').exists()).toBe(true)

        // 再次点击 trigger 可收起
        await subTrigger.trigger('click')
        await nextTick()
        expect(wrapper.find('#sub-item').exists()).toBe(false)
    })

    it('collapses horizontal submenu when a menu item inside the panel is selected', async () => {
        wrapper = mount({
            components: { Menu, MenuItem, SubMenu },
            template: `
                <Menu mode="horizontal">
                    <SubMenu index="sub1" title="SubMenu 1" id="sub-trigger">
                        <MenuItem index="sub1-1" id="sub-item">Sub Item 1-1</MenuItem>
                    </SubMenu>
                </Menu>
            `
        }, {
            attachTo: document.body
        })
        const subTrigger = wrapper.find('#sub-trigger [role="menuitem"]')

        await subTrigger.trigger('click')
        await nextTick()
        expect(wrapper.find('#sub-item').exists()).toBe(true)

        // 点击面板内的 MenuItem 后自动收起（点击发生在 rootRef 内，依赖 notifyItemSelected）
        await wrapper.find('#sub-item').trigger('click')
        await nextTick()
        expect(wrapper.find('#sub-item').exists()).toBe(false)
    })

    it('collapses horizontal submenu on Escape key', async () => {
        wrapper = mount({
            components: { Menu, MenuItem, SubMenu },
            template: `
                <Menu mode="horizontal">
                    <SubMenu index="sub1" title="SubMenu 1" id="sub-trigger">
                        <MenuItem index="sub1-1" id="sub-item">Sub Item 1-1</MenuItem>
                    </SubMenu>
                </Menu>
            `
        }, {
            attachTo: document.body
        })
        const subTrigger = wrapper.find('#sub-trigger [role="menuitem"]')

        await subTrigger.trigger('click')
        await nextTick()
        expect(wrapper.find('#sub-item').exists()).toBe(true)

        // 打开状态下按 Escape 收起
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
        await nextTick()
        expect(wrapper.find('#sub-item').exists()).toBe(false)
    })

    it('propagates child active state to SubMenu header', async () => {
        wrapper = mount({
            components: { Menu, MenuItem, SubMenu },
            template: `
                <Menu default-active="sub1-1" mode="vertical">
                    <SubMenu index="sub1" title="SubMenu 1" id="sub-trigger">
                        <MenuItem index="sub1-1">Sub Item 1-1</MenuItem>
                    </SubMenu>
                </Menu>
            `
        }, {
            attachTo: document.body
        })
        await nextTick()
        await nextTick()
        
        const subHeader = wrapper.find('#sub-trigger > div')
        expect(subHeader.classes()).toContain('bg-brutal-primary')
    })

    it('updates registration when MenuItem index changes dynamically', async () => {
        const dynamicIndex = ref('dynamic-1')
        wrapper = mount({
            components: { Menu, MenuItem },
            setup() {
                return { dynamicIndex }
            },
            template: `
                <Menu default-active="dynamic-2">
                    <MenuItem :index="dynamicIndex" id="dyn-item">Dynamic Item</MenuItem>
                </Menu>
            `
        })

        const item = wrapper.find('#dyn-item')
        expect(item.classes()).not.toContain('bg-brutal-primary')

        dynamicIndex.value = 'dynamic-2'
        await nextTick()
        expect(item.classes()).toContain('bg-brutal-primary')
    })

    it('keeps the last active menu item when navigation fails', async () => {
        const push = vi.fn()
            .mockRejectedValueOnce(new Error('Navigation rejected'))
            .mockResolvedValueOnce(new Error('Navigation cancelled'))
            .mockResolvedValueOnce(undefined)
        wrapper = mount({
            components: { Menu, MenuItem },
            template: `
                <Menu router default-active="/home">
                    <MenuItem index="/home" id="home">Home</MenuItem>
                    <MenuItem index="admin" id="admin" route="/admin">Admin</MenuItem>
                </Menu>
            `,
        }, { global: { config: { globalProperties: { $router: { push } } } } })
        const home = wrapper.get('#home')
        const admin = wrapper.get('#admin')

        for (const failedAttempt of [1, 2]) {
            await admin.trigger('click')
            await flushPromises()
            expect(push).toHaveBeenNthCalledWith(failedAttempt, '/admin')
            expect(home.classes()).toContain('bg-brutal-primary')
            expect(admin.classes()).not.toContain('bg-brutal-primary')
        }

        await admin.trigger('click')
        await flushPromises()
        expect(admin.classes()).toContain('bg-brutal-primary')
        expect(wrapper.getComponent(Menu).emitted('select')).toEqual([['admin'], ['admin'], ['admin']])
    })

    it('disregards navigation results superseded by a later selection or default-active update', async () => {
        let completeEarlier!: () => void
        let completeLater!: () => void
        let completeSuperseded!: () => void
        const push = vi.fn()
            .mockReturnValueOnce(new Promise<void>(resolve => { completeEarlier = resolve }))
            .mockReturnValueOnce(new Promise<void>(resolve => { completeLater = resolve }))
            .mockReturnValueOnce(new Promise<void>(resolve => { completeSuperseded = resolve }))
        const defaultActive = ref('/home')
        wrapper = mount({
            components: { Menu, MenuItem },
            setup: () => ({ defaultActive }),
            template: `
                <Menu router :default-active="defaultActive">
                    <MenuItem index="/home" id="home">Home</MenuItem>
                    <MenuItem index="/admin" id="admin">Admin</MenuItem>
                    <MenuItem index="/help" id="help">Help</MenuItem>
                </Menu>
            `,
        }, { global: { config: { globalProperties: { $router: { push } } } } })
        const home = wrapper.get('#home')
        const admin = wrapper.get('#admin')
        const help = wrapper.get('#help')

        await admin.trigger('click')
        await help.trigger('click')
        expect(home.classes()).toContain('bg-brutal-primary')
        completeLater()
        await flushPromises()
        completeEarlier()
        await flushPromises()
        expect(help.classes()).toContain('bg-brutal-primary')

        await admin.trigger('click')
        defaultActive.value = '/help'
        await nextTick()
        completeSuperseded()
        await flushPromises()
        expect(help.classes()).toContain('bg-brutal-primary')
        expect(admin.classes()).not.toContain('bg-brutal-primary')
    })

    it('highlights the current index of the item that initiated navigation', async () => {
        let completeNavigation!: () => void
        const push = vi.fn(() => new Promise<void>(resolve => { completeNavigation = resolve }))
        const index = ref('/admin')
        wrapper = mount({
            components: { Menu, MenuItem },
            setup: () => ({ index }),
            template: `
                <Menu router default-active="/home">
                    <MenuItem index="/home" id="home">Home</MenuItem>
                    <MenuItem :index="index" id="selected">Admin</MenuItem>
                    <MenuItem v-if="index !== '/admin'" index="/admin" id="replacement">Other admin item</MenuItem>
                </Menu>
            `,
        }, { global: { config: { globalProperties: { $router: { push } } } } })

        const selected = wrapper.get('#selected')
        await selected.trigger('click')
        expect(push).toHaveBeenCalledWith('/admin')
        expect(wrapper.get('#home').classes()).toContain('bg-brutal-primary')

        index.value = '/settings'
        completeNavigation()
        await flushPromises()
        expect(wrapper.get('#selected').element).toBe(selected.element)
        expect(selected.classes()).toContain('bg-brutal-primary')
        expect(wrapper.get('#replacement').classes()).not.toContain('bg-brutal-primary')
        expect(wrapper.getComponent(Menu).emitted('select')).toEqual([['/admin']])
    })

    it('ignores successful navigation after the initiating item unmounts', async () => {
        let completeNavigation!: () => void
        const push = vi.fn(() => new Promise<void>(resolve => { completeNavigation = resolve }))
        const showingOriginal = ref(true)
        wrapper = mount({
            components: { Menu, MenuItem },
            setup: () => ({ showingOriginal }),
            template: `
                <Menu router default-active="/home">
                    <MenuItem index="/home" id="home">Home</MenuItem>
                    <MenuItem v-if="showingOriginal" index="/admin" id="original">Admin</MenuItem>
                    <MenuItem v-else index="/admin" id="replacement">New admin entry</MenuItem>
                </Menu>
            `,
        }, { global: { config: { globalProperties: { $router: { push } } } } })

        await wrapper.get('#original').trigger('click')
        showingOriginal.value = false
        await nextTick()
        expect(wrapper.find('#original').exists()).toBe(false)
        completeNavigation()
        await flushPromises()

        expect(wrapper.get('#home').classes()).toContain('bg-brutal-primary')
        expect(wrapper.get('#replacement').classes()).not.toContain('bg-brutal-primary')
    })

    it.each(['success', 'failure', 'external update'])('closes a horizontal submenu when navigation settles (%s)', async (result) => {
        let settleNavigation!: () => void
        const push = vi.fn(() => new Promise<void>((resolve, reject) => {
            settleNavigation = result === 'failure' ? () => reject(new Error('Navigation rejected')) : resolve
        }))
        const defaultActive = ref('/home')
        wrapper = mount({
            components: { Menu, MenuItem, SubMenu },
            setup: () => ({ defaultActive }),
            template: `
                <Menu router mode="horizontal" :default-active="defaultActive">
                    <MenuItem index="/home" id="home">Home</MenuItem>
                    <MenuItem index="/help" id="help">Help</MenuItem>
                    <SubMenu index="admin" title="Administration" id="admin">
                        <MenuItem index="/admin/settings" id="settings">Settings</MenuItem>
                    </SubMenu>
                </Menu>
            `,
        }, {
            attachTo: document.body,
            global: { config: { globalProperties: { $router: { push } } } },
        })

        const trigger = wrapper.get('#admin [aria-haspopup]')
        await trigger.trigger('click')
        await wrapper.get('#settings').trigger('click')
        expect(trigger.attributes('aria-expanded')).toBe('true')
        expect(wrapper.get('#home').classes()).toContain('bg-brutal-primary')
        if (result === 'external update') defaultActive.value = '/help'

        settleNavigation()
        await flushPromises()
        expect(trigger.attributes('aria-expanded')).toBe('false')
        expect(wrapper.get('#home').classes().includes('bg-brutal-primary')).toBe(result === 'failure')
        expect(wrapper.get('#help').classes().includes('bg-brutal-primary')).toBe(result === 'external update')

        await trigger.trigger('click')
        expect(wrapper.get('#settings').classes().includes('bg-brutal-primary')).toBe(result === 'success')
    })

    it('migrates activeIndex when active MenuItem index changes dynamically', async () => {
        const itemIndex = ref('old-key')
        wrapper = mount({
            components: { Menu, MenuItem },
            setup() {
                return { itemIndex }
            },
            template: `
                <Menu default-active="old-key">
                    <MenuItem :index="itemIndex" id="test-item">Item</MenuItem>
                </Menu>
            `
        })

        const item = wrapper.find('#test-item')
        expect(item.classes()).toContain('bg-brutal-primary')

        itemIndex.value = 'new-key'
        await nextTick()
        expect(item.classes()).toContain('bg-brutal-primary')
    })
})
