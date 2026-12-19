/**
 * 数据库访问层
 * - 若设置了 DATABASE_URL：使用 pg 连接池连接 PostgreSQL（生产 / 云数据库推荐）
 * - 否则：使用内嵌的 PGlite（真实 PostgreSQL 16 的 WASM 版，数据落在 server/.data/pg），
 *   零安装即可本地运行；SQL / 事务 / JSONB 语法与线上 PG 完全一致。
 * 统一导出：init / q / one / exec / tx / close / kind
 */
const path = require('path');
const fs = require('fs');

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

let kind = process.env.DATABASE_URL ? 'pg' : 'pglite';
let pool = null;
let pglite = null;
let ready = null;

function adapterPglite(db) {
  return {
    async q(text, params = []) {
      const r = await db.query(text, params);
      return r.rows || [];
    },
    async exec(sql) {
      await db.exec(sql);
    },
  };
}

function adapterPg(client) {
  return {
    async q(text, params = []) {
      const r = await client.query(text, params);
      return r.rows || [];
    },
    async exec(sql) {
      await client.query(sql);
    },
  };
}

async function init() {
  if (ready) return ready;
  ready = (async () => {
    if (kind === 'pg') {
      const { Pool } = require('pg');
      pool = new Pool({
        connectionString: process.env.DATABASE_URL,
        ssl: process.env.PGSSL === '1' ? { rejectUnauthorized: false } : undefined,
        max: 10,
      });
      await pool.query('select 1');
    } else {
      const { PGlite } = require('@electric-sql/pglite');
      const dir = process.env.PGLITE_DIR || path.join(__dirname, '..', '.data', 'pg');
      fs.mkdirSync(path.dirname(dir), { recursive: true });
      pglite = new PGlite(dir);
      await pglite.waitReady;
    }
  })();
  return ready;
}

/** 基础适配器（非事务） */
function base() {
  if (kind === 'pg') return adapterPg(pool);
  return adapterPglite(pglite);
}

async function q(text, params = []) {
  await init();
  return base().q(text, params);
}

async function one(text, params = []) {
  const rows = await q(text, params);
  return rows[0] || null;
}

async function exec(sql) {
  await init();
  return base().exec(sql);
}

/**
 * 事务：fn 收到 { q, one, exec }，全部绑定在同一连接 / 事务上
 * 用法：await tx(async (t) => { await t.q('insert ...', [...]); })
 */
async function tx(fn) {
  await init();
  if (kind === 'pg') {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const a = adapterPg(client);
      const api = { q: a.q, exec: a.exec, one: async (t, p = []) => (await a.q(t, p))[0] || null };
      const result = await fn(api);
      await client.query('COMMIT');
      return result;
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }
  return pglite.transaction(async (t) => {
    const a = adapterPglite(t);
    const api = { q: a.q, exec: a.exec, one: async (s, p = []) => (await a.q(s, p))[0] || null };
    return fn(api);
  });
}

async function close() {
  try {
    if (pool) await pool.end();
    if (pglite) await pglite.close();
  } finally {
    pool = null;
    pglite = null;
    ready = null;
  }
}

module.exports = { init, q, one, exec, tx, close, get kind() { return kind; } };
