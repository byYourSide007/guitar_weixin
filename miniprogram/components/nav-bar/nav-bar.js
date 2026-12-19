Component({
  options: { multipleSlots: false },
  properties: {
    title: { type: String, value: '' },
    back: { type: Boolean, value: false },
    brand: { type: Boolean, value: false },
  },
  data: { statusBarHeight: 20, navHeight: 44, capsuleW: 96 },
  lifetimes: {
    attached() {
      try {
        const win = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
        const sb = win.statusBarHeight || 20;
        let navH = 44;
        let capsuleW = 96;
        if (wx.getMenuButtonBoundingClientRect) {
          const menu = wx.getMenuButtonBoundingClientRect();
          if (menu && menu.height) {
            navH = Math.max(40, (menu.top - sb) * 2 + menu.height);
            capsuleW = win.windowWidth - menu.left + 6;
          }
        }
        this.setData({ statusBarHeight: sb, navHeight: navH, capsuleW });
      } catch (e) { /* 使用默认值 */ }
    },
  },
  methods: {
    goBack() {
      const pages = getCurrentPages();
      if (pages.length > 1) {
        wx.navigateBack();
      } else {
        wx.switchTab({ url: '/pages/index/index' });
      }
    },
  },
});
