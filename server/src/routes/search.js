const express = require('express');
const db = require('../db');
const { wrap, ok, str, mapSong, mapChord } = require('../utils');
const { listSongs, CHORD_SELECT, mapChordWithVoicing } = require('../services');
const { authOptional } = require('../auth');

const router = express.Router();

function heatText(n) {
  if (n >= 10000) return (n / 10000).toFixed(1).replace(/\.0$/, '') + ' 万';
  return String(n);
}

/** 热搜榜 + 猜你想搜：GET /api/search/hot */
router.get('/hot', wrap(async (_req, res) => {
  const rows = await db.q('SELECT * FROM hot_searches WHERE is_active = true ORDER BY position, id LIMIT 20');
  const cfg = await db.one(`SELECT value FROM app_config WHERE key = 'search_guesses'`);
  ok(res, {
    hot: rows.map((r) => ({ id: r.id, keyword: r.keyword, targetType: r.target_type, badge: r.badge || '', heat: r.heat, heatText: heatText(r.heat) })),
    guesses: (cfg && cfg.value) || [],
  });
}));

/** 综合搜索：GET /api/search?q= —— 曲谱（歌名 / 歌手 / 专辑 / 和弦名）+ 和弦 */
router.get('/', authOptional, wrap(async (req, res) => {
  const q = str(req.query.q, 50);
  if (!q) return ok(res, { q: '', songs: [], chords: [] });
  const uid = req.uid || null;
  const s = await listSongs({ uid, q, pageSize: 8, sort: 'hot' });
  const like = '%' + q + '%';
  // 命中和弦名的曲谱（如搜索「Cadd9」）
  const byChord = await db.q(
    `SELECT s.*, COALESCE((SELECT array_agg(t.name ORDER BY t.sort, t.id) FROM song_tags st JOIN tags t ON t.id = st.tag_id WHERE st.song_id = s.id), '{}') AS tags
     , EXISTS (SELECT 1 FROM favorites fav JOIN favorite_folders f ON f.id = fav.folder_id WHERE f.user_id = $2 AND fav.song_id = s.id) AS is_favorited
     FROM songs s
     WHERE ((s.source_type = 'official' AND s.owner_id IS NULL AND s.status = 'published') OR s.owner_id = $2)
       AND EXISTS (SELECT 1 FROM song_chords sc JOIN chords c ON c.id = sc.chord_id WHERE sc.song_id = s.id AND c.name ILIKE $1)
     ORDER BY s.favorited_count DESC LIMIT 8`,
    [like, uid]
  );
  const seen = new Set(s.items.map((x) => x.id));
  const songs = [...s.items];
  for (const r of byChord) {
    if (!seen.has(r.id)) { songs.push(mapSong(r)); seen.add(r.id); }
  }
  const chords = (await db.q(
    `${CHORD_SELECT} WHERE c.name ILIKE $1 OR COALESCE(c.alias, '') ILIKE $1 OR c.quality IN (SELECT code FROM chord_qualities WHERE label ILIKE $1) ORDER BY c.sort LIMIT 9`,
    [like]
  )).map(mapChordWithVoicing);
  ok(res, { q, songs: songs.slice(0, 10), chords });
}));

module.exports = router;
