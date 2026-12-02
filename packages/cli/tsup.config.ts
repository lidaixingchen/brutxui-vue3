import { cpSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'tsup';

const sharedPackagePattern = /^brutx-shared-vue(?:\/.*)?$/;
const bundledDependencies = [sharedPackagePattern, '@csstools/css-tokenizer', '@vue/compiler-dom'];

export default defineConfig([
    {
        entry: ['src/index.ts'],
        format: ['esm'],
        clean: true,
        dts: false,
        sourcemap: true,
        target: 'node22',
        platform: 'node',
        shims: true,
        noExternal: bundledDependencies,
        banner: {
            js: '#!/usr/bin/env node',
        },
        onSuccess: async () => {
            cpSync(
                resolve('src/styles'),
                resolve('dist/styles'),
                { recursive: true }
            );
        },
    },
    {
        entry: ['src/api.ts'],
        format: ['esm'],
        clean: false,
        dts: true,
        sourcemap: true,
        target: 'node22',
        platform: 'node',
        shims: true,
        noExternal: bundledDependencies,
    },
]);
