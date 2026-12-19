/**
 * 重置数据库：删除 public schema 下全部表后重新执行 schema.sql（仅用于开发环境！）
 * 用法：npm run reset && npm run seed
 */
const fs = require('fs');
const path = require('path');
const db = require('../src/db');

async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('reset 禁止在 production 执行');
  await db.exec(`
    DROP SCHEMA public CASCADE;
    CREATE SCHEMA public;
  `);
  const sql = fs.readFileSync(path.join(__dirname, '..', '..', 'db', 'schema.sql'), 'utf8');
  await db.exec(sql);
  await db.q(`INSERT INTO schema_migrations(version) VALUES ($1) ON CONFLICT DO NOTHING`, ['v1_initial']);
  console.log(`[reset] database recreated (${db.kind})`);
}

main()
  .catch((e) => { console.error('[reset] failed:', e); process.exitCode = 1; })
  .finally(async () => { await db.close(); });
