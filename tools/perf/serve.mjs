import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { createGzip } from 'node:zlib';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
};
/** O mesmo que o GitHub Pages comprime. */
const COMPRESSED = new Set(['.html', '.js', '.css', '.json', '.webmanifest', '.svg']);

/** Procura cada arquivo nas pastas, em ordem, e responde como o GitHub Pages: com gzip nos textos. */
export async function serve(folders, port = 0) {
  const requests = [];
  const server = createServer(async (request, response) => {
    const entry = { path: request.url, start: Date.now(), end: Infinity, status: 0, bytes: 0 };
    requests.push(entry);
    const before = request.socket.bytesWritten;
    response.on('close', () => {
      entry.end = Date.now();
      entry.status = response.statusCode;
      entry.bytes = request.socket.bytesWritten - before;
    });
    const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const safe = normalize(path.endsWith('/') ? `${path}index.html` : path);
    for (const folder of folders) {
      const file = join(folder, safe);
      const info = await stat(file).catch(() => null);
      if (!info?.isFile()) continue;
      const extension = extname(file);
      const headers = {
        'content-type': TYPES[extension] ?? 'application/octet-stream',
        'cache-control': 'max-age=600',
        etag: `"${info.size.toString(16)}-${Math.floor(info.mtimeMs).toString(16)}"`,
      };
      if (request.headers['if-none-match'] === headers.etag) {
        response.writeHead(304, headers).end();
        return;
      }
      if (COMPRESSED.has(extension)) {
        response.writeHead(200, { ...headers, 'content-encoding': 'gzip' });
        createReadStream(file).pipe(createGzip()).pipe(response);
      } else {
        response.writeHead(200, { ...headers, 'content-length': info.size });
        createReadStream(file).pipe(response);
      }
      return;
    }
    for (const folder of folders) {
      const page = await readFile(join(folder, '404.html')).catch(() => null);
      if (page) {
        response.writeHead(404, { 'content-type': TYPES['.html'] }).end(page);
        return;
      }
    }
    response.writeHead(404).end();
  });
  await new Promise((resolve) => server.listen(port, 'localhost', resolve));
  return {
    url: `http://localhost:${server.address().port}`,
    /** Cada pedido, com os bytes que saíram: é o que conta no limite da hospedagem. */
    requests,
    close: () => {
      if (!server.listening) return Promise.resolve();
      const closed = new Promise((resolve) => server.close(resolve));
      server.closeAllConnections();
      return closed;
    },
  };
}
