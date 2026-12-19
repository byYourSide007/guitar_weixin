const { get, post } = require('../../utils/request');
const { fromNow } = require('../../utils/format');
const { ensureLogin } = require('../../utils/auth');

const FILTERS = [
  { key: 'all', label: '全部' },
  { key: 'wait', label: '待接谱' },
  { key: 'doing', label: '进行中' },
  { key: 'done', label: '已完成' },
  { key: 'top', label: '高价悬赏' },
];
const TYPES = ['弹唱谱', '指弹谱', '独奏谱', '前奏谱'];
const KEYS = ['不指定', 'C', 'G', 'D', 'A', 'E', 'F'];
const CAPOS = ['不指定', '0', '1', '2', '3', '4', '5', '6', '7'];
const DAYS = [1, 3, 5, 7];
const REWARDS = [50, 100, 150, 200, 300];
const STATUS_TEXT = { wait: '待接谱', doing: '进行中', done: '已完成' };

Page({
  data: {
    loading: true,
    error: '',
    items: [],
    status: 'all',
    filters: FILTERS,
    stats: {},
    beans: 0,
    // 发布求谱表单
    showPub: false,
    types: TYPES, typeIdx: 0,
    keys: KEYS, keyIdx: 0,
    capos: CAPOS, capoIdx: 1,
    days: DAYS, dayIdx: 1,
    rewards: REWARDS, rewardIdx: 2,
    fTitle: '',
    fArtist: '',
    fReward: '150',
    publishing: false,
  },

  onShow() {
    this.load();
    this.refreshBeans();
  },

  refreshBeans() {
    if (!wx.getStorageSync('xp_token')) return;
    get('/me', null, { silent: true }).then((d) => this.setData({ beans: d.user.beans })).catch(() => {});
  },

  mainKind(r) {
    if (r.canAccept) return 'accept';
    if (r.acceptedByMe && r.status === 'doing') return 'complete';
    if (r.status === 'done') return 'done';
    if (r.status === 'doing') return 'doing';
    return 'mine';
  },

  mainText(kind) {
    return { accept: '接谱', complete: '交付完成', done: '看谱', doing: '查看进度', mine: '等待接谱' }[kind] || '查看';
  },

  async load() {
    const st = this.data.status === 'top' ? 'all' : this.data.status;
    if (!this.data.items.length) this.setData({ loading: true, error: '' });
    try {
      const d = await get('/requests', { status: st }, { silent: true });
      let items = (d.items || []).map((r) => {
        const kind = this.mainKind(r);
        return Object.assign({}, r, {
          createdText: (fromNow(r.createdAt) || '刚刚') + ' · ' + ((r.author && r.author.nickname) || '琴友'),
          authorChar: ((r.author && r.author.nickname) || '琴').slice(0, 1),
          statusText: STATUS_TEXT[r.status] || r.status,
          mainKind: kind,
          mainText: this.mainText(kind),
        });
      });
      if (this.data.status === 'top') {
        items = items.filter((i) => i.status === 'wait').sort((a, b) => b.rewardBeans - a.rewardBeans);
      }
      this.setData({ loading: false, error: '', items, stats: d.stats || {} });
    } catch (e) {
      this.setData({ loading: false, error: e.message || '加载失败' });
    }
  },

  onFilter(e) {
    const status = e.currentTarget.dataset.k;
    if (status === this.data.status) return;
    this.setData({ status, items: [] }, () => this.load());
  },

  async onMain(e) {
    const item = this.data.items[Number(e.currentTarget.dataset.idx)];
    if (!item) return;
    const kind = item.mainKind;
    if (kind === 'accept') {
      const ok = await ensureLogin();
      if (!ok) return;
      try {
        await post('/requests/' + item.id + '/accept');
        wx.showToast({ title: '接谱成功，完成后记得回来交付', icon: 'none' });
        this.load();
      } catch (err) { /* toast 已提示 */ }
      return;
    }
    if (kind === 'complete') {
      wx.showModal({
        title: '确认交付',
        content: '确认已完成「' + item.title + '」的曲谱？确认后悬赏 ' + item.rewardBeans + ' 谱豆将支付给你',
        confirmText: '确认交付', confirmColor: '#E4574F',
        success: (r) => {
          if (!r.confirm) return;
          post('/requests/' + item.id + '/complete').then(() => {
            wx.showToast({ title: '已交付，谱豆到账', icon: 'none' });
            this.load();
            this.refreshBeans();
          }).catch(() => {});
        },
      });
      return;
    }
    if (kind === 'done') { wx.showToast({ title: '成品谱面整理中，完善后可在这里直接看谱', icon: 'none' }); return; }
    if (kind === 'doing') { wx.showToast({ title: '谱友正在扒谱中，耐心等待一下', icon: 'none' }); return; }
    wx.showToast({ title: '等待谱友接单，可转发给琴友', icon: 'none' });
  },

  async openPub() {
    const ok = await ensureLogin();
    if (!ok) return;
    this.refreshBeans();
    this.setData({ showPub: true, fTitle: '', fArtist: '', fReward: '150', rewardIdx: 2, typeIdx: 0, keyIdx: 0, capoIdx: 1, dayIdx: 1 });
  },
  closePub() { this.setData({ showPub: false }); },
  onFTitle(e) { this.setData({ fTitle: e.detail.value }); },
  onFArtist(e) { this.setData({ fArtist: e.detail.value }); },
  onFReward(e) { this.setData({ fReward: e.detail.value, rewardIdx: -1 }); },
  onPickReward(e) {
    const idx = Number(e.currentTarget.dataset.idx);
    this.setData({ rewardIdx: idx, fReward: String(REWARDS[idx]) });
  },
  onType(e) { this.setData({ typeIdx: Number(e.currentTarget.dataset.idx) }); },
  onKey(e) { this.setData({ keyIdx: Number(e.detail.value) }); },
  onCapo(e) { this.setData({ capoIdx: Number(e.detail.value) }); },
  onDay(e) { this.setData({ dayIdx: Number(e.currentTarget.dataset.idx) }); },

  async submitPub() {
    if (this.data.publishing) return;
    const title = (this.data.fTitle || '').trim();
    if (!title) { wx.showToast({ title: '请填写想求的曲名', icon: 'none' }); return; }
    const reward = parseInt(this.data.fReward, 10) || 0;
    if (reward < 10) { wx.showToast({ title: '悬赏至少 10 谱豆', icon: 'none' }); return; }
    if (reward > 5000) { wx.showToast({ title: '单次悬赏最多 5000 谱豆', icon: 'none' }); return; }
    const keyName = KEYS[this.data.keyIdx];
    const capo = CAPOS[this.data.capoIdx];
    this.setData({ publishing: true });
    try {
      const res = await post('/requests', {
        title,
        artist: (this.data.fArtist || '').trim(),
        type: TYPES[this.data.typeIdx],
        keyName: keyName === '不指定' ? '' : keyName,
        capo: capo === '不指定' ? null : Number(capo),
        deadlineDays: DAYS[this.data.dayIdx],
        rewardBeans: reward,
      });
      this.setData({ publishing: false, showPub: false, beans: res.beans });
      wx.showToast({ title: '求谱已发布，等待谱友接单', icon: 'none' });
      this.load();
    } catch (e) {
      this.setData({ publishing: false });
    }
  },

  noop() {},
});
