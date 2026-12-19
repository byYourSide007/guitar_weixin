const express = require('express');
const db = require('../db');
const { wrap, ok, str, toInt, publicUser, HttpError } = require('../utils');
const { authRequired, ensureDefaultFolder } = require('../auth');
const { practiceSummary } = require('../practice-service');

const router = express.Router();
router.use(authRequired);

async function mergedSettings(user) {
  const row = await db.one(`SELECT value FROM app_config WHERE key = 'preview_defaults'`);
  return { ...((row && row.value) || {}), ...(user.settings || {}) };
}

/** 个人中心：GET /api/me —— 用户资料 + 统计 + 练习汇总 + 界面偏好 */
router.get('/', wrap(async (req, res) => {
  const uid = req.uid;
  const user = await db.one('SELECT * FROM users WHERE id = $1', [uid]);
  if (!user) throw new HttpError(401, '登录状态已失效，请重新登录', 401);
  await ensureDefaultFolder(uid);
  const [fav, folders, shelf, uploaded, requests] = await Promise.all([
    db.one(`SELECT count(DISTINCT fav.song_id)::int AS n FROM favorites fav JOIN favorite_folders f ON f.id = fav.folder_id WHERE f.user_id = $1`, [uid]),
    db.one(`SELECT count(*)::int AS n FROM favorite_folders WHERE user_id = $1 AND is_default = false`, [uid]),
    db.one(`SELECT count(DISTINCT si.song_id)::int AS n FROM shelf_items si JOIN shelves s ON s.id = si.shelf_id WHERE s.user_id = $1`, [uid]),
    db.one(`SELECT count(*)::int AS n FROM songs WHERE owner_id = $1`, [uid]),
    db.one(`SELECT count(*)::int AS n FROM score_requests WHERE user_id = $1`, [uid]),
  ]);
  const practice = await practiceSummary(uid);
  ok(res, {
    user: { ...publicUser(user), hasAvatar: !!user.avatar_url },
    settings: await mergedSettings(user),
    stats: {
      favoriteSongs: fav.n,
      folderCount: folders.n,
      shelfSongs: shelf.n,
      shelfCount: shelf.n, // 兼容旧字段名（前端展示用 shelfSongs）
      uploadedSongs: uploaded.n,
      requestCount: requests.n,
      totalHours: practice.totalHours,
      streakDays: practice.streakDays,
      weekDays: practice.weekDays,
      weekMinutes: practice.weekMinutes,
    },
    practice,
  });
}));

/** 更新资料 / 界面偏好：PATCH /api/me { nickname?, bio?, avatarUrl?, settings? } */
router.patch('/', wrap(async (req, res) => {
  const uid = req.uid;
  const b = req.body || {};
  const sets = [];
  const params = [uid];
  const push = (sql, val) => { params.push(val); sets.push(sql.replace('?', '$' + params.length)); };
  if (b.nickname !== undefined) {
    const nickname = str(b.nickname, 20);
    if (!nickname) throw new HttpError(400, '昵称不能为空');
    push('nickname = ?', nickname);
  }
  if (b.bio !== undefined) push('bio = ?', str(b.bio, 60));
  if (b.avatarUrl !== undefined) push('avatar_url = ?', str(b.avatarUrl, 500) || null);
  if (b.settings !== undefined) {
    if (typeof b.settings !== 'object' || Array.isArray(b.settings) || b.settings === null) throw new HttpError(400, 'settings 需为对象');
    const allowed = ['keyShift', 'capoOverride', 'fontScale', 'scrollSpeed', 'showChords', 'eyeCare', 'keepAwake'];
    const clean = {};
    for (const k of allowed) if (b.settings[k] !== undefined) clean[k] = b.settings[k];
    if (clean.fontScale !== undefined) clean.fontScale = Math.min(1.4, Math.max(0.85, Number(clean.fontScale) || 1));
    if (clean.scrollSpeed !== undefined) clean.scrollSpeed = Math.min(5, Math.max(1, toInt(clean.scrollSpeed, 3)));
    if (clean.keyShift !== undefined) clean.keyShift = Math.min(11, Math.max(0, toInt(clean.keyShift, 0)));
    push('settings = settings || ?::jsonb', JSON.stringify(clean));
  }
  if (!sets.length) throw new HttpError(400, '没有可更新的字段');
  const row = await db.one(`UPDATE users SET ${sets.join(', ')}, updated_at = now() WHERE id = $1 RETURNING *`, params);
  if (!row) throw new HttpError(401, '登录状态已失效，请重新登录', 401);
  ok(res, { user: publicUser(row), settings: await mergedSettings(row) });
}));

module.exports = router;
