import { tsImport } from 'tsx/esm/api';

await tsImport('./build-worker.ts', import.meta.url);
