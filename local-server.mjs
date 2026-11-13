// Local / self-hosted server: the static site, /admin, /uploads and the /api layer.
//   node local-server.mjs            (reads .env if present; PORT defaults to 5173)
import http from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url)).replace(/[\\/]$/, '');

// Minimal .env loader (KEY=value lines; existing env wins).
const envFile = join(root, '.env');
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}

const { handle, getStorage } = await import('./server/core.mjs');
const store = await getStorage();
const uploadsRoot = store.uploadsDir ? resolve(store.uploadsDir) : null;
const port = Number(process.env.PORT) || 5173;

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};
// Never serve server code, data or secrets as static files.
const PRIVATE = /^\/(server|data|node_modules|tools|api|docs)(\/|$)|^\/(\.env.*|local-server\.mjs|package(-lock)?\.json|vercel\.json)$|\/\./;

async function serveFile(res, file, cache) {
  const info = await stat(file).catch(() => null);
  if (!info || !info.isFile()) return false;
  res.writeHead(200, {
    'Content-Type': TYPES[extname(file).toLowerCase()] || 'application/octet-stream',
    'Cache-Control': cache,
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(await readFile(file));
  return true;
}

http
  .createServer(async (req, res) => {
    try {
      const { pathname } = new URL(req.url, 'http://localhost');
      if (pathname.startsWith('/api/')) return await handle(req, res);
      const path = decodeURIComponent(pathname);

      if (path.startsWith('/uploads/') && uploadsRoot) {
        const file = normalize(join(uploadsRoot, path.slice('/uploads/'.length)));
        if (file.startsWith(uploadsRoot + sep) && (await serveFile(res, file, 'public, max-age=31536000, immutable'))) return;
        res.writeHead(404).end('Not found');
        return;
      }
      if (PRIVATE.test(path)) {
        res.writeHead(404).end('Not found');
        return;
      }
      let file = normalize(join(root, path));
      if (file !== root && !file.startsWith(root + sep)) {
        res.writeHead(403).end('Forbidden');
        return;
      }
      const info = await stat(file).catch(() => null);
      if (info && info.isDirectory()) file = join(file, 'index.html');
      if (await serveFile(res, file, 'no-cache')) return;
      res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
    } catch (err) {
      console.error(err);
      if (!res.headersSent) res.writeHead(500).end('Server error');
    }
  })
  .listen(port, () => {
    console.log(`Portfolio  http://localhost:${port}`);
    console.log(`Admin      http://localhost:${port}/admin  (${process.env.ADMIN_PASSWORD ? 'password set' : 'set ADMIN_PASSWORD in .env to sign in'})`);
    console.log(`Storage    ${store.name}`);
  });
