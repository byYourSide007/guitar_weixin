const { formatCount, difficultyText } = require('../../utils/format');

Component({
  options: { styleIsolation: 'apply-shared' },
  properties: {
    song: { type: Object, value: null },
    variant: { type: String, value: 'compact' }, // compact 首页 / list 曲库
    showFav: { type: Boolean, value: true },
  },
  data: { diffText: '初级', favText: '0' },
  observers: {
    song(song) {
      if (!song) return;
      this.setData({
        diffText: difficultyText(song.difficulty),
        favText: formatCount(song.favoritedCount),
      });
    },
  },
  methods: {
    onTap() {
      if (this.data.song) this.triggerEvent('select', { id: this.data.song.id });
    },
    onFav() {
      if (this.data.song) this.triggerEvent('fav', { song: this.data.song });
    },
    noop() {},
  },
});
