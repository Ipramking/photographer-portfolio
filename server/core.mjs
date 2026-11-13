// The /api layer shared by the local server (server.mjs) and the Vercel function (api/index.mjs).
//
//   GET  /api/content                 public, published content (falls back to the seed)
//   GET  /api/session                 { authed }
//   POST /api/login   {password}      sets an HttpOnly session cookie
//   POST /api/logout
//   GET  /api/admin/content           { data, version, seeded }
//   PUT  /api/admin/content           { data, baseVersion } → { version }
//   POST /api/admin/upload            raw image body (webp/jpeg/png) → { url }
//   GET  /api/admin/history           [{ version, savedAt }]
//   GET  /api/admin/history/:version  { data }
import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { loadSeed, referencedFiles, sanitize } from './content.mjs';
import { fileURLToPath } from 'node:url';
import { localStorage } from './storage-local.mjs';

const COOKIE = 'darkroom_session';
const SESSION_DAYS = 14;
const MAX_JSON = 1024 * 1024;
const MAX_UPLOAD = 9 * 1024 * 1024;
const TYPES = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png' };

let storagePromise;
export function getStorage() {
  if (!storagePromise) {
    const cloud = process.env.DATABASE_URL && process.env.BLOB_READ_WRITE_TOKEN;
    storagePromise = cloud
      ? import('./storage-cloud.mjs').then((m) => m.cloudStorage())
      : Promise.resolve(localStorage(process.env.DATA_DIR || fileURLToPath(new URL('../data', import.meta.url))));
  }
  return storagePromise;
}

let seed;
const getSeed = () => (seed ||= loadSeed());

/* ── auth ─────────────────────────────────────────────────────────────── */
// The photographer can replace the ADMIN_PASSWORD from Darkroom → Settings. Their password is stored as a
// scrypt hash next to the content. ADMIN_PASSWORD_RESET=true makes the server ignore it again (recovery).
const sha = (s) => createHash('sha256').update(String(s)).digest();
const b64 = (s) => Buffer.from(s).toString('base64url');
const scryptAsync = (pw, salt) => new Promise((ok, fail) => scrypt(String(pw), salt, 64, (e, k) => (e ? fail(e) : ok(k))));

async function authRecord() {
  if (process.env.ADMIN_PASSWORD_RESET === 'true') return null;
  const store = await getStorage();
  return (await store.getAuth().catch(() => null)) || null;
}
// Changing the password or "sign out everywhere" bumps `version`, which invalidates every old session.
const secret = (rec) =>
  sha(`darkroom:${process.env.SESSION_SECRET || process.env.ADMIN_PASSWORD || ''}:${rec ? `${rec.salt}:${rec.version}` : '0'}`).toString('hex');
const configured = (rec) => !!(rec && rec.hash) || !!process.env.ADMIN_PASSWORD;

async function passwordOk(password, rec) {
  if (rec && rec.hash) {
    const got = await scryptAsync(password || '', Buffer.from(rec.salt, 'hex'));
    return timingSafeEqual(got, Buffer.from(rec.hash, 'hex'));
  }
  return !!process.env.ADMIN_PASSWORD && timingSafeEqual(sha(password || ''), sha(process.env.ADMIN_PASSWORD));
}

function sign(payload, rec) {
  const body = b64(JSON.stringify(payload));
  return `${body}.${createHmac('sha256', secret(rec)).update(body).digest('base64url')}`;
}
function verify(token, rec) {
  if (!token || !configured(rec)) return false;
  const [body, sig] = token.split('.');
  if (!body || !sig) return false;
  const want = createHmac('sha256', secret(rec)).update(body).digest();
  const got = Buffer.from(sig, 'base64url');
  if (got.length !== want.length || !timingSafeEqual(got, want)) return false;
  try {
    return JSON.parse(Buffer.from(body, 'base64url').toString()).exp > Date.now();
  } catch {
    return false;
  }
}
function cookies(req) {
  return Object.fromEntries(
    String(req.headers.cookie || '')
      .split(';')
      .map((c) => c.trim().split('='))
      .filter(([k]) => k)
      .map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]),
  );
}
const isHttps = (req) => req.headers['x-forwarded-proto'] === 'https' || !!(req.socket && req.socket.encrypted);
function sessionCookie(req, value, maxAge) {
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${isHttps(req) ? '; Secure' : ''}`;
}

// Best-effort brute-force brake (per instance).
const attempts = new Map();
function throttled(ip) {
  const now = Date.now();
  const list = (attempts.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
  attempts.set(ip, list);
  return list.length >= 8;
}

/* ── helpers ──────────────────────────────────────────────────────────── */
function send(res, status, body, headers = {}) {
  const json = JSON.stringify(body);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (!headers['Cache-Control']) res.setHeader('Cache-Control', 'no-store');
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  res.end(json);
}

async function readBody(req, limit) {
  if (Buffer.isBuffer(req.body)) return req.body;
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) {
      const err = new Error('Too large');
      err.status = 413;
      throw err;
    }
    chunks.push(chunk);
  }
  if (!chunks.length && req.body != null) {
    return Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body));
  }
  return Buffer.concat(chunks);
}
async function readJson(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
  const buf = await readBody(req, MAX_JSON);
  try {
    return JSON.parse(buf.toString('utf8') || '{}');
  } catch {
    const err = new Error('Invalid JSON');
    err.status = 400;
    throw err;
  }
}

// Same-site mutation guard (SameSite=Strict cookie + custom header + Origin check).
function sameSite(req) {
  if (req.headers['x-darkroom'] !== '1') return false;
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    return new URL(origin).host === (req.headers['x-forwarded-host'] || req.headers.host);
  } catch {
    return false;
  }
}

function sniff(buf) {
  if (buf.length > 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length > 8 && buf.toString('hex', 0, 8) === '89504e470d0a1a0a') return 'image/png';
  return null;
}

/* ── router ───────────────────────────────────────────────────────────── */
export async function handle(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const route = (url.searchParams.get('route') != null ? `/api/${url.searchParams.get('route')}` : url.pathname).replace(/\/+$/, '');
  const method = req.method;
  const rec = await authRecord();
  const authed = verify(cookies(req)[COOKIE], rec);
  const newSession = () => sessionCookie(req, sign({ exp: Date.now() + SESSION_DAYS * 864e5, n: randomBytes(6).toString('hex') }, rec), SESSION_DAYS * 86400);

  try {
    if (route === '/api/content' && method === 'GET') {
      const store = await getStorage();
      const saved = await store.getContent().catch(() => null);
      return send(res, 200, saved ? saved.data : getSeed(), {
        'Cache-Control': 'public, max-age=0, s-maxage=20, stale-while-revalidate=600',
      });
    }

    if (route === '/api/session' && method === 'GET') {
      return send(res, 200, { authed, configured: configured(rec), custom: !!(rec && rec.hash) });
    }

    if (route === '/api/login' && method === 'POST') {
      if (!sameSite(req)) return send(res, 403, { error: 'Forbidden' });
      if (!configured(rec)) return send(res, 503, { error: 'Set ADMIN_PASSWORD on the server first.' });
      const ip = String(req.headers['x-forwarded-for'] || (req.socket && req.socket.remoteAddress) || '?').split(',')[0].trim();
      if (throttled(ip)) return send(res, 429, { error: 'Too many attempts. Try again in a few minutes.' });
      const { password } = await readJson(req);
      const ok = await passwordOk(password, rec);
      if (!ok) {
        attempts.get(ip).push(Date.now());
        await new Promise((r) => setTimeout(r, 400));
        return send(res, 401, { error: 'That password didn’t develop. Try again.' });
      }
      attempts.delete(ip);
      return send(res, 200, { ok: true }, { 'Set-Cookie': newSession() });
    }

    if (route === '/api/logout' && method === 'POST') {
      return send(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie(req, '', 0) });
    }

    if (route.startsWith('/api/admin/')) {
      if (!authed) return send(res, 401, { error: 'Sign in first.' });
      if (process.env.VERCEL && !(process.env.DATABASE_URL && process.env.BLOB_READ_WRITE_TOKEN)) {
        return send(res, 503, { error: 'Storage isn’t connected yet. In Vercel, add Neon (DATABASE_URL) and Blob (BLOB_READ_WRITE_TOKEN) to this project, then redeploy.' });
      }
      if (method !== 'GET' && !sameSite(req)) return send(res, 403, { error: 'Forbidden' });
      const store = await getStorage();

      if (route === '/api/admin/content' && method === 'GET') {
        const saved = await store.getContent();
        return send(res, 200, saved ? { ...saved, seeded: false } : { data: getSeed(), version: 0, seeded: true });
      }

      if (route === '/api/admin/content' && method === 'PUT') {
        const { data, baseVersion } = await readJson(req);
        const clean = sanitize(data);
        if (!clean.rolls.length) return send(res, 400, { error: 'Keep at least one roll on the site.' });
        const saved = await store.saveContent(clean, baseVersion);
        // Remove uploads that no retained version references (kept versions stay restorable).
        // Files younger than a day are left alone in case another tab is still editing with them.
        try {
          const keep = new Set();
          (await store.allData()).forEach((d) => referencedFiles(d).forEach((u) => keep.add(u)));
          const dayAgo = Date.now() - 864e5;
          const stale = (await store.listFiles()).filter((f) => !keep.has(f.url) && f.time < dayAgo);
          await Promise.all(stale.map((f) => store.deleteFile(f.url)));
        } catch (e) {
          console.warn('[api] cleanup skipped:', e.message);
        }
        return send(res, 200, { version: saved.version, savedAt: saved.savedAt, data: clean });
      }

      if (route === '/api/admin/upload' && method === 'POST') {
        const buf = await readBody(req, MAX_UPLOAD);
        const type = sniff(buf);
        if (!type) return send(res, 415, { error: 'Upload a JPEG, PNG or WebP image.' });
        const name = `${Date.now().toString(36)}-${randomBytes(6).toString('hex')}.${TYPES[type]}`;
        const fileUrl = await store.putFile(name, buf, type);
        return send(res, 200, { url: fileUrl });
      }

      if (route === '/api/admin/password' && method === 'POST') {
        const { current, next } = await readJson(req);
        if (!(await passwordOk(current, rec))) return send(res, 400, { error: 'Your current password isn’t right.' });
        if (typeof next !== 'string' || next.length < 10) return send(res, 400, { error: 'Use at least 10 characters for the new password.' });
        if (next.length > 200) return send(res, 400, { error: 'That password is too long.' });
        const salt = randomBytes(16);
        const hash = await scryptAsync(next, salt);
        const updated = { hash: hash.toString('hex'), salt: salt.toString('hex'), version: ((rec && rec.version) || 0) + 1, updatedAt: new Date().toISOString() };
        await store.setAuth(updated);
        const cookie = sessionCookie(req, sign({ exp: Date.now() + SESSION_DAYS * 864e5, n: randomBytes(6).toString('hex') }, updated), SESSION_DAYS * 86400);
        return send(res, 200, { ok: true }, { 'Set-Cookie': cookie });
      }

      if (route === '/api/admin/signout-all' && method === 'POST') {
        const base = rec || { salt: randomBytes(16).toString('hex'), version: 0 };
        const updated = { ...base, version: (base.version || 0) + 1, updatedAt: new Date().toISOString() };
        await store.setAuth(updated);
        const cookie = sessionCookie(req, sign({ exp: Date.now() + SESSION_DAYS * 864e5, n: randomBytes(6).toString('hex') }, updated), SESSION_DAYS * 86400);
        return send(res, 200, { ok: true }, { 'Set-Cookie': cookie });
      }

      if (route === '/api/admin/history' && method === 'GET') {
        return send(res, 200, await store.listHistory());
      }

      const hv = route.match(/^\/api\/admin\/history\/(\d+)$/);
      if (hv && method === 'GET') {
        const data = await store.getVersion(hv[1]);
        return data ? send(res, 200, { data }) : send(res, 404, { error: 'Not found' });
      }
    }

    return send(res, 404, { error: 'Not found' });
  } catch (err) {
    const status = err.status || 500;
    if (status >= 500) console.error('[api]', err);
    return send(res, status, { error: status === 409 ? 'Someone published changes after you opened the editor. Reload to get them.' : status >= 500 ? 'Server error' : err.message });
  }
}
