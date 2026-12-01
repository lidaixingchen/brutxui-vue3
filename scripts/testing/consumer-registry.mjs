import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

export async function serveConsumerRegistry(files) {
    const assets = new Map(files.map(file => [`/${path.basename(file)}`, file]));
    const server = createServer(async (request, response) => {
        const asset = assets.get(request.url);
        if (!asset || request.method !== 'GET') {
            response.writeHead(404).end();
            return;
        }
        try {
            const contents = await readFile(asset);
            response.writeHead(200, { 'Content-Type': 'application/json' }).end(contents);
        } catch {
            response.writeHead(404).end();
        }
    });
    await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', resolve);
    });
    return {
        url: `http://127.0.0.1:${server.address().port}`,
        close: () => new Promise((resolve, reject) => {
            server.close(error => error ? reject(error) : resolve());
        }),
    };
}
