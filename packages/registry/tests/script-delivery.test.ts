import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { COMPONENT_METADATA } from 'brutx-shared-vue';
import { expect, it } from 'vitest';
import { readRegistrySnapshot } from '../src/emitters/read-registry-snapshot.js';
import { DiskFileSystemAdapter } from '../src/fs/disk-fs.js';
import { runBuild, type RunnerOptions } from '../src/runner/build-runner.js';

async function publishButton(files: Record<string, string>, aliases: Record<string, string[]>) {
    const root = await mkdtemp(path.join(os.tmpdir(), 'brutx-script-delivery-'));
    const source = path.join(root, 'src');
    const fs = new DiskFileSystemAdapter();
    const paths = {
        componentsDir: path.join(source, 'components'),
        composablesDir: path.join(source, 'composables'),
        directivesDir: path.join(source, 'directives'),
        libDir: path.join(source, 'lib'),
        localesDir: path.join(source, 'locales'),
        typesDir: path.join(source, 'types'),
        manifestPath: path.join(root, 'registry-manifest.json'),
        outputDir: path.join(root, 'registry'),
    };
    const options: RunnerOptions = {
        paths,
        metadata: { button: { ...COMPONENT_METADATA.button, dependencies: [] } },
        useLiveManifest: true,
        publicProjection: {
            button: {
                componentId: 'button',
                exports: [{ source: './Button.vue', sourceName: 'default', publicName: 'Button', kind: 'value' }],
            },
        },
    };
    try {
        await fs.writeJson(path.join(root, 'tsconfig.json'), { compilerOptions: { paths: aliases } });
        for (const [filename, content] of Object.entries(files)) {
            await fs.writeFile(path.join(source, filename), content);
        }
        await runBuild(options);
        const { items } = await readRegistrySnapshot(fs, paths.outputDir);
        return items.get('button')?.files ?? [];
    } finally {
        await rm(root, { recursive: true, force: true });
    }
}

it('publishes a shared SVG used by a Vue script import and dynamic binding', async () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"/>';
    const files = await publishButton({
        'components/button/Button.vue': [
            '<script setup lang="ts">',
            'import badge from "@visual/badge.svg";',
            '</script>',
            '<template><img :src="badge" /></template>',
        ].join('\n'),
        'assets/marks/badge.svg': svg,
    }, { '@visual/*': ['./src/assets/marks/*'] });

    expect(files.map(file => file.path).sort()).toEqual([
        'assets/marks/badge.svg',
        'components/ui/button/Button.vue',
        'components/ui/button/index.ts',
    ]);
    expect(files.find(file => file.path === 'assets/marks/badge.svg')?.content).toBe(svg);
    expect(files.find(file => file.path.endsWith('/Button.vue'))?.content)
        .toContain('import badge from "@/assets/marks/badge.svg";');
});

it.each([
    ['type then runtime', 'import type { Label } from "@label";', 'import { label } from "@label";'],
    ['runtime then type', 'import { label } from "@label";', 'import type { Label } from "@label";'],
])('publishes distinct alias targets with imports ordered %s', async (_order, firstImport, secondImport) => {
    const files = await publishButton({
        'components/button/Button.vue': [
            '<script setup lang="ts">',
            firstImport,
            secondImport,
            'const value: Label = label;',
            '</script>',
            '<template><div>{{ value }}</div></template>',
        ].join('\n'),
        'types/nested/signature.d.ts': 'export type Label = "Works";',
        'lib/nested/label.js': 'export const label = "Works";',
    }, { '@label': ['./src/types/nested/signature.d.ts', './src/lib/nested/label.js'] });

    expect(files.map(file => file.path).sort()).toEqual([
        'components/ui/button/Button.vue',
        'components/ui/button/index.ts',
        'lib/nested/label.js',
        'types/nested/signature.d.ts',
    ]);
    const component = files.find(file => file.path.endsWith('/Button.vue'))?.content;
    expect(component).toMatch(/import type \{ Label \} from "@\/types\/nested\/signature(?:\.d\.ts)?";/);
    expect(component).toContain('import { label } from "@/lib/nested/label.js";');
});
