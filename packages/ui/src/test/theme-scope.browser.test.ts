import { afterEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { createApp, defineComponent, h, nextTick, ref, shallowRef, type CSSProperties } from 'vue'
import { PopoverRoot, PopoverTrigger } from 'reka-ui'
import { mount } from '@/test/browser-mount'
import { BASE_THEME, THEME_PRESETS } from '../../../shared/src/design-tokens'
import Button from '../components/button/Button.vue'
import PopoverContent from '../components/popover/PopoverContent.vue'
import { provideTheme, useTheme, type UseThemeReturn } from '../composables/useTheme'
import { BrutxUIPlugin } from '../plugin'
import '../../dist/styles.css'
import cliStyles from '../../../cli/src/styles/brutalist.css?raw'

const CUSTOM_BACKGROUND = '#123456'
const CUSTOM_PRIMARY = '#654321'

let wrapper: ReturnType<typeof mount> | undefined
let rootWasDark = false
let cliHost: HTMLElement | undefined

afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
    cliHost?.remove()
    cliHost = undefined
    document.documentElement.classList.toggle('dark', rootWasDark)
})

function cssColor(value: string | undefined): string {
    const style = document.createElement('span').style
    style.color = value ?? ''
    return style.color
}

function findSurface(root: HTMLElement, id: string): HTMLElement {
    const surface = root.querySelector<HTMLElement>(`[data-theme-surface="${id}"]`)
    if (!surface) throw new Error(`Missing theme surface: ${id}`)
    return surface
}

describe('scoped theme color utilities', () => {
    it('resolves root dark mode, local dark scopes, presets, and live token updates', () => {
        rootWasDark = document.documentElement.classList.contains('dark')
        document.documentElement.classList.add('dark')
        wrapper = mount({
            render: () => h('main', [
                h('div', { class: 'bg-brutal-bg', 'data-theme-surface': 'root-dark' }),
                h('div', { style: { backgroundColor: 'var(--brutal-bg)' }, 'data-theme-surface': 'root-dark-token' }),
            ]),
        })

        const root = wrapper.element as HTMLElement
        const rootDark = findSurface(root, 'root-dark')
        expect(getComputedStyle(document.documentElement).getPropertyValue('--brutal-bg').trim()).toBe(BASE_THEME.dark.bg)
        expect(getComputedStyle(rootDark).backgroundColor).toBe(getComputedStyle(findSurface(root, 'root-dark-token')).backgroundColor)

        wrapper.unmount()
        wrapper = undefined
        document.documentElement.classList.remove('dark')

        wrapper = mount({
            render: () => h('main', [
                h('section', { class: 'dark', 'data-theme-scope': 'dark' }, [
                    h('div', { class: 'bg-brutal-bg', 'data-theme-surface': 'local-dark' }),
                    h('div', { style: { backgroundColor: 'var(--brutal-bg)' }, 'data-theme-surface': 'local-dark-token' }),
                ]),
                h('section', { class: 'theme-pastel', 'data-theme-scope': 'pastel' }, [
                    h('div', { class: 'bg-brutal-bg', 'data-theme-surface': 'pastel' }),
                    h('div', { style: { backgroundColor: 'var(--brutal-bg)' }, 'data-theme-surface': 'pastel-bg-token' }),
                    h('div', { class: 'bg-brutal-primary', 'data-theme-surface': 'pastel-primary' }),
                    h('div', { style: { backgroundColor: 'var(--brutal-primary)' }, 'data-theme-surface': 'pastel-primary-token' }),
                    h('div', { class: 'bg-brutal-primary-subtle', 'data-theme-surface': 'pastel-primary-subtle' }),
                    h('div', { style: { backgroundColor: 'var(--brutal-primary-subtle)' }, 'data-theme-surface': 'pastel-subtle-token' }),
                ]),
                h('section', { class: 'theme-pastel dark', 'data-theme-scope': 'pastel-dark' }, [
                    h('div', { class: 'bg-brutal-bg', 'data-theme-surface': 'pastel-dark-bg' }),
                    h('div', { style: { backgroundColor: 'var(--brutal-bg)' }, 'data-theme-surface': 'pastel-dark-bg-token' }),
                    h('div', { class: 'bg-brutal-primary', 'data-theme-surface': 'pastel-dark-primary' }),
                    h('div', { style: { backgroundColor: 'var(--brutal-primary)' }, 'data-theme-surface': 'pastel-dark-primary-token' }),
                ]),
            ]),
        })

        const scopedRoot = wrapper.element as HTMLElement
        const darkScope = scopedRoot.querySelector<HTMLElement>('[data-theme-scope="dark"]')!
        const localDark = findSurface(scopedRoot, 'local-dark')
        expect(getComputedStyle(darkScope).getPropertyValue('--brutal-bg').trim()).toBe(BASE_THEME.dark.bg)
        expect(getComputedStyle(localDark).backgroundColor).toBe(getComputedStyle(findSurface(scopedRoot, 'local-dark-token')).backgroundColor)

        const pastelScope = scopedRoot.querySelector<HTMLElement>('[data-theme-scope="pastel"]')!
        const pastel = findSurface(scopedRoot, 'pastel')
        const pastelBgToken = findSurface(scopedRoot, 'pastel-bg-token')
        const pastelPrimary = findSurface(scopedRoot, 'pastel-primary')
        const pastelPrimaryToken = findSurface(scopedRoot, 'pastel-primary-token')
        const pastelPrimarySubtle = findSurface(scopedRoot, 'pastel-primary-subtle')
        const pastelSubtleToken = findSurface(scopedRoot, 'pastel-subtle-token')
        const pastelLightTokens = THEME_PRESETS.pastel.light
        expect(getComputedStyle(pastelScope).getPropertyValue('--brutal-bg').trim()).toBe(pastelLightTokens.bg)
        expect(getComputedStyle(pastel).backgroundColor).toBe(getComputedStyle(pastelBgToken).backgroundColor)
        expect(getComputedStyle(pastelPrimary).backgroundColor).toBe(getComputedStyle(pastelPrimaryToken).backgroundColor)
        expect(getComputedStyle(pastelPrimarySubtle).backgroundColor).toBe(getComputedStyle(pastelSubtleToken).backgroundColor)
        const initialSubtle = getComputedStyle(pastelPrimarySubtle).backgroundColor

        const pastelDarkScope = scopedRoot.querySelector<HTMLElement>('[data-theme-scope="pastel-dark"]')!
        const pastelDarkTokens = THEME_PRESETS.pastel.dark
        const pastelDarkBackground = findSurface(scopedRoot, 'pastel-dark-bg')
        const pastelDarkBackgroundToken = findSurface(scopedRoot, 'pastel-dark-bg-token')
        const pastelDarkPrimary = findSurface(scopedRoot, 'pastel-dark-primary')
        const pastelDarkPrimaryToken = findSurface(scopedRoot, 'pastel-dark-primary-token')
        expect(getComputedStyle(pastelDarkScope).getPropertyValue('--brutal-bg').trim()).toBe(pastelDarkTokens.bg)
        expect(getComputedStyle(pastelDarkBackground).backgroundColor).toBe(getComputedStyle(pastelDarkBackgroundToken).backgroundColor)
        expect(getComputedStyle(pastelDarkPrimary).backgroundColor).toBe(getComputedStyle(pastelDarkPrimaryToken).backgroundColor)

        pastelScope.style.setProperty('--brutal-bg', CUSTOM_BACKGROUND)
        expect(getComputedStyle(pastel).backgroundColor).toBe(getComputedStyle(pastelBgToken).backgroundColor)
        expect(getComputedStyle(pastelScope).getPropertyValue('--brutal-bg').trim()).toBe(CUSTOM_BACKGROUND)
        pastelScope.style.setProperty('--brutal-primary', CUSTOM_PRIMARY)
        expect(getComputedStyle(pastelPrimary).backgroundColor).toBe(getComputedStyle(pastelPrimaryToken).backgroundColor)
        const updatedSubtle = getComputedStyle(pastelPrimarySubtle).backgroundColor
        expect(updatedSubtle).toBe(getComputedStyle(pastelSubtleToken).backgroundColor)
        expect(updatedSubtle).not.toBe(initialSubtle)
        expect(getComputedStyle(pastelDarkScope).getPropertyValue('--brutal-primary-subtle')).toContain('color-mix')
    })
})

describe('scoped theme geometry utilities', () => {
    it('resolves root and preset border, radius, and shadow tokens on Button', () => {
        rootWasDark = document.documentElement.classList.contains('dark')
        document.documentElement.classList.remove('dark')
        wrapper = mount({
            render: () => h('main', [
                h(Button, { 'data-theme-surface': 'root-light' }, () => 'Root'),
                h('section', { class: 'dark' }, [
                    h(Button, { 'data-theme-surface': 'root-dark' }, () => 'Dark'),
                ]),
                ...(['pastel', 'mono', 'warm'] as const).map(name =>
                    h('section', { class: `theme-${name}` }, [
                        h(Button, { 'data-theme-surface': name }, () => name),
                    ]),
                ),
            ]),
        })

        const root = wrapper.element as HTMLElement
        const readGeometry = (id: string) => {
            const button = findSurface(root, id)
            const style = getComputedStyle(button)
            return {
                borderWidth: style.borderTopWidth,
                radius: style.borderTopLeftRadius,
                shadow: style.boxShadow,
            }
        }

        expect(['root-light', 'root-dark', 'pastel', 'mono', 'warm'].map(readGeometry)).toEqual([
            { borderWidth: '3px', radius: '0px', shadow: expect.stringContaining('4px 4px 0px 0px') },
            { borderWidth: '3px', radius: '0px', shadow: expect.stringContaining('4px 4px 0px 0px') },
            { borderWidth: '2px', radius: '8px', shadow: expect.stringContaining('3px 3px 0px 0px') },
            { borderWidth: '4px', radius: '0px', shadow: expect.stringContaining('5px 5px 0px 0px') },
            { borderWidth: '3px', radius: '4px', shadow: expect.stringContaining('4px 4px 0px 0px') },
        ])
    })

    it('applies live scope updates and Button-level token overrides', () => {
        rootWasDark = document.documentElement.classList.contains('dark')
        document.documentElement.classList.remove('dark')
        wrapper = mount({
            render: () => h('main', [
                h('section', { 'data-theme-scope': 'live' }, [
                    h(Button, { 'data-theme-surface': 'live' }, () => 'Live'),
                    h(Button, {
                        'data-theme-surface': 'component',
                        style: {
                            '--brutal-border-width': '5px',
                            '--brutal-radius': '20px',
                            '--brutal-shadow-offset-x': '12px',
                            '--brutal-shadow-offset-y': '6px',
                        } as CSSProperties,
                    }, () => 'Component override'),
                ]),
            ]),
        })

        const root = wrapper.element as HTMLElement
        const scope = root.querySelector<HTMLElement>('[data-theme-scope="live"]')!
        const liveButton = findSurface(root, 'live')
        const componentButton = findSurface(root, 'component')
        const readGeometry = (button: HTMLElement) => {
            const style = getComputedStyle(button)
            return {
                borderWidth: style.borderTopWidth,
                radius: style.borderTopLeftRadius,
                shadow: style.boxShadow,
            }
        }

        scope.style.setProperty('--brutal-border-width', '6px')
        scope.style.setProperty('--brutal-radius', '12px')
        scope.style.setProperty('--brutal-shadow-offset-x', '10px')
        scope.style.setProperty('--brutal-shadow-offset-y', '7px')

        expect([readGeometry(liveButton), readGeometry(componentButton)]).toEqual([
            { borderWidth: '6px', radius: '12px', shadow: expect.stringContaining('10px 7px 0px 0px') },
            { borderWidth: '5px', radius: '20px', shadow: expect.stringContaining('12px 6px 0px 0px') },
        ])
    })

    it('keeps the focus ring and token-driven shadow in the same box-shadow stack', async () => {
        rootWasDark = document.documentElement.classList.contains('dark')
        document.documentElement.classList.remove('dark')
        wrapper = mount({
            render: () => h('main', [
                h(Button, {
                    'data-theme-surface': 'focusable',
                    style: {
                        '--brutal-shadow-offset-x': '9px',
                        '--brutal-shadow-offset-y': '5px',
                        transition: 'none',
                    } as CSSProperties,
                }, () => 'Focus me'),
            ]),
        })

        const button = findSurface(wrapper.element as HTMLElement, 'focusable')
        await userEvent.unhover(button)
        await userEvent.tab()
        button.focus()

        expect(document.activeElement).toBe(button)
        expect(button.matches(':focus-visible')).toBe(true)
        const focusedShadow = getComputedStyle(button).boxShadow
        expect(focusedShadow).toContain('9px 5px 0px 0px')
        expect(focusedShadow).toContain('0px 0px 0px 4px')
    })

    it('resolves CLI stylesheet geometry without UI stylesheet rules', async () => {
        cliHost = document.createElement('div')
        document.body.append(cliHost)
        const shadowRoot = cliHost.attachShadow({ mode: 'open' })
        const stylesheet = document.createElement('style')
        stylesheet.textContent = cliStyles
        const scope = document.createElement('section')
        scope.className = 'theme-pastel'
        const surface = document.createElement('div')
        surface.className = 'border-3 border-brutal rounded-brutal shadow-brutal'
        surface.style.borderStyle = 'solid'
        scope.append(surface)
        shadowRoot.append(stylesheet, scope)

        const preset = THEME_PRESETS.pastel.light
        expect(getComputedStyle(surface).borderTopWidth).toBe(preset.borderWidth)
        expect(getComputedStyle(surface).borderTopLeftRadius).toBe(preset.radius)

        const overrides = { borderWidth: '5px', radius: '20px', shadowX: '12px', shadowY: '6px' }
        surface.style.setProperty('--brutal-border-width', overrides.borderWidth)
        surface.style.setProperty('--brutal-radius', overrides.radius)
        surface.style.setProperty('--brutal-shadow-offset-x', overrides.shadowX)
        surface.style.setProperty('--brutal-shadow-offset-y', overrides.shadowY)
        expect(getComputedStyle(surface).borderTopWidth).toBe(overrides.borderWidth)
        expect(getComputedStyle(surface).borderTopLeftRadius).toBe(overrides.radius)
        expect(getComputedStyle(surface).boxShadow).toContain(`${overrides.shadowX} ${overrides.shadowY} 0px 0px`)

        surface.style.width = '100px'
        surface.style.height = '40px'
        surface.classList.add('hover:shadow-brutal-lg')
        await userEvent.hover(surface)
        expect(getComputedStyle(surface).boxShadow).toContain('18px 9px 0px 0px')
        surface.classList.remove('hover:shadow-brutal-lg')
        surface.classList.add('data-[state=active]:shadow-brutal-sm')
        surface.dataset.state = 'active'
        expect(getComputedStyle(surface).boxShadow).toContain('6px 3px 0px 0px')

        const darkParent = document.createElement('div')
        darkParent.className = 'dark'
        shadowRoot.append(darkParent)
        darkParent.append(scope)
        const background = '--brutal-bg'
        expect(getComputedStyle(surface).getPropertyValue(background).trim()).toBe(THEME_PRESETS.pastel.dark.bg)

        scope.setAttribute('data-brutx-color-mode', 'light')
        expect(getComputedStyle(surface).getPropertyValue(background).trim()).toBe(THEME_PRESETS.pastel.light.bg)

        darkParent.classList.add('theme-pastel')
        const classic = document.createElement('section')
        classic.className = 'theme-classic bg-brutal-bg text-brutal-fg'
        classic.setAttribute('data-brutx-color-mode', 'light')
        darkParent.append(classic)
        classic.append(scope)
        scope.removeAttribute('data-brutx-color-mode')
        surface.classList.add('bg-brutal-bg', 'text-brutal-fg')
        expect(getComputedStyle(classic).backgroundColor).toBe(cssColor(BASE_THEME.light.bg))
        expect(getComputedStyle(classic).color).toBe(cssColor(BASE_THEME.light.fg))
        expect(getComputedStyle(surface).backgroundColor).toBe(cssColor(THEME_PRESETS.pastel.light.bg))
        expect(getComputedStyle(surface).color).toBe(cssColor(THEME_PRESETS.pastel.light.fg))

        classic.setAttribute('data-brutx-color-mode', 'dark')
        expect(getComputedStyle(classic).backgroundColor).toBe(cssColor(BASE_THEME.dark.bg))
        expect(getComputedStyle(surface).backgroundColor).toBe(cssColor(THEME_PRESETS.pastel.dark.bg))
        expect(getComputedStyle(surface).color).toBe(cssColor(THEME_PRESETS.pastel.dark.fg))

        scope.className = 'theme-warm'
        expect(getComputedStyle(surface).backgroundColor).toBe(cssColor(THEME_PRESETS.warm.dark.bg))
        classic.setAttribute('data-brutx-color-mode', 'light')
        expect(getComputedStyle(surface).backgroundColor).toBe(cssColor(THEME_PRESETS.warm.light.bg))
        surface.style.setProperty(background, CUSTOM_BACKGROUND)
        expect(getComputedStyle(surface).backgroundColor).toBe(cssColor(CUSTOM_BACKGROUND))
    })
})


describe('theme instance targets', () => {
    it('isolates a nested provider and a second app, including open portals under a dark document', async () => {
        const root = document.documentElement
        const stored = {
            theme: localStorage.getItem('brutx-theme'),
            mode: localStorage.getItem('brutx-color-mode'),
        }
        localStorage.setItem('brutx-theme', 'pastel')
        localStorage.setItem('brutx-color-mode', 'dark')
        const firstHost = document.body.appendChild(document.createElement('div'))
        const secondHost = document.body.appendChild(document.createElement('div'))
        const showInner = ref(true)
        const hostStage = ref<'initial' | 'different' | 'matching'>('initial')
        const radius = '--brutal-radius'
        const hostRadius = '11px'
        const themeRadius = '19px'
        const siteWidth = '200px'
        const matchingWidth = '230px'
        const hostClasses = { initial: 'layout', different: 'layout-changed theme-warm', matching: 'layout-matches theme-pastel' }
        const hostStyles = {
            initial: '',
            different: `width: ${siteWidth}; ${radius}: ${hostRadius} !important;`,
            matching: `width: ${matchingWidth}; ${radius}: ${themeRadius};`,
        }
        const portalAnchorSelector = '[data-theme-surface="inner-trigger"]'
        const portalSelector = '[data-theme-surface="inner-portal"]'
        let innerTheme!: UseThemeReturn
        const Inner = defineComponent({
            setup() {
                const target = shallowRef<HTMLElement | null>(null)
                innerTheme = provideTheme({ target, defaultTheme: 'classic', defaultColorMode: 'light' })
                return () => h('section', {
                    ref: target,
                    class: hostClasses[hostStage.value],
                    style: hostStyles[hostStage.value],
                    'data-theme-surface': 'inner-scope',
                }, [
                    h('div', { class: 'bg-brutal-bg text-brutal-fg', 'data-theme-surface': 'inner-colors' }),
                    h('div', { class: 'theme-pastel bg-brutal-bg text-brutal-fg', 'data-theme-surface': 'bare-pastel' }),
                    h('div', { class: 'theme-warm bg-brutal-bg text-brutal-fg', 'data-theme-surface': 'bare-warm' }),
                    h(Button, { 'data-theme-surface': 'inner', style: { transition: 'none' } }, () => 'Inner'),
                    h('code', { class: 'language-ts' }, [
                        h('span', { class: 'token comment', 'data-theme-surface': 'inner-comment' }, '// snippet'),
                    ]),
                    h(PopoverRoot, { open: true, modal: false }, () => [
                        h(PopoverTrigger, { 'data-theme-surface': 'inner-trigger' }, () => 'Trigger'),
                        h(PopoverContent, { 'data-theme-surface': 'inner-portal' }, () => 'Portal'),
                    ]),
                ])
            },
        })
        const First = defineComponent({
            setup() {
                useTheme()
                return () => h('main', [
                    h(Button, { 'data-theme-surface': 'outer' }, () => 'Outer'),
                    showInner.value && h(Inner),
                ])
            },
        })
        const Second = defineComponent({
            render: () => h(Button, { 'data-theme-surface': 'second' }, () => 'Second app'),
        })
        const first = createApp(First).use(BrutxUIPlugin)
        const second = createApp(Second).use(BrutxUIPlugin, {
            theme: { target: secondHost, defaultTheme: 'warm', defaultColorMode: 'dark' },
        })
        first.mount(firstHost)
        second.mount(secondHost)
        const readToken = (element: Element, name: string) => getComputedStyle(element).getPropertyValue(name).trim()
        const readBackground = (element: Element) => cssColor(readToken(element, '--brutal-bg'))
        const rootClasses = root.className
        const outer = findSurface(firstHost, 'outer')
        const inner = findSurface(firstHost, 'inner')
        const secondButton = findSurface(secondHost, 'second')
        const secondTheme = second.runWithContext(useTheme)
        try {
            const anchor = firstHost.querySelector(portalAnchorSelector)!
            const innerScope = findSurface(firstHost, 'inner-scope')
            const colors = findSurface(firstHost, 'inner-colors')
            const barePastel = findSurface(firstHost, 'bare-pastel')
            const bareWarm = findSurface(firstHost, 'bare-warm')
            const portal = () => document.querySelector<HTMLElement>(portalSelector)
            expect(readBackground(outer)).toBe(cssColor(THEME_PRESETS.pastel.dark.bg))
            expect(readBackground(inner)).toBe(cssColor(BASE_THEME.light.bg))
            expect(getComputedStyle(colors).backgroundColor).toBe(cssColor(BASE_THEME.light.bg))
            expect(getComputedStyle(colors).color).toBe(cssColor(BASE_THEME.light.fg))
            expect(getComputedStyle(barePastel).backgroundColor).toBe(cssColor(THEME_PRESETS.pastel.light.bg))
            expect(getComputedStyle(barePastel).color).toBe(cssColor(THEME_PRESETS.pastel.light.fg))
            expect(getComputedStyle(bareWarm).backgroundColor).toBe(cssColor(THEME_PRESETS.warm.light.bg))
            const comment = findSurface(firstHost, 'inner-comment')
            const lightCommentColor = getComputedStyle(comment).color
            expect(lightCommentColor).toBe('rgb(107, 114, 128)')
            expect(readToken(inner, radius)).toBe(BASE_THEME.light.radius)
            expect(readBackground(secondButton)).toBe(cssColor(THEME_PRESETS.warm.dark.bg))
            await expect.poll(() => portal() && readBackground(portal()!)).toBe(cssColor(BASE_THEME.light.bg))
            expect(portal()!.closest('[data-brutx-color-mode]')?.getAttribute('data-brutx-color-mode')).toBe('light')
            expect(portal()!.closest('.theme-classic')).not.toBeNull()
            expect(anchor.parentElement?.contains(portal())).toBe(false)

            innerTheme.setTheme('pastel')
            expect(readBackground(inner)).toBe(cssColor(THEME_PRESETS.pastel.light.bg))
            await expect.poll(() => getComputedStyle(portal()!).backgroundColor).toBe('rgb(250, 249, 246)')
            innerTheme.applyColorMode('dark')
            expect(readBackground(inner)).toBe(cssColor(THEME_PRESETS.pastel.dark.bg))
            expect(getComputedStyle(comment).color).toBe('rgb(156, 163, 175)')
            expect(getComputedStyle(barePastel).backgroundColor).toBe(cssColor(THEME_PRESETS.pastel.dark.bg))
            expect(getComputedStyle(bareWarm).backgroundColor).toBe(cssColor(THEME_PRESETS.warm.dark.bg))
            await expect.poll(() => portal()!.closest('[data-brutx-color-mode]')?.getAttribute('data-brutx-color-mode')).toBe('dark')
            innerTheme.setCustomVariable(radius, themeRadius)
            hostStage.value = 'different'
            await nextTick()
            await expect.poll(() => innerScope.className).toBe('layout-changed theme-pastel dark')
            expect(innerScope.style.width).toBe(siteWidth)
            secondTheme.applyColorMode('light')
            secondTheme.setTheme('mono')
            expect(getComputedStyle(inner).borderTopLeftRadius).toBe(themeRadius)
            await expect.poll(() => getComputedStyle(portal()!).borderTopLeftRadius).toBe(themeRadius)
            expect(getComputedStyle(portal()!).backgroundColor).toBe(cssColor(THEME_PRESETS.pastel.dark.bg))
            expect(getComputedStyle(portal()!).color).toBe(cssColor(THEME_PRESETS.pastel.dark.fg))
            expect(portal()!.closest('.theme-pastel')).not.toBeNull()
            expect(getComputedStyle(outer).borderTopLeftRadius).toBe(THEME_PRESETS.pastel.dark.radius)
            expect(readBackground(secondButton)).toBe(cssColor(THEME_PRESETS.mono.light.bg))
            expect(root.className).toBe(rootClasses)
            expect(localStorage.getItem('brutx-theme')).toBe('pastel')
            expect(localStorage.getItem('brutx-color-mode')).toBe('dark')

            hostStage.value = 'matching'
            await nextTick()
            await expect.poll(() => innerScope.className).toBe('layout-matches theme-pastel dark')
            expect(innerScope.style.width).toBe(matchingWidth)
            expect(getComputedStyle(portal()!).borderTopLeftRadius).toBe(themeRadius)

            showInner.value = false
            await nextTick()
            expect(portal()).toBeNull()
            expect(innerScope.className).toBe(hostClasses.matching)
            expect(innerScope.style.getPropertyValue(radius)).toBe(themeRadius)
            expect(innerScope.style.getPropertyPriority(radius)).toBe('')
            expect(innerScope.style.width).toBe(matchingWidth)
            expect(Object.hasOwn(innerScope, 'className')).toBe(false)
            expect(Object.hasOwn(innerScope.style, 'cssText')).toBe(false)
            expect(readBackground(outer)).toBe(cssColor(THEME_PRESETS.pastel.dark.bg))
        } finally {
            second.unmount()
            first.unmount()
            firstHost.remove()
            secondHost.remove()
            for (const [key, value] of [['brutx-theme', stored.theme], ['brutx-color-mode', stored.mode]] as const) {
                if (value === null) localStorage.removeItem(key)
                else localStorage.setItem(key, value)
            }
        }
        expect(secondHost.hasAttribute('data-brutx-color-mode')).toBe(false)
        expect(secondHost.classList.contains('theme-mono')).toBe(false)
    })

    it('reapplies overrides when a target ref changes and restores each target’s original styles', async () => {
        const first = document.body.appendChild(document.createElement('section'))
        const second = document.body.appendChild(document.createElement('section'))
        const radius = '--brutal-radius'
        first.className = 'theme-warm dark'
        first.style.setProperty(radius, '12px', 'important')
        second.className = 'theme-mono'
        const target = shallowRef<HTMLElement | null>(null)
        let theme!: UseThemeReturn
        wrapper = mount(defineComponent({
            setup() {
                theme = provideTheme({ target, defaultTheme: 'classic', defaultColorMode: 'light' })
                return () => h('div')
            },
        }))
        try {
            theme.setCustomVariable(radius, '18px')
            target.value = first
            await nextTick()
            expect(first.className).toBe('theme-classic')
            expect(getComputedStyle(first).getPropertyValue(radius).trim()).toBe('18px')

            target.value = second
            await nextTick()
            expect(first.className).toBe('theme-warm dark')
            expect(first.hasAttribute('data-brutx-color-mode')).toBe(false)
            expect(first.style.getPropertyValue(radius)).toBe('12px')
            expect(first.style.getPropertyPriority(radius)).toBe('important')
            expect(second.className).toBe('theme-classic')
            expect(getComputedStyle(second).getPropertyValue(radius).trim()).toBe('18px')

            theme.removeCustomVariable(radius)
            expect(getComputedStyle(second).getPropertyValue(radius).trim()).toBe(BASE_THEME.light.radius)

            target.value = null
            await nextTick()
            expect(second.className).toBe('theme-mono')
            target.value = second
            await nextTick()
            expect(second.className).toBe('theme-classic')

            wrapper.unmount()
            wrapper = undefined
            expect(second.className).toBe('theme-mono')
            expect(second.hasAttribute('data-brutx-color-mode')).toBe(false)
            expect(second.style.getPropertyValue(radius)).toBe('')
        } finally {
            first.remove()
            second.remove()
        }
    })
})
