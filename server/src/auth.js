/** 鉴权：JWT 签发与校验、微信 code2session、默认收藏夹 */
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const db = require('./db');
const { HttpError } = require('./utils');

const SECRET = process.env.JWT_SECRET || 'xianpu-dev-secret-change-me';
// 显式设置 ALLOW_DEV_LOGIN=1/0 时以它为准（Docker 部署验收期可临时设为 1，上线改 0）；
// 未设置时：开发环境默认开启，生产环境（NODE_ENV=production）默认关闭。
const allowDevEnv = process.env.ALLOW_DEV_LOGIN;
const DEV_LOGIN = allowDevEnv === '1'
  ? true
  : allowDevEnv === '0'
    ? false
    : process.env.NODE_ENV !== 'production';

function signToken(uid) {
  return jwt.sign({ uid }, SECRET, { expiresIn: '30d' });
}

function readToken(req) {
  const h = req.headers.authorization || '';
  const m = /^Bearer\s+(.+)$/i.exec(h);
  return m ? m[1] : null;
}

/** 可选登录：有合法 token 则挂载 req.uid，否则匿名 */
function authOptional(req, _res, next) {
  const token = readToken(req);
  if (token) {
    try {
      const payload = jwt.verify(token, SECRET);
      if (payload && payload.uid) req.uid = payload.uid;
    } catch (e) { /* 忽略无效 token，按游客处理 */ }
  }
  next();
}

function authRequired(req, _res, next) {
  if (!req.uid) return next(new HttpError(401, '请先登录', 401));
  next();
}

/** 为用户创建默认收藏夹「我的收藏」（如不存在） */
async function ensureDefaultFolder(userId, t = null) {
  const runner = t || db;
  const existing = await runner.one('SELECT * FROM favorite_folders WHERE user_id=$1 AND is_default=true', [userId]);
  if (existing) return existing;
  return runner.one(
    `INSERT INTO favorite_folders(user_id, name, is_default, sort_order) VALUES ($1, '我的收藏', true, 0) RETURNING *`,
    [userId]
  );
}

/** 新建用户 + 默认收藏夹 */
async function createUser(openid, profile = {}) {
  const uid = crypto.randomUUID();
  const nickname = (profile.nickname || '琴友').slice(0, 20);
  return db.tx(async (t) => {
    const row = await t.one(
      `INSERT INTO users(id, openid, unionid, nickname, avatar_url) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [uid, openid, profile.unionid || null, nickname, profile.avatarUrl || null]
    );
    await ensureDefaultFolder(uid, t);
    return row;
  });
}

/** 微信 code2session（需配置 WECHAT_APPID / WECHAT_SECRET） */
async function code2session(code) {
  const appid = process.env.WECHAT_APPID;
  const secret = process.env.WECHAT_SECRET;
  if (!appid || !secret) {
    throw new HttpError(503, '服务端尚未配置微信登录（WECHAT_APPID / WECHAT_SECRET），可先使用体验登录', 503);
  }
  const url = `https://api.weixin.qq.com/sns/jscode2session?appid=${encodeURIComponent(appid)}&secret=${encodeURIComponent(secret)}&js_code=${encodeURIComponent(code)}&grant_type=authorization_code`;
  const resp = await fetch(url, { signal: AbortSignal.timeout(8000) });
  const data = await resp.json();
  if (!data.openid) throw new HttpError(401, `微信登录失败：${data.errmsg || '无效 code'}`, 401);
  return data; // { openid, session_key, unionid? }
}

module.exports = { signToken, authOptional, authRequired, ensureDefaultFolder, createUser, code2session, DEV_LOGIN };
