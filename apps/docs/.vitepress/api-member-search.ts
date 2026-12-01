import { API_KINDS, apiAnchorPart, type ApiComponent, type ApiKind, type ApiLocale, type ApiMember } from './api-types'
import { parseApiDescription } from './api-description'

export function getApiMemberAnchorId(member: ApiMember, instance?: string): string {
    return instance ? `${instance}-${member.id}` : member.id
}

export function getApiComponentAnchorId(component: ApiComponent, instance?: string): string {
    const componentId = 'api-' + apiAnchorPart(component.id)
    return instance ? instance + '-' + componentId : componentId
}

export function getApiKindAnchorId(component: ApiComponent, kind: ApiKind, instance?: string): string {
    return getApiComponentAnchorId(component, instance) + '-' + kind
}

export function getApiKindTableAnchorId(kindAnchorId: string): string {
    return kindAnchorId + '-members'
}

export function getApiMemberTypeAnchorId(memberAnchorId: string): string {
    return memberAnchorId + '-type'
}

export function getApiTypeReferenceAnchorId(memberAnchorId: string, referenceIndex: number): string {
    return memberAnchorId + '-type-reference-' + referenceIndex
}

export function getApiComponentAnchors(component: ApiComponent, instance?: string): string[] {
    if (!component.members.length) return []

    const kinds = API_KINDS.filter(kind => component.members.some(member => member.kind === kind))
    return [
        getApiComponentAnchorId(component, instance),
        ...kinds.flatMap(kind => {
            const id = getApiKindAnchorId(component, kind, instance)
            return [id, getApiKindTableAnchorId(id)]
        }),
        ...component.members.flatMap(member => {
            const id = getApiMemberAnchorId(member, instance)
            return [id, getApiMemberTypeAnchorId(id), ...member.type.references.map((_, index) => getApiTypeReferenceAnchorId(id, index))]
        }),
    ]
}

export function getApiMemberDisplayName(member: ApiMember): string {
    if (member.kind === 'events') return '@' + member.name
    if (member.kind === 'slots') return '#' + member.name
    return member.name
}

export function getApiFactoryInstanceLabel(locale: ApiLocale): string {
    return locale === 'en' ? 'Factory evaluated per instance' : '按实例调用工厂函数'
}

export function getApiMemberDescriptionFields(member: ApiMember): string[] {
    return [member.description, ...member.notes].map(description =>
        parseApiDescription(description).map(part => part.text).join(''),
    )
}

export function getApiMemberSearchFields(member: ApiMember, locale: ApiLocale): string[] {
    const fields = new Set([
        getApiMemberDisplayName(member),
        member.type.displayText ?? member.type.text,
        member.type.text,
        ...member.type.literals,
        ...member.type.references.flatMap(reference => [reference.name, reference.text]),
        ...getApiMemberDescriptionFields(member),
    ])

    const defaultValue = member.kind === 'props' ? member.default : undefined
    if (defaultValue) {
        if (defaultValue.declaration.kind !== 'absent') fields.add(defaultValue.declaration.text)
        if (defaultValue.declaration.kind === 'factory') fields.add(getApiFactoryInstanceLabel(locale))
        if (defaultValue.resolution) fields.add(defaultValue.resolution.text)
        if (defaultValue.fallback) fields.add(defaultValue.fallback)
    }

    return [...fields].filter(Boolean)
}
