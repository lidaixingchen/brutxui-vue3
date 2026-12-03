import { describe, it, expect, vi } from 'vitest'
import { renderToString } from '@vue/server-renderer'
import { computed, createSSRApp, defineComponent, h, isReadonly, markRaw, nextTick, reactive, ref, shallowReadonly } from 'vue'
import { mount } from '@vue/test-utils'
import { LOCALE_INJECTION_KEY, useLocale, provideLocale } from './useLocale'
import { mergeLocale } from '../locales'
import { zhCN } from '../locales/zh-CN'
import { en } from '../locales/en'
import type { Locale } from '../locales/types'

describe('useLocale', () => {
    it('falls back to zhCN when no provider is present', () => {
        const wrapper = mount(defineComponent({
            setup() {
                const { t } = useLocale()
                return { t }
            },
            template: '<div/>',
        }))
        expect(wrapper.vm.t('combobox.placeholder')).toBe(zhCN.combobox.placeholder)
    })

    it('t() finds nested keys', () => {
        const wrapper = mount(defineComponent({
            setup() {
                const { t } = useLocale()
                return { t }
            },
            template: '<div/>',
        }))
        expect(wrapper.vm.t('combobox.searchPlaceholder')).toBe(zhCN.combobox.searchPlaceholder)
    })

    it('t() returns path when key is not found anywhere', () => {
        const wrapper = mount(defineComponent({
            setup() {
                const { t } = useLocale()
                return { t }
            },
            template: '<div/>',
        }))
        expect(wrapper.vm.t('nonexistent.key.path')).toBe('nonexistent.key.path')
    })

    it('provideLocale and useLocale work together', () => {
        // 测试父子组件场景
        const Child = defineComponent({
            setup() {
                const { t, locale } = useLocale()
                return { t, locale }
            },
            template: '<div>{{ t("combobox.placeholder") }}</div>',
        })

        const Parent = defineComponent({
            components: { Child },
            setup() {
                provideLocale(en)
            },
            template: '<Child />',
        })

        const wrapper = mount(Parent)
        const child = wrapper.findComponent(Child)
        expect(child.vm.t('combobox.placeholder')).toBe(en.combobox.placeholder)
    })

    it.each([
        ['default', undefined],
        ['plain', mergeLocale(en, {})],
        ['reactive', reactive(mergeLocale(en, {}))],
        ['frozen root', Object.freeze(mergeLocale(en, {}))],
        ['raw root', markRaw(mergeLocale(en, {}))],
        ['raw child', { ...en, avatar: markRaw({ ...en.avatar }) }],
        ['shallow readonly root', shallowReadonly(reactive(mergeLocale(en, {})))],
    ] as const)('protects the %s locale shared by SSR apps', async (_source, locale) => {
        const source = locale ?? zhCN
        const original = source.avatar.statusOnline
        const Writer = defineComponent({
            setup() {
                const { locale: activeLocale, t } = useLocale()
                Reflect.set(activeLocale.value.avatar, 'statusOnline', 'request override')
                return () => h('span', t('avatar.statusOnline'))
            },
        })
        const Reader = defineComponent({
            setup() {
                const { t } = useLocale()
                return () => h('span', t('avatar.statusOnline'))
            },
        })
        const writer = createSSRApp(Writer)
        const reader = createSSRApp(Reader)
        if (locale) {
            writer.provide(LOCALE_INJECTION_KEY, locale)
            reader.provide(LOCALE_INJECTION_KEY, locale)
        }
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

        try {
            const writerMarkup = await renderToString(writer)
            expect(await renderToString(reader)).toBe(`<span>${original}</span>`)
            expect(writerMarkup).toBe(`<span>${original}</span>`)
            expect(reader.runWithContext(() => isReadonly(useLocale().locale.value.avatar))).toBe(true)
            expect(warn).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('target is readonly'), expect.any(Object))
        } finally {
            warn.mockRestore()
            source.avatar.statusOnline = original
        }
    })

    it('reflects owner updates through the readonly locale and translation', async () => {
        const ownerLocale = ref(mergeLocale(en, {}))
        const Reader = defineComponent({
            setup() {
                const { locale, t } = useLocale()
                return () => `${locale.value.avatar.statusOnline} / ${t('avatar.statusOnline')}`
            },
        })
        const wrapper = mount(defineComponent({
            setup() {
                provideLocale(computed(() => ownerLocale.value))
                return () => h(Reader)
            },
        }))

        expect(wrapper.text()).toBe(`${en.avatar.statusOnline} / ${en.avatar.statusOnline}`)
        ownerLocale.value.avatar.statusOnline = 'Available'
        await nextTick()
        expect(wrapper.text()).toBe('Available / Available')
        ownerLocale.value = zhCN
        await nextTick()
        expect(wrapper.text()).toBe(`${zhCN.avatar.statusOnline} / ${zhCN.avatar.statusOnline}`)
    })

    it('copies a readonly locale with separately reactive branches for customization', async () => {
        const avatar = reactive({ ...en.avatar })
        const months = reactive([...en.datePicker.months])
        const ownerLocale = { ...en, avatar, datePicker: { ...en.datePicker, months } }
        const Reader = defineComponent({
            setup() {
                const { locale, t } = useLocale()
                const calendarMonths = locale.value.datePicker.months
                expect(isReadonly(calendarMonths)).toBe(true)
                expect(Array.isArray(calendarMonths)).toBe(true)
                expect([...calendarMonths]).toEqual(en.datePicker.months)
                expect(Object.keys(calendarMonths)).toEqual(Object.keys(en.datePicker.months))

                const customLocale = mergeLocale(locale.value, { avatar: { statusOnline: 'Available' } })
                expect(customLocale.avatar.statusOnline).toBe('Available')
                expect(customLocale.datePicker.months).toEqual(en.datePicker.months)
                expect(customLocale.datePicker.months).not.toBe(calendarMonths)
                return () => `${locale.value.avatar.statusOnline} / ${t('avatar.statusOnline')} / ${calendarMonths[0]}`
            },
        })
        const wrapper = mount(defineComponent({
            setup() {
                provideLocale(ownerLocale)
                return () => h(Reader)
            },
        }))

        expect(wrapper.text()).toBe(`${en.avatar.statusOnline} / ${en.avatar.statusOnline} / ${en.datePicker.months[0]}`)
        avatar.statusOnline = 'Owner update'
        months[0] = 'First month'
        await nextTick()
        expect(wrapper.text()).toBe('Owner update / Owner update / First month')
    })

    it('provideLocale with fallback works in parent-child', () => {
        const customFallback = {
            combobox: {
                placeholder: 'Custom Confirm',
            },
        } as Partial<Locale>

        const Child = defineComponent({
            setup() {
                const { t } = useLocale()
                return { t }
            },
            template: '<div/>',
        })

        const Parent = defineComponent({
            components: { Child },
            setup() {
                provideLocale({
                    locale: {} as Locale,
                    fallbackLocale: customFallback,
                })
            },
            template: '<Child />',
        })

        const wrapper = mount(Parent)
        const child = wrapper.findComponent(Child)
        expect(child.vm.t('combobox.placeholder')).toBe('Custom Confirm')
    })

    it('resolves the same fallback for both local provider forms and updates reactive locales', async () => {
        const activeLocale = ref({} as Locale)
        const parentFallback = ref<Partial<Locale>>({ combobox: en.combobox })
        const localFallback = ref<Partial<Locale>>({})
        const Reader = defineComponent({
            setup() {
                const { t } = useLocale()
                return () => h('p', t('combobox.placeholder'))
            },
        })
        const children = [
            () => provideLocale(activeLocale),
            () => provideLocale({ locale: activeLocale }),
            () => provideLocale({ locale: activeLocale, fallbackLocale: localFallback }),
        ].map(provide => defineComponent({
            setup() {
                provide()
                return () => h(Reader)
            },
        }))
        const wrapper = mount(defineComponent({
            setup() {
                provideLocale({ locale: {} as Locale, fallbackLocale: parentFallback })
                return () => h('div', [h(Reader), ...children.map(child => h(child))])
            },
        }))
        const read = () => wrapper.findAll('p').map(node => node.text())
        const builtin = zhCN.combobox.placeholder
        try {
            expect(read()).toEqual([en.combobox.placeholder, builtin, builtin, builtin])
            parentFallback.value = { combobox: { ...en.combobox, placeholder: 'Parent update' } }
            localFallback.value = { combobox: { ...en.combobox, placeholder: 'Local update' } }
            await nextTick()
            expect(read()).toEqual(['Parent update', builtin, builtin, 'Local update'])
            activeLocale.value = en
            await nextTick()
            expect(read()).toEqual(['Parent update', ...Array<string>(3).fill(en.combobox.placeholder)])
        } finally {
            wrapper.unmount()
        }
    })

})
