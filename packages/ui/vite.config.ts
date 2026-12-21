import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { resolve } from 'path'
import { readFileSync, writeFileSync, readdirSync, existsSync, unlinkSync } from 'node:fs'
import type { ApiExportsManifest } from 'brutx-shared-vue/api-contract'
import { buildDeclarations } from './scripts/build-declarations.ts'

/**
 * Build multi-entry inputs from the derived API exports manifest.
 *
 * Entry key → output path: `components/button/index` → `dist/components/button/index.js`.
 * This matches the `buildEntry()` paths in generate-exports.ts so package.json
 * exports declarations and dist/ artifacts are 1:1.
 *
 * `index` and `locales` are top-level entries (not under components/).
 */
function readApiExportsManifest(): ApiExportsManifest {
    const manifestPath = resolve(__dirname, 'exports-manifest.json')
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf-8')) as ApiExportsManifest
    if (manifest.version !== 1 || !Array.isArray(manifest.entries)) {
        throw new Error(`无效的 exports-manifest.json：${manifestPath}`)
    }
    return manifest
}

function buildInputs(manifest: ApiExportsManifest): Record<string, string> {
    const inputs: Record<string, string> = {}
    const outputNames = new Set<string>()
    for (const entry of manifest.entries) {
        if (entry.kind === 'style' || !entry.output.import) continue
        const outputName = entry.output.import
            .replace(/^\.\/dist\//u, '')
            .replace(/\.js$/u, '')
        if (!outputName || outputNames.has(outputName)) {
            throw new Error(`exports-manifest.json 存在重复或无效构建入口：${entry.subpath}`)
        }
        outputNames.add(outputName)
        inputs[outputName] = resolve(__dirname, entry.source)
    }
    return inputs
}

/**
 * Vite lib mode emits CSS as `dist/<package-name>.css` (or under `dist/assets/`
 * depending on `assetFileNames`). Normalize to `dist/styles.css` so the
 * `./style.css` subpath export always resolves. Idempotent — safe to call
 * even if the source filename already matches.
 */
function copyStylesPlugin(): Plugin {
    return {
        name: 'copy-styles',
        writeBundle() {
            const distDir = resolve(__dirname, 'dist')
            const stylesCssPath = resolve(distDir, 'styles.css')

            // Scan dist/ recursively (Node 18.17+) — CSS may land in dist/assets/
            // when `assetFileNames: 'assets/[name][extname]'` is used.
            const allFiles = readdirSync(distDir, { recursive: true }) as string[]
            const candidates = allFiles
                .map(f => f.replace(/\\/g, '/'))
                .filter(f => f.endsWith('.css') && f !== 'preflight.css' && f !== 'styles.css')

            if (candidates.length === 0) {
                if (!existsSync(stylesCssPath)) {
                    throw new Error('Expected CSS artifact not found in dist/')
                }
                return
            }

            // Prefer the largest CSS file (the main bundle, not per-entry chunks)
            let best = candidates[0]
            let bestSize = 0
            for (const name of candidates) {
                const size = readFileSync(resolve(distDir, name), 'utf-8').length
                if (size > bestSize) {
                    bestSize = size
                    best = name
                }
            }

            const content = readFileSync(resolve(distDir, best), 'utf-8')
            writeFileSync(stylesCssPath, content, 'utf-8')

            // Remove the original if it's not styles.css
            if (best !== 'styles.css') {
                try {
                    unlinkSync(resolve(distDir, best))
                } catch {
                    // Non-fatal if cleanup fails
                }
            }
        },
    }
}

const manifest = readApiExportsManifest()

export default defineConfig({
    plugins: [
        vue(),
        tailwindcss(),
        buildDeclarations(manifest),
        copyStylesPlugin(),
    ],
    build: {
        lib: {
            entry: buildInputs(manifest),
            formats: ['es'],
        },
        cssCodeSplit: false,
        rollupOptions: {
            external: [
                'vue',
                'tailwindcss',
                'class-variance-authority',
                '@floating-ui/vue',
                'clsx',
                'tailwind-merge',
                /^reka-ui/,
                /^prismjs/,
                /^@tanstack\/vue-virtual/,
                /^v-calendar/,
                /^vee-validate/,
                /^@vee-validate/,
                /^@lucide/,
                /^(?:@lucide\/vue|lucide-vue-next)/,
                /^embla-carousel/,
            ],
            output: {
                // No preserveModules — multi-entry output paths are determined by
                // input key, matching generate-exports.ts buildEntry() declarations.
                format: 'es',
                entryFileNames: '[name].js',
                // Consolidate chunks under dist/chunks/ for shared code
                chunkFileNames: 'chunks/[name]-[hash].js',
                assetFileNames: 'assets/[name][extname]',
            },
            treeshake: {
                moduleSideEffects: true,
                propertyReadSideEffects: false,
            },
        },
        copyPublicDir: false,
    },
    resolve: {
        alias: {
            '@': resolve(__dirname, 'src'),
        },
        extensions: ['.mjs', '.js', '.ts', '.jsx', '.tsx', '.json', '.vue'],
    },
})
