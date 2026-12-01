import fs from 'fs-extra';
import path from 'node:path';
import { BASE_DEPENDENCIES, getDefaultTokensFilePath } from '../../src/lib/constants.js';
import { detectProjectType, findCssFile, findTailwindConfig, getDefaultAliases } from '../../src/lib/env-detector.js';
import { ProjectContext } from '../../src/lib/project-context.js';
import { ComponentMutationEngine } from '../../src/lib/services/component-mutation-engine.js';
import { initializeProjectFiles } from '../../src/lib/services/init-service.js';
import { localRegistry, type TestProject } from './helpers.js';

export async function initializeViteFixture(project: TestProject): Promise<void> {
    const cwd = project.root;
    const projectType = await detectProjectType(cwd);
    const css = await findCssFile(cwd, projectType);
    if (!css) throw new Error(`Vite fixture is missing its CSS entry: ${cwd}`);
    const aliases = await getDefaultAliases(cwd);
    await initializeProjectFiles({
        cwd,
        projectType,
        settings: {
            tailwind: {
                config: await findTailwindConfig(cwd) ?? '',
                css,
                tokensFile: getDefaultTokensFilePath(css),
            },
            aliases,
            sharedBase: `${aliases.components}/brutx/shared`,
        },
    });

    // 模拟独立项目通过测试包管理器安装后写入的声明。
    const packagePath = path.join(cwd, 'package.json');
    const manifest = await fs.readJson(packagePath);
    for (const dependency of BASE_DEPENDENCIES) {
        manifest.dependencies[dependency] ??= 'workspace:*';
    }
    await fs.writeJson(packagePath, manifest, { spaces: 2 });
}

export async function installFixtureComponent(project: TestProject, component: string): Promise<void> {
    const engine = new ComponentMutationEngine(await ProjectContext.load(project.root));
    const installation = await engine.planInstall({ components: [component], registryOverride: localRegistry, useCache: false });
    const result = await engine.execute(installation, { skipDependencies: true });
    if (!result.succeeded.includes(component)) {
        throw new Error(`Fixture could not install ${component} in ${project.root}`);
    }
}
