const { get, del } = require('../../utils/request');
const { decorateSongs, fromNow } = require('../../utils/format');
const app = getApp();

Page({
  data: {
    id: 'all',
    name: '收藏夹',
    loading: true,
    error: '',
    songs: [],
    totalCount: 0,
  },

  onLoad(options) {
    const id = options.id || 'all';
    this.setData({ id: id === 'all' ? 'all' : Number(id), name: decodeURIComponent(options.name || '收藏夹') });
  },

  onShow() { this.load(); },

  async load() {
    try {
      const d = await get('/favorites/folders/' + this.data.id + '/songs', null, { silent: true });
      const songs = decorateSongs(d.songs || []).map((s, i) => Object.assign(s, {
        idx: i + 1,
        timeText: fromNow(s.favoritedAt) || '刚刚',
      }));
      this.setData({
        loading: false, error: '',
        name: d.folder.name || this.data.name,
        totalCount: d.folder.count || songs.length,
        songs,
      });
      app.globalData.favoritesDirty = true;
    } catch (e) {
      this.setData({ loading: false, error: e.message || '加载失败' });
    }
  },

  goSong(e) {
    wx.navigateTo({ url: '/pages/song/detail?id=' + e.currentTarget.dataset.id });
  },

  removeSong(e) {
    const { id, title } = e.currentTarget.dataset;
    const isAll = this.data.id === 'all';
    wx.showModal({
      title: isAll ? '取消收藏' : '移出收藏夹',
      content: isAll ? '取消收藏「' + title + '」？将同时从所有收藏夹移出' : '将「' + title + '」移出当前收藏夹？其他收藏夹不受影响',
      confirmText: isAll ? '取消收藏' : '移出',
      confirmColor: '#E4574F',
      success: (r) => {
        if (!r.confirm) return;
        const req = isAll ? del('/favorites/songs/' + id) : del('/favorites/folders/' + this.data.id + '/songs/' + id);
        req.then(() => {
          wx.showToast({ title: isAll ? '已取消收藏' : '已移出', icon: 'none' });
          this.load();
        }).catch(() => {});
      },
    });
  },

  startFirst() {
    const first = this.data.songs[0];
    if (!first) { wx.showToast({ title: '收藏夹还是空的', icon: 'none' }); return; }
    wx.navigateTo({ url: '/pages/song/preview?id=' + first.id });
  },
});
