/**
 * 接口冒烟测试：在真实（内嵌 PGlite 或 DATABASE_URL 指向的 PG）数据库上跑一遍核心链路
 * 用法：先 npm run migrate && npm run seed，再 npm run smoke
 * 测试产生的数据会在结尾清理，不会污染演示数据。
 */
const fs = require('fs');
const path = require('path');
const db = require('../src/db');
const app = require('../src/app');
const { signToken } = require('../src/auth');
const { U } = require('../src/seed-data');

let pass = 0, fail = 0;
const failures = [];
function check(name, cond, extra) {
  if (cond) { pass += 1; console.log('  ok  ' + name); }
  else { fail += 1; failures.push(name); console.log('  FAIL ' + name + (extra !== undefined ? ' => ' + JSON.stringify(extra).slice(0, 260) : '')); }
}

(async () => {
  await db.init();
  const srv = app.listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  const base = `http://127.0.0.1:${srv.address().port}`;

  async function call(method, p, { token, body, form } = {}) {
    const headers = {};
    if (token) headers.Authorization = 'Bearer ' + token;
    let payload;
    if (form) payload = form;
    else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
    const resp = await fetch(base + p, { method, headers, body: payload, signal: AbortSignal.timeout(15000) });
    let json = null;
    try { json = await resp.json(); } catch (e) { /* ignore */ }
    return { status: resp.status, json, data: json && json.data };
  }

  // ---------- 健康检查 / 配置 ----------
  const health = await call('GET', '/api/health');
  check('health ok', health.status === 200 && health.data.ok === true, health.json);
  const cfg = await call('GET', '/api/config');
  check('config exposes preview_defaults & import_tips', !!(cfg.data.config.preview_defaults && cfg.data.config.import_tips), cfg.json);

  // ---------- 登录 ----------
  const noAuth = await call('GET', '/api/me');
  check('GET /api/me without token → 401', noAuth.status === 401);
  const login = await call('POST', '/api/auth/dev', { body: {} });
  check('dev login returns token + 阿弦', login.status === 200 && !!login.data.token && login.data.user.nickname === '阿弦', login.json);
  const token = login.data.token;
  const qiToken = signToken(U.qi);

  // ---------- 首页 ----------
  const home = await call('GET', '/api/home', { token });
  const secs = (home.data && home.data.sections) || [];
  const hero = secs.find((s) => s.type === 'hero');
  const rec = secs.find((s) => s.type === 'song_list');
  const quick = secs.find((s) => s.type === 'chord_quick');
  const strip = secs.find((s) => s.type === 'request_strip');
  check('home has 4 configured sections', secs.length === 4, secs.map((s) => s.type));
  check('hero = 晴天 with 4 chords & diagrams', hero && hero.song.title === '晴天' && hero.chords.length === 4 && hero.chords.every((c) => c.voicing && c.voicing.frets.length === 6), hero && hero.chords.map((c) => c.name));
  check('song_list has 6 recommended songs', rec && rec.songs.length === 6, rec && rec.songs.length);
  check('chord_quick has 6 chords', quick && quick.chords.length === 6 && quick.chords[0].name === 'C', quick && quick.chords.map((c) => c.name));
  check('request_strip present', !!strip);

  // ---------- 曲库 ----------
  const lib = await call('GET', '/api/songs?category=' + encodeURIComponent('弹唱') + '&pageSize=20', { token });
  check('library 弹唱 → 8 official songs', lib.data.total === 8 && lib.data.items.length === 8, lib.data && lib.data.total);
  const libAnon = await call('GET', '/api/songs?category=' + encodeURIComponent('指弹'));
  check('anonymous 指弹 → 2 official songs', libAnon.data.total === 2, libAnon.data && libAnon.data.total);
  check('isFavorited: 晴天 true for 阿弦, 卡农 false for guest; search too', lib.data.items.find((x) => x.title === '晴天').isFavorited === true && libAnon.data.items[0].isFavorited === false && (await call('GET', '/api/search?q=' + encodeURIComponent('晴天'), { token })).data.songs[0].isFavorited === true);
  check('isFavorited: 晴天 true for 阿弦, 卡农 false for guest; search too', lib.data.items.find((x) => x.title === '晴天').isFavorited === true && libAnon.data.items[0].isFavorited === false && (await call('GET', '/api/search?q=' + encodeURIComponent('晴天'), { token })).data.songs[0].isFavorited === true);
  const libAuth = await call('GET', '/api/songs?category=' + encodeURIComponent('指弹'), { token });
  check('demo user 指弹 → 3 (own River Flows visible)', libAuth.data.total === 3 && libAuth.data.items.some((s) => s.title === 'River Flows in You'), libAuth.data && libAuth.data.items.map((s) => s.title));
  const libCapo = await call('GET', '/api/songs?capo=2', { token });
  check('filter capo=2 → 晴天 & 起风了', libCapo.data.items.length === 2 && libCapo.data.items.every((s) => s.capo === 2), libCapo.data && libCapo.data.items.map((s) => s.title));
  const libDiff = await call('GET', '/api/songs?difficulty=3', { token });
  check('filter difficulty=3 → 0 songs (no error)', libDiff.status === 200 && libDiff.data.total === 0, libDiff.json);
  const libNew = await call('GET', '/api/songs?sort=new', { token });
  check('sort=new starts with own latest import', libNew.data.items[0].sourceType !== 'official', libNew.data.items.slice(0, 3).map((s) => s.title + ':' + s.sourceType));

  // ---------- 曲谱详情 / 谱面 ----------
  const qingtian = rec && rec.songs.find((s) => s.title === '晴天');
  const qtId = hero.song.id;
  const detail = await call('GET', `/api/songs/${qtId}`, { token });
  check('detail 晴天: 2 sections preview-limited to 1 + progression 4', detail.data.song.title === '晴天' && detail.data.sections.length === 1 && detail.data.progression.length === 4, detail.json && detail.json.message);
  check('detail state: favorited with folders [default, 弹唱练习, 演出曲目]', detail.data.state.isFavorited === true && detail.data.state.folderIds.length === 3, detail.data.state);
  check('detail state: shelfIds has 弹唱必练 & 演出曲目', detail.data.state.shelfIds.length === 2, detail.data.state.shelfIds);
  const score = await call('GET', `/api/songs/${qtId}/score`, { token });
  const s0 = score.data.sections[0];
  check('score 晴天: 2 sections, lines typed lyric+tab', score.data.sections.length === 2 && s0.lines.some((l) => l.type === 'lyric' && l.data.length === 2) && s0.lines.some((l) => l.type === 'tab' && l.data.length > 10), score.data.sections.map((s) => s.lines.length));
  check('score 晴天: chorus highlighted', score.data.sections[1].highlight === true && score.data.sections[1].kind === 'chorus');
  const detailAnon = await call('GET', `/api/songs/${qtId}`);
  check('anonymous detail works, no favorite state', detailAnon.status === 200 && detailAnon.data.state.isFavorited === false);

  // ---------- 搜索 ----------
  const s1 = await call('GET', '/api/search?q=' + encodeURIComponent('晴天'));
  check('search 晴天 → songs hit', s1.data.songs.length >= 1 && s1.data.songs[0].title === '晴天', s1.data);
  const s2 = await call('GET', '/api/search?q=Cadd9');
  check('search Cadd9 → chord hit + songs containing Cadd9 (晴天/稻香)', s2.data.chords.some((c) => c.name === 'Cadd9') && s2.data.songs.some((s) => s.title === '晴天') && s2.data.songs.some((s) => s.title === '稻香'), s2.data && s2.data.songs.map((s) => s.title));
  const s3 = await call('GET', '/api/search?q=' + encodeURIComponent('周杰伦'));
  check('search 周杰伦 → artist hits', s3.data.songs.length >= 3, s3.data && s3.data.songs.length);
  const hot = await call('GET', '/api/search/hot');
  check('hot searches 6 + text formatting 12.4 万 + guesses 4', hot.data.hot.length === 6 && hot.data.hot[0].heatText === '12.4 万' && hot.data.guesses.length === 4, hot.data);

  // ---------- 和弦 ----------
  const meta = await call('GET', '/api/chords/meta');
  check('chord meta: 12 roots + 9 filters', meta.data.roots.length === 12 && meta.data.filters.length === 9, meta.data);
  const cAll = await call('GET', '/api/chords?root=C');
  check('chords root=C → 9 chords with default voicing', cAll.data.items.length === 9 && cAll.data.items.every((c) => c.voicing && c.voicing.frets.length === 6), cAll.data.items.map((c) => c.name));
  const cSus = await call('GET', '/api/chords?root=C&quality=sus');
  check('chords root=C quality=sus → Csus4, Csus2', cSus.data.items.length === 2 && cSus.data.items.map((c) => c.name).join(',') === 'Csus4,Csus2', cSus.data.items.map((c) => c.name));
  const cadd9 = cAll.data.items.find((c) => c.name === 'Cadd9');
  const cDetail = await call('GET', `/api/chords/${cadd9.id}`, { token });
  check('Cadd9 detail: 2 voicings (open + 3品横按) + notes C,E,G,D', cDetail.data.voicings.length === 2 && cDetail.data.voicings[0].isDefault && cDetail.data.chord.notes.join('') === 'CEGD', cDetail.data);
  check('Cadd9 detail: songs 晴天 & 稻香, total 2', cDetail.data.songTotal === 2 && cDetail.data.songs.map((s) => s.title).sort().join(',') === '晴天,稻香', cDetail.data.songs.map((s) => s.title));
  const cBad = await call('GET', '/api/chords/99999');
  check('chord 404', cBad.status === 404);

  // ---------- 收藏夹 ----------
  const favs = await call('GET', '/api/favorites', { token });
  const fnames = favs.data.folders.map((f) => f.name + ':' + f.count).join(' ');
  check('favorites: total 12 songs, 4 folders with counts 6/4/2/5', favs.data.totalSongs === 12 && favs.data.folders.length === 4 && favs.data.folders.map((f) => f.count).join('/') === '6/4/2/5' && favs.data.defaultFolder.count === 2, fnames);
  check('favorites: folder coverKeys up to 4', favs.data.folders[0].coverKeys.length === 4, favs.data.folders[0]);
  const allSongs = await call('GET', '/api/favorites/folders/all/songs', { token });
  check('all favorites → 12 distinct songs w/ folderIds', allSongs.data.songs.length === 12 && allSongs.data.songs.every((s) => s.folderIds.length >= 1), allSongs.data && allSongs.data.songs.length);

  // 收藏夹写操作使用临时用户「冒烟用户」，避免影响阿弦的演示数据
  const testerId = require('crypto').randomUUID();
  await db.q(`INSERT INTO users(id, openid, nickname) VALUES ($1,$2,'冒烟用户')`, [testerId, 'dev_smoke_' + testerId.slice(0, 8)]);
  const tToken = signToken(testerId);
  const canon = libAnon.data.items.concat(libAuth.data.items).find((s) => s.title.startsWith('卡农'));
  check('卡农 exists', !!canon);
  const tFav0 = await call('GET', '/api/favorites', { token: tToken });
  check('new user: 0 favorites, default folder exists, 0 custom folders', tFav0.data.totalSongs === 0 && !!tFav0.data.defaultFolder && tFav0.data.folders.length === 0, tFav0.data);
  // ① 收藏并现场新建收藏夹「周末弹唱局」
  let tg = await call('POST', '/api/favorites/toggle', { token: tToken, body: { songId: canon.id, folderIds: [], newFolderName: '周末弹唱局' } });
  check('toggle w/ new folder → favorited, 1 folder', tg.status === 200 && tg.data.isFavorited === true && tg.data.folderIds.length === 1 && tg.data.folders.some((f) => f.name === '周末弹唱局' && f.count === 1), tg.json);
  const newFolderId = tg.data.folderIds[0];
  const canonAfter = await call('GET', `/api/songs/${canon.id}`, { token: tToken });
  check('卡农 favoritedCount incremented by 1', canonAfter.data.song.favoritedCount === canon.favoritedCount + 1, [canon.favoritedCount, canonAfter.data.song.favoritedCount]);
  // ② 再建一个收藏夹并同时勾选两个
  const second = await call('POST', '/api/favorites/folders', { token: tToken, body: { name: '通勤路上' } });
  check('create custom folder ok', second.status === 200 && second.data.id > 0, second.json);
  const dupFolder = await call('POST', '/api/favorites/folders', { token: tToken, body: { name: '通勤路上' } });
  check('duplicate folder name → 409', dupFolder.status === 409);
  tg = await call('POST', '/api/favorites/toggle', { token: tToken, body: { songId: canon.id, folderIds: [newFolderId, second.data.id] } });
  const canonAfter2 = await call('GET', `/api/songs/${canon.id}`, { token: tToken });
  check('same song in 2 folders: favorited, favCount +1 only', tg.data.isFavorited === true && tg.data.folderIds.length === 2 && canonAfter2.data.song.favoritedCount === canon.favoritedCount + 1, tg.data);
  const tAll = await call('GET', '/api/favorites/folders/all/songs', { token: tToken });
  check('all favorites dedupes multi-folder song (1 song, 2 folderIds)', tAll.data.songs.length === 1 && tAll.data.songs[0].folderIds.length === 2, tAll.data);
  // ③ 从「通勤路上」移除 → 仍在收藏
  const rmOne = await call('DELETE', `/api/favorites/folders/${second.data.id}/songs/${canon.id}`, { token: tToken });
  check('remove from one folder → still favorited', rmOne.data.isFavorited === true && rmOne.data.folderIds.length === 1, rmOne.data);
  // ④ 全部取消
  tg = await call('POST', '/api/favorites/toggle', { token: tToken, body: { songId: canon.id, folderIds: [] } });
  const canonFinal = await call('GET', `/api/songs/${canon.id}`, { token: tToken });
  check('toggle to empty → unfavorited, favCount restored', tg.data.isFavorited === false && tg.data.folderIds.length === 0 && canonFinal.data.song.favoritedCount === canon.favoritedCount, [tg.data.isFavorited, canonFinal.data.song.favoritedCount]);
  // ⑤ 列表页 ♡ 快捷切换
  let qk = await call('POST', '/api/favorites/quick', { token: tToken, body: { songId: canon.id } });
  check('quick fav → default folder', qk.data.isFavorited === true && qk.data.folderIds.length === 1, qk.data);
  qk = await call('POST', '/api/favorites/quick', { token: tToken, body: { songId: canon.id } });
  check('quick fav again → toggled off', qk.data.isFavorited === false && (await call('GET', `/api/songs/${canon.id}`, { token: tToken })).data.song.favoritedCount === canon.favoritedCount);
  // ⑥ 默认收藏夹不可删；自定义可删
  const delDef = await call('DELETE', `/api/favorites/folders/${tFav0.data.defaultFolder.id}`, { token: tToken });
  check('cannot delete default folder', delDef.status === 400);
  const delFolder = await call('DELETE', `/api/favorites/folders/${newFolderId}`, { token: tToken });
  check('delete custom folder ok', delFolder.status === 200 && delFolder.data.removed === true);
  const noAuthFav = await call('POST', '/api/favorites/toggle', { body: { songId: canon.id, folderIds: [] } });
  check('favorites API requires login', noAuthFav.status === 401);

  // ---------- 谱夹 ----------
  const shelves = await call('GET', '/api/shelves', { token });
  check('shelves: 3 shelves, 12 distinct songs', shelves.data.shelfCount === 3 && shelves.data.totalSongs === 12, { c: shelves.data.shelfCount, t: shelves.data.totalSongs });
  check('shelves recent: 晴天 → 小星星 → River Flows', shelves.data.recent.map((s) => s.title).join('|') === '晴天|小星星（入门版）|River Flows in You', shelves.data.recent.map((s) => s.title + '@' + s.shelfName));
  const shelf0 = shelves.data.shelves[0];
  const shelfDetail = await call('GET', `/api/shelves/${shelf0.id}`, { token });
  check('shelf detail lists 8 songs', shelfDetail.data.songs.length === 8, shelfDetail.data && shelfDetail.data.songs.length);
  const addItem = await call('POST', `/api/shelves/${shelf0.id}/items`, { token, body: { songId: canon.id } });
  check('add to shelf ok', addItem.status === 200);
  const dupItem = await call('POST', `/api/shelves/${shelf0.id}/items`, { token, body: { songId: canon.id } });
  check('add duplicate is idempotent', dupItem.status === 200);
  const rmItem = await call('DELETE', `/api/shelves/${shelf0.id}/items/${canon.id}`, { token });
  check('remove from shelf ok', rmItem.status === 200);
  const shelfNew = await call('POST', '/api/shelves', { token, body: { name: '冒烟测试谱夹' } });
  check('create shelf ok', shelfNew.status === 200 && shelfNew.data.id > 0, shelfNew.json);
  const shelfDup = await call('POST', '/api/shelves', { token, body: { name: '冒烟测试谱夹' } });
  check('duplicate shelf name → 409', shelfDup.status === 409);
  await db.q('DELETE FROM shelves WHERE id = $1', [shelfNew.data.id]);

  // ---------- 练习打卡 ----------
  const prac0 = await call('GET', '/api/practice/summary', { token });
  check('practice: 7 bars, streak 7 days, today logged', prac0.data.bars.length === 7 && prac0.data.streakDays === 7 && prac0.data.weekDays >= 1 && prac0.data.todayMinutes === 20, { d: prac0.data.weekDays, s: prac0.data.streakDays, b: prac0.data.bars.map((b) => b.minutes) });
  const prac1 = await call('POST', '/api/practice', { token, body: { minutes: 10 } });
  check('practice POST adds 10 min to today', prac1.status === 200 && prac1.data.todayMinutes === prac0.data.todayMinutes + 10, prac1.json);
  const pracBad = await call('POST', '/api/practice', { token, body: { minutes: 0 } });
  check('practice rejects 0 minutes', pracBad.status === 400);
  // 还原今天的分钟数，避免污染演示数据
  await db.q('UPDATE practice_logs SET minutes = GREATEST(0, minutes - 10) WHERE user_id = $1 AND practiced_on = CURRENT_DATE', [U.demo]);

  // ---------- 求谱墙 ----------
  const reqs = await call('GET', '/api/requests', { token });
  check('requests: 4 seeded items, doing first', reqs.data.items.length === 4 && reqs.data.items[0].status === 'doing', reqs.data && reqs.data.items.map((r) => r.title + ':' + r.status));
  const beforeBeans = (await call('GET', '/api/me', { token })).data.user.beans;
  const newReq = await call('POST', '/api/requests', { token, body: { title: ' sweatshirt 测试曲', artist: '测试歌手', type: '弹唱谱', keyName: 'G', capo: 1, rewardBeans: 20, deadlineDays: 2 } });
  check('publish request deducts beans + builds tags', newReq.status === 200 && newReq.data.beans === beforeBeans - 20 && newReq.data.request.tags.join('|') === '弹唱谱|G 调|变调夹 1 品|2 天内', newReq.json);
  const rid = newReq.data.request.id;
  const accept = await call('POST', `/api/requests/${rid}/accept`, { token: qiToken });
  check('another user accepts → doing', accept.status === 200 && accept.data.status === 'doing' && accept.data.acceptedBy.nickname === '七号琴房', accept.json);
  const acceptAgain = await call('POST', `/api/requests/${rid}/accept`, { token });
  check('accepting non-wait request → 400', acceptAgain.status === 400);
  const qiBeansBefore = (await db.one('SELECT beans FROM users WHERE id = $1', [U.qi])).beans;
  const complete = await call('POST', `/api/requests/${rid}/complete`, { token: qiToken });
  const qiBeansAfter = (await db.one('SELECT beans FROM users WHERE id = $1', [U.qi])).beans;
  check('complete → done + reward credited to accepter', complete.data.status === 'done' && qiBeansAfter === qiBeansBefore + 20, { st: complete.data.status, b: [qiBeansBefore, qiBeansAfter] });
  const ownReq = await call('POST', '/api/requests', { token, body: { title: '自己的求谱', rewardBeans: 10 } });
  const ownAccept = await call('POST', `/api/requests/${ownReq.data.request.id}/accept`, { token });
  check('cannot accept own request', ownAccept.status === 400 && /不能接自己/.test(ownAccept.json.message), ownAccept.json);
  await db.q('DELETE FROM bean_ledger WHERE ref_type = $1 AND ref_id = $2', ['request', ownReq.data.request.id]);
  await db.q('DELETE FROM score_requests WHERE id = $1', [ownReq.data.request.id]);
  await db.q('UPDATE users SET beans = $2 WHERE id = $1', [U.demo, beforeBeans]);
  const poor = await call('POST', '/api/requests', { token, body: { title: 'x', rewardBeans: 99999 } });
  check('reward over limit rejected', poor.status === 400);
  // 清理求谱测试数据并还原谱豆
  await db.q('DELETE FROM bean_ledger WHERE ref_type = $1 AND ref_id = $2', ['request', rid]);
  await db.q('DELETE FROM score_requests WHERE id = $1', [rid]);
  await db.q('UPDATE users SET beans = $2 WHERE id = $1', [U.demo, beforeBeans]);
  await db.q('UPDATE users SET beans = $2 WHERE id = $1', [U.qi, qiBeansBefore]);

  // ---------- 个人中心 ----------
  const me = await call('GET', '/api/me', { token });
  check('me: stats fav 12 / folders 4 / shelfSongs 12 / uploaded 2', me.data.stats.favoriteSongs === 12 && me.data.stats.folderCount === 4 && me.data.stats.shelfSongs === 12 && me.data.stats.uploadedSongs === 2, me.data.stats);
  check('me: practice hours & streak', me.data.practice.totalHours >= 2 && me.data.stats.streakDays === 7, { h: me.data.practice.totalHours, s: me.data.stats.streakDays });
  const patch = await call('PATCH', '/api/me', { token, body: { settings: { fontScale: 1.1, scrollSpeed: 4, showChords: false } } });
  check('PATCH settings merged', patch.data.settings.fontScale === 1.1 && patch.data.settings.scrollSpeed === 4 && patch.data.settings.showChords === false && patch.data.settings.eyeCare === false, patch.data.settings);
  await call('PATCH', '/api/me', { token, body: { settings: { fontScale: 1, scrollSpeed: 3, showChords: true } } });

  // ---------- 上传 + 导入（图片 / 手动） ----------
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360f8cf00000004000127e1f6a40000000049454e44ae426082', 'hex');
  const fd = new FormData();
  fd.append('file', new Blob([png], { type: 'image/png' }), 'score-page.png');
  const up = await call('POST', '/api/uploads', { token, form: fd });
  check('upload png → /uploads url', up.status === 200 && /^\/uploads\//.test(up.data.url || ''), up.json);
  const imgImport = await call('POST', '/api/imports', { token, body: { mode: 'image', title: '测试导入·图片谱', artist: '测试', type: '弹唱谱', keyName: 'C', capo: 2, difficulty: 1, pages: [{ url: up.data.url }] } });
  check('image import creates song + page + shelf item', imgImport.status === 200 && imgImport.data.songId > 0 && imgImport.data.pageCount === 1, imgImport.json);
  const imgScore = await call('GET', `/api/songs/${imgImport.data.songId}/score`, { token });
  check('imported image song has 1 pending page', imgScore.data.pages.length === 1 && imgScore.data.pages[0].ocrStatus === 'pending' && imgScore.data.sections.length === 0, imgScore.data.pages);
  const anonImg = await call('GET', `/api/songs/${imgImport.data.songId}/score`);
  check('private uploaded song hidden from anonymous', anonImg.status === 404);

  const manualText = ['[主歌 A]', 'C 晚风吹过旧琴房 G 我把灯点亮', 'Am 指尖落在第六弦 F 慢慢哼唱', '[副歌 B]', 'F 如果你也听见 G 就轻轻跟着唱', 'C 这一段旋律 写给明天的太阳'].join('\n');
  const manImport = await call('POST', '/api/imports', { token, body: { mode: 'manual', title: '测试导入·手动谱', artist: '测试', type: '弹唱谱', keyName: 'C', scoreText: manualText, newShelfName: '冒烟谱夹' } });
  check('manual import creates song', manImport.status === 200 && manImport.data.songId > 0 && manImport.data.sectionCount === 2, manImport.json);
  const manScore = await call('GET', `/api/songs/${manImport.data.songId}/score`, { token });
  const ms = manScore.data.sections;
  check('manual score: 主歌 A (2 lines) + 副歌 B (2 lines, highlighted)', ms.length === 2 && ms[0].name === '主歌 A' && ms[0].lines.length === 2 && ms[1].name === '副歌 B' && ms[1].highlight === true && ms[1].lines.length === 2, ms && ms.map((s) => [s.name, s.lines.length]));
  check('manual score: chord_row built [C,G,Am,F] & [F,G,C]', ms[0].chordRow.join(',') === 'C,G,Am,F' && ms[1].chordRow.join(',') === 'F,G,C', ms.map((s) => s.chordRow));
  check('manual lyric segments keep chord + text', ms[0].lines[0].data[0].chord === 'C' && ms[0].lines[0].data[0].text.startsWith('晚风') && ms[0].lines[0].data[1].chord === 'G', ms[0].lines[0].data);
  const manDetail = await call('GET', `/api/songs/${manImport.data.songId}`, { token });
  check('manual song progression resolved (C,G,Am,F)', manDetail.data.progression.map((c) => c.name).join(',') === 'C,G,Am,F', manDetail.data.progression && manDetail.data.progression.map((c) => c.name));
  const badImport = await call('POST', '/api/imports', { token, body: { mode: 'manual', title: '空内容', scoreText: '   ' } });
  check('empty manual import → 400', badImport.status === 400);
  const noTitle = await call('POST', '/api/imports', { token, body: { mode: 'manual', scoreText: 'C 测试' } });
  check('missing title → 400', noTitle.status === 400);

  // ---------- 清理导入测试数据 ----------
  await db.q('DELETE FROM users WHERE id = $1', [testerId]);
  const testSongIds = [imgImport.data.songId, manImport.data.songId].filter(Boolean);
  if (testSongIds.length) await db.q('DELETE FROM songs WHERE id = ANY($1::int[])', [testSongIds]);
  await db.q(`DELETE FROM shelves WHERE user_id = $1 AND name IN ('冒烟谱夹', '我的谱夹') AND NOT EXISTS (SELECT 1 FROM shelf_items si WHERE si.shelf_id = shelves.id)`, [U.demo]);
  if (up.data && up.data.url) {
    const f = path.join(__dirname, '..', 'uploads', path.basename(up.data.url));
    if (fs.existsSync(f)) fs.unlinkSync(f);
  }

  // ---------- 最终一致性 ----------
  const finalSongs = await db.one('SELECT count(*)::int AS n FROM songs');
  const finalFavs = await call('GET', '/api/favorites', { token });
  const finalShelves = await call('GET', '/api/shelves', { token });
  check('cleanup: songs back to 12, favorites 12, shelves 3', finalSongs.n === 12 && finalFavs.data.totalSongs === 12 && finalShelves.data.shelfCount === 3, { songs: finalSongs.n, favs: finalFavs.data.totalSongs, shelves: finalShelves.data.shelfCount });

  srv.close();
  await db.close();
  console.log(`\n[smoke] ${pass} passed, ${fail} failed`);
  if (fail) { console.log('failed:', failures.join(' | ')); process.exitCode = 1; }
})().catch((e) => {
  console.error('[smoke] crashed:', e);
  process.exit(1);
});
