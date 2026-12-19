const express = require('express');
const cors = require('cors');
const path = require('path');
const db = require('./db');
const { authOptional } = require('./auth');
const { HttpError } = require('./utils');

const app = express();
app.disable('x-powered-by');
app.use(cors());
app.use(express.json({ limit: '2mb' }));
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads'), { maxAge: '7d' }));
app.use(authOptional);

app.get('/api/health', async (_req, res, next) => {
  try {
    await db.q('SELECT 1');
    res.json({ code: 0, data: { ok: true, db: db.kind, version: '1.0.0', time: new Date().toISOString() } });
  } catch (e) { next(e); }
});

app.use('/api/config', require('./routes/config'));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/home', require('./routes/home'));
app.use('/api/songs', require('./routes/songs'));
app.use('/api/search', require('./routes/search'));
app.use('/api/chords', require('./routes/chords'));
app.use('/api/favorites', require('./routes/favorites'));
app.use('/api/shelves', require('./routes/shelves'));
app.use('/api/practice', require('./routes/practice'));
app.use('/api/requests', require('./routes/requests'));
app.use('/api/me', require('./routes/me'));
app.use('/api', require('./routes/imports')); // POST /api/uploads, POST /api/imports

app.use('/api', (_req, res) => res.status(404).json({ code: 404, message: '接口不存在' }));

// 统一错误处理
// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ code: err.code || err.status, message: err.message });
  }
  if (err && err.name === 'MulterError') {
    const msg = err.code === 'LIMIT_FILE_SIZE' ? '文件不能超过 20MB' : '文件上传失败：' + err.message;
    return res.status(400).json({ code: 400, message: msg });
  }
  if (err && (err.type === 'entity.too.large' || err.status === 413)) {
    return res.status(413).json({ code: 413, message: '请求内容过大' });
  }
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ code: 400, message: '请求 JSON 格式错误' });
  }
  console.error('[error]', err);
  res.status(500).json({ code: 500, message: '服务器开小差了，请稍后再试' });
});

module.exports = app;
