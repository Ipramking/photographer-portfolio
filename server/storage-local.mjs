// Filesystem storage: content versions as JSON files, uploads as files under DATA_DIR/uploads.
// Used for local development and any Node host with a persistent disk.
import { mkdir, readFile, readdir, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { join, resolve, basename } from 'node:path';

const KEEP = 30;

export function localStorage(dataDir) {
  const root = resolve(dataDir);
  const versions = join(root, 'versions');
  const uploads = join(root, 'uploads');
  let ready;
  const init = () => (ready ||= Promise.all([mkdir(versions, { recursive: true }), mkdir(uploads, { recursive: true })]));

  async function list() {
    await init();
    return (await readdir(versions))
      .map((f) => Number.parseInt(f, 10))
      .filter(Number.isFinite)
      .sort((a, b) => b - a);
  }
  async function read(version) {
    return JSON.parse(await readFile(join(versions, `${version}.json`), 'utf8'));
  }

  return {
    name: 'local',
    uploadsDir: uploads,

    async getContent() {
      const [latest] = await list();
      if (!latest) return null;
      const rec = await read(latest);
      return { data: rec.data, version: latest, savedAt: rec.savedAt };
    },

    async saveContent(data, baseVersion) {
      const all = await list();
      const latest = all[0] || 0;
      if (baseVersion != null && Number(baseVersion) !== latest) {
        const err = new Error('Content changed elsewhere');
        err.status = 409;
        throw err;
      }
      const version = latest + 1;
      const savedAt = new Date().toISOString();
      const tmp = join(versions, `.${version}.tmp`);
      await writeFile(tmp, JSON.stringify({ savedAt, data }));
      await rename(tmp, join(versions, `${version}.json`));
      await Promise.all(all.slice(KEEP - 1).map((v) => unlink(join(versions, `${v}.json`)).catch(() => {})));
      return { version, savedAt };
    },

    async listHistory() {
      const all = await list();
      return Promise.all(all.map(async (v) => ({ version: v, savedAt: (await read(v)).savedAt })));
    },

    async getVersion(version) {
      const v = Number.parseInt(version, 10);
      if (!Number.isFinite(v)) return null;
      try {
        return (await read(v)).data;
      } catch {
        return null;
      }
    },

    async allData() {
      const all = await list();
      return (await Promise.all(all.map((v) => read(v).catch(() => null)))).filter(Boolean).map((r) => r.data);
    },

    async listFiles() {
      await init();
      const names = await readdir(uploads);
      return Promise.all(names.map(async (n) => ({ url: `/uploads/${n}`, time: (await stat(join(uploads, n))).mtimeMs })));
    },

    async getAuth() {
      try {
        return JSON.parse(await readFile(join(root, 'auth.json'), 'utf8'));
      } catch {
        return null;
      }
    },

    async setAuth(rec) {
      await init();
      const tmp = join(root, '.auth.tmp');
      await writeFile(tmp, JSON.stringify(rec));
      await rename(tmp, join(root, 'auth.json'));
    },

    async putFile(name, buf) {
      await init();
      await writeFile(join(uploads, name), buf);
      return `/uploads/${name}`;
    },

    owns(url) {
      return typeof url === 'string' && /^\/uploads\/[\w.-]+$/.test(url);
    },

    async deleteFile(url) {
      if (!this.owns(url)) return;
      await unlink(join(uploads, basename(url))).catch(() => {});
    },
  };
}
