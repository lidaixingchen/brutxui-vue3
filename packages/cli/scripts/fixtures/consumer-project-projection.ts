import fs from 'node:fs'
import path from 'node:path'
import type { RegistryItem } from 'brutx-shared-vue'
import { projectRegistryFiles } from '../../src/lib/component-files.js'
import { ProjectContext } from '../../src/lib/project-context.js'

const [consumerDirectory, registryDirectory, componentNamesJson, outputPath] = process.argv.slice(2)
const componentNames = JSON.parse(componentNamesJson) as string[]
const context = await ProjectContext.load(consumerDirectory)
const components = await Promise.all(componentNames.map(async (name) => {
    const item: RegistryItem = JSON.parse(fs.readFileSync(path.join(registryDirectory, `${name}.json`), 'utf8'))
    const projected = await projectRegistryFiles(context, item.files)
    const files = projected.map(file => ({
        path: file.registryPath,
        targetPath: file.absolutePath,
        content: file.content,
    }))
    return { name, files }
}))

fs.writeFileSync(outputPath, JSON.stringify(components))
