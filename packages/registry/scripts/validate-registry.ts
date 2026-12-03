import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { isDeepStrictEqual } from 'node:util';
import {
    COMPONENT_METADATA,
    generateComponentsSidebar,
    generateBlocksSidebar,
    type MergedRegistryEntry,
} from 'brutx-shared-vue';
import { createRegistryCompiler } from '../src/runner/build-runner.js';
import {
    formatRegistryDependencyGraph,
    validateComponentSourceFiles,
    validateDocsComponentPageCoverage,
    validateDocsDemoCoverage,
    validateRegistryItemNames,
    validateRegistryPublicIndexProjection,
    validateSidebarCoverage,
    type RegistryReferenceItem,
} from './validate-utils.js';
import { DiskFileSystemAdapter } from '../src/fs/disk-fs.js';
import { readRegistrySnapshot } from '../src/emitters/read-registry-snapshot.js';
import { DEPENDENCY_GRAPH_FILES } from '../src/emitters/dependency-graph-artifacts.js';
import { DiskEmitter } from '../src/emitters/disk-emitter.js';
import { INDEX_FILENAME, MANIFEST_FILENAME } from '../src/emitters/snapshot-contract.js';
import { readPublishedRegistry } from '../src/emitters/snapshot-publication.js';
import { getDefaultPaths } from '../src/runner/build-paths.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const REGISTRY_PATHS = getDefaultPaths();
const REGISTRY_DIR = REGISTRY_PATHS.outputDir;
const UI_COMPONENTS_DIR = REGISTRY_PATHS.componentsDir;
const UI_COMPOSABLES_DIR = REGISTRY_PATHS.composablesDir;
const UI_DIRECTIVES_DIR = REGISTRY_PATHS.directivesDir;
const DOCS_COMPONENTS_DIR = path.resolve(__dirname, '../../../apps/docs/components');
const DOCS_BLOCKS_DIR = path.resolve(__dirname, '../../../apps/docs/blocks');
const DOCS_EN_COMPONENTS_DIR = path.resolve(__dirname, '../../../apps/docs/en/components');
const DOCS_EN_BLOCKS_DIR = path.resolve(__dirname, '../../../apps/docs/en/blocks');
const DOCS_DEMOS_DIR = path.resolve(__dirname, '../../../apps/docs/.vitepress/theme/components/demos');

const DOCS_PAGE_ALIASES: Record<string, string> = {
    kanban: 'kanban-board',
};

const DOCS_PAGE_EXEMPTIONS = new Set([
    'input-adornment',
]);

function readRelativeFiles(rootDir: string): Set<string> {
    const files = new Set<string>();

    if (!fs.existsSync(rootDir)) {
        return files;
    }

    function walk(currentDir: string, base: string): void {
        for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
            const fullPath = path.join(currentDir, entry.name);
            const relativePath = base ? `${base}/${entry.name}` : entry.name;

            if (entry.isDirectory()) {
                walk(fullPath, relativePath);
            } else {
                files.add(relativePath);
            }
        }
    }

    walk(rootDir, '');
    return files;
}

function readMarkdownPageSlugs(dirs: string[]): Set<string> {
    const slugs = new Set<string>();

    for (const dir of dirs) {
        if (!fs.existsSync(dir)) {
            continue;
        }

        for (const file of fs.readdirSync(dir)) {
            if (file.endsWith('.md') && file !== 'index.md') {
                slugs.add(path.basename(file, '.md'));
            }
        }
    }

    return slugs;
}

function validateSourceConsistency(): number {
    if (!fs.existsSync(UI_COMPONENTS_DIR)) {
        console.error(`✗ UI components source directory not found: ${UI_COMPONENTS_DIR}`);
        return 1;
    }

    const sourceDirs = new Set(
        fs.readdirSync(UI_COMPONENTS_DIR, { withFileTypes: true })
            .filter((entry) => entry.isDirectory())
            .map((entry) => entry.name)
    );
    const registered = new Set(Object.keys(COMPONENT_METADATA));

    let sourceErrors = 0;

    for (const name of sourceDirs) {
        if (!registered.has(name)) {
            console.error(`✗ [${name}] Source directory exists at packages/ui/src/components/${name}/ but is not registered in COMPONENT_METADATA. Add an entry in shared metadata and run pnpm build.`);
            sourceErrors++;
        }
    }
    for (const name of registered) {
        if (!sourceDirs.has(name)) {
            console.error(`✗ [${name}] Registered in COMPONENT_METADATA but no source directory exists at packages/ui/src/components/${name}/.`);
            sourceErrors++;
        }
    }

    if (sourceErrors === 0) {
        console.log(`✓ Source directories are consistent with COMPONENT_METADATA (${sourceDirs.size} components).`);
    }

    return sourceErrors;
}

function validateComponentsSync(mergedRegistry: Record<string, MergedRegistryEntry>): number {
    const registryKeys = new Set(Object.keys(mergedRegistry));
    const composables = readRelativeFiles(UI_COMPOSABLES_DIR);
    const directives = readRelativeFiles(UI_DIRECTIVES_DIR);
    let syncErrors = 0;

    for (const [name, entry] of Object.entries(mergedRegistry)) {
        const componentFiles = readRelativeFiles(path.join(UI_COMPONENTS_DIR, name));
        const errors = validateComponentSourceFiles(name, entry, {
            componentFiles,
            composables,
            directives,
        });

        for (const error of errors) {
            console.error(`✗ ${error}.`);
            syncErrors++;
        }
    }

    if (syncErrors === 0) {
        console.log(`✓ Registry manifest is valid (${registryKeys.size} components).`);
    }

    return syncErrors;
}

function validateDocsCoverage(): number {
    const componentNames = Object.keys(COMPONENT_METADATA);
    const locales = [
        {
            locale: 'zh-CN',
            pageSlugs: readMarkdownPageSlugs([DOCS_COMPONENTS_DIR, DOCS_BLOCKS_DIR]),
        },
        {
            locale: 'en',
            pageSlugs: readMarkdownPageSlugs([DOCS_EN_COMPONENTS_DIR, DOCS_EN_BLOCKS_DIR]),
        },
    ];
    let docsErrors = 0;

    for (const locale of locales) {
        const errors = validateDocsComponentPageCoverage({
            locale: locale.locale,
            componentNames,
            pageSlugs: locale.pageSlugs,
            aliases: DOCS_PAGE_ALIASES,
            exemptions: DOCS_PAGE_EXEMPTIONS,
            checkMissingPages: false,
        });

        for (const error of errors) {
            console.error(`✗ ${error}.`);
            docsErrors++;
        }
    }

    if (docsErrors === 0) {
        console.log(`✓ Docs component pages map to COMPONENT_METADATA (${componentNames.length} components).`);
    }

    return docsErrors;
}

function validateSidebar(): number {
    const entries = Object.values(COMPONENT_METADATA);
    const checks: Array<{ locale: 'zh' | 'en'; section: 'components' | 'blocks'; items: ReturnType<typeof generateComponentsSidebar> }> = [
        { locale: 'zh', section: 'components', items: generateComponentsSidebar('zh') },
        { locale: 'en', section: 'components', items: generateComponentsSidebar('en') },
        { locale: 'zh', section: 'blocks', items: generateBlocksSidebar('zh') },
        { locale: 'en', section: 'blocks', items: generateBlocksSidebar('en') },
    ];

    let sidebarErrors = 0;
    for (const check of checks) {
        for (const error of validateSidebarCoverage({
            locale: check.locale,
            section: check.section,
            sidebarItems: check.items,
            entries,
        })) {
            console.error(`✗ ${error}.`);
            sidebarErrors++;
        }
    }

    if (sidebarErrors === 0) {
        console.log(`✓ Sidebar coverage is consistent with COMPONENT_METADATA (zh/en × components/blocks).`);
    }

    return sidebarErrors;
}

function validateDemos(): number {
    const componentNames = Object.keys(COMPONENT_METADATA);
    const demoFiles = new Set(
        fs.existsSync(DOCS_DEMOS_DIR)
            ? fs.readdirSync(DOCS_DEMOS_DIR).filter(file => file.endsWith('.vue'))
            : []
    );

    const errors = validateDocsDemoCoverage({
        componentNames,
        demoFiles,
        aliases: {
            kanban: 'kanban-board',
        },
        exemptions: DOCS_PAGE_EXEMPTIONS,
    });

    for (const error of errors) {
        console.error(`✗ ${error}.`);
    }

    if (errors.length === 0) {
        console.log(`✓ Docs demo components cover COMPONENT_METADATA (${componentNames.length} components).`);
    }

    return errors.length;
}

function parseArgs(argv: string[]): { graph: boolean } {
    return {
        graph: argv.includes('--graph'),
    };
}

function matchesCompiledJson(published: unknown, compiled: unknown): boolean {
    return isDeepStrictEqual(published, JSON.parse(JSON.stringify(compiled)));
}

async function validate(
    fsAdapter: DiskFileSystemAdapter,
    directory: string,
): Promise<RegistryReferenceItem[] | undefined> {
    const { index, manifest, items: registryItems } = await readRegistrySnapshot(fsAdapter, directory);
    console.log(`✓ Registry snapshot is consistent (${registryItems.size} items).`);

    const { compiler } = await createRegistryCompiler({ fs: fsAdapter, paths: REGISTRY_PATHS });
    const compiled = await compiler.compileAll({ forceRebuild: true });
    const mergedRegistry = await compiler.loadMergedRegistry();
    const inventoryErrors = validateRegistryItemNames(compiled.items.keys(), registryItems.keys());
    for (const error of inventoryErrors) console.error(`✗ [${INDEX_FILENAME}] ${error}.`);
    let snapshotErrors = inventoryErrors.length;
    if (!matchesCompiledJson(index, compiled.index)) {
        console.error(`✗ [${INDEX_FILENAME}] Published index differs from the current compilation.`);
        snapshotErrors++;
    }

    if (manifest.releaseTag !== compiled.manifest.releaseTag) {
        console.error(`✗ [${MANIFEST_FILENAME}] Published releaseTag "${manifest.releaseTag}" differs from the current compilation ("${compiled.manifest.releaseTag}").`);
        snapshotErrors++;
    }

    let errorCount = 0;
    let totalFiles = 0;
    const referenceItems: RegistryReferenceItem[] = [];
    for (const [name, data] of registryItems) {
        const file = `${name}.json`;
        const expected = compiled.items.get(name);
        if (expected && !matchesCompiledJson(data, expected)) {
            console.error(`✗ [${file}] Published item differs from the current compilation.`);
            snapshotErrors++;
        }

        if (mergedRegistry[name]) {
            const currentIndexPath = path.join(UI_COMPONENTS_DIR, name, 'index.ts');
            if (!fs.existsSync(currentIndexPath)) {
                console.error(`✗ [${file}] Current UI public index was not found: "${currentIndexPath}".`);
                errorCount++;
            } else {
                const currentIndexSource = fs.readFileSync(currentIndexPath, 'utf-8');
                for (const error of validateRegistryPublicIndexProjection(data, currentIndexSource)) {
                    console.error(`✗ [${file}] ${error}.`);
                    errorCount++;
                }
            }
        }

        referenceItems.push({ name, registryDependencies: data.registryDependencies });
        totalFiles += data.files.length;
    }

    if (process.env.BRUTX_REGISTRY_PRINT_GRAPH === '1') {
        console.log('\n🕸 Registry dependency graph:');
        for (const line of formatRegistryDependencyGraph(referenceItems)) {
            console.log(`  ${line}`);
        }
    }

    if (snapshotErrors > 0) {
        console.error('Rebuild the official snapshot with pnpm --filter brutx-registry-vue build.');
        errorCount += snapshotErrors;
    }

    errorCount += validateSourceConsistency();
    errorCount += validateComponentsSync(mergedRegistry);
    errorCount += validateDocsCoverage();
    errorCount += validateSidebar();
    errorCount += validateDemos();

    console.log(`\n📊 Total files across all registry items: ${totalFiles}`);

    if (errorCount > 0) {
        console.error(`\n❌ Validation failed with ${errorCount} errors.`);
        process.exitCode = 1;
        return undefined;
    }
    return referenceItems;
}

const fsAdapter = new DiskFileSystemAdapter();
try {
    console.log('🔍 Validating registry files...');
    const { graph } = parseArgs(process.argv.slice(2));
    const validatePublished = (directory: string) => validate(fsAdapter, directory);
    if (graph) {
        const directory = await new DiskEmitter(fsAdapter).publishDependencyGraphs(REGISTRY_DIR, validatePublished);
        if (directory) {
            for (const filename of DEPENDENCY_GRAPH_FILES) {
                console.log(`✓ Wrote dependency graph: ${path.join(directory, filename)}`);
            }
            console.log('\n✅ All registry items passed validation successfully!');
        }
    } else if (await readPublishedRegistry(fsAdapter, REGISTRY_DIR, validatePublished)) {
        console.log('\n✅ All registry items passed validation successfully!');
    }
} catch (error) {
    console.error('✗ Registry snapshot validation failed:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
}
