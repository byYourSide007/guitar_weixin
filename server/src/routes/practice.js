const express = require('express');
const db = require('../db');
const { wrap, ok, toInt, HttpError } = require('../utils');
const { authRequired } = require('../auth');
const { practiceSummary } = require('../practice-service');

const router = express.Router();
router.use(authRequired);

/** 打卡：POST /api/practice { minutes } → 当日累加（单日上限 600 分钟） */
router.post('/', wrap(async (req, res) => {
  const uid = req.uid;
  const minutes = toInt(req.body && req.body.minutes, 0);
  if (minutes < 1 || minutes > 600) throw new HttpError(400, '练习时长需在 1–600 分钟之间');
  await db.q(
    `INSERT INTO practice_logs(user_id, practiced_on, minutes) VALUES ($1, CURRENT_DATE, $2)
     ON CONFLICT (user_id, practiced_on)
     DO UPDATE SET minutes = LEAST(600, practice_logs.minutes + EXCLUDED.minutes), updated_at = now()`,
    [uid, minutes]
  );
  ok(res, await practiceSummary(uid));
}));

/** 练习统计：GET /api/practice/summary */
router.get('/summary', wrap(async (req, res) => {
  ok(res, await practiceSummary(req.uid));
}));

module.exports = router;
