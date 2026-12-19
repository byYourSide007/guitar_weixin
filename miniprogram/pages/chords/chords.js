const { get } = require('../../utils/request');

Page({
  data: {
    roots: ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'],
    root: 'C',
    filters: [],
    quality: 'all',
    q: '',
    items: [],
    loading: true,
    error: '',
    headerText: '',
  },

  onLoad() {
    this.init();
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) this.getTabBar().setData({ selected: 2 });
  },

  async init() {
    try {
      const meta = await get('/chords/meta', null, { silent: true });
      this.setData({ roots: meta.roots || this.data.roots, filters: meta.filters || [] }, () => this.load());
    } catch (e) {
      this.setData({ loading: false, error: e.message || '加载失败' });
    }
  },

  async load() {
    const d = this.data;
    const q = (d.q || '').trim();
    this.setData({ loading: true, error: '' });
    try {
      const res = await get('/chords', { root: d.root, quality: d.quality, q: q || undefined }, { silent: true });
      const items = res.items || [];
      const f = d.filters.find((x) => x.key === d.quality);
      const headerText = q
        ? '搜索「' + q + '」· ' + items.length + ' 个和弦'
        : d.root + ' 根音 · ' + items.length + ' 个' + (d.quality === 'all' ? '常用和弦' : (f ? f.label : '') + '和弦');
      this.setData({ items, loading: false, headerText });
    } catch (e) {
      this.setData({ loading: false, error: e.message || '加载失败' });
    }
  },

  onRoot(e) {
    const root = e.currentTarget.dataset.r;
    if (root === this.data.root && !this.data.q) return;
    this.setData({ root, q: '' }, () => this.load());
  },

  onQuality(e) {
    const quality = e.currentTarget.dataset.k;
    if (quality === this.data.quality) return;
    this.setData({ quality }, () => this.load());
  },

  onSearchInput(e) {
    const q = e.detail.value;
    this.setData({ q });
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.load(), 300);
  },

  clearQ() {
    this.setData({ q: '' }, () => this.load());
  },

  goChord(e) {
    wx.navigateTo({ url: '/pages/chords/detail?id=' + e.currentTarget.dataset.id });
  },

  onUnload() { clearTimeout(this.timer); },
});
