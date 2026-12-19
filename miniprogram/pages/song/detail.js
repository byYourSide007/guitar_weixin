const { get, post, del } = require('../../utils/request');
const { decorateSong, fromNow } = require('../../utils/format');
const { ensureLogin } = require('../../utils/auth');
const { getVoicing } = require('../../utils/chords');
const app = getApp();

Page({
  data: {
    id: 0,
    loading: true,
    error: '',
    song: null,
    preview: null,
    progression: [],
    isOwner: false,
    updatedText: '',
    // 收藏 / 谱夹状态
    isFavorited: false,
    folderIds: [],
    shelfIds: [],
    showFavPop: false,
    popFolders: [],
    favCheckedCount: 0,
    newFolderName: '',
    favSubmitting: false,
    showShelfPop: false,
    popShelves: [],
    shelfCheckedCount: 0,
    newShelfName: '',
    shelfSubmitting: false,
  },

  onLoad(options) {
    this.setData({ id: Number(options.id || 0) });
    this.load();
  },

  async load(silent) {
    if (!silent) this.setData({ loading: true, error: '' });
    try {
      const d = await get('/songs/' + this.data.id, null, { silent: true });
      const song = decorateSong(d.song);
      this.setData({
        loading: false,
        error: '',
        song,
        preview: this.buildPreview(d.sections && d.sections[0]),
        progression: d.progression || [],
        isOwner: !!d.isOwner,
        isFavorited: d.state.isFavorited,
        folderIds: d.state.folderIds || [],
        shelfIds: d.state.shelfIds || [],
        updatedText: fromNow(song.updatedAt || song.createdAt) || '最近',
      });
      this.loaded = true;
    } catch (e) {
      this.setData({ loading: false, error: e.message || '加载失败' });
    }
  },

  buildPreview(sec) {
    if (!sec) return null;
    const chords = (sec.chordRow || []).map((n) => ({ name: n, voicing: getVoicing(n) }));
    const lyrics = (sec.lines || [])
      .filter((l) => l.type === 'lyric')
      .slice(0, 2)
      .map((l) => ({ segs: (l.data || []).map((s) => ({ chord: s.chord || '', text: s.text || '' })) }));
    return { name: sec.name, chords, lyrics };
  },

  goPreview() {
    wx.navigateTo({ url: '/pages/song/preview?id=' + this.data.id });
  },

  // ---------------- 收藏（S14 弹层） ----------------
  async openFav() {
    const ok = await ensureLogin();
    if (!ok) return;
    try {
      const d = await get('/favorites', null, { silent: true });
      const list = [];
      if (d.defaultFolder) list.push(d.defaultFolder);
      (d.folders || []).forEach((f) => list.push(f));
      const checked = new Set(this.data.folderIds);
      const popFolders = list.map((f) => ({ id: f.id, name: f.name, count: f.count, isDefault: !!f.isDefault, checked: checked.has(f.id) }));
      this.setData({
        showFavPop: true,
        popFolders,
        favCheckedCount: popFolders.filter((f) => f.checked).length,
        newFolderName: '',
      });
    } catch (e) { /* ignore */ }
  },

  closeFav() { this.setData({ showFavPop: false }); },

  toggleFolder(e) {
    const i = Number(e.currentTarget.dataset.idx);
    const next = !this.data.popFolders[i].checked;
    this.setData({
      ['popFolders[' + i + '].checked']: next,
      favCheckedCount: this.data.favCheckedCount + (next ? 1 : -1),
    });
  },

  onNewFolderInput(e) { this.setData({ newFolderName: e.detail.value }); },

  async submitFav() {
    if (this.data.favSubmitting) return;
    const ids = this.data.popFolders.filter((f) => f.checked).map((f) => f.id);
    const newName = (this.data.newFolderName || '').trim();
    this.setData({ favSubmitting: true });
    try {
      const res = await post('/favorites/toggle', { songId: this.data.id, folderIds: ids, newFolderName: newName || undefined });
      this.setData({ isFavorited: res.isFavorited, folderIds: res.folderIds || [], showFavPop: false, favSubmitting: false });
      wx.showToast({ title: res.isFavorited ? '已收藏到 ' + res.folderIds.length + ' 个收藏夹' : '已取消收藏', icon: 'none' });
      app.globalData.favoritesDirty = true;
      this.load(true);
    } catch (e) {
      this.setData({ favSubmitting: false });
    }
  },

  // ---------------- 加入谱夹 ----------------
  async openShelf() {
    const ok = await ensureLogin();
    if (!ok) return;
    try {
      const d = await get('/shelves', null, { silent: true });
      const checked = new Set(this.data.shelfIds);
      const popShelves = (d.shelves || []).map((s) => ({ id: s.id, name: s.name, count: s.count, checked: checked.has(s.id) }));
      this.setData({
        showShelfPop: true,
        popShelves,
        shelfCheckedCount: popShelves.filter((s) => s.checked).length,
        newShelfName: '',
      });
    } catch (e) { /* ignore */ }
  },

  closeShelf() { this.setData({ showShelfPop: false }); },

  toggleShelf(e) {
    const i = Number(e.currentTarget.dataset.idx);
    const next = !this.data.popShelves[i].checked;
    this.setData({
      ['popShelves[' + i + '].checked']: next,
      shelfCheckedCount: this.data.shelfCheckedCount + (next ? 1 : -1),
    });
  },

  onNewShelfInput(e) { this.setData({ newShelfName: e.detail.value }); },

  async submitShelf() {
    if (this.data.shelfSubmitting) return;
    const newName = (this.data.newShelfName || '').trim();
    this.setData({ shelfSubmitting: true });
    try {
      const target = new Set(this.data.popShelves.filter((s) => s.checked).map((s) => s.id));
      const list = this.data.popShelves.slice();
      if (newName) {
        const created = await post('/shelves', { name: newName });
        target.add(created.id);
        list.push({ id: created.id, name: created.name, count: 0, checked: true });
      }
      const current = new Set(this.data.shelfIds);
      for (const s of list) {
        if (target.has(s.id) && !current.has(s.id)) {
          await post('/shelves/' + s.id + '/items', { songId: this.data.id });
        } else if (!target.has(s.id) && current.has(s.id)) {
          await del('/shelves/' + s.id + '/items/' + this.data.id);
        }
      }
      this.setData({ shelfIds: Array.from(target), showShelfPop: false, shelfSubmitting: false });
      wx.showToast({ title: target.size ? '已加入 ' + target.size + ' 个谱夹' : '已从谱夹移除', icon: 'none' });
      app.globalData.shelvesDirty = true;
    } catch (e) {
      this.setData({ shelfSubmitting: false });
    }
  },

  noop() {},
});
