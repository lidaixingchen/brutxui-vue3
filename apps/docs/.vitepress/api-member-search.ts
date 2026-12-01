import type { ApiLocale, ApiMember } from './api-types'
import { parseApiDescription } from './api-description'

export function getApiMemberAnchorId(member: ApiMember, instance?: string): string {
    return instance ? `${instance}-${member.id}` : member.id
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
