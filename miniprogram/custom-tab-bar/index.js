Component({
  data: {
    selected: 0,
    list: [
      { pagePath: '/pages/index/index', text: '首页', icon: 'home' },
      { pagePath: '/pages/library/library', text: '曲库', icon: 'grid' },
      { pagePath: '/pages/chords/chords', text: '和弦', icon: 'chord' },
      { pagePath: '/pages/mine/mine', text: '我的', icon: 'user' },
    ],
  },
  methods: {
    switchTab(e) {
      const idx = Number(e.currentTarget.dataset.index);
      const item = this.data.list[idx];
      if (idx === this.data.selected) {
        wx.pageScrollTo({ scrollTop: 0, duration: 200 });
        return;
      }
      this.setData({ selected: idx });
      wx.switchTab({ url: item.pagePath });
    },
  },
});
