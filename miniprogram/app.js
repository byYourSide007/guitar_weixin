const { get, patch } = require('./utils/request');

App({
  globalData: {
    token: '',
    user: null,
    settings: {},
    config: {},
    features: {},
    libraryFilter: null,   // 首页分类跳转曲库时携带 { category }
    favoritesDirty: false, // 收藏发生变化，返回收藏页时刷新
    shelvesDirty: false,
  },

  onLaunch() {
    this.globalData.token = wx.getStorageSync('xp_token') || '';
    this.globalData.user = wx.getStorageSync('xp_user') || null;
    this.globalData.settings = wx.getStorageSync('xp_settings') || {};
    const cachedCfg = wx.getStorageSync('xp_config');
    if (cachedCfg) {
      this.globalData.config = cachedCfg.config || {};
      this.globalData.features = cachedCfg.features || {};
    }
    this.loadConfig();
    if (this.globalData.token) this.refreshMe();
  },

  /** 拉取公开配置（登录能力开关、预览默认设置等） */
  loadConfig() {
    return get('/config', null, { auth: false, silent: true })
      .then((d) => {
        this.globalData.config = d.config || {};
        this.globalData.features = d.features || {};
        wx.setStorageSync('xp_config', d);
        return d;
      })
      .catch(() => cachedOr(fallbackConfig(), 'xp_config'));
  },

  /** 刷新个人资料 + 界面偏好（失败静默，不打断游客浏览） */
  refreshMe() {
    if (!this.globalData.token) return Promise.resolve(null);
    return get('/me', null, { silent: true })
      .then((d) => {
        this.globalData.user = d.user;
        this.globalData.settings = Object.assign({}, this.globalData.settings, d.settings || {});
        wx.setStorageSync('xp_user', d.user);
        wx.setStorageSync('xp_settings', this.globalData.settings);
        return d;
      })
      .catch(() => null);
  },

  /** 登录成功后写入全局态 */
  setAuth(token, user) {
    this.globalData.token = token;
    this.globalData.user = user;
    wx.setStorageSync('xp_token', token);
    if (user) wx.setStorageSync('xp_user', user);
    this.refreshMe();
  },

  logout() {
    this.globalData.token = '';
    this.globalData.user = null;
    wx.removeStorageSync('xp_token');
    wx.removeStorageSync('xp_user');
  },

  /** 合并保存界面偏好：本地立即生效 + 云端异步同步 */
  saveSettings(patchData) {
    this.globalData.settings = Object.assign({}, this.globalData.settings, patchData);
    wx.setStorageSync('xp_settings', this.globalData.settings);
    if (this.globalData.token) {
      patch('/me', { settings: patchData }, { silent: true }).catch(() => {});
    }
    return this.globalData.settings;
  },
});

function fallbackConfig() {
  return { config: {}, features: { devLogin: true, wechatLogin: false } };
}

function cachedOr(fallback, key) {
  const c = wx.getStorageSync(key);
  if (c) {
    const app = getApp();
    if (app) {
      app.globalData.config = c.config || {};
      app.globalData.features = c.features || {};
    }
    return c;
  }
  return fallback;
}
