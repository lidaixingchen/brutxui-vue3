import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export async function verifyReleaseRegistry(client, version, commit) {
    const snapshot = await client.getSnapshot();
    if (!snapshot?.trusted || snapshot.registryVersion !== version || snapshot.releaseTag !== `v${version}`
        || snapshot.gitCommit !== commit) {
        throw new Error(`Registry snapshot does not match release v${version} at ${commit}.`);
    }
    if (snapshot.itemIntegrities.size === 0 || snapshot.itemIntegrities.size !== snapshot.itemCount) {
        throw new Error('Signed Registry snapshot does not declare all item integrities.');
    }
    for (const name of snapshot.itemIntegrities.keys()) await client.fetchItem(name);
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
    const { RegistryClient } = await import('brutx-vue/api');
    const [source, version, commit] = process.argv.slice(2);
    await verifyReleaseRegistry(new RegistryClient({
        sources: [source],
        requireSignature: true,
        offline: false,
        useCache: false,
    }), version, commit);
    console.log(`[C1] Verified signed Registry v${version} at ${commit}.`);
}
