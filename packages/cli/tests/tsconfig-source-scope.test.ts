import path from 'node:path';
import { MemoryFileSystemAdapter } from 'brutx-shared-vue/fs';
import { expect, it } from 'vitest';
import { hasApplicationSources } from '../src/lib/tsconfig-source-scope.js';

it('matches bracketed directory names literally while retaining TypeScript wildcards', async () => {
    const cwd = path.resolve('/project');
    const fs = new MemoryFileSystemAdapter();
    const scope = {
        include: [path.join(cwd, 'src/[app]/**/*.ts')],
        exclude: [path.join(cwd, 'src/[app]/generated')],
    };
    await fs.writeFile(path.join(cwd, 'src/a/main.ts'), '');
    await fs.writeFile(path.join(cwd, 'src/[app]/generated/main.ts'), '');
    expect(await hasApplicationSources(cwd, cwd, scope, false, fs)).toBe(false);

    await fs.writeFile(path.join(cwd, 'src/[app]/views/main.ts'), '');
    expect(await hasApplicationSources(cwd, cwd, scope, false, fs)).toBe(true);
});
