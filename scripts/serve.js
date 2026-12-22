// Local server. Renders each board's page from the current source on every
// request, so edits show up on reload without a build, and serves board pages
// at /<id> the way Vercel does.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { render, robots, sitemap } from './build.js';
import { idFromPath } from '../src/page.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.json': 'application/json' };
const PORT = +process.env.PORT || 5173;

createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/v\/\w+\//, '/');
  const send = (body, type, code = 200) => { res.writeHead(code, { 'Content-Type': type }); res.end(body); };
  if (path === '/robots.txt') return send(robots(), 'text/plain');
  if (path === '/sitemap.xml') return send(sitemap(), 'application/xml');
  const id = idFromPath(path);
  if (id) return send(render(id), 'text/html; charset=utf-8');
  const file = normalize(path).replace(/^(\.\.[/\\])+/, '');
  if (!/^\/(assets|src|vendor|firmware)\/|^\/style\.css$/.test(file)) return send('Not found', 'text/plain', 404);
  try { send(await readFile(root + file.slice(1)), TYPES[extname(file)] ?? 'application/octet-stream'); } catch { send('Not found', 'text/plain', 404); }
}).listen(PORT, '127.0.0.1', () => console.log(`http://localhost:${PORT}`));
