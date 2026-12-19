const express = require('express');
const db = require('../db');
const { wrap, ok, str, publicUser, HttpError } = require('../utils');
const { signToken, createUser, code2session, ensureDefaultFolder, DEV_LOGIN } = require('../auth');

const router = express.Router();

/** 微信登录：POST /api/auth/wechat { code } */
router.post('/wechat', wrap(async (req, res) => {
  const code = str(req.body && req.body.code, 200);
  if (!code) throw new HttpError(400, '缺少登录 code');
  const sess = await code2session(code);
  let user = await db.one('SELECT * FROM users WHERE openid = $1', [sess.openid]);
  let isNew = false;
  if (!user) {
    user = await createUser(sess.openid, { unionid: sess.unionid, nickname: '微信用户' });
    isNew = true;
  } else {
    await ensureDefaultFolder(user.id);
  }
  ok(res, { token: signToken(user.id), user: publicUser(user), isNew });
}));

/**
 * 体验登录（开发 / 评审用）：POST /api/auth/dev
 * 默认进入演示用户「阿弦」（带示例收藏夹 / 谱夹 / 练习记录）
 */
router.post('/dev', wrap(async (req, res) => {
  if (!DEV_LOGIN) throw new HttpError(403, '当前环境已关闭体验登录');
  const openid = 'dev_default';
  let user = await db.one('SELECT * FROM users WHERE openid = $1', [openid]);
  let isNew = false;
  if (!user) {
    user = await createUser(openid, { nickname: str(req.body && req.body.nickname, 20) || '阿弦' });
    isNew = true;
  } else {
    await ensureDefaultFolder(user.id);
  }
  ok(res, { token: signToken(user.id), user: publicUser(user), isNew });
}));

module.exports = router;
