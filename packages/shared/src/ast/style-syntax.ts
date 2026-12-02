const CSS_LANGUAGES = new Set(['css', 'pcss', 'postcss']);

export function isCssLanguage(language: string | undefined): boolean {
    return !language || CSS_LANGUAGES.has(language);
}

export function isCssStylesheet(filename: string): boolean {
    const extension = /\.([^./\\]+)$/u.exec(filename)?.[1];
    return extension !== undefined && CSS_LANGUAGES.has(extension);
}
