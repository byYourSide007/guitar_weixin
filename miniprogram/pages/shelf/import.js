const { get, post, upload } = require('../../utils/request');
const { ensureLogin } = require('../../utils/auth');
const app = getApp();

const TYPES = ['弹唱谱', '指弹谱', '独奏谱', '前奏谱'];
const TYPE_SHORT = ['弹唱', '指弹', '独奏', '前奏'];
const KEYS = ['C', 'G', 'D', 'A', 'E', 'F', 'F#', 'B'];
const CAPOS = ['0 品', '1 品', '2 品', '3 品', '4 品', '5 品', '6 品', '7 品'];
const DIFFS = ['初级', '中级', '高级'];
const SAMPLE_TEXT = ['[主歌 A]', 'C 晚风吹过旧琴房 G 我把灯点亮', 'Am 指尖落在第六弦 F 慢慢哼唱', '', '[副歌 B]', 'F 如果你也听见 G 就轻轻跟着唱', 'C 这一段旋律 写给明天的太阳'].join('\n');

Page({
  data: {
    modes: [
      { key: 'image', title: '拍照 / 相册', sub: '纸质谱 · 多页', icon: 'camera' },
      { key: 'file', title: '文件导入', sub: 'PDF / 图片', icon: 'file' },
      { key: 'manual', title: '手动录入', sub: '歌词 + 和弦', icon: 'edit' },
    ],
    mode: 'image',
    pages: [],
    uploading: false,
    title: '',
    artist: '',
    scoreText: '',
    types: TYPE_SHORT,
    typeIdx: 0,
    keys: KEYS, keyIdx: 0,
    capos: CAPOS, capoIdx: 0,
    diffs: DIFFS, diffIdx: 0,
    shelfNames: ['自动创建「我的谱夹」', '＋ 新建谱夹…'],
    shelfIdx: 0,
    isNewShelf: false,
    newShelfName: '',
    autoParse: true,
    submitting: false,
  },

  async onLoad(options) {
    this.presetShelfId = Number(options.shelfId || 0);
    this.shelfOpts = [{ id: 0, name: '自动创建「我的谱夹」' }, { id: -1, name: '＋ 新建谱夹…' }];
    const ok = await ensureLogin();
    if (!ok) { wx.navigateBack(); return; }
    this.loadShelves();
  },

  async loadShelves() {
    try {
      const d = await get('/shelves', null, { silent: true });
      const shelves = d.shelves || [];
      const opts = [{ id: 0, name: '自动创建「我的谱夹」' }].concat(shelves.map((s) => ({ id: s.id, name: s.name }))).concat([{ id: -1, name: '＋ 新建谱夹…' }]);
      let idx = 1 <= opts.length - 2 ? 1 : 0;
      if (shelves.length === 0) idx = 0;
      if (this.presetShelfId) {
        const pos = opts.findIndex((o) => o.id === this.presetShelfId);
        if (pos >= 0) idx = pos;
      }
      this.shelfOpts = opts;
      this.setData({ shelfNames: opts.map((o) => o.name), shelfIdx: idx, isNewShelf: false });
    } catch (e) { /* 离线时保留默认选项 */ }
  },

  onMode(e) {
    const mode = e.currentTarget.dataset.k;
    if (mode === this.data.mode) return;
    this.setData({ mode });
  },

  async chooseImages() {
    if (this.data.uploading) return;
    const remain = 9 - this.data.pages.length;
    if (remain <= 0) { wx.showToast({ title: '最多添加 9 页', icon: 'none' }); return; }
    wx.chooseMedia({
      count: remain,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      sizeType: ['compressed'],
      success: async (res) => {
        if (!res.tempFiles || !res.tempFiles.length) return;
        this.setData({ uploading: true });
        wx.showLoading({ title: '上传中', mask: true });
        try {
          const added = [];
          for (const f of res.tempFiles) {
            const up = await upload(f.tempFilePath);
            added.push({ url: up.url, name: up.name || '谱页', isPdf: !!up.isPdf });
          }
          this.setData({ pages: this.data.pages.concat(added) });
        } catch (err) { /* toast 已提示 */ }
        wx.hideLoading();
        this.setData({ uploading: false });
      },
    });
  },

  chooseFile() {
    if (this.data.uploading) return;
    if (this.data.pages.length >= 9) { wx.showToast({ title: '最多添加 9 个文件', icon: 'none' }); return; }
    wx.chooseMessageFile({
      count: 1,
      type: 'file',
      extension: ['pdf', 'jpg', 'jpeg', 'png', 'webp'],
      success: async (res) => {
        const f = res.tempFiles && res.tempFiles[0];
        if (!f) return;
        this.setData({ uploading: true });
        wx.showLoading({ title: '上传中', mask: true });
        try {
          const up = await upload(f.path || f.tempFilePath);
          this.setData({ pages: this.data.pages.concat([{ url: up.url, name: up.name || f.name || '文件', isPdf: !!up.isPdf }]) });
        } catch (err) { /* toast 已提示 */ }
        wx.hideLoading();
        this.setData({ uploading: false });
      },
    });
  },

  removePage(e) {
    const idx = Number(e.currentTarget.dataset.idx);
    const pages = this.data.pages.slice();
    pages.splice(idx, 1);
    this.setData({ pages });
  },

  onTitle(e) { this.setData({ title: e.detail.value }); },
  onArtist(e) { this.setData({ artist: e.detail.value }); },
  onScoreText(e) { this.setData({ scoreText: e.detail.value }); },
  onType(e) { this.setData({ typeIdx: Number(e.currentTarget.dataset.idx) }); },
  onKey(e) { this.setData({ keyIdx: Number(e.detail.value) }); },
  onCapo(e) { this.setData({ capoIdx: Number(e.detail.value) }); },
  onDiff(e) { this.setData({ diffIdx: Number(e.detail.value) }); },

  onShelfPick(e) {
    const idx = Number(e.detail.value);
    const opt = this.shelfOpts[idx] || { id: 0 };
    this.setData({ shelfIdx: idx, isNewShelf: opt.id === -1 });
  },
  onNewShelfName(e) { this.setData({ newShelfName: e.detail.value }); },
  onAutoParse() { this.setData({ autoParse: !this.data.autoParse }); },
  fillSample() { this.setData({ scoreText: SAMPLE_TEXT }); },

  async submit() {
    if (this.data.submitting) return;
    const d = this.data;
    const title = (d.title || '').trim();
    if (!title) { wx.showToast({ title: '请填写曲名', icon: 'none' }); return; }
    if (d.mode === 'manual') {
      if (!(d.scoreText || '').trim()) { wx.showToast({ title: '请录入歌词与和弦', icon: 'none' }); return; }
    } else if (!d.pages.length) {
      wx.showToast({ title: d.mode === 'image' ? '请先拍摄或选择谱页' : '请先选择要导入的文件', icon: 'none' });
      return;
    }
    const opt = this.shelfOpts[d.shelfIdx] || { id: 0 };
    const newShelfName = (d.newShelfName || '').trim();
    if (opt.id === -1 && !newShelfName) { wx.showToast({ title: '请填写新谱夹名称', icon: 'none' }); return; }

    const payload = {
      mode: d.mode,
      title,
      artist: (d.artist || '').trim(),
      type: TYPES[d.typeIdx],
      keyName: KEYS[d.keyIdx],
      capo: d.capoIdx,
      difficulty: d.diffIdx + 1,
    };
    if (d.mode === 'manual') payload.scoreText = d.scoreText;
    else payload.pages = d.pages.map((p) => ({ url: p.url, name: p.name }));
    if (opt.id === -1) payload.newShelfName = newShelfName;
    else if (opt.id > 0) payload.shelfId = opt.id;

    this.setData({ submitting: true });
    try {
      const res = await post('/imports', payload);
      app.globalData.shelvesDirty = true;
      this.setData({ submitting: false });
      wx.showToast({ title: '已保存到「' + (res.shelfName || '我的谱夹') + '」', icon: 'none', duration: 1600 });
      setTimeout(() => {
        const pages = getCurrentPages();
        if (pages.length > 1) wx.navigateBack();
        else wx.redirectTo({ url: '/pages/shelf/shelf' });
      }, 900);
    } catch (e) {
      this.setData({ submitting: false });
    }
  },
});
