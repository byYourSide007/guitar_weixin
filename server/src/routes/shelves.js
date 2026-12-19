const express = require('express');
const db = require('../db');
const { wrap, ok, str, toInt, mapSong, mapShelf, HttpError } = require('../utils');
const { getSongRow } = require('../services');
const { authRequired } = require('../auth');

const router = express.Router();
router.use(authRequired);

const SONG_TAGS_SQL = `COALESCE((SELECT array_agg(t.name ORDER BY t.sort, t.id) FROM song_tags st JOIN tags t ON t.id = st.tag_id WHERE st.song_id = s.id), '{}') AS tags`;

async function ownedShelf(uid, id, t = db) {
  const s = await t.one('SELECT * FROM shelves WHERE id = $1 AND user_id = $2', [id, uid]);
  if (!s) throw new HttpError(404, '谱夹不存在', 404);
  return s;
}

/** 谱夹总览 + 最近添加：GET /api/shelves */
router.get('/', wrap(async (req, res) => {
  const uid = req.uid;
  const shelves = await db.q(
    `SELECT sh.*, (SELECT count(*)::int FROM shelf_items si WHERE si.shelf_id = sh.id) AS cnt
     FROM shelves sh WHERE sh.user_id = $1 ORDER BY sh.sort_order, sh.id`, [uid]
  );
  const recentRows = await db.q(
    `SELECT s.*, ${SONG_TAGS_SQL}, x.added_at, x.shelf_id, x.shelf_name
     FROM (
       SELECT DISTINCT ON (si.song_id) si.song_id, si.shelf_id, sh.name AS shelf_name, si.added_at
       FROM shelf_items si JOIN shelves sh ON sh.id = si.shelf_id
       WHERE sh.user_id = $1
       ORDER BY si.song_id, si.added_at DESC
     ) x JOIN songs s ON s.id = x.song_id
     ORDER BY x.added_at DESC LIMIT 3`, [uid]
  );
  const recent = recentRows.map((r) => ({
    ...mapSong(r),
    addedAt: r.added_at,
    shelfId: r.shelf_id,
    shelfName: r.shelf_name,
  }));
  const total = await db.one(
    `SELECT count(DISTINCT si.song_id)::int AS n FROM shelf_items si JOIN shelves sh ON sh.id = si.shelf_id WHERE sh.user_id = $1`, [uid]
  );
  const list = shelves.map((r) => mapShelf(r));
  ok(res, {
    totalSongs: total.n,
    shelfCount: list.length,
    shelves: list,
    recent,
  });
}));

/** 新建谱夹：POST /api/shelves { name, description? } */
router.post('/', wrap(async (req, res) => {
  const uid = req.uid;
  const name = str(req.body && req.body.name, 20);
  const description = str(req.body && req.body.description, 60);
  if (!name) throw new HttpError(400, '谱夹名称不能为空');
  const cnt = await db.one('SELECT count(*)::int AS n FROM shelves WHERE user_id = $1', [uid]);
  if (cnt.n >= 20) throw new HttpError(400, '最多创建 20 个谱夹');
  const dup = await db.one('SELECT id FROM shelves WHERE user_id = $1 AND name = $2', [uid, name]);
  if (dup) throw new HttpError(409, '已存在同名谱夹', 409);
  const maxRow = await db.one('SELECT COALESCE(max(sort_order), 0)::int AS m FROM shelves WHERE user_id = $1', [uid]);
  const row = await db.one(
    'INSERT INTO shelves(user_id, name, description, sort_order) VALUES ($1, $2, $3, $4) RETURNING *',
    [uid, name, description, maxRow.m + 1]
  );
  ok(res, { ...mapShelf({ ...row, cnt: 0 }) });
}));

/** 修改谱夹：PATCH /api/shelves/:id */
router.patch('/:id', wrap(async (req, res) => {
  const uid = req.uid;
  const id = toInt(req.params.id, 0);
  await ownedShelf(uid, id);
  const name = str(req.body && req.body.name, 20);
  const description = req.body && req.body.description !== undefined ? str(req.body.description, 60) : null;
  if (req.body && req.body.name !== undefined && !name) throw new HttpError(400, '谱夹名称不能为空');
  if (name) {
    const dup = await db.one('SELECT id FROM shelves WHERE user_id = $1 AND name = $2 AND id <> $3', [uid, name, id]);
    if (dup) throw new HttpError(409, '已存在同名谱夹', 409);
  }
  await db.q(
    `UPDATE shelves SET name = COALESCE($1, name), description = COALESCE($2, description), updated_at = now() WHERE id = $3`,
    [name || null, description, id]
  );
  ok(res, { id, name: name || undefined, description: description === null ? undefined : description });
}));

/** 删除谱夹：DELETE /api/shelves/:id */
router.delete('/:id', wrap(async (req, res) => {
  const uid = req.uid;
  const id = toInt(req.params.id, 0);
  await ownedShelf(uid, id);
  await db.q('DELETE FROM shelves WHERE id = $1', [id]);
  ok(res, { id, removed: true });
}));

/** 谱夹内曲谱：GET /api/shelves/:id */
router.get('/:id', wrap(async (req, res) => {
  const uid = req.uid;
  const id = toInt(req.params.id, 0);
  const shelf = await ownedShelf(uid, id);
  const rows = await db.q(
    `SELECT s.*, ${SONG_TAGS_SQL}, si.added_at,
        EXISTS (SELECT 1 FROM favorites fav JOIN favorite_folders f ON f.id = fav.folder_id WHERE f.user_id = $2 AND fav.song_id = s.id) AS is_favorited
     FROM shelf_items si JOIN songs s ON s.id = si.song_id
     WHERE si.shelf_id = $1 ORDER BY si.added_at DESC, s.id DESC`, [id, uid]
  );
  const songs = rows.map((r) => ({ ...mapSong(r), addedAt: r.added_at }));
  ok(res, {
    shelf: { ...mapShelf({ ...shelf, cnt: songs.length }) },
    songs,
  });
}));

/** 加入谱夹：POST /api/shelves/:id/items { songId } */
router.post('/:id/items', wrap(async (req, res) => {
  const uid = req.uid;
  const id = toInt(req.params.id, 0);
  const songId = toInt(req.body && req.body.songId, 0);
  await ownedShelf(uid, id);
  const song = await getSongRow(songId, uid);
  if (!song) throw new HttpError(404, '曲谱不存在', 404);
  await db.q('INSERT INTO shelf_items(shelf_id, song_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [id, songId]);
  await db.q('UPDATE shelves SET updated_at = now() WHERE id = $1', [id]);
  ok(res, { shelfId: id, songId, added: true });
}));

/** 移出谱夹：DELETE /api/shelves/:id/items/:songId */
router.delete('/:id/items/:songId', wrap(async (req, res) => {
  const uid = req.uid;
  const id = toInt(req.params.id, 0);
  const songId = toInt(req.params.songId, 0);
  await ownedShelf(uid, id);
  await db.q('DELETE FROM shelf_items WHERE shelf_id = $1 AND song_id = $2', [id, songId]);
  ok(res, { shelfId: id, songId, removed: true });
}));

module.exports = router;
