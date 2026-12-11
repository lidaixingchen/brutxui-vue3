import { cpSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { defineConfig } from 'tsup';

const sharedPackagePattern = /^brutx-shared-vue(?:\/.*)?$/;
const bundledDependencies = [sharedPackagePattern, '@csstools/css-tokenizer', '@vue/compiler-dom'];
const resolvePackage = createRequire(import.meta.url).resolve;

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
        dts: {
            compilerOptions: {
                rootDir: '..',
                paths: {
                    'brutx-shared-vue': [resolvePackage('brutx-shared-vue')],
                    'brutx-shared-vue/fs': [resolvePackage('brutx-shared-vue/fs')],
                },
            },
        },
        sourcemap: true,
        target: 'node22',
        platform: 'node',
        shims: true,
        noExternal: bundledDependencies,
    },
]);
