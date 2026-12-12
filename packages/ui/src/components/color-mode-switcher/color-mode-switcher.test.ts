import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import ColorModeSwitcher from './ColorModeSwitcher.vue'
import type { ColorMode } from '@/composables/useTheme'

// Mock useTheme composable
const mockColorMode = ref<ColorMode>('light')
const mockResolvedColorMode = ref<'light' | 'dark'>('light')
const mockApplyColorMode = vi.fn()

vi.mock('../../composables/useTheme', () => ({
    useTheme: () => ({
        colorMode: mockColorMode,
        resolvedColorMode: mockResolvedColorMode,
        applyColorMode: mockApplyColorMode,
    }),
}))

// Stub reka-ui Select components
const primitiveStub = {
    template: '<div><slot /></div>',
}

// SelectRoot 暴露 model-value 供断言下拉展示值
const selectStubs = {
    SelectRoot: {
        name: 'SelectRoot',
        props: ['modelValue'],
        template: '<div data-test="select-root" :data-model-value="String(modelValue)"><slot /></div>',
    },
    SelectValue: primitiveStub,
    SelectTrigger: primitiveStub,
    SelectContent: primitiveStub,
    SelectItem: primitiveStub,
}

describe('ColorModeSwitcher', () => {
    beforeEach(() => {
        mockColorMode.value = 'light'
        mockResolvedColorMode.value = 'light'
        mockApplyColorMode.mockClear()
    })

    it('renders in icon display mode by default', () => {
        const wrapper = mount(ColorModeSwitcher, {
            global: { stubs: selectStubs },
        })
        // Should render a button with icon and accessible name
        const btn = wrapper.find('button')
        expect(btn.exists()).toBe(true)
        expect(btn.attributes('aria-label')).toBeDefined()
        expect(btn.attributes('aria-label')).toContain('浅色')
    })

    it('renders in button display mode', () => {
        const wrapper = mount(ColorModeSwitcher, {
            props: { display: 'button' },
            global: { stubs: selectStubs },
        })
        expect(wrapper.find('button').exists()).toBe(true)
        expect(wrapper.text()).toContain('浅色')
    })

    it('renders in select display mode', () => {
        const wrapper = mount(ColorModeSwitcher, {
            props: { display: 'select' },
            global: { stubs: selectStubs },
        })
        // Select mode renders select trigger
        expect(wrapper.exists()).toBe(true)
    })

    it('calls applyColorMode on icon click', async () => {
        const wrapper = mount(ColorModeSwitcher, {
            props: { display: 'icon' },
            global: { stubs: selectStubs },
        })
        await wrapper.find('button').trigger('click')
        expect(mockApplyColorMode).toHaveBeenCalled()
    })

    it('cycles through modes excluding system when showSystem=false', async () => {
        mockColorMode.value = 'light'
        const wrapper = mount(ColorModeSwitcher, {
            props: { display: 'icon', showSystem: false },
            global: { stubs: selectStubs },
        })
        await wrapper.find('button').trigger('click')
        // With showSystem=false, only light/dark cycle
        expect(mockApplyColorMode).toHaveBeenCalledWith('dark')
    })

    it.each([
        ['icon', 'light', '浅色', 'dark', '深色'],
        ['icon', 'dark', '深色', 'light', '浅色'],
        ['button', 'light', '浅色', 'dark', '深色'],
        ['button', 'dark', '深色', 'light', '浅色'],
    ] as const)('cycles the %s from the resolved %s mode when system is hidden', async (display, current, currentLabel, next, nextLabel) => {
        mockColorMode.value = 'system'
        mockResolvedColorMode.value = current
        mockApplyColorMode.mockImplementationOnce((mode: 'light' | 'dark') => {
            mockColorMode.value = mode
            mockResolvedColorMode.value = mode
        })
        const wrapper = mount(ColorModeSwitcher, {
            props: { display, showSystem: false },
            global: { stubs: selectStubs },
        })
        const button = wrapper.get('button')
        expect(display === 'icon' ? button.attributes('aria-label') : button.text()).toContain(currentLabel)
        expect(mockApplyColorMode).not.toHaveBeenCalled()
        await button.trigger('click')
        expect(mockApplyColorMode).toHaveBeenCalledExactlyOnceWith(next)
        expect(display === 'icon' ? button.attributes('aria-label') : button.text()).toContain(nextLabel)
    })

    it('normalizes select model-value when colorMode is system but system is hidden', () => {
        mockColorMode.value = 'system'
        const wrapper = mount(ColorModeSwitcher, {
            props: { display: 'select', showSystem: false },
            global: { stubs: selectStubs },
        })
        const root = wrapper.find('[data-test="select-root"]')
        expect(root.attributes('data-model-value')).toBe('light')
    })

    it('shows resolved dark theme when colorMode is system but system is hidden', () => {
        mockColorMode.value = 'system'
        mockResolvedColorMode.value = 'dark'
        const wrapper = mount(ColorModeSwitcher, {
            props: { display: 'select', showSystem: false },
            global: { stubs: selectStubs },
        })
        const root = wrapper.find('[data-test="select-root"]')
        // 边界状态回退展示为实际亮暗（暗色），避免"页面为暗色而下拉框显示浅色"的感知偏差
        expect(root.attributes('data-model-value')).toBe('dark')
    })

    it('rejects programmatic system value when system is hidden', async () => {
        const wrapper = mount(ColorModeSwitcher, {
            props: { display: 'select', showSystem: false },
            global: { stubs: selectStubs },
        })
        const selectRoot = wrapper.findComponent({ name: 'SelectRoot' })
        selectRoot.vm.$emit('update:modelValue', 'system')
        expect(mockApplyColorMode).not.toHaveBeenCalled()
        selectRoot.vm.$emit('update:modelValue', 'dark')
        expect(mockApplyColorMode).toHaveBeenCalledWith('dark')
    })
})
