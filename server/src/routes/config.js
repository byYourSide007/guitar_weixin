const express = require('express');
const db = require('../db');
const { wrap, ok } = require('../utils');
const { DEV_LOGIN } = require('../auth');

const router = express.Router();

/** 公开配置：GET /api/config —— 协议文案、导入提示、预览默认设置、登录能力开关 */
router.get('/', wrap(async (_req, res) => {
  const rows = await db.q('SELECT key, value FROM app_config');
  const config = {};
  for (const r of rows) config[r.key] = r.value;
  ok(res, {
    config,
    features: {
      wechatLogin: !!(process.env.WECHAT_APPID && process.env.WECHAT_SECRET),
      devLogin: DEV_LOGIN,
    },
    version: '1.0.0',
  });
}));

module.exports = router;
