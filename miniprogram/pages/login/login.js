const app = getApp();
const { loginSmart } = require('../../utils/auth');
const { getVoicing } = require('../../utils/chords');

Page({
  data: {
    sb: 20,
    chords: [],
    loading: false,
  },
  onLoad() {
    try {
      const win = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
      this.setData({ sb: win.statusBarHeight || 20 });
    } catch (e) { /* ignore */ }
    this.setData({
      chords: ['C', 'G', 'Am', 'F'].map((n) => ({ name: n, voicing: getVoicing(n) })),
    });
  },
  onShow() {
    // 已登录直接进首页
    if (wx.getStorageSync('xp_token')) {
      wx.switchTab({ url: '/pages/index/index' });
    }
  },
  async onLogin() {
    if (this.data.loading) return;
    this.setData({ loading: true });
    wx.showLoading({ title: '登录中', mask: true });
    try {
      if (!app.globalData.features || !app.globalData.features.devLogin) {
        await app.loadConfig().catch(() => {});
      }
      await loginSmart();
      wx.hideLoading();
      wx.showToast({ title: '欢迎回来', icon: 'none' });
      setTimeout(() => wx.switchTab({ url: '/pages/index/index' }), 300);
    } catch (err) {
      wx.hideLoading();
      wx.showToast({ title: err.message || '登录失败，请确认后端已启动', icon: 'none', duration: 2600 });
    } finally {
      this.setData({ loading: false });
    }
  },
  onGuest() {
    wx.setStorageSync('xp_guest', 1);
    wx.switchTab({ url: '/pages/index/index' });
  },
});
