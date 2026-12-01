import { defineComponent, type App, type PropType } from 'vue'
import { getApiMemberAnchorId, getApiMemberDescriptionFields } from '../../api-member-search'
import type { ApiGroup } from '../../api-types'
import { findApiComponent } from '../components/component-api-view'

export function installApiSearchExcerpts(app: App, excerpts: Map<string, string>): void {
    app.component('ComponentApi', defineComponent({
        props: {
            data: { type: Object as PropType<ApiGroup>, required: true },
            subcomponent: String,
            instance: String,
        },
        setup(props) {
            const selected = props.subcomponent ? findApiComponent(props.data.components, props.subcomponent) : undefined
            const components = props.subcomponent ? (selected ? [selected] : []) : props.data.components

            for (const { members } of components) {
                for (const member of members) {
                    const descriptions = getApiMemberDescriptionFields(member).filter(text => text.trim())
                    const summary = document.createElement('p')
                    summary.textContent = descriptions.shift() ?? (member.type.displayText ?? member.type.text)
                    const notes = document.createElement('ul')
                    for (const description of descriptions) {
                        const note = document.createElement('li')
                        note.textContent = description
                        notes.append(note)
                    }
                    const anchor = getApiMemberAnchorId(member, props.instance)
                    excerpts.set(anchor, summary.outerHTML + (notes.childElementCount ? notes.outerHTML : ''))
                }
            }
            return () => null
        },
    }))
}
