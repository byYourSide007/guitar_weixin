const express = require('express');
const db = require('../db');
const { wrap, ok, mapSong, HttpError, toInt } = require('../utils');
const { listSongs, getSongRow, getSections, getChordsByNames, getSongUserState } = require('../services');
const { authOptional } = require('../auth');

const router = express.Router();

/** 曲库列表：GET /api/songs?category=弹唱&difficulty=1&keyName=C&capo=2&sort=hot&page=1&pageSize=20&q= */
router.get('/', authOptional, wrap(async (req, res) => {
  const { category, type, difficulty, keyName, capo, q, tag, sort, page, pageSize } = req.query;
  const data = await listSongs({
    uid: req.uid || null,
    category, type, difficulty, keyName, capo, q, tag, sort,
    page: toInt(page, 1), pageSize: toInt(pageSize, 20),
  });
  ok(res, data);
}));

/** 曲谱详情：GET /api/songs/:id —— 基本信息 + 段落预览 + 和弦进行 + 当前用户收藏/谱夹状态 */
router.get('/:id', authOptional, wrap(async (req, res) => {
  const id = toInt(req.params.id, 0);
  const row = await getSongRow(id, req.uid || null);
  if (!row) throw new HttpError(404, '曲谱不存在或尚未公开', 404);
  const sections = await getSections(id);
  const first = sections[0] || null;
  const progression = first ? await getChordsByNames(first.chordRow) : [];
  const state = await getSongUserState(req.uid || null, id);
  let owner = null;
  if (row.owner_id) {
    const u = await db.one('SELECT nickname FROM users WHERE id = $1', [row.owner_id]);
    owner = u ? { nickname: u.nickname } : null;
  }
  ok(res, {
    song: mapSong(row),
    sections: first ? [first] : [],   // 详情页只预览第一段，完整谱面走 /score
    progression,
    state,
    isOwner: !!(req.uid && row.owner_id === req.uid),
    owner,
  });
}));

/** 完整谱面：GET /api/songs/:id/score —— 段落 + 行 + 图片页（用户导入的谱） */
router.get('/:id/score', authOptional, wrap(async (req, res) => {
  const id = toInt(req.params.id, 0);
  const row = await getSongRow(id, req.uid || null);
  if (!row) throw new HttpError(404, '曲谱不存在或尚未公开', 404);
  const sections = await getSections(id);
  const pages = await db.q(
    'SELECT page_no, image_url, width, height, ocr_status FROM score_pages WHERE song_id = $1 ORDER BY page_no',
    [id]
  );
  ok(res, {
    song: mapSong(row),
    sections,
    pages: pages.map((p) => ({ pageNo: p.page_no, imageUrl: p.image_url, width: p.width, height: p.height, ocrStatus: p.ocr_status })),
  });
}));

module.exports = router;
