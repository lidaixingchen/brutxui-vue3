import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const requireFromChangesets = createRequire(import.meta.resolve('@changesets/cli/package.json'));
const { readChangesets } = requireFromChangesets('@changesets/read');
const { prerelease } = requireFromChangesets('semver');

try {
    const statePath = '.changeset/pre.json';
    const state = existsSync(statePath) ? JSON.parse(readFileSync(statePath, 'utf-8')) : undefined;
    const tagParts = prerelease(process.env.TAG ?? '');
    const isActivePrerelease = state?.mode === 'pre' && typeof tagParts?.at(-1) === 'number' &&
        tagParts.slice(0, -1).join('.') === state.tag;
    const pending = (await readChangesets(process.cwd()))
        .filter(({ id }) => !isActivePrerelease || !id.startsWith('pre/'));
    if (pending.length) {
        console.error("::error::Unconsumed changesets found — run 'pnpm version-packages' before tagging");
        for (const { id } of pending) console.error(`.changeset/${id}.md`);
        process.exitCode = 1;
    }
} catch (error) {
    console.error(`::error::Could not verify changesets: ${error.message}`);
    process.exitCode = 1;
}
