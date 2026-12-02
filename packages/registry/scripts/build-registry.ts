import { pathToFileURL } from 'node:url';
import { runWatch } from '../src/runner/watch-runner.js';

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const isWatchMode = process.argv.includes('--watch') || process.env.BRUTX_WATCH === '1';
    const build = isWatchMode
        ? runWatch()
        : import('../src/runner/build-runner.js').then(({ runBuild }) => runBuild());

    build.catch((error) => {
        console.error(error);
        process.exitCode = 1;
    });
}
