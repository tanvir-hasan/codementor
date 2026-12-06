import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = fileURLToPath(new URL('.', import.meta.url));
const mime = { '.html': 'text/html', '.mjs': 'text/javascript', '.css': 'text/css' };
// Explicit allowlist: never serve parent application, env files or node_modules.
const files = new Set(['index.html', 'harness.html', 'style.css', 'src/ui.mjs', 'src/harness.mjs',
  'src/controller.mjs', 'src/policy.mjs', 'src/worker.mjs', 'src/examples.mjs']);
const server = http.createServer(async (req, res) => {
  try {
    if (req.method !== 'GET') { res.writeHead(405).end(); return; }
    const name = new URL(req.url, 'http://127.0.0.1').pathname.slice(1) || 'index.html';
    if (!files.has(name)) { res.writeHead(404).end(); return; }
    const body = await readFile(path.join(root, name));
    res.writeHead(200, { 'Content-Type': `${mime[path.extname(name)]}; charset=utf-8`,
      'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self'; connect-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
      'Referrer-Policy': 'no-referrer' }).end(body);
  } catch { res.writeHead(500).end('Prototype server error.'); }
});
server.listen(4179, '127.0.0.1', () => console.log('Isolated prototype: http://127.0.0.1:4179'));
