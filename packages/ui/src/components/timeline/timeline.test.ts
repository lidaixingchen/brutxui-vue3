import { mount } from '@vue/test-utils'
import { computed, Fragment, h, nextTick, ref } from 'vue'
import Timeline from './Timeline.vue'
import TimelineItem from './TimelineItem.vue'
import TimelineSeparator from './TimelineSeparator.vue'
import TimelineDot from './TimelineDot.vue'
import TimelineConnector from './TimelineConnector.vue'
import TimelineContent from './TimelineContent.vue'
import { timelineOrientationKey } from './timeline-key'

describe('Timeline', () => {
    it('renders with default vertical orientation', () => {
        const wrapper = mount(Timeline)
        const classes = wrapper.classes()
        expect(classes).toContain('flex')
        expect(classes).toContain('w-full')
        expect(classes).toContain('flex-col')
    })

    it('applies horizontal orientation classes', () => {
        const wrapper = mount(Timeline, {
            props: { orientation: 'horizontal' },
        })
        const classes = wrapper.classes()
        expect(classes).toContain('flex-row')
    })

    it('renders slot content', () => {
        const wrapper = mount(Timeline, {
            slots: { default: '<div>Timeline content</div>' },
        })
        expect(wrapper.text()).toBe('Timeline content')
    })

    it('merges custom class prop', () => {
        const wrapper = mount(Timeline, {
            props: { class: 'custom-class' },
        })
        expect(wrapper.classes()).toContain('custom-class')
    })
})

describe('Timeline alternate', () => {
    const mountWithItems = (props: Record<string, unknown> = {}) => mount(Timeline, {
        props,
        slots: {
            default: '<TimelineItem><span>Item 0</span></TimelineItem><TimelineItem><span>Item 1</span></TimelineItem>',
        },
        global: {
            components: { TimelineItem },
        },
    })

    it('自动编号并仅在宽栏启用交替侧对齐', () => {
        const items = mountWithItems({ alternate: true }).findAllComponents(TimelineItem)
        expect(items.map(item => item.props('index'))).toEqual([0, 1])
        expect(items[0].classes()).toContain('@lg/timeline:[&>[data-timeline-content]]:col-start-1')
        expect(items[1].classes()).toContain('@lg/timeline:[&>[data-timeline-content]]:col-start-3')
    })

    it('默认布局将所有节点排列为单列', () => {
        const items = mountWithItems().findAllComponents(TimelineItem)
        for (const item of items) {
            expect(item.classes()).toContain('flex-row')
            expect(item.classes().some(name => name.startsWith('@lg/timeline:'))).toBe(false)
        }
    })

    it('does not apply alternate when orientation is horizontal', () => {
        const wrapper = mountWithItems({ alternate: true, orientation: 'horizontal' })
        const items = wrapper.findAllComponents(TimelineItem)
        expect(items[0].classes()).toContain('flex-col')
        expect(items[1].classes()).toContain('flex-col')
    })

    it('在显式索引之后继续编号并保留条件分组', () => {
        const wrapper = mount(Timeline, {
            props: { alternate: true },
            slots: {
                default: () => [
                    h(Fragment, { key: 'proof' }, [
                        h(TimelineItem, { index: 4 }, () => '校版'),
                        null,
                        [h(TimelineItem, () => '制版')],
                    ]),
                    h(TimelineItem, () => '印制'),
                ],
            },
        })
        expect(wrapper.findAllComponents(TimelineItem).map(item => item.props('index'))).toEqual([4, 5, 6])
    })

    it('同名节点随分组重排时保留各自实例', async () => {
        const groups = ref(['晨间', '晚间'])
        const wrapper = mount(Timeline, {
            slots: {
                default: () => groups.value.map(group => h(Fragment, { key: group }, [
                    h(TimelineItem, { key: 'proof' }, () => group),
                ])),
            },
        })
        const [first, second] = wrapper.findAllComponents(TimelineItem)
        groups.value.reverse()
        await nextTick()
        const items = wrapper.findAllComponents(TimelineItem)
        expect(items[0].element).toBe(second.element)
        expect(items[1].element).toBe(first.element)
        expect(items.map(item => item.props('index'))).toEqual([0, 1])
    })

    it('correctly handles Fragment children and preserves explicit index', () => {
        const wrapper = mount(Timeline, {
            props: { alternate: true },
            slots: {
                default: () => [
                    h(Fragment, [
                        h(TimelineItem, { index: 1 }, () => 'Custom Odd Index'),
                        h(TimelineItem, () => 'Auto Index Item'),
                    ]),
                ],
            },
        })
        const items = wrapper.findAllComponents(TimelineItem)
        expect(items).toHaveLength(2)
        expect(items[0].props('index')).toBe(1)
        expect(items[0].classes()).toContain('flex-row')
        expect(items[1].props('index')).toBe(2)
    })
})

describe('TimelineItem', () => {
    it('renders with vertical orientation by default', () => {
        const wrapper = mount(TimelineItem)
        const classes = wrapper.classes()
        expect(classes).toContain('flex')
        expect(classes).toContain('flex-row')
    })

    it('applies horizontal orientation classes when injected', () => {
        const wrapper = mount(TimelineItem, {
            global: {
                provide: {
                    [timelineOrientationKey as symbol]: computed(() => 'horizontal'),
                },
            },
        })
        const classes = wrapper.classes()
        expect(classes).toContain('flex-col')
    })

    it('renders slot content', () => {
        const wrapper = mount(TimelineItem, {
            slots: { default: '<span>Item content</span>' },
        })
        expect(wrapper.text()).toBe('Item content')
    })

    it('merges custom class prop', () => {
        const wrapper = mount(TimelineItem, {
            props: { class: 'custom-item' },
        })
        expect(wrapper.classes()).toContain('custom-item')
    })
})

describe('TimelineSeparator', () => {
    it('renders with vertical orientation by default', () => {
        const wrapper = mount(TimelineSeparator)
        const classes = wrapper.classes()
        expect(classes).toContain('flex')
        expect(classes).toContain('flex-col')
    })

    it('applies horizontal orientation classes when injected', () => {
        const wrapper = mount(TimelineSeparator, {
            global: {
                provide: {
                    [timelineOrientationKey as symbol]: computed(() => 'horizontal'),
                },
            },
        })
        const classes = wrapper.classes()
        expect(classes).toContain('flex-row')
        expect(classes).toContain('w-full')
    })

    it('renders slot content', () => {
        const wrapper = mount(TimelineSeparator, {
            slots: { default: '<span>Separator</span>' },
        })
        expect(wrapper.text()).toBe('Separator')
    })

    it('merges custom class prop', () => {
        const wrapper = mount(TimelineSeparator, {
            props: { class: 'custom-sep' },
        })
        expect(wrapper.classes()).toContain('custom-sep')
    })
})

describe('TimelineDot', () => {
    it('renders with default accent variant and circle shape with aria-hidden', () => {
        const wrapper = mount(TimelineDot)
        const classes = wrapper.classes()
        expect(classes).toContain('border-3')
        expect(classes).toContain('border-brutal')
        expect(classes).toContain('bg-brutal-accent')
        expect(classes).toContain('rounded-full')
        expect(wrapper.attributes('aria-hidden')).toBe('true')
    })

    it('applies primary variant classes', () => {
        const wrapper = mount(TimelineDot, {
            props: { variant: 'primary' },
        })
        expect(wrapper.classes()).toContain('bg-brutal-primary')
    })

    it('applies secondary variant classes', () => {
        const wrapper = mount(TimelineDot, {
            props: { variant: 'secondary' },
        })
        expect(wrapper.classes()).toContain('bg-brutal-secondary')
    })

    it('applies default variant classes', () => {
        const wrapper = mount(TimelineDot, {
            props: { variant: 'default' },
        })
        expect(wrapper.classes()).toContain('bg-brutal-bg')
    })

    it('applies success variant classes', () => {
        const wrapper = mount(TimelineDot, {
            props: { variant: 'success' },
        })
        expect(wrapper.classes()).toContain('bg-brutal-success')
    })

    it('applies danger variant classes', () => {
        const wrapper = mount(TimelineDot, {
            props: { variant: 'danger' },
        })
        expect(wrapper.classes()).toContain('bg-brutal-destructive')
    })

    it('applies square shape classes', () => {
        const wrapper = mount(TimelineDot, {
            props: { shape: 'square' },
        })
        const classes = wrapper.classes()
        expect(classes).toContain('rounded-none')
    })

    it('applies diamond shape classes', () => {
        const wrapper = mount(TimelineDot, {
            props: { shape: 'diamond' },
        })
        const classes = wrapper.classes()
        expect(classes).toContain('rotate-45')
        expect(classes).toContain('[&>*]:-rotate-45')
    })

    it('renders slot content', () => {
        const wrapper = mount(TimelineDot, {
            slots: { default: '1' },
        })
        expect(wrapper.text()).toBe('1')
    })

    it('merges custom class prop', () => {
        const wrapper = mount(TimelineDot, {
            props: { class: 'custom-dot' },
        })
        expect(wrapper.classes()).toContain('custom-dot')
    })
})

describe('TimelineConnector', () => {
    it('renders with vertical orientation by default', () => {
        const wrapper = mount(TimelineConnector)
        const classes = wrapper.classes()
        // PCB 双平行总线：双边框中缝透底
        expect(classes).toContain('border-l-3')
        expect(classes).toContain('border-r-3')
        expect(classes).toContain('w-[9px]')
        expect(classes).not.toContain('bg-brutal-fg')
        expect(classes).toContain('flex-1')
    })

    it('applies horizontal orientation classes when injected', () => {
        const wrapper = mount(TimelineConnector, {
            global: {
                provide: {
                    [timelineOrientationKey as symbol]: computed(() => 'horizontal'),
                },
            },
        })
        const classes = wrapper.classes()
        expect(classes).toContain('h-[9px]')
        expect(classes).toContain('border-t-3')
        expect(classes).toContain('absolute')
    })

    it('merges custom class prop', () => {
        const wrapper = mount(TimelineConnector, {
            props: { class: 'custom-connector' },
        })
        expect(wrapper.classes()).toContain('custom-connector')
    })
})

describe('TimelineContent', () => {
    it('renders with default classes', () => {
        const wrapper = mount(TimelineContent)
        const classes = wrapper.classes()
        expect(classes).toContain('flex-1')
        expect(classes).toContain('text-sm')
        expect(classes).toContain('font-bold')
        expect(classes).toContain('text-brutal-fg')
    })

    it('renders slot content', () => {
        const wrapper = mount(TimelineContent, {
            slots: { default: '<p>Step details</p>' },
        })
        expect(wrapper.text()).toBe('Step details')
    })

    it('merges custom class prop', () => {
        const wrapper = mount(TimelineContent, {
            props: { class: 'custom-content' },
        })
        expect(wrapper.classes()).toContain('custom-content')
    })
})

describe('Timeline LED 脉冲与 PCB 总线', () => {
    it('led=true 的节点应用脉冲光晕动画类', () => {
        const wrapper = mount(TimelineDot, { props: { led: true } })
        expect(wrapper.classes()).toContain('animate-brutal-led')
        const plain = mount(TimelineDot)
        expect(plain.classes()).not.toContain('animate-brutal-led')
    })

    it('连接线升级为双平行总线（双边框中缝透底）', () => {
        const wrapper = mount(TimelineConnector)
        expect(wrapper.classes()).toContain('border-l-3')
        expect(wrapper.classes()).toContain('border-r-3')
        expect(wrapper.classes()).not.toContain('bg-brutal-fg')
    })
})
