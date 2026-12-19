const { get, post, patch, del } = require('../../utils/request');
const app = getApp();

function mosaic(keys) {
  const list = (keys || []).slice(0, 4);
  const cells = [];
  for (let i = 0; i < 4; i++) cells.push(list[i] || 'empty');
  return cells;
}

Page({
  data: {
    loading: true,
    error: '',
    totalSongs: 0,
    defaultCount: 0,
    folders: [],
    allCoverList: [],
    showNew: false,
    newName: '',
    creating: false,
    showRename: false,
    renameId: 0,
    renameName: '',
    renaming: false,
  },

  onShow() { this.load(); },

  async load() {
    if (!wx.getStorageSync('xp_token')) {
      this.setData({ loading: false, error: '登录后即可把喜欢的曲谱收藏进自己的收藏夹' });
      return;
    }
    try {
      const d = await get('/favorites', null, { silent: true });
      const allCoverList = (d.allCovers || []).slice(0, 3).map((c) => ({ key: c.coverKey, char: c.coverChar || '谱' }));
      const folders = (d.folders || []).map((f, i) => ({
        id: f.id, name: f.name, count: f.count, coverKeys: f.coverKeys || [],
        cells: mosaic(f.coverKeys), pat: 'p' + (i % 3),
      }));
      this.setData({
        loading: false, error: '',
        totalSongs: d.totalSongs || 0,
        defaultCount: d.defaultFolder ? d.defaultFolder.count : 0,
        folders,
        allCoverList,
      });
      app.globalData.favoritesDirty = false;
    } catch (e) {
      this.setData({ loading: false, error: e.message || '加载失败' });
    }
  },

  openAll() {
    wx.navigateTo({ url: '/pages/favorites/detail?id=all&name=' + encodeURIComponent('全部收藏') });
  },

  openFolder(e) {
    const { id, name, count } = e.currentTarget.dataset;
    if (Number(count) === 0) {
      wx.showToast({ title: '收藏夹还是空的，去曲谱页收藏吧', icon: 'none' });
      return;
    }
    wx.navigateTo({ url: '/pages/favorites/detail?id=' + id + '&name=' + encodeURIComponent(name || '收藏夹') });
  },

  folderMore(e) {
    const { id, name } = e.currentTarget.dataset;
    wx.showActionSheet({
      itemList: ['重命名收藏夹', '删除收藏夹'],
      success: (res) => {
        if (res.tapIndex === 0) {
          this.setData({ showRename: true, renameId: id, renameName: name });
        } else {
          wx.showModal({
            title: '删除收藏夹',
            content: '将删除「' + name + '」及其中的收藏记录，曲谱本身不受影响',
            confirmText: '删除', confirmColor: '#E4574F',
            success: (r) => {
              if (!r.confirm) return;
              del('/favorites/folders/' + id).then(() => {
                wx.showToast({ title: '已删除', icon: 'none' });
                app.globalData.favoritesDirty = true;
                this.load();
              }).catch(() => {});
            },
          });
        }
      },
    });
  },

  openNew() { this.setData({ showNew: true, newName: '' }); },
  closeNew() { this.setData({ showNew: false }); },
  onNewName(e) { this.setData({ newName: e.detail.value }); },

  async createFolder() {
    const name = (this.data.newName || '').trim();
    if (!name) { wx.showToast({ title: '给收藏夹起个名字', icon: 'none' }); return; }
    if (this.data.creating) return;
    this.setData({ creating: true });
    try {
      await post('/favorites/folders', { name });
      this.setData({ creating: false, showNew: false });
      wx.showToast({ title: '收藏夹已创建', icon: 'none' });
      this.load();
    } catch (e) { this.setData({ creating: false }); }
  },

  closeRename() { this.setData({ showRename: false }); },
  onRenameInput(e) { this.setData({ renameName: e.detail.value }); },

  async submitRename() {
    const name = (this.data.renameName || '').trim();
    if (!name) { wx.showToast({ title: '收藏夹名称不能为空', icon: 'none' }); return; }
    if (this.data.renaming) return;
    this.setData({ renaming: true });
    try {
      await patch('/favorites/folders/' + this.data.renameId, { name });
      this.setData({ renaming: false, showRename: false });
      wx.showToast({ title: '已重命名', icon: 'none' });
      this.load();
    } catch (e) { this.setData({ renaming: false }); }
  },

  goLogin() { wx.reLaunch({ url: '/pages/login/login' }); },
  noop() {},
});
