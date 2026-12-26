const wordBoundary = /(?<=[a-z])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])/u

export function componentWords(name: string): string[] {
    return name.split(wordBoundary)
}
