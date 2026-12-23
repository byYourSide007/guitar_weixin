const express = require('express');
const db = require('../db');
const { wrap, ok, mapSong } = require('../utils');
const {
  getSongRow, getSections, getChordsByNames, CHORD_SELECT, mapChordWithVoicing,
  songSelect, getSongVersionsByTitles, getArtistStats,
} = require('../services');
const { authOptional } = require('../auth');

const MAX_VERSIONS = 3;

/** 曲名归一化 key（与服务层保持一致） */
function titleKeyOf(title) {
  return String(title === undefined || title === null ? '' : title).trim().toLowerCase();
}

const router = express.Router();

/** 首页聚合：GET /api/home —— 全部由 home_sections / home_section_items / banners 配置驱动 */
router.get('/', authOptional, wrap(async (req, res) => {
  const sections = await db.q('SELECT * FROM home_sections WHERE is_active = true ORDER BY position, id');
  const out = [];
  for (const sec of sections) {
    const items = await db.q('SELECT * FROM home_section_items WHERE section_id = $1 ORDER BY sort, id', [sec.id]);
    const cfg = sec.config || {};
    if (sec.section_type === 'hero') {
      const it = items[0];
      const row = it ? await getSongRow(it.ref_id, req.uid) : null;
      let song = null, chords = [];
      if (row) {
        song = mapSong(row);
        const secs = await getSections(row.id);
        chords = await getChordsByNames((secs[0] && secs[0].chordRow) || []);
      }
      out.push({ id: sec.id, type: 'hero', title: sec.title, config: cfg, song, chords });
    } else if (sec.section_type === 'song_list') {
      // 批量取本区块歌曲（一次 SQL），再按 home_section_items.sort 的顺序在 JS 侧重排
      const ids = items.filter((i) => i.ref_type === 'song').map((i) => i.ref_id);
      const rows = ids.length
        ? await db.q(
          `${songSelect('$2')} WHERE s.id = ANY($1::int[])
           AND ((s.source_type = 'official' AND s.owner_id IS NULL AND s.status = 'published') OR s.owner_id = $2)`,
          [ids, req.uid || null]
        )
        : [];
      const byId = new Map(rows.map((r) => [r.id, r]));
      const songs = ids.map((id) => byId.get(id)).filter(Boolean).map(mapSong);

      // 同名多版本聚合：本区块所有曲名一次查询
      const titleKeys = songs.map((s) => titleKeyOf(s.title)).filter(Boolean);
      const versionMap = titleKeys.length ? await getSongVersionsByTitles(titleKeys, req.uid) : new Map();
      for (const song of songs) {
        const all = versionMap.get(titleKeyOf(song.title)) || [];
        song.versionsCount = all.length > 0 ? all.length : 1;
        song.versions = all.slice(0, MAX_VERSIONS);
      }

      // 歌手聚合卡
      const artists = await getArtistStats(req.uid, 8);

      out.push({
        id: sec.id, type: 'song_list', title: sec.title, subtitle: sec.subtitle || '', config: cfg,
        songs, artists,
      });
    } else if (sec.section_type === 'chord_quick') {
      const ids = items.filter((i) => i.ref_type === 'chord').map((i) => i.ref_id);
      const chords = ids.length
        ? (await db.q(`${CHORD_SELECT} WHERE c.id = ANY($1::int[]) ORDER BY array_position($1::int[], c.id)`, [ids])).map(mapChordWithVoicing)
        : [];
      out.push({ id: sec.id, type: 'chord_quick', title: sec.title, subtitle: sec.subtitle || '', config: cfg, chords });
    } else if (sec.section_type === 'request_strip') {
      out.push({ id: sec.id, type: 'request_strip', title: sec.title, subtitle: sec.subtitle || '', config: cfg });
    }
  }
  ok(res, { sections: out });
}));

module.exports = router;
