const { get, post } = require('../../utils/request');
const { decorateSongs, decorateSong, formatCount } = require('../../utils/format');
const { ensureLogin } = require('../../utils/auth');
const app = getApp();
const PAGE_SIZE = 2;
const MAX_VERSIONS = 3;

Page({
  data: {
    loading: true,
    error: '',
    isEmpty: false,
    hero: null,
    recTitle: '',
    recSongs: [],
    shownRec: [],
    recOffset: 0,
    artists: [],
    quick: null,
    strip: null,
    cats: ['推荐', '弹唱谱', '指弹谱', '独奏谱', '求谱墙'],
    activeCat: 0,
  },

  onLoad() {
    this.load();
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) this.getTabBar().setData({ selected: 0 });
    if (this.loaded) this.load(true);
  },

  onPullDownRefresh() {
    this.load().then(() => wx.stopPullDownRefresh());
  },

  async load(silent) {
    // 只有显式 silent === true 才跳过 loading（避免把事件对象当真值传进来）
    if (silent !== true) this.setData({ loading: true, error: '' });
    try {
      const data = await get('/home', null, { silent: true });
      const secs = data.sections || [];
      const heroSec = secs.find((s) => s.type === 'hero');
      const recSec = secs.find((s) => s.type === 'song_list');
      const quickSec = secs.find((s) => s.type === 'chord_quick');
      const stripSec = secs.find((s) => s.type === 'request_strip');
      // 曲谱聚合字段容错：后端未返回 versionsCount/versions 时按单版本退化渲染
      const recSongs = recSec
        ? decorateSongs(recSec.songs).map((s) => Object.assign({}, s, {
          versionsCount: Number(s.versionsCount) || 1,
          versions: Array.isArray(s.versions) ? s.versions.slice(0, MAX_VERSIONS) : [],
        }))
        : [];
      const artists = recSec && Array.isArray(recSec.artists) ? recSec.artists : [];
      const hero = heroSec && heroSec.song
        ? Object.assign({}, heroSec, { song: decorateSong(heroSec.song), badgeText: formatCount(heroSec.song.favoritedCount) })
        : null;
      const quick = quickSec || null;
      const strip = stripSec || null;
      const isEmpty = !hero && !recSongs.length && !artists.length
        && !(quick && Array.isArray(quick.chords) && quick.chords.length) && !strip;
      this.setData({
        loading: false,
        error: '',
        isEmpty,
        hero,
        recTitle: recSec ? recSec.title : '',
        recSongs,
        recOffset: 0,
        shownRec: this.pickRec(recSongs, 0),
        artists,
        quick,
        strip,
      });
      this.loaded = true;
    } catch (e) {
      this.setData({ loading: false, error: e.message || '加载失败' });
    }
  },

  /** 错误态重试：不要把事件对象当 silent 传进去 */
  onRetry() {
    this.load();
  },

  /** 空态：去曲库 */
  goLibrary() {
    wx.switchTab({ url: '/pages/library/library' });
  },

  /** 打开曲谱详情（聚合卡 / 版本行 / 歌手卡统一入口） */
  goSong(e) {
    const id = e.currentTarget.dataset.id;
    if (!id) return;
    wx.navigateTo({ url: '/pages/song/detail?id=' + id });
  },

  /** 聚合卡收藏按钮 */
  async toggleFav(e) {
    const id = e.currentTarget.dataset.id;
    if (!id) return;
    const ok = await ensureLogin();
    if (!ok) return;
    try {
      const res = await post('/favorites/quick', { songId: id });
      wx.showToast({ title: res.isFavorited ? '已收藏到「我的收藏」' : '已取消收藏', icon: 'none' });
      const idx = this.data.recSongs.findIndex((s) => s.id === id);
      if (idx < 0) return;
      const cur = this.data.recSongs[idx];
      const favCount = Math.max(0, (Number(cur.favoritedCount) || 0) + (res.isFavorited ? 1 : -1));
      // 路径更新：只回传变化字段，避免整包重传列表
      const patch = {};
      patch['recSongs[' + idx + '].isFavorited'] = !!res.isFavorited;
      patch['recSongs[' + idx + '].favoritedCount'] = favCount;
      patch['recSongs[' + idx + '].favText'] = formatCount(favCount);
      this.setData(patch, () => this.refreshShown());
      app.globalData.favoritesDirty = true;
    } catch (err) { /* toast 已在 request 内处理 */ }
  },

  pickRec(list, offset) {
    if (!list.length) return [];
    const start = offset % list.length;
    return list.concat(list).slice(start, start + PAGE_SIZE);
  },

  refreshShown() {
    this.setData({ shownRec: this.pickRec(this.data.recSongs, this.data.recOffset) });
  },

  onShuffle() {
    const list = this.data.recSongs;
    if (list.length <= PAGE_SIZE) return;
    const next = (this.data.recOffset + PAGE_SIZE) % list.length;
    this.setData({ recOffset: next, shownRec: this.pickRec(list, next) });
  },

  goSearch() {
    wx.navigateTo({ url: '/pages/search/search' });
  },

  goHero() {
    if (this.data.hero && this.data.hero.song) {
      wx.navigateTo({ url: '/pages/song/detail?id=' + this.data.hero.song.id });
    }
  },

  onSongSelect(e) {
    wx.navigateTo({ url: '/pages/song/detail?id=' + e.detail.id });
  },

  async onFav(e) {
    const song = e.detail.song;
    const ok = await ensureLogin();
    if (!ok) return;
    try {
      const res = await post('/favorites/quick', { songId: song.id });
      wx.showToast({ title: res.isFavorited ? '已收藏到「我的收藏」' : '已取消收藏', icon: 'none' });
      const recSongs = this.data.recSongs.map((s) => (s.id === song.id
        ? Object.assign({}, s, { isFavorited: res.isFavorited, favoritedCount: Math.max(0, s.favoritedCount + (res.isFavorited ? 1 : -1)) })
        : s));
      this.setData({ recSongs }, () => this.refreshShown());
      app.globalData.favoritesDirty = true;
    } catch (err) { /* toast 已在 request 内处理 */ }
  },

  goChord(e) {
    wx.navigateTo({ url: '/pages/chords/detail?id=' + e.currentTarget.dataset.id });
  },

  goRequests() {
    wx.navigateTo({ url: '/pages/requests/requests' });
  },

  onChip(e) {
    const idx = Number(e.currentTarget.dataset.idx);
    const cat = this.data.cats[idx];
    if (idx === 0) { this.setData({ activeCat: 0 }); return; }
    if (cat === '求谱墙') { this.goRequests(); return; }
    this.setData({ activeCat: idx });
    app.globalData.libraryFilter = { category: cat };
    wx.switchTab({ url: '/pages/library/library' });
  },

  goQuickAll() {
    wx.switchTab({ url: '/pages/chords/chords' });
  },
});
