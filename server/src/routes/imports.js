const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const db = require('../db');
const { wrap, ok, str, toInt, pickCoverKey, HttpError } = require('../utils');
const { authRequired } = require('../auth');

const router = express.Router();
router.use(authRequired);

// ---------------- 文件上传（图片 / PDF） ----------------
const UPLOAD_DIR = path.join(__dirname, '..', '..', 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const MIME_EXT = {
  'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp',
  'image/heic': '.heic', 'application/pdf': '.pdf',
};

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
    filename: (_req, file, cb) => {
      const ext = MIME_EXT[file.mimetype] || (path.extname(file.originalname || '') || '.bin').toLowerCase();
      cb(null, `${Date.now()}-${crypto.randomUUID().slice(0, 8)}${ext}`);
    },
  }),
  limits: { fileSize: 20 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (MIME_EXT[file.mimetype]) return cb(null, true);
    cb(new HttpError(400, '仅支持 JPG / PNG / WEBP / HEIC 图片或 PDF 文件'));
  },
});

/** 上传单个谱页：POST /api/uploads（multipart，字段名 file）→ { url, name } */
router.post('/uploads', upload.single('file'), wrap(async (req, res) => {
  if (!req.file) throw new HttpError(400, '未收到文件');
  let name = req.file.originalname || '';
  try { name = Buffer.from(name, 'latin1').toString('utf8'); } catch (e) { /* keep */ }
  ok(res, {
    url: '/uploads/' + req.file.filename,
    name,
    size: req.file.size,
    mimetype: req.file.mimetype,
    isPdf: req.file.mimetype === 'application/pdf',
  });
}));

// ---------------- 手动录入谱面解析 ----------------
const CHORD_TOKEN = /^[A-G][#b]?(?:m|maj7|m7|7|sus4|sus2|add9|6)?$/;

/**
 * 解析手动录入文本：
 *   [主歌 A] / 【副歌】 作为段落标题；
 *   每行以和弦开头、用空格分隔，如「C 风把旧巷的午后 G 吹得很慢」；
 *   没有和弦的行视为纯歌词行。
 */
function parseScoreText(text) {
  const sections = [];
  let cur = null;
  const ensure = () => {
    if (!cur) {
      cur = { name: '主歌 A', kind: 'verse', highlight: false, chordRow: [], lines: [] };
      sections.push(cur);
    }
    return cur;
  };
  for (const raw of String(text || '').split(/\r?\n/)) {
    const lineStr = raw.trim();
    if (!lineStr) continue;
    const m = /^[\[【(（]\s*([^\]】)）]{1,16})\s*[\]】)）]$/.exec(lineStr);
    if (m) {
      const name = m[1].trim();
      const kind = /副歌/.test(name) ? 'chorus' : /前奏/.test(name) ? 'intro' : /尾奏/.test(name) ? 'outro' : /桥段/.test(name) ? 'bridge' : 'verse';
      cur = { name, kind, highlight: kind === 'chorus', chordRow: [], lines: [] };
      sections.push(cur);
      continue;
    }
    const sec = ensure();
    const tokens = lineStr.split(/\s+/);
    let started = false;
    const segs = [];
    const leading = [];
    for (const tk of tokens) {
      if (CHORD_TOKEN.test(tk)) {
        started = true;
        segs.push({ chord: tk, text: '' });
        if (!sec.chordRow.includes(tk)) sec.chordRow.push(tk);
      } else if (started) {
        const last = segs[segs.length - 1];
        last.text = (last.text ? last.text + ' ' : '') + tk;
      } else {
        leading.push(tk);
      }
    }
    if (!started) {
      sec.lines.push({ type: 'lyric', content: lineStr, data: [{ chord: '', text: lineStr }] });
    } else {
      if (leading.length) segs[0].text = leading.join(' ') + ' ' + segs[0].text;
      segs.forEach((x) => { x.text = x.text.trim(); });
      sec.lines.push({ type: 'lyric', content: segs.map((x) => x.text).join(' '), data: segs });
    }
  }
  return sections
    .filter((s) => s.lines.length > 0 || s.chordRow.length > 0)
    .map((s) => ({ ...s, chordRow: s.chordRow.slice(0, 8) }));
}

/**
 * 保存导入的曲谱：POST /api/imports
 * body: { mode:'image'|'file'|'manual', title, artist?, album?, type?, keyName?, capo?, difficulty?,
 *         shelfId?, pages?:[{url,name?}], scoreText?, newShelfName? }
 */
router.post('/imports', wrap(async (req, res) => {
  const uid = req.uid;
  const b = req.body || {};
  const mode = ['image', 'file', 'manual'].includes(b.mode) ? b.mode : 'manual';
  const title = str(b.title, 60);
  if (!title) throw new HttpError(400, '请填写曲名');
  const artist = str(b.artist, 40) || '未知歌手';
  const album = str(b.album, 60) || null;
  const type = ['弹唱谱', '指弹谱', '独奏谱', '前奏谱'].includes(b.type) ? b.type : '弹唱谱';
  const keyName = str(b.keyName, 4) || 'C';
  const capo = Math.min(12, Math.max(0, toInt(b.capo, 0)));
  const difficulty = Math.min(3, Math.max(1, toInt(b.difficulty, 1)));
  const pages = Array.isArray(b.pages) ? b.pages.filter((p) => p && typeof p.url === 'string' && p.url.startsWith('/uploads/')).slice(0, 9) : [];
  let sections = [];
  if (mode === 'manual') {
    sections = parseScoreText(b.scoreText);
    if (!sections.length) throw new HttpError(400, '没有识别到谱面内容：每行用「和弦 + 空格 + 歌词」书写，[副歌 B] 可另起段落');
  } else if (!pages.length) {
    throw new HttpError(400, mode === 'image' ? '请先拍摄或选择至少 1 张谱页图片' : '请先选择要导入的文件');
  }

  const result = await db.tx(async (t) => {
    // 归属谱夹：指定 > 指定名称新建/复用 > 默认「我的谱夹」
    let shelf = null;
    const wantedName = str(b.newShelfName, 20);
    if (b.shelfId) {
      shelf = await t.one('SELECT * FROM shelves WHERE id = $1 AND user_id = $2', [toInt(b.shelfId, 0), uid]);
    }
    if (!shelf && wantedName) {
      shelf = await t.one('SELECT * FROM shelves WHERE user_id = $1 AND name = $2', [uid, wantedName]);
      if (!shelf) shelf = await t.one(`INSERT INTO shelves(user_id, name) VALUES ($1, $2) RETURNING *`, [uid, wantedName]);
    }
    if (!shelf) {
      shelf = await t.one(`SELECT * FROM shelves WHERE user_id = $1 AND name = '我的谱夹'`, [uid]);
      if (!shelf) shelf = await t.one(`INSERT INTO shelves(user_id, name, description) VALUES ($1, '我的谱夹', '导入的曲谱默认放在这里') RETURNING *`, [uid]);
    }

    const note = mode === 'image' ? '我拍摄 / 上传的图片谱' : mode === 'file' ? '我导入的文件谱' : '手动录入的曲谱';
    const song = await t.one(
      `INSERT INTO songs(title, artist, album, type, key_name, capo, difficulty, bpm, page_count, cover_key, cover_char,
          rating, favorited_count, description, source_type, owner_id, status, source_note)
       VALUES ($1,$2,$3,$4,$5,$6,$7,72,$8,$9,$10,5.0,0,$11,$12,$13,'published',$14) RETURNING *`,
      [title, artist, album, type, keyName, capo, difficulty, mode === 'manual' ? 1 : pages.length,
        pickCoverKey(title), Array.from(title)[0] || '谱', str(b.description, 120), mode, uid, note]
    );

    if (mode === 'manual') {
      const chordRows = await t.q('SELECT id, name FROM chords');
      const chordId = new Map(chordRows.map((r) => [r.name, r.id]));
      for (let si = 0; si < sections.length; si++) {
        const sec = sections[si];
        const secRow = await t.one(
          `INSERT INTO score_sections(song_id, ordinal, name, kind, highlight, chord_row) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
          [song.id, si, sec.name, sec.kind, !!sec.highlight, sec.chordRow]
        );
        let ord = 0;
        for (const ln of sec.lines) {
          ord += 1;
          await t.q(
            `INSERT INTO score_lines(section_id, song_id, ordinal, line_type, content, data) VALUES ($1,$2,$3,'lyric',$4,$5)`,
            [secRow.id, song.id, ord, ln.content, JSON.stringify(ln.data)]
          );
        }
        for (let pi = 0; pi < sec.chordRow.length; pi++) {
          const cid = chordId.get(sec.chordRow[pi]);
          if (cid) {
            await t.q(
              `INSERT INTO song_chords(song_id, chord_id, section_name, position) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`,
              [song.id, cid, sec.name, pi]
            );
          }
        }
      }
    } else {
      for (let i = 0; i < pages.length; i++) {
        await t.q(
          `INSERT INTO score_pages(song_id, page_no, image_url, ocr_status) VALUES ($1,$2,$3,'pending')`,
          [song.id, i + 1, pages[i].url]
        );
      }
    }

    await t.q('INSERT INTO shelf_items(shelf_id, song_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [shelf.id, song.id]);
    await t.q('UPDATE shelves SET updated_at = now() WHERE id = $1', [shelf.id]);
    return { songId: song.id, shelfId: shelf.id, shelfName: shelf.name, pageCount: mode === 'manual' ? 1 : pages.length, sectionCount: sections.length };
  });

  ok(res, result);
}));

module.exports = router;
module.exports.parseScoreText = parseScoreText;
