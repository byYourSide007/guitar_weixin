Component({
  options: { styleIsolation: 'isolated' },
  properties: {
    voicing: { type: Object, value: null },
    size: { type: Number, value: 88 },
    name: { type: String, value: '' },
    showName: { type: Boolean, value: false },
    nameColor: { type: String, value: '#E4574F' },
  },
  data: { g: null },
  observers: {
    'voicing, size': function (voicing, size) {
      this.setData({ g: build(voicing, Number(size) || 88) });
    },
  },
});

/** 把 { frets, baseFret, barre } 换算成以 rpx 为单位的绘制几何 */
function build(v, size) {
  if (!v || !Array.isArray(v.frets) || v.frets.length !== 6) return null;
  const s = size / 60;
  const base = Number(v.baseFret || v.base || v.base_fret || 1);
  const barre = v.barre || null;
  const X = (i) => (8.5 + i * 8.6) * s;
  const Y = (f) => (15 + (f - 0.5) * 10.6) * s;
  const lineW = Math.max(1.2, 1.05 * s);
  const gridTop = 15 * s;
  const gridH = 53 * s;
  const gridW = X(5) - X(0);
  const thick = base === 1 ? Math.max(3.4, 2.5 * s) : lineW;
  const g = {
    w: size, h: 74 * s, top: gridTop, gridH, gridW, lineW,
    left: X(0), nutLeft: 6.2 * s, nutW: gridW + 4.6 * s, nutTop: gridTop - thick / 2, thick,
    strings: [], hlines: [], dots: [], marks: [], barre: null,
    baseFret: base, baseFont: 8.8 * s, baseLeft: 0.6 * s, baseTop: Y(1) - 5.8 * s,
    dot: 6.9 * s, markD: 5.8 * s, markFont: 12 * s,
  };
  for (let i = 0; i < 6; i++) g.strings.push({ left: X(i) - lineW / 2 });
  for (let k = 1; k <= 5; k++) g.hlines.push({ top: (15 + 10.6 * k) * s - lineW / 2 });
  v.frets.forEach((f, i) => {
    if (f === -1) { g.marks.push({ type: 'x', left: X(i), top: 8 * s }); return; }
    if (f === 0) { g.marks.push({ type: 'o', left: X(i), top: 8 * s }); return; }
    const rel = f - base + 1;
    if (rel < 1 || rel > 5) return;
    if (barre && f === barre.fret && i >= barre.from && i <= barre.to) return;
    g.dots.push({ left: X(i), top: Y(rel) });
  });
  if (barre) {
    const rel = barre.fret - base + 1;
    if (rel >= 1 && rel <= 5) {
      g.barre = {
        left: X(barre.from) - 3.6 * s,
        top: Y(rel) - 2.4 * s,
        width: X(barre.to) - X(barre.from) + 7.2 * s,
        height: 4.8 * s,
      };
    }
  }
  return g;
}
