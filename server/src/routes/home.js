const express = require('express');
const db = require('../db');
const { wrap, ok, mapSong } = require('../utils');
const { getSongRow, getSections, getChordsByNames, CHORD_SELECT, mapChordWithVoicing } = require('../services');
const { authOptional } = require('../auth');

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
      const songs = [];
      for (const it of items.filter((i) => i.ref_type === 'song')) {
        const row = await getSongRow(it.ref_id, req.uid);
        if (row) songs.push(mapSong(row));
      }
      out.push({ id: sec.id, type: 'song_list', title: sec.title, subtitle: sec.subtitle || '', config: cfg, songs });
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
