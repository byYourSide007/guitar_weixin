const { get, post, del, mediaUrl } = require('../../utils/request');
const { decorateSong } = require('../../utils/format');
const { ensureLogin } = require('../../utils/auth');
const { getVoicing, transpose, transposeKey, keyOptions } = require('../../utils/chords');
const app = getApp();

const DEFAULTS = { keyShift: 0, capoOverride: null, fontScale: 1, scrollSpeed: 3, showChords: true, eyeCare: false, keepAwake: true };
const CAPO_OPTS = [{ v: null, label: '原谱' }, { v: 0, label: '0' }, { v: 1, label: '1' }, { v: 2, label: '2' }, { v: 3, label: '3' }, { v: 4, label: '4' }, { v: 5, label: '5' }, { v: 6, label: '6' }, { v: 7, label: '7' }];
const SPEED_STEPS = [0.5, 0.9, 1.4, 2.0, 2.8];
const TAB_TOP = 18;      // 第一根线距顶部 rpx
const TAB_STEP = 18.4;   // 六根线间距 rpx
const TAB_LINES = [0, 1, 2, 3, 4, 5].map((i) => Number((TAB_TOP + i * TAB_STEP).toFixed(1)));

Page({
  data: {
    id: 0,
    loading: true,
    error: '',
    song: null,
    pages: [],
    pageUrls: [],
    isPdf: false,
    pageIndex: 0,
    pageText: '',
    noContent: false,
    settings: DEFAULTS,
    keyOpts: [],
    keyLabel: '',
    capoOpts: CAPO_OPTS,
    capoLabel: 0,
    viewSections: [],
    diagSize: 70,
    tabLines: TAB_LINES,
    tabH: 128,
    tabFont: 22,
    scrolling: false,
    scrollLabel: '自动滚动',
    fontPct: 100,
    // 收藏 / 谱夹
    isFavorited: false,
    folderIds: [],
    shelfIds: [],
    showSettings: false,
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
    const settings = Object.assign({}, DEFAULTS, app.globalData.settings || {}, { capoOverride: null });
    this.setData({ id: Number(options.id || 0), settings });
    this.cur = 0;
    this.load();
  },

  onUnload() { this.stopScroll(); },
  onHide() { this.stopScroll(); },

  onPageScroll(e) {
    this.cur = e.scrollTop;
    if (this.data.scrolling && this.lastY !== undefined && Math.abs(e.scrollTop - this.lastY) > 40) {
      this.lastY = e.scrollTop;
    }
  },

  async load() {
    this.setData({ loading: true, error: '' });
    try {
      const [score, detail] = await Promise.all([
        get('/songs/' + this.data.id + '/score', null, { silent: true }),
        get('/songs/' + this.data.id, null, { silent: true }).catch(() => null),
      ]);
      const song = decorateSong(score.song);
      const pages = score.pages || [];
      const pageUrls = pages.map((p) => mediaUrl(p.imageUrl));
      const isPdf = pageUrls.length > 0 && /\.pdf(\?|$)/i.test(pageUrls[0]);
      this.rawSections = score.sections || [];
      this.setData({
        loading: false,
        error: '',
        song,
        pages,
        pageUrls,
        isPdf,
        keyOpts: keyOptions(song.keyName),
        isFavorited: detail ? detail.state.isFavorited : false,
        folderIds: (detail && detail.state.folderIds) || [],
        shelfIds: (detail && detail.state.shelfIds) || [],
        noContent: !this.rawSections.length && !pages.length,
      }, () => this.applySettings());
    } catch (e) {
      this.setData({ loading: false, error: e.message || '加载失败' });
    }
  },

  /** 根据设置 + 移调计算可渲染的谱面结构 */
  applySettings() {
    const song = this.data.song;
    if (!song) return;
    const st = this.data.settings;
    const scale = Math.min(1.4, Math.max(0.85, Number(st.fontScale) || 1));
    const shift = Number(st.keyShift) || 0;
    const keyLabel = transposeKey(song.keyName, shift);
    const capo = st.capoOverride === null || st.capoOverride === undefined ? song.capo : st.capoOverride;
    const tabFont = Math.round(22 * (0.86 + 0.14 * scale));
    const viewSections = (this.rawSections || []).map((sec) => {
      const chords = (sec.chordRow || []).map((name) => {
        const tn = transpose(name, shift);
        return { name: tn, voicing: getVoicing(tn) };
      });
      const blocks = [];
      (sec.lines || []).forEach((l) => {
        if (l.type === 'lyric') {
          blocks.push({
            type: 'lyric',
            segs: (l.data || []).map((s) => ({ chord: s.chord ? transpose(s.chord, shift) : '', text: s.text || '' })),
          });
        } else if (l.type === 'tab') {
          const data = l.data || [];
          const n = data.length;
          const cells = data.map((p, i) => ({
            row: p.s,
            fret: p.f,
            left: Number((3 + (n > 1 ? (i * 94) / (n - 1) : 0)).toFixed(2)),
            top: Number((TAB_TOP + p.s * TAB_STEP - 13).toFixed(1)),
          }));
          blocks.push({ type: 'tab', cells });
        }
      });
      return { id: sec.id, name: sec.name, kind: sec.kind, highlight: !!sec.highlight, chords, blocks };
    });
    const pages = this.data.pages || [];
    const pageText = pages.length > 1 ? '第 ' + (this.data.pageIndex + 1) + ' / ' + pages.length + ' 页' : '共 ' + (song.pageCount || 1) + ' 页';
    this.setData({
      settings: Object.assign({}, st, { keyShift: shift, fontScale: scale }),
      keyLabel,
      capoLabel: capo,
      viewSections,
      diagSize: Math.round(72 * (0.93 + 0.07 * scale)),
      tabFont,
      tabH: Math.round(TAB_TOP * 2 + TAB_STEP * 5),
      fontPct: Math.round(scale * 100),
      pageText,
      scrollLabel: this.data.scrolling ? '滚动中' : '自动滚动',
    });
  },

  // ---------------- 外观 / 移调设置 ----------------
  updateSetting(patch, persist) {
    const next = Object.assign({}, this.data.settings, patch);
    this.setData({ settings: next }, () => this.applySettings());
    if (persist !== false) {
      const toSave = Object.assign({}, patch);
      delete toSave.capoOverride;
      app.saveSettings(toSave);
    }
  },

  openSettings() { this.setData({ showSettings: true }); },
  closeSettings() { this.setData({ showSettings: false }); },

  onKeyShift(e) { this.updateSetting({ keyShift: Number(e.currentTarget.dataset.v) }); },
  onCapo(e) {
    const raw = e.currentTarget.dataset.v;
    this.updateSetting({ capoOverride: raw === '' || raw === undefined ? null : Number(raw) }, false);
  },
  onFontSlide(e) { this.updateSetting({ fontScale: Number(e.detail.value) }); },
  onSpeedSlide(e) { this.updateSetting({ scrollSpeed: Number(e.detail.value) }); },
  onToggle(e) {
    const k = e.currentTarget.dataset.k;
    const v = !this.data.settings[k];
    this.updateSetting({ [k]: v });
    if (k === 'keepAwake') wx.setKeepScreenOn({ keepScreenOn: v && this.data.scrolling });
  },
  onResetSettings() {
    this.stopScroll();
    const next = Object.assign({}, DEFAULTS);
    this.setData({ settings: next }, () => this.applySettings());
    app.saveSettings({ keyShift: 0, fontScale: 1, scrollSpeed: 3, showChords: true, eyeCare: false, keepAwake: true });
  },

  changeFont(e) {
    const d = Number(e.currentTarget.dataset.d) || 0;
    const next = Math.round(Math.min(1.4, Math.max(0.85, this.data.settings.fontScale + d)) * 100) / 100;
    this.updateSetting({ fontScale: next });
  },

  // ---------------- 自动滚动 ----------------
  toggleScroll() {
    if (this.data.scrolling) { this.stopScroll(); return; }
    if (!this.data.viewSections.length && !this.data.pageUrls.length) return;
    const speed = Math.max(1, Math.min(5, Number(this.data.settings.scrollSpeed) || 3));
    const step = SPEED_STEPS[speed - 1];
    this.lastY = this.cur || 0;
    this.timer = setInterval(() => {
      this.lastY += step;
      wx.pageScrollTo({ scrollTop: this.lastY, duration: 0 });
    }, 100);
    if (this.data.settings.keepAwake) wx.setKeepScreenOn({ keepScreenOn: true });
    this.setData({ scrolling: true, scrollLabel: '滚动中' });
  },

  stopScroll() {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    if (this.data.scrolling) this.setData({ scrolling: false, scrollLabel: '自动滚动' });
    wx.setKeepScreenOn({ keepScreenOn: false });
  },

  // ---------------- 图片 / PDF 页 ----------------
  onSwiper(e) { this.setData({ pageIndex: e.detail.current }, () => this.applySettings()); },
  previewImage(e) {
    wx.previewImage({ urls: this.data.pageUrls, current: e.currentTarget.dataset.src });
  },
  openPdf() {
    const url = this.data.pageUrls[0];
    if (!url) return;
    wx.showLoading({ title: '正在打开' });
    wx.downloadFile({
      url,
      success(res) {
        wx.hideLoading();
        if (res.statusCode === 200) {
          wx.openDocument({ filePath: res.tempFilePath, fileType: 'pdf', showMenu: true });
        } else {
          wx.showToast({ title: '文件下载失败', icon: 'none' });
        }
      },
      fail() { wx.hideLoading(); wx.showToast({ title: '文件下载失败', icon: 'none' }); },
    });
  },
  goDetail() {
    wx.navigateTo({ url: '/pages/song/detail?id=' + this.data.id });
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
      this.setData({ showFavPop: true, popFolders, favCheckedCount: popFolders.filter((f) => f.checked).length, newFolderName: '' });
    } catch (e) { /* ignore */ }
  },
  closeFav() { this.setData({ showFavPop: false }); },
  toggleFolder(e) {
    const i = Number(e.currentTarget.dataset.idx);
    const next = !this.data.popFolders[i].checked;
    this.setData({ ['popFolders[' + i + '].checked']: next, favCheckedCount: this.data.favCheckedCount + (next ? 1 : -1) });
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
    } catch (e) { this.setData({ favSubmitting: false }); }
  },

  // ---------------- 谱夹弹层 ----------------
  async openShelf() {
    const ok = await ensureLogin();
    if (!ok) return;
    try {
      const d = await get('/shelves', null, { silent: true });
      const checked = new Set(this.data.shelfIds);
      const popShelves = (d.shelves || []).map((s) => ({ id: s.id, name: s.name, count: s.count, checked: checked.has(s.id) }));
      this.setData({ showShelfPop: true, popShelves, shelfCheckedCount: popShelves.filter((s) => s.checked).length, newShelfName: '' });
    } catch (e) { /* ignore */ }
  },
  closeShelf() { this.setData({ showShelfPop: false }); },
  toggleShelf(e) {
    const i = Number(e.currentTarget.dataset.idx);
    const next = !this.data.popShelves[i].checked;
    this.setData({ ['popShelves[' + i + '].checked']: next, shelfCheckedCount: this.data.shelfCheckedCount + (next ? 1 : -1) });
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
        if (target.has(s.id) && !current.has(s.id)) await post('/shelves/' + s.id + '/items', { songId: this.data.id });
        else if (!target.has(s.id) && current.has(s.id)) await del('/shelves/' + s.id + '/items/' + this.data.id);
      }
      this.setData({ shelfIds: Array.from(target), showShelfPop: false, shelfSubmitting: false });
      wx.showToast({ title: target.size ? '已加入 ' + target.size + ' 个谱夹' : '已从谱夹移除', icon: 'none' });
      app.globalData.shelvesDirty = true;
    } catch (e) { this.setData({ shelfSubmitting: false }); }
  },

  noop() {},
});
