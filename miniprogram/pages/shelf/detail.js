const { get, del } = require('../../utils/request');
const { decorateSongs } = require('../../utils/format');

Page({
  data: {
    id: 0,
    name: '谱夹',
    loading: true,
    error: '',
    songs: [],
  },

  onLoad(options) {
    this.setData({ id: Number(options.id || 0), name: decodeURIComponent(options.name || '谱夹') });
  },

  onShow() { this.load(); },

  async load() {
    try {
      const d = await get('/shelves/' + this.data.id, null, { silent: true });
      this.setData({
        loading: false, error: '',
        name: d.shelf.name,
        songs: decorateSongs(d.songs || []).map((s) => Object.assign(s, { addedText: '' })),
      });
    } catch (e) {
      this.setData({ loading: false, error: e.message || '加载失败' });
    }
  },

  goSong(e) {
    wx.navigateTo({ url: '/pages/song/detail?id=' + e.currentTarget.dataset.id });
  },

  removeSong(e) {
    const { id, title } = e.currentTarget.dataset;
    wx.showModal({
      title: '移出谱夹',
      content: '将「' + title + '」移出这个谱夹？曲谱本身不会被删除',
      confirmText: '移出', confirmColor: '#E4574F',
      success: (r) => {
        if (!r.confirm) return;
        del('/shelves/' + this.data.id + '/items/' + id).then(() => {
          wx.showToast({ title: '已移出', icon: 'none' });
          this.load();
        }).catch(() => {});
      },
    });
  },

  goImport() {
    wx.navigateTo({ url: '/pages/shelf/import?shelfId=' + this.data.id });
  },
});
