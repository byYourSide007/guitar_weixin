const { get, post, patch, del } = require('../../utils/request');
const { fromNow } = require('../../utils/format');
const app = getApp();
const CLS = ['', 'c-navy', 'c-gold'];
const SOURCE_LABEL = { official: '官方曲谱', image: '我上传的图片', file: '我导入的文件', manual: '手动录入' };

Page({
  data: {
    loading: true,
    error: '',
    totalSongs: 0,
    shelfCount: 0,
    shelves: [],
    recent: [],
    showNew: false,
    newName: '',
    newDesc: '',
    creating: false,
    showRename: false,
    renameId: 0,
    renameName: '',
    renaming: false,
  },

  onShow() { this.load(); },

  async load() {
    if (!wx.getStorageSync('xp_token')) {
      this.setData({ loading: false, error: '登录后即可使用我的谱夹' });
      return;
    }
    try {
      const d = await get('/shelves', null, { silent: true });
      this.setData({
        loading: false,
        error: '',
        totalSongs: d.totalSongs,
        shelfCount: d.shelfCount,
        shelves: (d.shelves || []).map((s, i) => ({
          id: s.id, name: s.name, description: s.description, count: s.count, cls: CLS[i % 3],
          meta: s.count + ' 首 · ' + (fromNow(s.updatedAt || s.createdAt) || '刚刚') + '更新',
        })),
        recent: (d.recent || []).map((s) => ({
          id: s.id, title: s.title, coverKey: s.coverKey, coverChar: s.coverChar,
          sub: '来源：' + (SOURCE_LABEL[s.sourceType] || '曲谱') + ' · ' + (fromNow(s.addedAt) || '刚刚'),
        })),
      });
      app.globalData.shelvesDirty = false;
    } catch (e) {
      this.setData({ loading: false, error: e.message || '加载失败' });
    }
  },

  openShelf(e) {
    const { id, name } = e.currentTarget.dataset;
    wx.navigateTo({ url: '/pages/shelf/detail?id=' + id + '&name=' + encodeURIComponent(name || '') });
  },

  goRecent(e) {
    wx.navigateTo({ url: '/pages/song/detail?id=' + e.currentTarget.dataset.id });
  },

  goImport() {
    wx.navigateTo({ url: '/pages/shelf/import' });
  },

  openNew() { this.setData({ showNew: true, newName: '', newDesc: '' }); },
  closeNew() { this.setData({ showNew: false }); },
  onNewName(e) { this.setData({ newName: e.detail.value }); },
  onNewDesc(e) { this.setData({ newDesc: e.detail.value }); },

  async createShelf() {
    const name = (this.data.newName || '').trim();
    if (!name) { wx.showToast({ title: '给谱夹起个名字', icon: 'none' }); return; }
    if (this.data.creating) return;
    this.setData({ creating: true });
    try {
      await post('/shelves', { name, description: (this.data.newDesc || '').trim() });
      this.setData({ creating: false, showNew: false });
      wx.showToast({ title: '谱夹已创建', icon: 'none' });
      this.load();
    } catch (e) { this.setData({ creating: false }); }
  },

  onShelfMore(e) {
    const { id, name } = e.currentTarget.dataset;
    wx.showActionSheet({
      itemList: ['重命名', '删除谱夹'],
      success: (res) => {
        if (res.tapIndex === 0) {
          this.setData({ showRename: true, renameId: id, renameName: name });
        } else {
          wx.showModal({
            title: '删除谱夹',
            content: '将删除「' + name + '」，里面的曲谱不会被删除',
            confirmText: '删除', confirmColor: '#E4574F',
            success: (r) => {
              if (!r.confirm) return;
              del('/shelves/' + id).then(() => { wx.showToast({ title: '已删除', icon: 'none' }); this.load(); }).catch(() => {});
            },
          });
        }
      },
    });
  },

  closeRename() { this.setData({ showRename: false }); },
  onRenameInput(e) { this.setData({ renameName: e.detail.value }); },
  async submitRename() {
    const name = (this.data.renameName || '').trim();
    if (!name) { wx.showToast({ title: '谱夹名称不能为空', icon: 'none' }); return; }
    if (this.data.renaming) return;
    this.setData({ renaming: true });
    try {
      await patch('/shelves/' + this.data.renameId, { name });
      this.setData({ renaming: false, showRename: false });
      wx.showToast({ title: '已重命名', icon: 'none' });
      this.load();
    } catch (e) { this.setData({ renaming: false }); }
  },

  goLogin() {
    wx.reLaunch({ url: '/pages/login/login' });
  },

  noop() {},
});
