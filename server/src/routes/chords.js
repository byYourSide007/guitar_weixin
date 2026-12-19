const express = require('express');
const db = require('../db');
const { wrap, ok, str, mapSong, HttpError, toInt } = require('../utils');
const { CHORD_SELECT, mapChordWithVoicing } = require('../services');
const { authOptional } = require('../auth');

const router = express.Router();

const ROOTS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
/** 和弦库筛选页签（与 S10 设计稿一致） */
const FILTERS = [
  { key: 'all', label: '全部' },
  { key: 'major', label: '大三', qualities: ['major'] },
  { key: 'minor', label: '小三', qualities: ['minor'] },
  { key: '7', label: '七和弦', qualities: ['7'] },
  { key: 'maj7', label: '大七', qualities: ['maj7'] },
  { key: 'm7', label: '小七', qualities: ['m7'] },
  { key: 'sus', label: '挂留', qualities: ['sus4', 'sus2'] },
  { key: 'add9', label: '加九', qualities: ['add9'] },
  { key: '6', label: '六和弦', qualities: ['6'] },
];

/** 和弦库筛选项：GET /api/chords/meta */
router.get('/meta', wrap(async (_req, res) => {
  ok(res, { roots: ROOTS, filters: FILTERS.map(({ key, label }) => ({ key, label })) });
}));

/** 和弦列表：GET /api/chords?root=C&quality=all&q= */
router.get('/', wrap(async (req, res) => {
  const q = str(req.query.q, 30);
  const root = str(req.query.root, 4) || 'C';
  const quality = str(req.query.quality, 10) || 'all';
  const params = [];
  const where = [];
  if (q) {
    params.push('%' + q + '%');
    where.push(`(c.name ILIKE $${params.length} OR COALESCE(c.alias,'') ILIKE $${params.length})`);
  } else {
    params.push(root);
    where.push(`c.root = $${params.length}`);
  }
  const f = FILTERS.find((x) => x.key === quality);
  if (f && f.qualities) {
    params.push(f.qualities);
    where.push(`c.quality = ANY($${params.length}::text[])`);
  }
  const rows = await db.q(`${CHORD_SELECT} WHERE ${where.join(' AND ')} ORDER BY c.sort, c.id LIMIT 60`, params);
  ok(res, { root: q ? '' : root, quality, items: rows.map(mapChordWithVoicing) });
}));

/** 和弦详情：GET /api/chords/:id —— 全部把位 + 指法说明 + 含该和弦的曲谱 */
router.get('/:id', authOptional, wrap(async (req, res) => {
  const id = toInt(req.params.id, 0);
  const chordRow = await db.one(
    `SELECT c.*, q.label AS quality_label FROM chords c JOIN chord_qualities q ON q.code = c.quality WHERE c.id = $1`,
    [id]
  );
  if (!chordRow) throw new HttpError(404, '和弦不存在', 404);
  const chord = mapChordLike(chordRow);
  const vs = await db.q('SELECT * FROM chord_voicings WHERE chord_id = $1 ORDER BY is_default DESC, sort, id', [id]);
  const voicings = vs.map((v) => ({
    id: v.id, name: v.name, baseFret: v.base_fret, frets: v.frets, barre: v.barre || null,
    fingers: v.fingers || [], note: v.note || '', isDefault: !!v.is_default,
  }));
  const songs = (await db.q(
    `SELECT s.*, COALESCE((SELECT array_agg(t.name ORDER BY t.sort, t.id) FROM song_tags st JOIN tags t ON t.id = st.tag_id WHERE st.song_id = s.id), '{}') AS tags
     , EXISTS (SELECT 1 FROM favorites fav JOIN favorite_folders f ON f.id = fav.folder_id WHERE f.user_id = $2 AND fav.song_id = s.id) AS is_favorited
     FROM songs s
     WHERE ((s.source_type = 'official' AND s.owner_id IS NULL AND s.status = 'published') OR s.owner_id = $2)
       AND EXISTS (SELECT 1 FROM song_chords sc WHERE sc.song_id = s.id AND sc.chord_id = $1)
     ORDER BY s.favorited_count DESC, s.id LIMIT 12`,
    [id, req.uid || null]
  )).map(mapSong);
  const totalRow = await db.one(
    `SELECT count(DISTINCT s.id)::int AS n FROM songs s JOIN song_chords sc ON sc.song_id = s.id
     WHERE sc.chord_id = $1 AND ((s.source_type = 'official' AND s.owner_id IS NULL AND s.status = 'published') OR s.owner_id = $2)`,
    [id, req.uid || null]
  );
  ok(res, { chord, voicings, songs, songTotal: totalRow.n });
}));

function mapChordLike(r) {
  return {
    id: r.id, name: r.name, root: r.root, rootPc: r.root_pc, quality: r.quality, qualityLabel: r.quality_label || '',
    notes: r.notes || [], alias: r.alias || '', description: r.description || '',
  };
}

module.exports = router;
