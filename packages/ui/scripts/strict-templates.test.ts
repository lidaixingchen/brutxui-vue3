import { dirname, resolve, sep } from 'node:path'
import type {} from '@volar/typescript'
import { createParsedCommandLine, createVueLanguagePlugin } from '@vue/language-core'
import ts from 'typescript'
import { expect, it } from 'vitest'

const projects = [
    { config: 'tsconfig.json', directories: ['src'] },
    { config: 'tsconfig.typecheck.json', directories: ['src', 'scripts/api-docs'] },
    { config: 'tsconfig.declarations.json', directories: ['src/components'] },
    { config: 'tsconfig.typedoc.json', directories: ['src/components'] },
    { config: 'test-d/tsconfig.json', directories: ['test-d/source'] },
    { config: 'test-d/consumer/tsconfig.json', directories: ['test-d/consumer'] },
    { config: '../../apps/docs/tsconfig.json', directories: ['../../apps/docs/.vitepress'] },
]

it.each(projects)('$config 对项目内的 Vue 文件执行严格模板检查', ({ config, directories }) => {
    const file = resolve(config).split(sep).join('/')
    const { vueOptions } = createParsedCommandLine(ts, ts.sys, file)
    expect(vueOptions).toMatchObject({
        strictVModel: true,
        checkUnknownProps: true,
        checkUnknownEvents: true,
        checkUnknownDirectives: true,
        checkUnknownComponents: true,
    })

    const plugin = createVueLanguagePlugin<string>(ts, {}, vueOptions, path => path)
    const source = ts.readConfigFile(file, ts.sys.readFile)
    expect(source.error).toBeUndefined()
    const project = ts.parseJsonConfigFileContent(
        source.config, ts.sys, dirname(file), {}, file, undefined, plugin.typescript?.extraFileExtensions
    )
    expect(project.errors).toEqual([])
    const included = new Set(project.fileNames.map(name => resolve(name)))
    const components = directories.flatMap(directory =>
        ts.sys.readDirectory(resolve(directory), ['.vue'], ['dist', 'cache', 'node_modules'])
    )
    expect(components.filter(component => !included.has(resolve(component)))).toEqual([])
})
