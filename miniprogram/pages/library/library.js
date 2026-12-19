const { get, post } = require('../../utils/request');
const { decorateSongs } = require('../../utils/format');
const { ensureLogin } = require('../../utils/auth');
const app = getApp();

const PAGE_SIZE = 10;
const CATS = ['全部', '弹唱', '指弹', '独奏', '前奏', '新手'];
const DIFFS = ['难度：全部', '初级', '中级', '高级'];
const KEYS = ['调式：全部', 'C 调', 'G 调', 'D 调', 'A 调', 'E 调', 'F 调'];
const CAPOS = ['变调夹：全部', '0 品', '1 品', '2 品', '3 品', '4 品', '5 品'];
const SORTS = ['热度', '最新', '收藏'];
const SORT_KEYS = ['hot', 'new', 'fav'];
const KEY_VALUES = ['', 'C', 'G', 'D', 'A', 'E', 'F'];
const CAPO_VALUES = ['', 0, 1, 2, 3, 4, 5];

Page({
  data: {
    cats: CATS,
    cat: '全部',
    diffOpts: DIFFS, diffIdx: 0,
    keyOpts: KEYS, keyIdx: 0,
    capoOpts: CAPOS, capoIdx: 0,
    sortOpts: SORTS, sortIdx: 0,
    items: [],
    total: 0,
    page: 1,
    hasMore: false,
    loading: true,
    loadingMore: false,
    error: '',
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) this.getTabBar().setData({ selected: 1 });
    const filter = app.globalData.libraryFilter;
    if (filter && filter.category) {
      app.globalData.libraryFilter = null;
      this.setData({ cat: filter.category }, () => this.load(true));
      return;
    }
    if (!this.loadedOnce || app.globalData.favoritesDirty) {
      app.globalData.favoritesDirty = false;
      this.load(true, true);
    }
  },

  onPullDownRefresh() {
    this.load(true).then(() => wx.stopPullDownRefresh());
  },

  onReachBottom() {
    if (this.data.hasMore && !this.data.loadingMore) this.load(false);
  },

  buildParams(page) {
    const d = this.data;
    const params = { page, pageSize: PAGE_SIZE, sort: SORT_KEYS[d.sortIdx] };
    if (d.cat !== '全部') params.category = d.cat;
    if (d.diffIdx > 0) params.difficulty = d.diffIdx;
    if (KEY_VALUES[d.keyIdx]) params.keyName = KEY_VALUES[d.keyIdx];
    if (CAPO_VALUES[d.capoIdx] !== '') params.capo = CAPO_VALUES[d.capoIdx];
    return params;
  },

  async load(reset, silent) {
    const page = reset ? 1 : this.data.page + 1;
    if (reset) {
      if (!silent) this.setData({ loading: true, error: '', items: [] });
    } else {
      this.setData({ loadingMore: true });
    }
    try {
      const res = await get('/songs', this.buildParams(page), { silent: true });
      const list = decorateSongs(res.items || []);
      const items = reset ? list : this.data.items.concat(list);
      this.setData({
        items,
        total: res.total || 0,
        page,
        hasMore: items.length < (res.total || 0),
        loading: false,
        loadingMore: false,
        error: '',
      });
      this.loadedOnce = true;
    } catch (e) {
      this.setData({ loading: false, loadingMore: false, error: e.message || '加载失败' });
    }
  },

  onCat(e) {
    const cat = e.currentTarget.dataset.cat;
    if (cat === this.data.cat) return;
    this.setData({ cat }, () => this.load(true));
  },

  onDiff(e) { this.setData({ diffIdx: Number(e.detail.value) }, () => this.load(true)); },
  onKey(e) { this.setData({ keyIdx: Number(e.detail.value) }, () => this.load(true)); },
  onCapo(e) { this.setData({ capoIdx: Number(e.detail.value) }, () => this.load(true)); },
  onSort(e) { this.setData({ sortIdx: Number(e.detail.value) }, () => this.load(true)); },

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
      const items = this.data.items.map((s) => (s.id === song.id
        ? Object.assign({}, s, { isFavorited: res.isFavorited, favoritedCount: Math.max(0, s.favoritedCount + (res.isFavorited ? 1 : -1)) })
        : s));
      this.setData({ items });
      app.globalData.favoritesDirty = true;
    } catch (err) { /* ignore */ }
  },

  goSearch() { wx.navigateTo({ url: '/pages/search/search' }); },
  goRequests() { wx.navigateTo({ url: '/pages/requests/requests' }); },
});
