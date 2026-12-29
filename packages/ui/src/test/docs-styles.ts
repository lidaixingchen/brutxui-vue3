import { compile } from 'tailwindcss'
import theme from 'tailwindcss/theme.css?raw'
import preflight from 'tailwindcss/preflight.css?raw'
import uiStyles from '../styles.css?raw'

export function compileDocsStyles(docsStyles: string) {
    const source = [
        '@layer theme, base, components, utilities;',
        `@layer theme { ${theme} }`,
        `@layer base { ${preflight} }`,
        uiStyles,
        docsStyles,
        '@layer utilities { @tailwind utilities; }',
    ]
        .map(css => css.replace(/^@(?:import|reference)\s+[^;]+;/gmu, '')).join('\n')
    return compile(source)
}
