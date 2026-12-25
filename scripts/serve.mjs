// Local preview that behaves like GitHub Pages: the repo is served under the project path,
// folders serve index.html and unknown paths get 404.html with a 404 status.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';

import { pagesBase as BASE } from './pages-path.mjs';
const PORT = Number(process.env.PORT ?? 8080);
const ROOT = process.cwd();
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8' };
const PAGES = /^\/(?:|index\.html|404\.html|classic\.html|campaigns\.html|about|how-it-works|explore|experiences(?:\/[a-z0-9-]+)?|rewards(?:\/[a-z0-9-]+)?|brands|faq|policies|login|my(?:\/[a-z-]+)?|admin|styleguide)(?:\/index\.html|\/)?$/;

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/' ) { res.writeHead(302, { location: BASE }); return res.end(); }
  if (!url.pathname.startsWith(BASE) && url.pathname + '/' !== BASE) { res.writeHead(404); return res.end('outside base'); }
  let rel;
  try { rel = decodeURIComponent(url.pathname.slice(BASE.length - 1)); }
  catch { res.writeHead(400); return res.end(); }
  const asset = /^\/(?:assets|vendor)\/[\w./-]+$/.test(rel) || rel === '/styles.css';
  if (rel.split('/').some(part => part.startsWith('.'))) { res.writeHead(404); return res.end(); }
  if (!asset && !PAGES.test(rel)) {
    // Same as GitHub Pages: unknown page paths get the app's 404.html, not an empty body.
    const body = await readFile(join(ROOT, '404.html')).catch(() => 'not found');
    res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' });
    return res.end(body);
  }
  let file = resolve(ROOT, '.' + rel);
  if (file !== ROOT && !file.startsWith(ROOT + sep)) { res.writeHead(403); return res.end(); }
  try {
    const s = await stat(file);
    if (s.isDirectory()) {
      if (!url.pathname.endsWith('/')) { res.writeHead(301, { location: url.pathname + '/' + url.search }); return res.end(); }
      file = join(file, 'index.html');
    }
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
    res.end(body);
  } catch {
    const body = await readFile(join(ROOT, '404.html')).catch(() => 'not found');
    res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' });
    res.end(body);
  }
}).listen(PORT, '127.0.0.1', () => console.log(`STAMPY preview: http://127.0.0.1:${PORT}${BASE}`));
