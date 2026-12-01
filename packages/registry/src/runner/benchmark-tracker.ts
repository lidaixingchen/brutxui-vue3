import type { FileSystemAdapter } from '../fs/file-system-adapter.js';
import type { CompiledRegistryResult } from '../compiler/types.js';
import type { EmitResult } from '../emitters/disk-emitter.js';

export interface BenchmarkMetrics {
    timestamp: string;
    compilationDurationMs: number;
    compiledItemCount: number;
    writtenFileCount: number;
    unchangedInputCount: number;
    items: Record<string, { durationMs: number; inputUnchanged: boolean }>;
}

export class BenchmarkTracker {
    constructor(
        private fs: FileSystemAdapter,
        private benchFilePath: string,
    ) {}

    public createMetrics(result: CompiledRegistryResult, emitted: EmitResult): BenchmarkMetrics {
        const items: BenchmarkMetrics['items'] = {};
        let unchangedInputCount = 0;

        for (const { name, durationMs, inputUnchanged } of result.itemResults) {
            items[name] = { durationMs, inputUnchanged };
            if (inputUnchanged) unchangedInputCount++;
        }

        return {
            timestamp: new Date().toISOString(),
            compilationDurationMs: result.totalDurationMs,
            compiledItemCount: result.itemResults.length,
            writtenFileCount: emitted.writtenCount,
            unchangedInputCount,
            items,
        };
    }

    public async saveMetrics(metrics: BenchmarkMetrics): Promise<void> {
        await this.fs.writeJson(this.benchFilePath, metrics, { spaces: 2 });
    }
}
