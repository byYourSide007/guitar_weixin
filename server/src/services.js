/** 数据服务层：曲谱、段落、和弦等共享查询 */
const db = require('./db');
const { mapSong, mapChord, mapVoicing, pickCoverKey } = require('./utils');

/** 曲名归一化 key：去首尾空白 + 小写，用于「同名多版本」聚合 */
function titleKeyOf(title) {
  return String(title === undefined || title === null ? '' : title).trim().toLowerCase();
}

/** 曲谱公共 SELECT：tags 聚合 + 当前用户是否已收藏（uidPh 为 SQL 占位符，如 '$1' 或 'NULL'） */
function songSelect(uidPh = 'NULL') {
  return `
  SELECT s.*, COALESCE((
    SELECT array_agg(t.name ORDER BY t.sort, t.id)
    FROM song_tags st JOIN tags t ON t.id = st.tag_id WHERE st.song_id = s.id
  ), '{}') AS tags,
  EXISTS (
    SELECT 1 FROM favorites fav JOIN favorite_folders f ON f.id = fav.folder_id
    WHERE f.user_id = ${uidPh} AND fav.song_id = s.id
  ) AS is_favorited
  FROM songs s`;
}

const CATEGORY_TYPE = {
  弹唱: '弹唱谱', 弹唱谱: '弹唱谱', 指弹: '指弹谱', 指弹谱: '指弹谱',
  独奏: '独奏谱', 独奏谱: '独奏谱', 前奏: '前奏谱', 前奏谱: '前奏谱',
};

const SORTS = {
  hot: 's.favorited_count DESC, s.id ASC',
  fav: 's.favorited_count DESC, s.id ASC',
  new: 's.created_at DESC, s.id DESC',
  rating: 's.rating DESC, s.favorited_count DESC',
};

/**
 * 曲谱列表（统一处理可见性：官方已发布谱 + 当前用户自己的谱）
 * 支持：type / category / difficulty / keyName / capo / q / tag / sort / page / pageSize
 */
async function listSongs(opts = {}) {
  const { uid = null, type, category, difficulty, keyName, capo, q, tag, sort = 'hot', page = 1, pageSize = 20 } = opts;
  const params = [];
  const add = (v) => { params.push(v); return '$' + params.length; };
  const where = [];
  const uidPh = add(uid);
  where.push(`((s.source_type = 'official' AND s.owner_id IS NULL AND s.status = 'published') OR s.owner_id = ${uidPh})`);

  let typeVal = type || CATEGORY_TYPE[category] || '';
  let diffVal = difficulty ? Number(difficulty) : 0;
  if (category === '新手') diffVal = 1;
  if (typeVal) where.push(`s.type = ${add(typeVal)}`);
  if (diffVal >= 1 && diffVal <= 3) where.push(`s.difficulty = ${add(diffVal)}`);
  if (keyName) where.push(`s.key_name = ${add(String(keyName))}`);
  if (capo !== undefined && capo !== null && capo !== '' && Number.isFinite(Number(capo))) where.push(`s.capo = ${add(Number(capo))}`);
  if (q) {
    const ph = add('%' + String(q).trim() + '%');
    where.push(`(s.title ILIKE ${ph} OR s.artist ILIKE ${ph} OR COALESCE(s.album,'') ILIKE ${ph})`);
  }
  if (tag) {
    where.push(`EXISTS (SELECT 1 FROM song_tags st2 JOIN tags t2 ON t2.id = st2.tag_id WHERE st2.song_id = s.id AND t2.name = ${add(String(tag))})`);
  }
  const whereSql = 'WHERE ' + where.join(' AND ');
  const orderSql = SORTS[sort] || SORTS.hot;
  const ps = Math.min(50, Math.max(1, Number(pageSize) || 20));
  const pg = Math.max(1, Number(page) || 1);
  const totalRow = await db.one(`SELECT count(*)::int AS n FROM songs s ${whereSql}`, params);
  const rows = await db.q(`${songSelect(uidPh)} ${whereSql} ORDER BY ${orderSql} LIMIT ${ps} OFFSET ${(pg - 1) * ps}`, params);
  return { items: rows.map(mapSong), total: totalRow.n, page: pg, pageSize: ps };
}

async function getSongRow(id, uid = null) {
  const row = await db.one(`${songSelect('$2')} WHERE s.id = $1`, [id, uid || null]);
  if (!row) return null;
  const visible = (row.source_type === 'official' && !row.owner_id && row.status === 'published') || (uid && row.owner_id === uid);
  return visible ? row : null;
}

/** 段落 + 行（data 已由 PG 解析为 JSON） */
async function getSections(songId) {
  const secs = await db.q('SELECT * FROM score_sections WHERE song_id = $1 ORDER BY ordinal', [songId]);
  const lines = await db.q('SELECT * FROM score_lines WHERE song_id = $1 ORDER BY section_id, ordinal', [songId]);
  const bySection = new Map();
  for (const l of lines) {
    if (!bySection.has(l.section_id)) bySection.set(l.section_id, []);
    bySection.get(l.section_id).push({ id: l.id, type: l.line_type, content: l.content, data: l.data || [] });
  }
  return secs.map((s) => ({
    id: s.id,
    name: s.name,
    kind: s.kind,
    highlight: !!s.highlight,
    chordRow: s.chord_row || [],
    lines: bySection.get(s.id) || [],
  }));
}

/** 和弦 + 默认把位 公共 SELECT */
const CHORD_SELECT = `
  SELECT c.id, c.name, c.root, c.root_pc, c.quality, q.label AS quality_label, c.notes, c.alias, c.description, c.sort,
    v.id AS v_id, v.name AS v_name, v.base_fret AS v_base_fret, v.frets AS v_frets, v.barre AS v_barre,
    v.fingers AS v_fingers, v.note AS v_note, v.is_default AS v_is_default
  FROM chords c JOIN chord_qualities q ON q.code = c.quality
  LEFT JOIN chord_voicings v ON v.chord_id = c.id AND v.is_default`;

function mapChordWithVoicing(r) {
  const c = mapChord(r);
  c.voicing = r.v_id ? mapVoicing({
    id: r.v_id, chord_id: r.id, name: r.v_name, base_fret: r.v_base_fret, frets: r.v_frets,
    barre: r.v_barre, fingers: r.v_fingers, note: r.v_note, is_default: r.v_is_default,
  }) : null;
  return c;
}

/** 按给定顺序取和弦（带默认指法），用于详情页和弦进行 / 段落指法行 */
async function getChordsByNames(names) {
  const uniq = Array.from(new Set(names || [])).filter(Boolean);
  if (!uniq.length) return [];
  const rows = await db.q(`${CHORD_SELECT} WHERE c.name = ANY($1)`, [uniq]);
  const byName = new Map(rows.map((r) => [r.name, mapChordWithVoicing(r)]));
  return names.map((n) => byName.get(n)).filter(Boolean);
}

/** 某曲谱详情页进度：收藏状态 + 谱夹归属 */
async function getSongUserState(uid, songId) {
  if (!uid) return { isFavorited: false, folderIds: [], shelfIds: [] };
  const [folders, shelves] = await Promise.all([
    db.q('SELECT fav.folder_id FROM favorites fav JOIN favorite_folders f ON f.id = fav.folder_id WHERE f.user_id = $1 AND fav.song_id = $2', [uid, songId]),
    db.q('SELECT si.shelf_id FROM shelf_items si JOIN shelves s ON s.id = si.shelf_id WHERE s.user_id = $1 AND si.song_id = $2', [uid, songId]),
  ]);
  return {
    isFavorited: folders.length > 0,
    folderIds: folders.map((r) => r.folder_id),
    shelfIds: shelves.map((r) => r.shelf_id),
  };
}

/**
 * 按「曲名 key 列表」批量取同名多版本曲谱（一次查询，避免 N+1）
 * @param {string[]} titleKeys 归一化曲名（titleKeyOf 结果），如 ['晴天','稻香']
 * @param {number|null} uid 当前用户 id（用于可见性：官方已发布谱 + 自己的谱）
 * @returns {Promise<Map<string, Array<object>>>} titleKey → 版本数组（已按 rating/收藏数 排序）
 */
async function getSongVersionsByTitles(titleKeys, uid = null) {
  const keys = Array.from(new Set((titleKeys || []).map(titleKeyOf).filter(Boolean)));
  const out = new Map();
  if (!keys.length) return out;
  const rows = await db.q(
    `SELECT s.id, s.title, s.artist, s.type, s.key_name, s.capo, s.difficulty, s.rating, s.favorited_count, s.album
     FROM songs s
     WHERE lower(btrim(s.title)) = ANY($1::text[])
       AND ((s.source_type = 'official' AND s.owner_id IS NULL AND s.status = 'published') OR s.owner_id = $2)
     ORDER BY s.rating DESC, s.favorited_count DESC, s.id ASC`,
    [keys, uid || null]
  );
  for (const r of rows) {
    const k = titleKeyOf(r.title);
    if (!out.has(k)) out.set(k, []);
    out.get(k).push({
      id: r.id,
      artist: r.artist || '',
      type: r.type || '',
      keyName: r.key_name || '',
      capo: r.capo,
      difficulty: r.difficulty,
      rating: Number(r.rating || 0),
      favoritedCount: Number(r.favorited_count || 0),
      album: r.album || '',
    });
  }
  return out;
}

/**
 * 歌手聚合：曲谱条数 + 不同曲名数 + 热门曲（收藏数最高的那首）
 * @returns {Promise<Array<{name:string,songCount:number,versionsCount:number,hotSongId:number,hotTitle:string,coverKey:string,coverChar:string}>>}
 */
async function getArtistStats(uid = null, limit = 8) {
  const lim = Math.min(20, Math.max(1, Number(limit) || 8));
  const rows = await db.q(
    `SELECT s.artist,
       count(*)::int AS song_count,
       count(DISTINCT lower(btrim(s.title)))::int AS title_count,
       sum(s.favorited_count)::int AS fav_sum,
       (array_agg(s.id ORDER BY s.favorited_count DESC, s.rating DESC, s.id ASC))[1] AS hot_song_id,
       (array_agg(s.cover_key ORDER BY s.favorited_count DESC, s.rating DESC, s.id ASC))[1] AS hot_cover_key,
       (array_agg(s.title ORDER BY s.favorited_count DESC, s.rating DESC, s.id ASC))[1] AS hot_title
     FROM songs s
     WHERE ((s.source_type = 'official' AND s.owner_id IS NULL AND s.status = 'published') OR s.owner_id = $1)
       AND COALESCE(btrim(s.artist), '') <> ''
     GROUP BY s.artist
     ORDER BY song_count DESC, fav_sum DESC, s.artist ASC
     LIMIT $2`,
    [uid || null, lim]
  );
  return rows.map((r) => {
    const name = r.artist || '';
    const hotTitle = r.hot_title || '';
    return {
      name,
      songCount: Number(r.song_count || 0),
      versionsCount: Number(r.title_count || 0),
      hotSongId: r.hot_song_id,
      hotTitle,
      coverKey: r.hot_cover_key || pickCoverKey(name || hotTitle),
      coverChar: String(hotTitle || name || '谱').slice(0, 1),
    };
  });
}

module.exports = {
  listSongs, getSongRow, getSections, songSelect, CHORD_SELECT, mapChordWithVoicing, getChordsByNames, getSongUserState,
  getSongVersionsByTitles, getArtistStats,
};
