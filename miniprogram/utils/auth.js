/** 登录态工具：体验登录（开发）/ 微信 code 登录 / 需要登录时的弹窗引导 */
const { post } = require('./request');

function getToken() {
  return wx.getStorageSync('xp_token') || '';
}

function applyLogin(data) {
  wx.setStorageSync('xp_token', data.token);
  wx.setStorageSync('xp_user', data.user || null);
  const app = getApp();
  if (app) {
    app.globalData.token = data.token;
    app.globalData.user = data.user || null;
  }
  if (app && app.refreshMe) app.refreshMe();
}

/** 体验登录：默认进入演示用户「阿弦」（带示例收藏夹 / 谱夹 / 练习记录） */
function devLogin() {
  return post('/auth/dev', {}, { silent: true }).then((d) => { applyLogin(d); return d; });
}

/** 微信登录：wx.login → 服务端 code2session */
function wxLogin() {
  return new Promise((resolve, reject) => {
    wx.login({
      success(res) {
        if (!res.code) return reject(new Error('微信登录失败：未获取到 code'));
        post('/auth/wechat', { code: res.code }, { silent: true }).then((d) => { applyLogin(d); resolve(d); }).catch(reject);
      },
      fail: () => reject(new Error('微信登录失败')),
    });
  });
}

/** 智能登录：已配置微信登录则优先微信，失败或未配置时回退体验登录 */
function loginSmart() {
  const app = getApp();
  const features = (app && app.globalData.features) || {};
  if (features.wechatLogin) return wxLogin().catch(() => devLogin());
  return devLogin();
}

/**
 * 需要登录的操作前调用：
 * 已登录 → resolve(true)；未登录 → 弹窗确认后自动登录 → resolve(true/false)
 */
function ensureLogin() {
  return new Promise((resolve) => {
    if (getToken()) return resolve(true);
    wx.showModal({
      title: '登录后即可使用',
      content: '使用体验账号一键登录，云端同步你的收藏夹和谱夹',
      confirmText: '一键登录',
      confirmColor: '#E4574F',
      cancelText: '再看看',
      success(res) {
        if (!res.confirm) return resolve(false);
        wx.showLoading({ title: '登录中', mask: true });
        loginSmart()
          .then((d) => {
            wx.hideLoading();
            wx.showToast({ title: '欢迎，' + ((d.user && d.user.nickname) || '琴友'), icon: 'none' });
            resolve(true);
          })
          .catch((err) => {
            wx.hideLoading();
            wx.showToast({ title: err.message || '登录失败', icon: 'none' });
            resolve(false);
          });
      },
      fail: () => resolve(false),
    });
  });
}

module.exports = { getToken, applyLogin, devLogin, wxLogin, loginSmart, ensureLogin };
