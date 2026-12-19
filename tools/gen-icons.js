/**
 * 生成小程序线性图标（SVG）：tools/gen-icons.js
 * 用法：node tools/gen-icons.js
 * 输出：miniprogram/assets/icons/<name>-<color>.svg
 */
const fs = require('fs');
const path = require('path');

const COLORS = {
  ink: '#1F1B18', ink2: '#5E564E', ink3: '#9C9286', brand: '#E4574F', brandd: '#C8433C',
  white: '#FFFFFF', muted: '#A69C90', soft: '#C2B7A8', gold: '#E7A33C', goldd: '#B4741C',
  green: '#2F7759', blue: '#4C6FA8', wood: '#A9713C', red: '#FF9389', dark: '#2B2622', paper: '#FAF6F0',
};

const S = (body, w = 1.8) => ({ body, stroke: w, fill: false });
const F = (body) => ({ body, fill: true });

const ICONS = {
  search: S('<circle cx="11" cy="11" r="7"/><line x1="16.2" y1="16.2" x2="21" y2="21"/>'),
  back: S('<polyline points="15 4.5 7.5 12 15 19.5"/>', 2.2),
  right: S('<polyline points="9 5 16 12 9 19"/>', 2.2),
  down: S('<polyline points="6 9.5 12 15.5 18 9.5"/>', 2.2),
  heart: S('<path d="M12 20.3C7.2 16.9 4 14 4 10.4 4 7.9 5.9 6 8.3 6c1.5 0 2.9.8 3.7 2 .8-1.2 2.2-2 3.7-2C18.1 6 20 7.9 20 10.4c0 3.6-3.2 6.5-8 9.9z"/>'),
  'heart-fill': F('<path d="M12 20.3C7.2 16.9 4 14 4 10.4 4 7.9 5.9 6 8.3 6c1.5 0 2.9.8 3.7 2 .8-1.2 2.2-2 3.7-2C18.1 6 20 7.9 20 10.4c0 3.6-3.2 6.5-8 9.9z"/>'),
  star: S('<path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>'),
  'star-fill': F('<path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>'),
  home: S('<path d="M4 11l8-7 8 7v8.5a1 1 0 0 1-1 1h-4.5V15h-5v5.5H5a1 1 0 0 1-1-1z"/>'),
  grid: S('<rect x="4" y="4" width="7" height="7" rx="1.8"/><rect x="13" y="4" width="7" height="7" rx="1.8"/><rect x="4" y="13" width="7" height="7" rx="1.8"/><rect x="13" y="13" width="7" height="7" rx="1.8"/>'),
  chord: S('<rect x="5.5" y="3.5" width="13" height="17" rx="2"/><line x1="9.8" y1="4" x2="9.8" y2="20"/><line x1="14.2" y1="4" x2="14.2" y2="20"/><line x1="6" y1="9.6" x2="18" y2="9.6"/><line x1="6" y1="14.2" x2="18" y2="14.2"/><circle cx="12" cy="16.9" r="1" fill="currentColor" stroke="none"/>'),
  user: S('<circle cx="12" cy="8" r="3.6"/><path d="M5 20c.8-3.5 3.6-5.4 7-5.4s6.2 1.9 7 5.4"/>'),
  plus: S('<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>', 2.2),
  play: S('<path d="M8 5.2v13.6c0 .8.9 1.3 1.6.9l11-6.8c.6-.4.6-1.4 0-1.8l-11-6.8C8.9 3.9 8 4.4 8 5.2z"/>'),
  'play-fill': F('<path d="M8 5.2v13.6c0 .8.9 1.3 1.6.9l11-6.8c.6-.4.6-1.4 0-1.8l-11-6.8C8.9 3.9 8 4.4 8 5.2z"/>'),
  sliders: S('<line x1="4" y1="7" x2="20" y2="7"/><circle cx="9" cy="7" r="2.2"/><line x1="4" y1="12" x2="20" y2="12"/><circle cx="15" cy="12" r="2.2"/><line x1="4" y1="17" x2="20" y2="17"/><circle cx="8" cy="17" r="2.2"/>', 1.7),
  camera: S('<path d="M4 8.3h3.2L8.7 6h6.6l1.5 2.3H20v11H4z"/><circle cx="12" cy="13.5" r="3.2"/>'),
  share: S('<path d="M12 15.5V4"/><polyline points="7.5 8.5 12 4 16.5 8.5"/><path d="M5 13v6.5h14V13"/>'),
  check: S('<polyline points="5 12.5 10 17.5 19 7"/>', 2.6),
  close: S('<line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/>', 2.1),
  clock: S('<circle cx="12" cy="12" r="8.5"/><polyline points="12 7.5 12 12 15.5 14"/>'),
  trash: S('<path d="M4.5 7h15M9.5 7V4.5h5V7M6.8 7l1 13h8.4l1-13"/>'),
  cloud: S('<path d="M7.5 18.5h9.3a4 4 0 0 0 .7-7.95A5.5 5.5 0 0 0 7 9.3a4.7 4.7 0 0 0 .5 9.2z"/>'),
  flame: S('<path d="M12 21c3.6 0 6-2.4 6-5.6 0-2.5-1.5-4.3-3-6-.4 1.4-1.2 2.3-2.2 2.8.2-3-1.2-6.2-3.8-8.2.2 2.5-.8 4.3-2 6.2-1 1.5-1 3-1 4.6C6 18.2 8.4 21 12 21z"/>'),
  music: S('<path d="M9 17.5V6l10-2.2v11.2"/><circle cx="6.6" cy="17.5" r="2.6"/><circle cx="16.6" cy="15" r="2.6"/>'),
  more: F('<circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/>'),
  edit: S('<path d="M4 20l1-4.5L16.5 4l3.5 3.5L8.5 19z"/><line x1="14.5" y1="6" x2="18" y2="9.5"/>'),
  file: S('<path d="M6 3.5h8l4 4V20.5H6z"/><polyline points="14 3.5 14 7.5 18 7.5"/>'),
  book: S('<path d="M5 5.5A2.5 2.5 0 0 1 7.5 3H19v15H7.5A2.5 2.5 0 0 0 5 20.5z"/><line x1="9" y1="7.5" x2="15" y2="7.5"/>'),
  upload: S('<path d="M12 15V4"/><polyline points="7.5 8.5 12 4 16.5 8.5"/><path d="M5 15v5h14v-5"/>'),
  wechat: F('<path d="M9.3 4.2c-3.5 0-6.3 2.3-6.3 5.2 0 1.6.9 3 2.3 4l-.6 2 2.3-1.2c.7.2 1.5.3 2.3.3h.6c-.2-.6-.3-1.2-.3-1.8 0-2.6 2.5-4.7 5.6-4.7.3 0 .6 0 .9.1-.7-2.3-3.4-3.9-6.8-3.9z"/><path d="M15.4 9c-2.8 0-5 1.8-5 4.1s2.2 4.1 5 4.1c.6 0 1.2-.1 1.8-.3l1.9 1-.5-1.7c1.1-.8 1.8-1.9 1.8-3.1 0-2.3-2.2-4.1-5-4.1z"/>'),
  tag: S('<path d="M4 4h7l9 9-7 7-9-9z"/><circle cx="8.2" cy="8.2" r="1.3"/>'),
};

// 每个图标需要生成的颜色
const USE = {
  search: ['ink3', 'brand', 'white'],
  back: ['ink', 'white'],
  right: ['ink3', 'brand', 'brandd', 'gold', 'white', 'ink2', 'soft'],
  down: ['ink3', 'ink2'],
  heart: ['muted', 'soft', 'brand', 'white'],
  'heart-fill': ['brand', 'brandd'],
  star: ['muted', 'brand', 'white', 'ink2', 'gold', 'soft'],
  'star-fill': ['brand', 'gold', 'white', 'red'],
  home: ['muted', 'brand'], grid: ['muted', 'brand'], chord: ['muted', 'brand', 'ink3'], user: ['muted', 'brand'],
  plus: ['brand', 'white', 'brandd', 'ink2', 'ink3'],
  play: ['white', 'brand', 'ink', 'red'],
  'play-fill': ['white', 'brand', 'ink', 'red'],
  sliders: ['ink2', 'white', 'ink', 'brand'],
  camera: ['ink2', 'brand', 'white', 'ink3'], share: ['ink2', 'white'],
  check: ['white', 'brand', 'green'], close: ['ink2', 'white', 'ink', 'red', 'ink3'],
  clock: ['ink2', 'ink3'], trash: ['ink3', 'ink2'], cloud: ['green', 'brand'], flame: ['goldd', 'gold'],
  music: ['ink2', 'gold', 'blue', 'brand', 'white', 'ink3'], more: ['ink3', 'white'],
  edit: ['ink2', 'ink3', 'brand'], file: ['ink2', 'brand', 'white', 'ink3'], book: ['ink2', 'wood', 'brand', 'white', 'ink'],
  upload: ['green', 'brand', 'white'], wechat: ['white'], tag: ['ink3'],
};

const outDir = path.join(__dirname, '..', 'miniprogram', 'assets', 'icons');
fs.mkdirSync(outDir, { recursive: true });
let count = 0;
for (const [name, colors] of Object.entries(USE)) {
  const def = ICONS[name];
  if (!def) { console.warn('missing icon def:', name); continue; }
  for (const c of colors) {
    const hex = COLORS[c];
    const body = def.body.replace(/currentColor/g, hex);
    const svg = def.fill
      ? `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="${hex}">${body}</svg>`
      : `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="${hex}" stroke-width="${def.stroke || 1.8}" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
    fs.writeFileSync(path.join(outDir, `${name}-${c}.svg`), svg);
    count += 1;
  }
}
console.log(`[icons] generated ${count} svg files in ${outDir}`);
