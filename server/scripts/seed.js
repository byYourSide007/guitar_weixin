/**
 * 种子脚本：把示例数据写入 PostgreSQL（重复执行需加 --force 清空业务表）
 * 用法：npm run seed            （空库首次写入）
 *       npm run seed -- --force （清空后重写）
 */
const crypto = require('crypto');
const db = require('../src/db');
const data = require('../src/seed-data');

const FORCE = process.argv.includes('--force');
const iso = (d) => new Date(d).toISOString();
const hoursAgo = (h) => iso(Date.now() - h * 3600 * 1000);
const daysAgo = (d) => iso(Date.now() - d * 24 * 3600 * 1000);
const ymd = (d) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

async function main() {
  const existing = await db.q('SELECT count(*)::int AS n FROM songs');
  if (existing[0].n > 0) {
    if (!FORCE) {
      console.log(`[seed] 已有 ${existing[0].n} 首曲谱，跳过。需要重写请执行：npm run seed -- --force`);
      return;
    }
    await db.exec(`
      TRUNCATE TABLE bean_ledger, score_requests, practice_logs, shelf_items, shelves, favorites, favorite_folders,
        home_section_items, home_sections, banners, hot_searches, app_config, song_chords, chord_voicings, chords,
        chord_qualities, score_lines, score_sections, score_pages, song_tags, tags, songs, users RESTART IDENTITY CASCADE;
    `);
  }

  await db.tx(async (t) => {
    // ---------- 和弦质量 ----------
    for (const [code, label, sort] of data.CHORD_QUALITIES) {
      await t.q('INSERT INTO chord_qualities(code,label,sort) VALUES ($1,$2,$3)', [code, label, sort]);
    }

    // ---------- 和弦与把位 ----------
    const chordId = {};
    let chordSort = 0;
    for (const c of data.CHORDS) {
      chordSort += 1;
      const row = await t.one(
        `INSERT INTO chords(name, root, root_pc, quality, notes, alias, description, sort)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
        [c.name, c.root, data.pc[c.root], c.quality, c.notes, c.alias || null, c.desc || '', chordSort]
      );
      chordId[c.name] = row.id;
      let vs = 0;
      for (const v of c.voicings) {
        vs += 1;
        await t.q(
          `INSERT INTO chord_voicings(chord_id, name, base_fret, frets, barre, fingers, note, is_default, sort)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [row.id, v.name, v.base, v.frets, v.barre ? JSON.stringify(v.barre) : null,
            JSON.stringify(v.fingers.map(([finger, text, hint]) => ({ finger, text, hint: hint || '' }))),
            v.note, v.isDefault, vs]
        );
      }
    }

    // ---------- 标签 ----------
    const tagId = {};
    for (const [kind, name, sort] of data.TAGS) {
      const r = await t.one(
        `INSERT INTO tags(kind,name,sort) VALUES ($1,$2,$3) ON CONFLICT (kind,name) DO UPDATE SET sort=EXCLUDED.sort RETURNING id`,
        [kind, name, sort]
      );
      tagId[name] = r.id;
    }
    async function ensureTag(name) {
      if (tagId[name]) return tagId[name];
      const r = await t.one(
        `INSERT INTO tags(kind,name,sort) VALUES ('scene',$1,99) ON CONFLICT (kind,name) DO UPDATE SET name=EXCLUDED.name RETURNING id`,
        [name]
      );
      tagId[name] = r.id;
      return r.id;
    }

    // ---------- 演示用户 ----------
    for (const u of data.DEMO_USERS) {
      await t.q(
        `INSERT INTO users(id, openid, nickname, bio, beans, created_at) VALUES ($1,$2,$3,$4,$5,$6)`,
        [u.id, u.openid, u.nickname, u.bio || '', u.beans, daysAgo(128)]
      );
    }

    // ---------- 曲谱 ----------
    const songId = {};
    let order = 0;
    for (const s of data.SONG_SPECS) {
      order += 1;
      const ownerId = s.owner === 'demo' ? data.U.demo : null;
      const sourceType = s.sourceType || 'official';
      const created = s.owner ? daysAgo(order === data.SONG_SPECS.length - 1 ? 1 : 2) : daysAgo(30 - order);
      const srcNote = ownerId
        ? '用户手动录入的示例谱（占位内容）'
        : '示例谱：曲名 / 歌手等为公开元数据，歌词与六线谱为原创占位内容，不代表原曲';
      const row = await t.one(
        `INSERT INTO songs(title, artist, album, type, key_name, capo, difficulty, bpm, time_signature, page_count,
            cover_key, cover_char, rating, favorited_count, description, source_type, owner_id, status, source_note, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'4/4',$9,$10,$11,$12,$13,$14,$15,$16,'published',$17,$18,$18) RETURNING id`,
        [s.title, s.artist, s.album || null, s.type, s.key, s.capo, s.difficulty, s.bpm, s.pages,
          s.coverKey, s.coverChar, s.rating, s.favCount || 0, s.description || '', sourceType, ownerId, srcNote, created]
      );
      songId[s.title] = row.id;

      const ids = new Set();
      for (const name of s.tags) ids.add(await ensureTag(name));
      for (const id of ids) await t.q('INSERT INTO song_tags(song_id,tag_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [row.id, id]);

      const scSet = new Set();
      for (let si = 0; si < s.sections.length; si++) {
        const sec = s.sections[si];
        const secRow = await t.one(
          `INSERT INTO score_sections(song_id, ordinal, name, kind, highlight, chord_row) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
          [row.id, si, sec.name, sec.kind, !!sec.highlight, sec.chordRow]
        );
        let ord = 0;
        for (const ln of sec.lines) {
          ord += 1;
          const text = ln.map((x) => x.text).join('');
          await t.q(
            `INSERT INTO score_lines(section_id, song_id, ordinal, line_type, content, data) VALUES ($1,$2,$3,'lyric',$4,$5)`,
            [secRow.id, row.id, ord, text, JSON.stringify(ln)]
          );
        }
        for (const tb of sec.tabs || []) {
          ord += 1;
          await t.q(
            `INSERT INTO score_lines(section_id, song_id, ordinal, line_type, content, data) VALUES ($1,$2,$3,'tab','',$4)`,
            [secRow.id, row.id, ord, JSON.stringify(tb)]
          );
        }
        sec.chordRow.forEach((name, pi) => {
          if (chordId[name]) scSet.add(`${name}|${sec.name}|${pi}`);
        });
      }
      for (const key of scSet) {
        const [name, secName, pos] = key.split('|');
        await t.q(
          `INSERT INTO song_chords(song_id, chord_id, section_name, position) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`,
          [row.id, chordId[name], secName, Number(pos)]
        );
      }
    }

    // ---------- 演示用户：收藏夹 ----------
    const folderId = {};
    // 默认收藏夹「我的收藏」（快捷收藏落点）
    let sort = 0;
    for (const f of data.DEMO_FAVORITES.folders) {
      sort += 1;
      const r = await t.one(
        `INSERT INTO favorite_folders(user_id, name, is_default, sort_order, created_at, updated_at) VALUES ($1,$2,$3,$4,$5,$5) RETURNING id`,
        [data.U.demo, f.name, !!f.isDefault, sort, daysAgo(isDefaultDelay(f))] 
      );
      folderId[f.name] = r.id;
      for (const title of f.songs) {
        if (!songId[title]) continue;
        await t.q(
          `INSERT INTO favorites(folder_id, song_id, created_at) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`,
          [r.id, songId[title], hoursAgo(2 + (sort * 7 + title.length) % 120)]
        );
      }
    }
    function isDefaultDelay(f) { return f.isDefault ? 30 : 12; }

    // ---------- 演示用户：谱夹 ----------
    let ssort = 0;
    for (const sh of data.DEMO_SHELVES) {
      ssort += 1;
      const r = await t.one(
        `INSERT INTO shelves(user_id, name, description, sort_order, created_at, updated_at) VALUES ($1,$2,$3,$4,$5,$5) RETURNING id`,
        [data.U.demo, sh.name, sh.description || '', ssort, daysAgo(20)]
      );
      for (const title of sh.songs) {
        if (!songId[title]) continue;
        // 最近添加：晴天 2 小时前、小星星 1 天前、River Flows 2 天前
        const idx = sh.songs.indexOf(title);
        let added = hoursAgo(72 + (ssort - 1) * 24 + idx * 3);
        if (title === '晴天') added = hoursAgo(2);
        if (title === '小星星（入门版）') added = hoursAgo(26);
        if (title === 'River Flows in You') added = hoursAgo(50);
        await t.q(`INSERT INTO shelf_items(shelf_id, song_id, added_at) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`, [r.id, songId[title], added]);
      }
    }

    // ---------- 演示用户：练习打卡（过去 6 天 + 今天，保证连续 7 天） ----------
    const now = new Date();
    const dayAt = (offset) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    (data.DEMO_PRACTICE.past6 || []).forEach((minutes, i) => {
      // i = 0 → 6 天前 … i = 5 → 昨天
    });
    for (let i = 0; i < data.DEMO_PRACTICE.past6.length; i++) {
      const offset = i - data.DEMO_PRACTICE.past6.length; // -6 .. -1
      const d = dayAt(offset);
      await t.q(
        `INSERT INTO practice_logs(user_id, practiced_on, minutes, created_at, updated_at) VALUES ($1,$2,$3,$4,$4) ON CONFLICT (user_id, practiced_on) DO UPDATE SET minutes = EXCLUDED.minutes`,
        [data.U.demo, ymd(d), data.DEMO_PRACTICE.past6[i], iso(d)]
      );
    }
    if (data.DEMO_PRACTICE.today) {
      await t.q(
        `INSERT INTO practice_logs(user_id, practiced_on, minutes, created_at, updated_at) VALUES ($1,$2,$3,$4,$4) ON CONFLICT (user_id, practiced_on) DO UPDATE SET minutes = EXCLUDED.minutes`,
        [data.U.demo, ymd(dayAt(0)), data.DEMO_PRACTICE.today, iso(now)]
      );
    }

    // ---------- 求谱墙 ----------
    for (const r of data.DEMO_REQUESTS) {
      await t.q(
        `INSERT INTO score_requests(user_id, title, artist, type, key_name, capo, deadline_days, reward_beans, status, accepted_by, accepted_at, completed_at, tags, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$14)`,
        [r.user, r.title, r.artist, r.type, r.key || null, r.capo ?? null, r.days, r.reward, r.status,
          r.acceptedBy || null, r.acceptedBy ? hoursAgo(12) : null, r.status === 'done' ? daysAgo(1) : null,
          r.tags || [], hoursAgo(r.createdOffsetDays * 24 + 2)]
      );
    }

    // ---------- 首页配置 ----------
    const heroSec = await t.one(
      `INSERT INTO home_sections(title, subtitle, section_type, position, config, is_active) VALUES ($1,$2,'hero',10,$3,true) RETURNING id`,
      [data.HOME.hero.sectionTitle, '', JSON.stringify({ songTitle: data.HOME.hero.songTitle, cta: data.HOME.hero.cta, badge: data.HOME.hero.badge, tag: '本周热门弹唱' })]
    );
    await t.q(`INSERT INTO home_section_items(section_id, ref_type, ref_id, sort) VALUES ($1,'song',$2,1)`, [heroSec.id, songId[data.HOME.hero.songTitle]]);

    for (const sec of data.HOME.sections) {
      const row = await t.one(
        `INSERT INTO home_sections(title, subtitle, section_type, position, config, is_active) VALUES ($1,$2,$3,$4,$5,true) RETURNING id`,
        [sec.title, sec.config && sec.config.subtitle ? sec.config.subtitle : '', sec.sectionType, sec.position, JSON.stringify(sec.config || {})]
      );
      let k = 0;
      for (const title of sec.songs || []) {
        k += 1;
        if (songId[title]) await t.q(`INSERT INTO home_section_items(section_id, ref_type, ref_id, sort) VALUES ($1,'song',$2,$3)`, [row.id, songId[title], k]);
      }
      for (const name of sec.chords || []) {
        k += 1;
        if (chordId[name]) await t.q(`INSERT INTO home_section_items(section_id, ref_type, ref_id, sort) VALUES ($1,'chord',$2,$3)`, [row.id, chordId[name], k]);
      }
    }

    // ---------- 热搜 & 全局配置 ----------
    let hp = 0;
    for (const h of data.HOT_SEARCHES) {
      hp += 1;
      await t.q(
        `INSERT INTO hot_searches(keyword, target_type, badge, heat, position, is_active) VALUES ($1,$2,$3,$4,$5,true)`,
        [h.keyword, h.targetType, h.badge, h.heat, hp]
      );
    }
    for (const [key, value] of Object.entries(data.APP_CONFIG)) {
      await t.q(
        `INSERT INTO app_config(key, value, updated_at) VALUES ($1,$2,now()) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=now()`,
        [key, JSON.stringify(value)]
      );
    }
  });

  // ---------- 汇总 ----------
  const stats = {};
  for (const table of ['users', 'songs', 'score_sections', 'score_lines', 'chords', 'chord_voicings', 'favorite_folders', 'favorites', 'shelves', 'shelf_items', 'practice_logs', 'score_requests', 'home_sections', 'hot_searches']) {
    stats[table] = (await db.one(`SELECT count(*)::int AS n FROM ${table}`)).n;
  }
  console.log('[seed] done:', stats);
}

main()
  .catch((e) => { console.error('[seed] failed:', e); process.exitCode = 1; })
  .finally(async () => { await db.close(); });
