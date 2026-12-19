/** 通用工具：统一响应、错误、参数处理、映射 */

class HttpError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code || status;
  }
}

function ok(res, data) {
  return res.json({ code: 0, data: data === undefined ? null : data });
}

function wrap(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

function toInt(v, def = 0) {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? n : def;
}

function str(v, max = 200) {
  if (v === undefined || v === null) return '';
  return String(v).trim().slice(0, max);
}

const COVER_KEYS = ['qt', 'cd', 'pf', 'dx', 'ql', 'kn', 'tc', 'xx', 'rv', 'ai', 'yq', 'gs'];
function pickCoverKey(title = '') {
  let h = 0;
  for (const ch of String(title)) h = (h * 31 + ch.codePointAt(0)) % 9973;
  return COVER_KEYS[h % COVER_KEYS.length];
}

function publicUser(u) {
  if (!u) return null;
  return {
    id: u.id,
    nickname: u.nickname,
    avatarUrl: u.avatar_url || null,
    bio: u.bio || '',
    beans: u.beans,
    createdAt: u.created_at,
  };
}

/** 歌曲行 → 前端 DTO */
function mapSong(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    artist: row.artist,
    album: row.album || '',
    type: row.type,
    keyName: row.key_name,
    capo: row.capo,
    difficulty: row.difficulty,
    bpm: row.bpm,
    timeSignature: row.time_signature,
    pageCount: row.page_count,
    coverKey: row.cover_key || 'qt',
    coverChar: row.cover_char || String(row.title || '谱').slice(0, 1),
    rating: Number(row.rating || 0),
    favoritedCount: row.favorited_count || 0,
    description: row.description || '',
    sourceType: row.source_type,
    ownerId: row.owner_id || null,
    tags: Array.isArray(row.tags) ? row.tags : [],
    isFavorited: !!row.is_favorited,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapChord(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    root: row.root,
    rootPc: row.root_pc,
    quality: row.quality,
    qualityLabel: row.quality_label || '',
    notes: row.notes || [],
    alias: row.alias || '',
    description: row.description || '',
  };
}

function mapVoicing(v) {
  if (!v) return null;
  return {
    id: v.id,
    chordId: v.chord_id,
    name: v.name,
    baseFret: v.base_fret,
    frets: v.frets,
    barre: v.barre || null,
    fingers: v.fingers || [],
    note: v.note || '',
    isDefault: !!v.is_default,
  };
}

function mapFolder(f) {
  return {
    id: f.id,
    name: f.name,
    isDefault: !!f.is_default,
    count: Number(f.cnt || 0),
    coverKeys: f.cover_keys || [],
    createdAt: f.created_at,
    updatedAt: f.updated_at,
  };
}

function mapShelf(s) {
  return {
    id: s.id,
    name: s.name,
    description: s.description || '',
    count: Number(s.cnt || 0),
    createdAt: s.created_at,
    updatedAt: s.updated_at,
  };
}

module.exports = { HttpError, ok, wrap, toInt, str, COVER_KEYS, pickCoverKey, publicUser, mapSong, mapChord, mapVoicing, mapFolder, mapShelf };
