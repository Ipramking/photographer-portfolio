// Cloud storage for Vercel: content versions in Neon Postgres, photographs in Vercel Blob.
// Needs DATABASE_URL (Neon, pooled) and BLOB_READ_WRITE_TOKEN (Vercel Blob) in the environment.
const KEEP = 30;
const BLOB_HOST = /\.public\.blob\.vercel-storage\.com$/;

export async function cloudStorage() {
  const pg = await import('pg');
  const Pool = pg.Pool || pg.default.Pool;
  const blob = await import('@vercel/blob');
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 3 });
  try {
    const { attachDatabasePool } = await import('@vercel/functions');
    if (attachDatabasePool) attachDatabasePool(pool);
  } catch {
    /* optional: only matters on Vercel Fluid compute */
  }

  let ready;
  const init = () =>
    (ready ||= pool.query(`CREATE TABLE IF NOT EXISTS portfolio_content (
        version  BIGSERIAL PRIMARY KEY,
        data     JSONB NOT NULL,
        saved_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`));

  return {
    name: 'cloud',

    async getContent() {
      await init();
      const { rows } = await pool.query('SELECT version, data, saved_at FROM portfolio_content ORDER BY version DESC LIMIT 1');
      if (!rows.length) return null;
      return { data: rows[0].data, version: Number(rows[0].version), savedAt: rows[0].saved_at };
    },

    async saveContent(data, baseVersion) {
      await init();
      // Insert only if nobody saved since this editor loaded (optimistic concurrency).
      const { rows } = await pool.query(
        `INSERT INTO portfolio_content (data)
         SELECT $1::jsonb
         WHERE COALESCE((SELECT max(version) FROM portfolio_content), 0) = $2
         RETURNING version, saved_at`,
        [JSON.stringify(data), Number(baseVersion) || 0],
      );
      if (!rows.length) {
        const err = new Error('Content changed elsewhere');
        err.status = 409;
        throw err;
      }
      await pool.query(
        `DELETE FROM portfolio_content WHERE version < (
           SELECT version FROM portfolio_content ORDER BY version DESC OFFSET $1 LIMIT 1)`,
        [KEEP - 1],
      );
      return { version: Number(rows[0].version), savedAt: rows[0].saved_at };
    },

    async listHistory() {
      await init();
      const { rows } = await pool.query('SELECT version, saved_at FROM portfolio_content ORDER BY version DESC LIMIT $1', [KEEP]);
      return rows.map((r) => ({ version: Number(r.version), savedAt: r.saved_at }));
    },

    async getVersion(version) {
      await init();
      const { rows } = await pool.query('SELECT data FROM portfolio_content WHERE version = $1', [Number(version) || 0]);
      return rows.length ? rows[0].data : null;
    },

    async allData() {
      await init();
      const { rows } = await pool.query('SELECT data FROM portfolio_content');
      return rows.map((r) => r.data);
    },

    async listFiles() {
      const out = [];
      let cursor;
      do {
        const page = await blob.list({ prefix: 'portfolio/', cursor, limit: 1000 });
        page.blobs.forEach((b) => out.push({ url: b.url, time: new Date(b.uploadedAt).getTime() }));
        cursor = page.hasMore ? page.cursor : undefined;
      } while (cursor);
      return out;
    },

    async getAuth() {
      await pool.query('CREATE TABLE IF NOT EXISTS portfolio_auth (id INT PRIMARY KEY, data JSONB NOT NULL)');
      const { rows } = await pool.query('SELECT data FROM portfolio_auth WHERE id = 1');
      return rows.length ? rows[0].data : null;
    },

    async setAuth(rec) {
      await pool.query('CREATE TABLE IF NOT EXISTS portfolio_auth (id INT PRIMARY KEY, data JSONB NOT NULL)');
      await pool.query(
        'INSERT INTO portfolio_auth (id, data) VALUES (1, $1::jsonb) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data',
        [JSON.stringify(rec)],
      );
    },

    async putFile(name, buf, contentType) {
      const res = await blob.put(`portfolio/${name}`, buf, { access: 'public', contentType, addRandomSuffix: false });
      return res.url;
    },

    owns(url) {
      try {
        const u = new URL(url);
        return u.protocol === 'https:' && BLOB_HOST.test(u.hostname) && u.pathname.startsWith('/portfolio/');
      } catch {
        return false;
      }
    },

    async deleteFile(url) {
      if (this.owns(url)) await blob.del(url).catch(() => {});
    },
  };
}
