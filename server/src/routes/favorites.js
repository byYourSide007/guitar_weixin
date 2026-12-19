const express = require('express');
const db = require('../db');
const { wrap, ok, str, toInt, mapSong, mapFolder, HttpError } = require('../utils');
const { getSongRow, getSongUserState } = require('../services');
const { authRequired, ensureDefaultFolder } = require('../auth');

const router = express.Router();
router.use(authRequired);

const SONG_TAGS_SQL = `COALESCE((SELECT array_agg(t.name ORDER BY t.sort, t.id) FROM song_tags st JOIN tags t ON t.id = st.tag_id WHERE st.song_id = s.id), '{}') AS tags`;

/** 当前用户全部收藏夹（含默认收藏夹），带曲谱数与四宫格封面 */
async function folderList(uid, t = db) {
  const rows = await t.q(
    `SELECT f.*, (SELECT count(*)::int FROM favorites fav WHERE fav.folder_id = f.id) AS cnt
     FROM favorite_folders f WHERE f.user_id = $1 ORDER BY f.is_default DESC, f.sort_order, f.id`, [uid]
  );
  const covers = await t.q(
    `SELECT fav.folder_id, s.cover_key FROM favorites fav
     JOIN favorite_folders f ON f.id = fav.folder_id JOIN songs s ON s.id = fav.song_id
     WHERE f.user_id = $1 ORDER BY fav.created_at DESC`, [uid]
  );
  const byFolder = new Map();
  for (const c of covers) {
    if (!byFolder.has(c.folder_id)) byFolder.set(c.folder_id, []);
    const arr = byFolder.get(c.folder_id);
    if (arr.length < 4) arr.push(c.cover_key);
  }
  return rows.map((r) => mapFolder({ ...r, cover_keys: byFolder.get(r.id) || [] }));
}

async function ownedFolder(uid, id, t = db) {
  const f = await t.one('SELECT * FROM favorite_folders WHERE id = $1 AND user_id = $2', [id, uid]);
  if (!f) throw new HttpError(404, '收藏夹不存在', 404);
  return f;
}

async function stillFavorited(uid, songId, t = db) {
  const r = await t.one(
    `SELECT 1 AS ok FROM favorites fav JOIN favorite_folders f ON f.id = fav.folder_id WHERE f.user_id = $1 AND fav.song_id = $2 LIMIT 1`,
    [uid, songId]
  );
  return !!r;
}

async function bumpFavCount(t, songId, delta) {
  if (!delta) return;
  await t.q('UPDATE songs SET favorited_count = GREATEST(0, favorited_count + $2) WHERE id = $1', [songId, delta]);
}

/** 插入收藏夹（带重名 / 数量上限校验） */
async function insertFolder(t, uid, name) {
  const clean = str(name, 20);
  if (!clean) throw new HttpError(400, '收藏夹名称不能为空');
  const cnt = await t.one('SELECT count(*)::int AS n FROM favorite_folders WHERE user_id = $1', [uid]);
  if (cnt.n >= 20) throw new HttpError(400, '最多创建 20 个收藏夹');
  const dup = await t.one('SELECT id FROM favorite_folders WHERE user_id = $1 AND name = $2', [uid, clean]);
  if (dup) throw new HttpError(409, '已存在同名收藏夹', 409);
  const maxRow = await t.one('SELECT COALESCE(max(sort_order), 0)::int AS m FROM favorite_folders WHERE user_id = $1', [uid]);
  return t.one(
    'INSERT INTO favorite_folders(user_id, name, sort_order) VALUES ($1, $2, $3) RETURNING *',
    [uid, clean, maxRow.m + 1]
  );
}

/** 收藏夹总览：GET /api/favorites */
router.get('/', wrap(async (req, res) => {
  const uid = req.uid;
  await ensureDefaultFolder(uid);
  const folders = await folderList(uid);
  const total = await db.one(
    `SELECT count(DISTINCT fav.song_id)::int AS n FROM favorites fav JOIN favorite_folders f ON f.id = fav.folder_id WHERE f.user_id = $1`, [uid]
  );
  const covers = await db.q(
    `SELECT s.cover_key, s.cover_char, max(fav.created_at) AS t FROM favorites fav
     JOIN favorite_folders f ON f.id = fav.folder_id JOIN songs s ON s.id = fav.song_id
     WHERE f.user_id = $1 GROUP BY s.id, s.cover_key, s.cover_char ORDER BY t DESC LIMIT 3`, [uid]
  );
  ok(res, {
    totalSongs: total.n,
    defaultFolder: folders.find((f) => f.isDefault) || null,
    folders: folders.filter((f) => !f.isDefault),
    allCovers: covers.map((c) => ({ coverKey: c.cover_key, coverChar: c.cover_char })),
  });
}));

/** 新建收藏夹：POST /api/favorites/folders { name } */
router.post('/folders', wrap(async (req, res) => {
  const folder = await db.tx(async (t) => insertFolder(t, req.uid, req.body && req.body.name));
  ok(res, mapFolder({ ...folder, cnt: 0, cover_keys: [] }));
}));

/** 重命名收藏夹：PATCH /api/favorites/folders/:id { name } */
router.patch('/folders/:id', wrap(async (req, res) => {
  const uid = req.uid;
  const id = toInt(req.params.id, 0);
  const f = await ownedFolder(uid, id);
  if (f.is_default) throw new HttpError(400, '默认收藏夹不可重命名');
  const name = str(req.body && req.body.name, 20);
  if (!name) throw new HttpError(400, '收藏夹名称不能为空');
  const dup = await db.one('SELECT id FROM favorite_folders WHERE user_id = $1 AND name = $2 AND id <> $3', [uid, name, id]);
  if (dup) throw new HttpError(409, '已存在同名收藏夹', 409);
  await db.q('UPDATE favorite_folders SET name = $1, updated_at = now() WHERE id = $2', [name, id]);
  ok(res, { id, name });
}));

/** 删除收藏夹：DELETE /api/favorites/folders/:id */
router.delete('/folders/:id', wrap(async (req, res) => {
  const uid = req.uid;
  const id = toInt(req.params.id, 0);
  const result = await db.tx(async (t) => {
    const f = await ownedFolder(uid, id, t);
    if (f.is_default) throw new HttpError(400, '默认收藏夹不可删除');
    const songs = await t.q('SELECT DISTINCT song_id FROM favorites WHERE folder_id = $1', [id]);
    await t.q('DELETE FROM favorite_folders WHERE id = $1', [id]);
    for (const r of songs) {
      if (!(await stillFavorited(uid, r.song_id, t))) await bumpFavCount(t, r.song_id, -1);
    }
    return { id, removed: true };
  });
  ok(res, result);
}));

/**
 * 收藏到收藏夹（S14 弹层提交）：POST /api/favorites/toggle { songId, folderIds: number[], newFolderName?: string }
 * 规则：folderIds 为最终勾选结果（可为空 = 取消收藏）；newFolderName 存在时先新建并自动勾选。
 */
router.post('/toggle', wrap(async (req, res) => {
  const uid = req.uid;
  const songId = toInt(req.body && req.body.songId, 0);
  const song = await getSongRow(songId, uid);
  if (!song) throw new HttpError(404, '曲谱不存在', 404);
  const newFolderName = str(req.body && req.body.newFolderName, 20);
  let targetIds = Array.isArray(req.body && req.body.folderIds) ? req.body.folderIds.map((x) => toInt(x, 0)) : [];

  const state = await db.tx(async (t) => {
    const mine = await t.q('SELECT id FROM favorite_folders WHERE user_id = $1', [uid]);
    const ownIds = new Set(mine.map((r) => r.id));
    if (newFolderName) {
      const exist = await t.one('SELECT id FROM favorite_folders WHERE user_id = $1 AND name = $2', [uid, newFolderName]);
      const created = exist || (await insertFolder(t, uid, newFolderName));
      ownIds.add(created.id);
      targetIds.push(created.id);
    }
    targetIds = Array.from(new Set(targetIds)).filter((id) => ownIds.has(id));

    const existing = await t.q(
      `SELECT fav.folder_id FROM favorites fav JOIN favorite_folders f ON f.id = fav.folder_id WHERE f.user_id = $1 AND fav.song_id = $2`,
      [uid, songId]
    );
    const existingIds = new Set(existing.map((r) => r.folder_id));
    const targetSet = new Set(targetIds);
    const was = existingIds.size > 0;
    const now = targetIds.length > 0;

    for (const fid of existingIds) {
      if (!targetSet.has(fid)) await t.q('DELETE FROM favorites WHERE folder_id = $1 AND song_id = $2', [fid, songId]);
    }
    for (const fid of targetIds) {
      if (!existingIds.has(fid)) {
        await t.q('INSERT INTO favorites(folder_id, song_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [fid, songId]);
      }
    }
    if (was !== now) await bumpFavCount(t, songId, now ? 1 : -1);
    if (now) await t.q('UPDATE favorite_folders SET updated_at = now() WHERE id = ANY($1::int[])', [targetIds]);
    return { folderIds: targetIds, isFavorited: now };
  });
  ok(res, { ...state, folders: await folderList(uid) });
}));

/** 列表页 / 预览页 ♡ 快捷切换：POST /api/favorites/quick { songId } */
router.post('/quick', wrap(async (req, res) => {
  const uid = req.uid;
  const songId = toInt(req.body && req.body.songId, 0);
  const song = await getSongRow(songId, uid);
  if (!song) throw new HttpError(404, '曲谱不存在', 404);
  const state = await db.tx(async (t) => {
    const existing = await t.q(
      `SELECT fav.folder_id FROM favorites fav JOIN favorite_folders f ON f.id = fav.folder_id WHERE f.user_id = $1 AND fav.song_id = $2`,
      [uid, songId]
    );
    if (existing.length) {
      await t.q(
        `DELETE FROM favorites fav USING favorite_folders f WHERE fav.folder_id = f.id AND f.user_id = $1 AND fav.song_id = $2`,
        [uid, songId]
      );
      await bumpFavCount(t, songId, -1);
      return { isFavorited: false, folderIds: [] };
    }
    let def = await t.one('SELECT * FROM favorite_folders WHERE user_id = $1 AND is_default = true', [uid]);
    if (!def) {
      def = await t.one(`INSERT INTO favorite_folders(user_id, name, is_default) VALUES ($1, '我的收藏', true) RETURNING *`, [uid]);
    }
    await t.q('INSERT INTO favorites(folder_id, song_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [def.id, songId]);
    await bumpFavCount(t, songId, 1);
    return { isFavorited: true, folderIds: [def.id] };
  });
  ok(res, state);
}));

/** 取消收藏（移出全部收藏夹）：DELETE /api/favorites/songs/:songId */
router.delete('/songs/:songId', wrap(async (req, res) => {
  const uid = req.uid;
  const songId = toInt(req.params.songId, 0);
  await db.tx(async (t) => {
    const existing = await t.q(
      `SELECT fav.folder_id FROM favorites fav JOIN favorite_folders f ON f.id = fav.folder_id WHERE f.user_id = $1 AND fav.song_id = $2`,
      [uid, songId]
    );
    if (!existing.length) return;
    await t.q(
      `DELETE FROM favorites fav USING favorite_folders f WHERE fav.folder_id = f.id AND f.user_id = $1 AND fav.song_id = $2`,
      [uid, songId]
    );
    await bumpFavCount(t, songId, -1);
  });
  ok(res, { isFavorited: false, folderIds: [] });
}));

/** 收藏夹内曲谱：GET /api/favorites/folders/:id/songs （id 传 all 表示全部收藏） */
router.get('/folders/:id/songs', wrap(async (req, res) => {
  const uid = req.uid;
  const isAll = req.params.id === 'all';
  const folderId = isAll ? 0 : toInt(req.params.id, 0);
  let folder = { id: 'all', name: '全部收藏', isDefault: false, count: 0 };
  if (!isAll) {
    const f = await ownedFolder(uid, folderId);
    const c = await db.one('SELECT count(*)::int AS n FROM favorites WHERE folder_id = $1', [folderId]);
    folder = { id: f.id, name: f.name, isDefault: !!f.is_default, count: c.n };
  }
  const params = [uid];
  let cond = '';
  if (!isAll) { params.push(folderId); cond = 'AND fav.folder_id = $2'; }
  const rows = await db.q(
    `SELECT s.*, ${SONG_TAGS_SQL}, true AS is_favorited, max(fav.created_at) AS favorited_at,
            array_agg(DISTINCT fav.folder_id ORDER BY fav.folder_id) AS folder_ids
     FROM songs s JOIN favorites fav ON fav.song_id = s.id JOIN favorite_folders f ON f.id = fav.folder_id AND f.user_id = $1
     WHERE true ${cond}
     GROUP BY s.id ORDER BY favorited_at DESC, s.id DESC`,
    params
  );
  const totalRow = await db.one(
    `SELECT count(DISTINCT fav.song_id)::int AS n FROM favorites fav JOIN favorite_folders f ON f.id = fav.folder_id WHERE f.user_id = $1`, [uid]
  );
  if (isAll) folder.count = totalRow.n;
  const songs = rows.map((r) => ({ ...mapSong(r), favoritedAt: r.favorited_at, folderIds: r.folder_ids || [] }));
  ok(res, { folder, songs });
}));

/** 从某个收藏夹移除一首：DELETE /api/favorites/folders/:folderId/songs/:songId */
router.delete('/folders/:folderId/songs/:songId', wrap(async (req, res) => {
  const uid = req.uid;
  const folderId = toInt(req.params.folderId, 0);
  const songId = toInt(req.params.songId, 0);
  const folder = await ownedFolder(uid, folderId);
  if (folder.is_default) {
    // 默认收藏夹允许移除；若歌曲同时在其他收藏夹则仍保留收藏状态
  }
  await db.tx(async (t) => {
    await t.q('DELETE FROM favorites WHERE folder_id = $1 AND song_id = $2', [folderId, songId]);
    if (!(await stillFavorited(uid, songId, t))) await bumpFavCount(t, songId, -1);
  });
  const state = await getSongUserState(uid, songId);
  ok(res, state);
}));

module.exports = router;
