Component({
  options: { styleIsolation: 'isolated' },
  properties: {
    name: { type: String, value: 'home' },
    color: { type: String, value: 'ink' },
    size: { type: Number, value: 40 },
  },
  data: { src: '' },
  observers: {
    'name, color': function (name, color) {
      this.setData({ src: '/assets/icons/' + name + '-' + (color || 'ink') + '.svg' });
    },
  },
});
