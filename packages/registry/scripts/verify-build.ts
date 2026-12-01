/**
 * 生成 UI 清单后，分别在冷缓存和热缓存下构建 Registry，深度比较每份 JSON 产物。
 *
 * 用法：pnpm --filter brutx-registry-vue build:verify
 */
import fs from 'fs';
import path from 'path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'url';
import { execFileSync } from 'node:child_process';
import { isRegistryItemFile } from '../src/emitters/snapshot-contract.js';
import type { BenchmarkMetrics } from '../src/runner/benchmark-tracker.js';
import { runBuildInWorker } from '../src/runner/watch-runner.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const REGISTRY_DIR = path.resolve(__dirname, '..');

interface DiffEntry {
    file: string;
    path: string;
    reason: 'only-in-cold' | 'only-in-warm' | 'content-mismatch';
    details?: string;
}

function listJsonFiles(dir: string): string[] {
    return fs.readdirSync(dir).filter(f => f.endsWith('.json'));
}

function readJson(file: string): unknown {
    return JSON.parse(fs.readFileSync(file, 'utf-8'));
}

/** 规范化对象字段顺序，保留数组元素顺序。 */
function normalize(value: unknown): unknown {
    if (Array.isArray(value)) {
        return value.map(normalize);
    }
    if (value && typeof value === 'object') {
        const entries = Object.entries(value as Record<string, unknown>)
            .sort(([a], [b]) => a.localeCompare(b));
        return Object.fromEntries(entries.map(([key, fieldValue]) => [key, normalize(fieldValue)]));
    }
    return value;
}

function stringifyForDiff(value: unknown): string {
    return JSON.stringify(normalize(value), null, 2);
}

function runPnpm(args: string[]): void {
    execFileSync('pnpm', args, {
        cwd: REGISTRY_DIR,
        stdio: 'inherit',
        shell: process.platform === 'win32',
    });
}

function diffOutputs(coldDir: string, warmDir: string): DiffEntry[] {
    const diffs: DiffEntry[] = [];
    const coldFiles = new Set(listJsonFiles(coldDir));
    const warmFiles = new Set(listJsonFiles(warmDir));

    for (const file of coldFiles) {
        if (!warmFiles.has(file)) {
            diffs.push({ file, path: file, reason: 'only-in-cold' });
        }
    }
    for (const file of warmFiles) {
        if (!coldFiles.has(file)) {
            diffs.push({ file, path: file, reason: 'only-in-warm' });
        }
    }

    for (const file of coldFiles) {
        if (!warmFiles.has(file)) continue;
        const coldData = readJson(path.join(coldDir, file));
        const warmData = readJson(path.join(warmDir, file));
        const coldStr = stringifyForDiff(coldData);
        const warmStr = stringifyForDiff(warmData);
        if (coldStr !== warmStr) {
            diffs.push({
                file,
                path: file,
                reason: 'content-mismatch',
                details: `Cold length=${coldStr.length}, Warm length=${warmStr.length}`,
            });
        }
    }

    return diffs;
}

function checkBenchmark(outputDir: string, metrics: BenchmarkMetrics, inputsUnchanged: boolean): void {
    const files = listJsonFiles(outputDir);
    const itemCount = files.filter(isRegistryItemFile).length;
    const unchangedCount = inputsUnchanged ? itemCount : 0;
    if (metrics.compiledItemCount !== itemCount || metrics.writtenFileCount !== files.length
        || metrics.unchangedInputCount !== unchangedCount) {
        throw new Error(`Benchmark does not match the registry output: ${JSON.stringify({
            compiledItemCount: metrics.compiledItemCount,
            writtenFileCount: metrics.writtenFileCount,
            unchangedInputCount: metrics.unchangedInputCount,
            expectedItemCount: itemCount,
            expectedFileCount: files.length,
            expectedUnchangedCount: unchangedCount,
        })}`);
    }
    console.log(`  编译 ${metrics.compiledItemCount} 项，写出 ${metrics.writtenFileCount} 份 JSON，输入未变 ${metrics.unchangedInputCount} 项`);
}

async function main(): Promise<void> {
    console.log('🔍 build:verify — 检查相同输入两次构建的产物一致性\n');

    runPnpm(['--filter', 'brutx-ui-vue', 'generate']);
    const workDir = fs.mkdtempSync(path.join(tmpdir(), 'brutx-registry-verify-'));
    const outputDir = path.join(workDir, 'registry');
    const coldOutput = path.join(workDir, 'cold');
    const benchPath = path.join(workDir, 'bench.json');
    const build = () => runBuildInWorker({ paths: { outputDir }, bench: true });

    try {
        console.log('▶ 冷轮构建，使用空的输入记录');
        await build();
        checkBenchmark(outputDir, readJson(benchPath) as BenchmarkMetrics, false);
        fs.cpSync(outputDir, coldOutput, { recursive: true });

        console.log('\n▶ 热轮构建，读取上一轮的输入记录');
        await build();

        checkBenchmark(outputDir, readJson(benchPath) as BenchmarkMetrics, true);

        console.log('\n▶ 比较两轮输出');
        const diffs = diffOutputs(coldOutput, outputDir);

        if (diffs.length === 0) {
            console.log('\n✓ build:verify PASSED — 两轮输出完全一致');
            process.exitCode = 0;
        } else {
            console.error(`\n✗ build:verify FAILED — 发现 ${diffs.length} 处差异`);
            for (const d of diffs) {
                if (d.reason === 'only-in-cold') {
                    console.error(`  • ${d.path}: 仅冷轮输出`);
                } else if (d.reason === 'only-in-warm') {
                    console.error(`  • ${d.path}: 仅热轮输出`);
                } else {
                    console.error(`  • ${d.path}: 内容不一致 (${d.details ?? '无详情'})`);
                }
            }
            process.exitCode = 1;
        }
    } finally {
        fs.rmSync(workDir, { recursive: true, force: true });
    }
}

await main();
