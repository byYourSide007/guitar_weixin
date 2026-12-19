const { get } = require('../../utils/request');
const { decorateSongs } = require('../../utils/format');
const app = getApp();

Page({
  data: {
    id: 0,
    loading: true,
    error: '',
    chord: null,
    voicings: [],
    current: 0,
    voicing: null,
    varLabel: '',
    songs: [],
    songTotal: 0,
    isDefaultVoicing: true,
  },

  onLoad(options) {
    this.setData({ id: Number(options.id || 0) });
    this.load();
  },

  async load() {
    this.setData({ loading: true, error: '' });
    try {
      const d = await get('/chords/' + this.data.id, null, { silent: true });
      const voicings = d.voicings || [];
      const first = Math.max(0, voicings.findIndex((v) => v.isDefault));
      this.setData({
        loading: false,
        chord: d.chord,
        voicings,
        songs: decorateSongs(d.songs || []),
        songTotal: d.songTotal || 0,
      }, () => this.pick(first));
    } catch (e) {
      this.setData({ loading: false, error: e.message || '加载失败' });
    }
  },

  pick(idx) {
    const v = this.data.voicings[idx];
    if (!v) return;
    this.setData({
      current: idx,
      voicing: v,
      isDefaultVoicing: !!v.isDefault,
      varLabel: this.data.voicings.length > 1 ? '指型 ' + (idx + 1) + ' / ' + this.data.voicings.length + ' · 点击切换' : '常用开放把位',
    });
  },

  pickVoicing(e) {
    this.pick(Number(e.currentTarget.dataset.idx));
  },

  listen() {
    const notice = (app.globalData.config && app.globalData.config.notices && app.globalData.config.notices.listen) || '试听音色示范音频正在接入中，敬请期待';
    wx.showToast({ title: notice, icon: 'none', duration: 2200 });
  },

  goSong(e) {
    wx.navigateTo({ url: '/pages/song/detail?id=' + e.currentTarget.dataset.id });
  },
});
