const db = require('./db');
const app = require('./app');

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';

async function main() {
  await db.init();
  app.listen(PORT, HOST, () => {
    console.log(`[xianpu] API ready on http://127.0.0.1:${PORT}  (db: ${db.kind})`);
    console.log(`[xianpu] health: http://127.0.0.1:${PORT}/api/health`);
  });
}

main().catch((e) => {
  console.error('[xianpu] failed to start:', e);
  process.exit(1);
});
