const { get, post, patch } = require('../../utils/request');
const { durationText } = require('../../utils/format');
const { ensureLogin } = require('../../utils/auth');
const app = getApp();

Page({
  data: {
    loading: true,
    loggedIn: false,
    user: null,
    avatarText: '弦',
    beans: 0,
    stats: {},
    bars: [],
    weekText: '',
    todayText: '',
    totalHoursText: '0h',
    streakDays: 0,
    checking: false,
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) this.getTabBar().setData({ selected: 3 });
    this.refresh();
  },

  async refresh() {
    if (!wx.getStorageSync('xp_token')) {
      this.setData({ loading: false, loggedIn: false });
      return;
    }
    try {
      const d = await get('/me', null, { silent: true });
      const u = d.user;
      const p = d.practice || {};
      const bars = (p.bars || []).map((b) => ({
        label: b.label,
        minutes: b.minutes,
        isToday: b.isToday,
        isFuture: b.isFuture,
        zero: !b.minutes,
        height: b.minutes > 0 ? Math.min(66, 14 + Math.round(b.minutes * 1.15)) : 3,
      }));
      let days = 128;
      const created = new Date(u.createdAt).getTime();
      if (created) days = Math.max(1, Math.round((Date.now() - created) / 86400000));
      const h = d.stats.totalHours || 0;
      this.setData({
        loading: false,
        loggedIn: true,
        user: {
          nickname: u.nickname,
          bio: u.bio || ('学琴第 ' + days + ' 天'),
        },
        avatarText: (u.nickname || '琴').slice(0, 1),
        beans: u.beans,
        stats: d.stats,
        totalHoursText: (h >= 10 ? Math.round(h) : h) + 'h',
        bars,
        weekText: p.weekDays + ' 天 · ' + durationText(p.weekMinutes),
        todayText: p.todayMinutes ? '今日已练 ' + p.todayMinutes + ' 分钟' : '今天还没练琴',
        streakDays: p.streakDays || 0,
      });
    } catch (e) {
      this.setData({ loading: false, loggedIn: false });
    }
  },

  async onLogin() {
    const ok = await ensureLogin();
    if (ok) { this.setData({ loading: true }); this.refresh(); }
  },

  async checkIn() {
    if (this.data.checking) return;
    this.setData({ checking: true });
    try {
      await post('/practice', { minutes: 10 });
      wx.showToast({ title: '已打卡 +10 分钟，继续保持', icon: 'none' });
      await this.refresh();
    } catch (e) { /* ignore */ }
    this.setData({ checking: false });
  },

  goFavorites() { wx.navigateTo({ url: '/pages/favorites/favorites' }); },
  goShelf() { wx.navigateTo({ url: '/pages/shelf/shelf' }); },
  goRequests() { wx.navigateTo({ url: '/pages/requests/requests' }); },
  goHome() { wx.switchTab({ url: '/pages/index/index' }); },

  settingsAction() {
    wx.showActionSheet({
      itemList: ['编辑昵称', '清除搜索历史', '退出登录'],
      success: (res) => {
        if (res.tapIndex === 0) this.editNickname();
        else if (res.tapIndex === 1) {
          wx.removeStorageSync('xp_search_history');
          wx.showToast({ title: '已清除搜索历史', icon: 'none' });
        } else this.logout();
      },
    });
  },

  editNickname() {
    wx.showModal({
      title: '修改昵称',
      editable: true,
      placeholderText: '输入新昵称（最多 20 字）',
      content: (this.data.user && this.data.user.nickname) || '',
      confirmColor: '#E4574F',
      success: (r) => {
        const name = (r.content || '').trim();
        if (!r.confirm || !name) return;
        patch('/me', { nickname: name }).then(() => {
          wx.showToast({ title: '昵称已更新', icon: 'none' });
          if (app.refreshMe) app.refreshMe();
          this.refresh();
        }).catch(() => {});
      },
    });
  },

  logout() {
    wx.showModal({
      title: '退出登录',
      content: '退出后仍可浏览曲库与和弦，收藏夹与谱夹数据保留在云端',
      confirmText: '退出', confirmColor: '#E4574F',
      success: (r) => {
        if (!r.confirm) return;
        app.logout();
        wx.reLaunch({ url: '/pages/login/login' });
      },
    });
  },

  showHelp() {
    wx.showModal({
      title: '关于弦谱',
      content: '弦谱 v1.0 · 随身的吉他谱夹\n示例曲谱仅作产品演示，登录即代表同意《用户协议》与《隐私政策》。',
      showCancel: false,
      confirmText: '知道了',
      confirmColor: '#E4574F',
    });
  },
});
