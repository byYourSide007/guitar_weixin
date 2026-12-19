/**
 * 迁移脚本：执行 db/schema.sql（幂等：全部 CREATE IF NOT EXISTS / CREATE OR REPLACE）
 * 用法：npm run migrate
 */
const fs = require('fs');
const path = require('path');
const db = require('../src/db');

async function main() {
  const schemaPath = path.join(__dirname, '..', '..', 'db', 'schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');
  await db.exec(sql);
  await db.q(
    `INSERT INTO schema_migrations(version) VALUES ($1) ON CONFLICT (version) DO NOTHING`,
    ['v1_initial']
  );
  console.log(`[migrate] schema applied (${db.kind})`);
}

main()
  .catch((e) => { console.error('[migrate] failed:', e); process.exitCode = 1; })
  .finally(async () => { await db.close(); });
