const express = require('express');
const db = require('../db');
const { wrap, ok, str, toInt, HttpError, pickCoverKey } = require('../utils');
const { authOptional, authRequired } = require('../auth');

const router = express.Router();
const TYPES = ['弹唱谱', '指弹谱', '独奏谱', '前奏谱'];

function buildTags(r) {
  return [
    r.type,
    r.key_name ? `${r.key_name} 调` : '',
    r.capo !== null && r.capo !== undefined && r.capo !== '' ? `变调夹 ${r.capo} 品` : '',
    r.deadline_days ? `${r.deadline_days} 天内` : '',
  ].filter(Boolean);
}

function mapRequest(r, uid) {
  return {
    id: r.id,
    title: r.title,
    artist: r.artist,
    coverKey: pickCoverKey(r.title),
    coverChar: Array.from(String(r.title || '谱'))[0] || '谱',
    type: r.type,
    keyName: r.key_name || '',
    capo: r.capo,
    deadlineDays: r.deadline_days,
    rewardBeans: r.reward_beans,
    note: r.note || '',
    tags: Array.isArray(r.tags) && r.tags.length ? r.tags : buildTags(r),
    status: r.status,
    createdAt: r.created_at,
    author: { nickname: r.author_nickname || '琴友' },
    acceptedBy: r.accepter_nickname ? { nickname: r.accepter_nickname } : null,
    isOwner: !!(uid && uid === r.user_id),
    acceptedByMe: !!(uid && uid === r.accepted_by),
    canAccept: r.status === 'wait' && !!uid && uid !== r.user_id,
  };
}

const REQUEST_SELECT = `
  SELECT r.*, u.nickname AS author_nickname, a.nickname AS accepter_nickname
  FROM score_requests r
  JOIN users u ON u.id = r.user_id
  LEFT JOIN users a ON a.id = r.accepted_by`;

/** 求谱墙列表：GET /api/requests?status=all|wait|doing|done */
router.get('/', authOptional, wrap(async (req, res) => {
  const status = ['wait', 'doing', 'done'].includes(req.query.status) ? req.query.status : 'all';
  const params = [];
  let where = '';
  if (status !== 'all') { params.push(status); where = 'WHERE r.status = $1'; }
  const rows = await db.q(`${REQUEST_SELECT} ${where} ORDER BY CASE r.status WHEN 'doing' THEN 0 WHEN 'wait' THEN 1 ELSE 2 END, r.created_at DESC LIMIT 40`, params);
  const counts = await db.q(`SELECT status, count(*)::int AS n FROM score_requests GROUP BY status`);
  const countMap = Object.fromEntries(counts.map((c) => [c.status, c.n]));
  ok(res, {
    items: rows.map((r) => mapRequest(r, req.uid || null)),
    status,
    stats: { total: Object.values(countMap).reduce((a, b) => a + b, 0), wait: countMap.wait || 0, doing: countMap.doing || 0, done: countMap.done || 0 },
  });
}));

/** 发布求谱：POST /api/requests { title, artist, type, keyName, capo, deadlineDays, rewardBeans, note } */
router.post('/', authRequired, wrap(async (req, res) => {
  const uid = req.uid;
  const b = req.body || {};
  const title = str(b.title, 40);
  const artist = str(b.artist, 40) || '未知歌手';
  if (!title) throw new HttpError(400, '请填写想求的曲名');
  const type = TYPES.includes(b.type) ? b.type : '弹唱谱';
  const keyName = str(b.keyName, 4) || null;
  const capo = b.capo === undefined || b.capo === null || b.capo === '' ? null : Math.min(12, Math.max(0, toInt(b.capo, 0)));
  const deadlineDays = Math.min(30, Math.max(1, toInt(b.deadlineDays, 3)));
  const rewardBeans = toInt(b.rewardBeans, 100);
  if (rewardBeans < 10) throw new HttpError(400, '悬赏至少 10 谱豆');
  if (rewardBeans > 5000) throw new HttpError(400, '单次悬赏最多 5000 谱豆');
  const note = str(b.note, 120);

  const row = await db.tx(async (t) => {
    const u = await t.one('SELECT * FROM users WHERE id = $1 FOR UPDATE', [uid]);
    if (!u) throw new HttpError(401, '用户不存在');
    if (u.beans < rewardBeans) throw new HttpError(400, `谱豆不足（当前 ${u.beans}，需要 ${rewardBeans}）`);
    await t.q('UPDATE users SET beans = beans - $2, updated_at = now() WHERE id = $1', [uid, rewardBeans]);
    const tags = buildTags({ type, key_name: keyName, capo, deadline_days: deadlineDays });
    const r = await t.one(
      `INSERT INTO score_requests(user_id, title, artist, type, key_name, capo, deadline_days, reward_beans, note, tags)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [uid, title, artist, type, keyName, capo, deadlineDays, rewardBeans, note, tags]
    );
    await t.q(
      `INSERT INTO bean_ledger(user_id, delta, reason, ref_type, ref_id) VALUES ($1,$2,'发布求谱悬赏','request',$3)`,
      [uid, -rewardBeans, r.id]
    );
    return r;
  });
  const full = await db.one(`${REQUEST_SELECT} WHERE r.id = $1`, [row.id]);
  ok(res, { request: mapRequest(full, uid), beans: (await db.one('SELECT beans FROM users WHERE id = $1', [uid])).beans });
}));

/** 接谱：POST /api/requests/:id/accept */
router.post('/:id/accept', authRequired, wrap(async (req, res) => {
  const uid = req.uid;
  const id = toInt(req.params.id, 0);
  const full = await db.tx(async (t) => {
    const r = await t.one('SELECT * FROM score_requests WHERE id = $1 FOR UPDATE', [id]);
    if (!r) throw new HttpError(404, '求谱不存在', 404);
    if (r.status !== 'wait') throw new HttpError(400, r.status === 'doing' ? '已有谱友接单啦' : '该求谱已完成', 400);
    if (r.user_id === uid) throw new HttpError(400, '不能接自己发布的求谱', 400);
    await t.q(`UPDATE score_requests SET status = 'doing', accepted_by = $2, accepted_at = now(), updated_at = now() WHERE id = $1`, [id, uid]);
    return t.one(`${REQUEST_SELECT} WHERE r.id = $1`, [id]);
  });
  ok(res, mapRequest(full, uid));
}));

/** 完成求谱（接谱人交付）：POST /api/requests/:id/complete —— 悬赏谱豆转给接谱人 */
router.post('/:id/complete', authRequired, wrap(async (req, res) => {
  const uid = req.uid;
  const id = toInt(req.params.id, 0);
  const full = await db.tx(async (t) => {
    const r = await t.one('SELECT * FROM score_requests WHERE id = $1 FOR UPDATE', [id]);
    if (!r) throw new HttpError(404, '求谱不存在', 404);
    if (r.status !== 'doing') throw new HttpError(400, '当前状态不可交付', 400);
    if (r.accepted_by !== uid && r.user_id !== uid) throw new HttpError(403, '只有接谱人或求谱人可以确认完成', 403);
    await t.q(`UPDATE score_requests SET status = 'done', completed_at = now(), updated_at = now() WHERE id = $1`, [id]);
    if (r.accepted_by) {
      await t.q('UPDATE users SET beans = beans + $2, updated_at = now() WHERE id = $1', [r.accepted_by, r.reward_beans]);
      await t.q(
        `INSERT INTO bean_ledger(user_id, delta, reason, ref_type, ref_id) VALUES ($1,$2,'完成求谱悬赏','request',$3)`,
        [r.accepted_by, r.reward_beans, r.id]
      );
    }
    return t.one(`${REQUEST_SELECT} WHERE r.id = $1`, [id]);
  });
  ok(res, mapRequest(full, uid));
}));

module.exports = router;
