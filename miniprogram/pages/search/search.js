const { get, post } = require('../../utils/request');
const { decorateSongs } = require('../../utils/format');
const { ensureLogin } = require('../../utils/auth');
const app = getApp();
const HISTORY_KEY = 'xp_search_history';

Page({
  data: {
    q: '',
    focus: true,
    history: [],
    hot: [],
    guesses: [],
    songs: [],
    chords: [],
    searched: false,
    loading: false,
  },

  onLoad() {
    this.setData({ history: wx.getStorageSync(HISTORY_KEY) || [] });
    get('/search/hot', null, { silent: true })
      .then((d) => this.setData({
        hot: (d.hot || []).map((h) => Object.assign({}, h, { badgeCls: h.badge === '新' ? 'new' : h.badge === '升' ? 'up' : 'hot' })),
        guesses: d.guesses || [],
      }))
      .catch(() => {});
  },

  onUnload() { clearTimeout(this.timer); },

  onInput(e) {
    const q = e.detail.value;
    this.setData({ q, searched: false });
    clearTimeout(this.timer);
    if (!q.trim()) {
      this.setData({ songs: [], chords: [], searched: false, loading: false });
      return;
    }
    this.timer = setTimeout(() => this.runSearch(q, false), 320);
  },

  onConfirm(e) {
    const q = String((e && e.detail && e.detail.value) || this.data.q || '').trim();
    if (!q) return;
    this.saveHistory(q);
    this.runSearch(q, false);
  },

  async runSearch(q, loadingMask) {
    q = String(q || '').trim();
    if (!q) return;
    this.setData({ loading: true, searched: false });
    try {
      const d = await get('/search', { q }, { silent: true });
      this.setData({ songs: decorateSongs(d.songs || []), chords: d.chords || [], searched: true, loading: false });
    } catch (e) {
      this.setData({ loading: false, searched: true, songs: [], chords: [] });
      wx.showToast({ title: e.message || '搜索失败', icon: 'none' });
    }
  },

  saveHistory(q) {
    const list = [q].concat((wx.getStorageSync(HISTORY_KEY) || []).filter((x) => x !== q)).slice(0, 10);
    wx.setStorageSync(HISTORY_KEY, list);
    this.setData({ history: list });
  },

  clearHistory() {
    wx.removeStorageSync(HISTORY_KEY);
    this.setData({ history: [] });
  },

  onTapWord(e) {
    const w = e.currentTarget.dataset.w;
    this.setData({ q: w });
    this.runSearch(w, false);
    this.saveHistory(w);
  },

  clearQ() {
    this.setData({ q: '', songs: [], chords: [], searched: false, loading: false, focus: true });
  },

  onSongSelect(e) {
    wx.navigateTo({ url: '/pages/song/detail?id=' + e.detail.id });
  },

  goChord(e) {
    wx.navigateTo({ url: '/pages/chords/detail?id=' + e.currentTarget.dataset.id });
  },

  async onFav(e) {
    const song = e.detail.song;
    const ok = await ensureLogin();
    if (!ok) return;
    try {
      const res = await post('/favorites/quick', { songId: song.id });
      wx.showToast({ title: res.isFavorited ? '已收藏到「我的收藏」' : '已取消收藏', icon: 'none' });
      const songs = this.data.songs.map((s) => (s.id === song.id
        ? Object.assign({}, s, { isFavorited: res.isFavorited, favoritedCount: Math.max(0, s.favoritedCount + (res.isFavorited ? 1 : -1)) })
        : s));
      this.setData({ songs });
      app.globalData.favoritesDirty = true;
    } catch (err) { /* ignore */ }
  },

  goRequests() {
    wx.navigateTo({ url: '/pages/requests/requests' });
  },
});
