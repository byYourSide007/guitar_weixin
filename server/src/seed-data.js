/**
 * 弦谱 · 示例数据（种子数据源）
 * ------------------------------------------------------------------
 * 数据来源说明：
 *   - 曲名 / 歌手 / 调式 / 变调夹 / 难度 等为公开的曲目元数据（事实信息），仅作产品演示；
 *   - 参考站 yopu.co（有谱么）的曲谱正文位于登录态 SPA 内且受版权保护，无法公开抓取；
 *     因此本文件中的歌词均为产品演示用的原创占位文本，六线谱音符为按和弦指法自动生成的示例，
 *     不代表原曲歌词与真实编配；请勿将其视为原曲曲谱；
 *   - 正式上线时请替换为已获授权的谱面，或在后台通过「导入曲谱」录入自有内容。
 */

const pc = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };

const CHORD_QUALITIES = [
  ['major', '大三和弦', 1],
  ['minor', '小三和弦', 2],
  ['7', '属七和弦', 3],
  ['maj7', '大七和弦', 4],
  ['m7', '小七和弦', 5],
  ['sus4', '挂留四和弦', 6],
  ['sus2', '挂二和弦', 7],
  ['add9', '加九和弦', 8],
  ['6', '六和弦', 9],
];

// 和弦库页签（S10）→ 质量码
const CHORD_FILTERS = [
  { key: 'all', label: '全部' },
  { key: 'major', label: '大三', qualities: ['major'] },
  { key: 'minor', label: '小三', qualities: ['minor'] },
  { key: '7', label: '七和弦', qualities: ['7'] },
  { key: 'maj7', label: '大七', qualities: ['maj7'] },
  { key: 'm7', label: '小七', qualities: ['m7'] },
  { key: 'sus', label: '挂留', qualities: ['sus4', 'sus2'] },
  { key: 'add9', label: '加九', qualities: ['add9'] },
  { key: '6', label: '六和弦', qualities: ['6'] },
];

/** 指法定义：frets = [6弦,5弦,4弦,3弦,2弦,1弦]，-1 不弹，0 空弦 */
const v = (frets, o = {}) => ({
  name: o.name || '开放把位',
  base: o.base || 1,
  frets,
  barre: o.barre || null,
  fingers: o.fingers || [],
  note: o.note || '',
  isDefault: !!o.isDefault,
});

const CHORDS = [
  // ---------- C 根音（和弦库默认展示 9 个） ----------
  { name: 'C', root: 'C', quality: 'major', notes: ['C', 'E', 'G'], desc: '最基础的开放和弦，根音在 5 弦 3 品。', voicings: [
    v([-1, 3, 2, 0, 1, 0], { isDefault: true, note: '6 弦不弹，3、1 弦空弦', fingers: [['无名指', '5 弦 3 品', '根音'], ['中指', '4 弦 2 品', ''], ['食指', '2 弦 1 品', '']] }),
  ] },
  { name: 'Cm', root: 'C', quality: 'minor', notes: ['C', 'Eb', 'G'], desc: '小三和弦，常用 3 品横按。', voicings: [
    v([-1, 3, 5, 5, 4, 3], { base: 3, barre: { from: 1, to: 5, fret: 3 }, isDefault: true, note: '食指横按 5–1 弦 3 品', fingers: [['食指', '5–1 弦 3 品', '横按'], ['无名指', '5 弦 5 品', ''], ['小指', '4 弦 5 品', ''], ['中指', '3 弦 4 品', '']] }),
  ] },
  { name: 'C7', root: 'C', quality: '7', notes: ['C', 'E', 'G', 'Bb'], desc: '属七和弦，比 C 多一个 3 弦 3 品的降七音。', voicings: [
    v([-1, 3, 2, 3, 1, 0], { isDefault: true, note: '6 弦不弹，1 弦空弦', fingers: [['无名指', '5 弦 3 品', ''], ['中指', '4 弦 2 品', ''], ['小指', '3 弦 3 品', '降七音'], ['食指', '2 弦 1 品', '']] }),
  ] },
  { name: 'Cmaj7', root: 'C', quality: 'maj7', notes: ['C', 'E', 'G', 'B'], desc: '大七和弦，只需按住 5、4 弦。', voicings: [
    v([-1, 3, 2, 0, 0, 0], { isDefault: true, note: '6 弦不弹，3、2、1 弦空弦', fingers: [['无名指', '5 弦 3 品', ''], ['中指', '4 弦 2 品', '']] }),
  ] },
  { name: 'Cm7', root: 'C', quality: 'm7', notes: ['C', 'Eb', 'G', 'Bb'], desc: '小七和弦，3 品横按指型。', voicings: [
    v([-1, 3, 5, 3, 4, 3], { base: 3, barre: { from: 1, to: 5, fret: 3 }, isDefault: true, note: '食指横按 5–1 弦 3 品', fingers: [['食指', '5–1 弦 3 品', '横按'], ['无名指', '4 弦 5 品', ''], ['中指', '2 弦 4 品', '']] }),
  ] },
  { name: 'Csus4', root: 'C', quality: 'sus4', notes: ['C', 'F', 'G'], desc: '挂留四和弦，用 3 弦 3 品替代三音 E。', voicings: [
    v([-1, 3, 3, 0, 1, 1], { isDefault: true, note: '食指小横按 2–1 弦 1 品', fingers: [['食指', '2–1 弦 1 品', '小横按'], ['无名指', '5 弦 3 品', ''], ['小指', '4 弦 3 品', '']] }),
  ] },
  { name: 'Cadd9', root: 'C', quality: 'add9', notes: ['C', 'E', 'G', 'D'], alias: 'C(add9) · C 加九和弦', desc: '在 C 的基础上加入九音 D，色彩明亮，是弹唱中最常用的加音和弦之一。', voicings: [
    v([-1, 3, 2, 0, 3, 3], { isDefault: true, note: '6 弦不弹 · 3 弦空弦', fingers: [['食指', '1–2 弦 3 品', '小横按'], ['中指', '4 弦 2 品', ''], ['无名指', '5 弦 3 品', '根音']] }),
    v([-1, 3, 5, 5, 3, 3], { name: '3 品横按', base: 3, barre: { from: 1, to: 5, fret: 3 }, note: '高把位音色更亮，适合副歌推情绪', fingers: [['食指', '5–1 弦 3 品', '横按'], ['无名指', '4 弦 5 品', ''], ['小指', '3 弦 5 品', '']] }),
  ] },
  { name: 'C6', root: 'C', quality: '6', notes: ['C', 'E', 'G', 'A'], desc: 'C 和弦加入六音 A，味道更轻快。', voicings: [
    v([-1, 3, 2, 2, 1, 0], { isDefault: true, note: '6 弦不弹，1 弦空弦', fingers: [['无名指', '5 弦 3 品', ''], ['中指', '4 弦 2 品', ''], ['小指', '3 弦 2 品', ''], ['食指', '2 弦 1 品', '']] }),
  ] },
  { name: 'Csus2', root: 'C', quality: 'sus2', notes: ['C', 'D', 'G'], desc: '挂二和弦，声音空灵，适合分解和弦。', voicings: [
    v([-1, 3, 0, 0, 3, 3], { isDefault: true, note: '6 弦不弹，4、3 弦空弦', fingers: [['无名指', '5 弦 3 品', ''], ['中指', '2 弦 3 品', ''], ['小指', '1 弦 3 品', '']] }),
  ] },

  // ---------- D 根音 ----------
  { name: 'D', root: 'D', quality: 'major', notes: ['D', 'F#', 'A'], desc: '开放把位 D 和弦，根音在 4 弦空弦。', voicings: [
    v([-1, -1, 0, 2, 3, 2], { isDefault: true, note: '6、5 弦不弹，4 弦空弦', fingers: [['食指', '3 弦 2 品', ''], ['无名指', '2 弦 3 品', ''], ['中指', '1 弦 2 品', '']] }),
  ] },
  { name: 'Dm', root: 'D', quality: 'minor', notes: ['D', 'F', 'A'], desc: '小三和弦，比 D 低半个三音。', voicings: [
    v([-1, -1, 0, 2, 3, 1], { isDefault: true, note: '6、5 弦不弹，4 弦空弦', fingers: [['中指', '3 弦 2 品', ''], ['无名指', '2 弦 3 品', ''], ['食指', '1 弦 1 品', '']] }),
  ] },
  { name: 'D7', root: 'D', quality: '7', notes: ['D', 'F#', 'A', 'C'], desc: '属七和弦，常用于过渡到 G。', voicings: [
    v([-1, -1, 0, 2, 1, 2], { isDefault: true, note: '6、5 弦不弹，4 弦空弦', fingers: [['中指', '3 弦 2 品', ''], ['食指', '2 弦 1 品', ''], ['无名指', '1 弦 2 品', '']] }),
  ] },
  { name: 'Dmaj7', root: 'D', quality: 'maj7', notes: ['D', 'F#', 'A', 'C#'], desc: '大七和弦，把 D 的 2 弦 3 品换成 2 品。', voicings: [
    v([-1, -1, 0, 2, 2, 2], { isDefault: true, note: '6、5 弦不弹，4 弦空弦', fingers: [['食指', '2–1 弦 2 品', '小横按'], ['中指', '3 弦 2 品', '']] }),
  ] },
  { name: 'Dm7', root: 'D', quality: 'm7', notes: ['D', 'F', 'A', 'C'], desc: '小七和弦，在 Dm 基础上放松 1 弦。', voicings: [
    v([-1, -1, 0, 2, 1, 1], { isDefault: true, note: '6、5 弦不弹，4 弦空弦', fingers: [['食指', '2–1 弦 1 品', '小横按'], ['中指', '3 弦 2 品', '']] }),
  ] },
  { name: 'Dsus4', root: 'D', quality: 'sus4', notes: ['D', 'G', 'A'], desc: '挂留四和弦，常与 D 交替制造流动感。', voicings: [
    v([-1, -1, 0, 2, 3, 3], { isDefault: true, note: '6、5 弦不弹，4 弦空弦', fingers: [['食指', '3 弦 2 品', ''], ['无名指', '2 弦 3 品', ''], ['小指', '1 弦 3 品', '']] }),
  ] },

  // ---------- E 根音 ----------
  { name: 'E', root: 'E', quality: 'major', notes: ['E', 'G#', 'B'], desc: '开放把位 E 大调主和弦，6 弦空弦为根音。', voicings: [
    v([0, 2, 2, 1, 0, 0], { isDefault: true, note: '6、2、1 弦空弦', fingers: [['食指', '3 弦 1 品', ''], ['中指', '5 弦 2 品', ''], ['无名指', '4 弦 2 品', '']] }),
  ] },
  { name: 'Em', root: 'E', quality: 'minor', notes: ['E', 'G', 'B'], desc: '最简单的和弦之一，只需按住 5、4 弦 2 品。', voicings: [
    v([0, 2, 2, 0, 0, 0], { isDefault: true, note: '6、3、2、1 弦空弦', fingers: [['中指', '5 弦 2 品', ''], ['无名指', '4 弦 2 品', '']] }),
  ] },
  { name: 'E7', root: 'E', quality: '7', notes: ['E', 'G#', 'B', 'D'], desc: '属七和弦，蓝调味十足。', voicings: [
    v([0, 2, 0, 1, 0, 0], { isDefault: true, note: '6、4、2、1 弦空弦', fingers: [['食指', '3 弦 1 品', ''], ['中指', '5 弦 2 品', '']] }),
  ] },
  { name: 'Em7', root: 'E', quality: 'm7', notes: ['E', 'G', 'B', 'D'], desc: '小七和弦，在 Em 基础上加 2 弦 3 品。', voicings: [
    v([0, 2, 2, 0, 3, 0], { isDefault: true, note: '6、3、1 弦空弦', fingers: [['中指', '5 弦 2 品', ''], ['无名指', '4 弦 2 品', ''], ['小指', '2 弦 3 品', '']] }),
  ] },
  { name: 'Esus4', root: 'E', quality: 'sus4', notes: ['E', 'A', 'B'], desc: '挂留四和弦，常用于 E 之前制造期待感。', voicings: [
    v([0, 2, 2, 2, 0, 0], { isDefault: true, note: '6、2、1 弦空弦', fingers: [['中指', '5 弦 2 品', ''], ['无名指', '4 弦 2 品', ''], ['小指', '3 弦 2 品', '']] }),
  ] },

  // ---------- F 根音 ----------
  { name: 'F', root: 'F', quality: 'major', notes: ['F', 'A', 'C'], desc: '大横按入门和弦，食指横压 1 品。', voicings: [
    v([1, 3, 3, 2, 1, 1], { barre: { from: 0, to: 5, fret: 1 }, isDefault: true, note: '食指横按 6–1 弦 1 品', fingers: [['食指', '6–1 弦 1 品', '横按'], ['中指', '3 弦 2 品', ''], ['无名指', '5 弦 3 品', ''], ['小指', '4 弦 3 品', '']] }),
  ] },
  { name: 'Fmaj7', root: 'F', quality: 'maj7', notes: ['F', 'A', 'C', 'E'], desc: '不用大横按的 F 替代指型，音色柔和。', voicings: [
    v([-1, -1, 3, 2, 1, 0], { isDefault: true, note: '6、5 弦不弹，1 弦空弦', fingers: [['无名指', '4 弦 3 品', ''], ['中指', '3 弦 2 品', ''], ['食指', '2 弦 1 品', '']] }),
  ] },
  { name: 'F#m', root: 'F#', quality: 'minor', notes: ['F#', 'A', 'C#'], desc: '2 品大横按小和弦，A 调常用。', voicings: [
    v([2, 4, 4, 2, 2, 2], { base: 2, barre: { from: 0, to: 5, fret: 2 }, isDefault: true, note: '食指横按 6–1 弦 2 品', fingers: [['食指', '6–1 弦 2 品', '横按'], ['中指', '3 弦 2 品', ''], ['无名指', '5 弦 4 品', ''], ['小指', '4 弦 4 品', '']] }),
  ] },

  // ---------- G 根音 ----------
  { name: 'G', root: 'G', quality: 'major', notes: ['G', 'B', 'D'], desc: '开放把位 G 和弦，注意 2 弦空弦不要碰。', voicings: [
    v([3, 2, 0, 0, 0, 3], { isDefault: true, note: '6 弦 3 品、1 弦 3 品，中间三弦空弦', fingers: [['中指', '6 弦 3 品', ''], ['食指', '5 弦 2 品', ''], ['无名指', '1 弦 3 品', '']] }),
  ] },
  { name: 'G7', root: 'G', quality: '7', notes: ['G', 'B', 'D', 'F'], desc: '属七和弦，把 G 的 1 弦 3 品换成 1 品。', voicings: [
    v([3, 2, 0, 0, 0, 1], { isDefault: true, note: '6 弦 3 品、1 弦 1 品', fingers: [['中指', '6 弦 3 品', ''], ['食指', '5 弦 2 品', ''], ['小指', '1 弦 1 品', '']] }),
  ] },
  { name: 'Gmaj7', root: 'G', quality: 'maj7', notes: ['G', 'B', 'D', 'F#'], desc: '大七和弦，1 弦 2 品带来明亮的大七音。', voicings: [
    v([3, 2, 0, 0, 0, 2], { isDefault: true, note: '6 弦 3 品、1 弦 2 品', fingers: [['中指', '6 弦 3 品', ''], ['食指', '5 弦 2 品', ''], ['小指', '1 弦 2 品', '']] }),
  ] },
  { name: 'Gsus4', root: 'G', quality: 'sus4', notes: ['G', 'C', 'D'], desc: '挂留四和弦，常与 G 交替使用。', voicings: [
    v([3, 3, 0, 0, 1, 3], { isDefault: true, note: '6、5 弦 3 品，2 弦 1 品', fingers: [['中指', '6 弦 3 品', ''], ['无名指', '5 弦 3 品', ''], ['食指', '2 弦 1 品', ''], ['小指', '1 弦 3 品', '']] }),
  ] },

  // ---------- A 根音 ----------
  { name: 'A', root: 'A', quality: 'major', notes: ['A', 'C#', 'E'], desc: '开放把位 A 和弦，6 弦不弹。', voicings: [
    v([-1, 0, 2, 2, 2, 0], { isDefault: true, note: '6 弦不弹，5、1 弦空弦', fingers: [['食指', '4 弦 2 品', ''], ['中指', '3 弦 2 品', ''], ['无名指', '2 弦 2 品', '']] }),
  ] },
  { name: 'Am', root: 'A', quality: 'minor', notes: ['A', 'C', 'E'], desc: '小三和弦，把 A 的 2 弦 2 品降到 1 品。', voicings: [
    v([-1, 0, 2, 2, 1, 0], { isDefault: true, note: '6 弦不弹，5、1 弦空弦', fingers: [['中指', '4 弦 2 品', ''], ['无名指', '3 弦 2 品', ''], ['食指', '2 弦 1 品', '']] }),
  ] },
  { name: 'A7', root: 'A', quality: '7', notes: ['A', 'C#', 'E', 'G'], desc: '属七和弦，3 弦空弦提供降七音。', voicings: [
    v([-1, 0, 2, 0, 2, 0], { isDefault: true, note: '6 弦不弹，5、3、1 弦空弦', fingers: [['中指', '4 弦 2 品', ''], ['无名指', '2 弦 2 品', '']] }),
  ] },
  { name: 'Am7', root: 'A', quality: 'm7', notes: ['A', 'C', 'E', 'G'], desc: '小七和弦，比 Am 更松弛。', voicings: [
    v([-1, 0, 2, 0, 1, 0], { isDefault: true, note: '6 弦不弹，5、3、1 弦空弦', fingers: [['中指', '4 弦 2 品', ''], ['食指', '2 弦 1 品', '']] }),
  ] },
  { name: 'Amaj7', root: 'A', quality: 'maj7', notes: ['A', 'C#', 'E', 'G#'], desc: '大七和弦，把 Am 的 2 弦 1 品升到 2 品并加 3 弦 1 品。', voicings: [
    v([-1, 0, 2, 1, 2, 0], { isDefault: true, note: '6 弦不弹，5、1 弦空弦', fingers: [['中指', '4 弦 2 品', ''], ['食指', '3 弦 1 品', ''], ['无名指', '2 弦 2 品', '']] }),
  ] },
  { name: 'Asus2', root: 'A', quality: 'sus2', notes: ['A', 'B', 'E'], desc: '挂二和弦，把 Am 的 2 弦 1 品放开。', voicings: [
    v([-1, 0, 2, 2, 0, 0], { isDefault: true, note: '6 弦不弹，5、2、1 弦空弦', fingers: [['食指', '4 弦 2 品', ''], ['中指', '3 弦 2 品', '']] }),
  ] },
  { name: 'Asus4', root: 'A', quality: 'sus4', notes: ['A', 'D', 'E'], desc: '挂留四和弦，在 A 的基础上把小指放到 2 弦 3 品。', voicings: [
    v([-1, 0, 2, 2, 3, 0], { isDefault: true, note: '6 弦不弹，5、1 弦空弦', fingers: [['食指', '4 弦 2 品', ''], ['中指', '3 弦 2 品', ''], ['小指', '2 弦 3 品', '']] }),
  ] },

  // ---------- B 根音 ----------
  { name: 'B7', root: 'B', quality: '7', notes: ['B', 'D#', 'F#', 'A'], desc: '属七和弦，常用 2 品简化指型。', voicings: [
    v([-1, 2, 1, 2, 0, 2], { isDefault: true, note: '6 弦不弹，2 弦空弦', fingers: [['中指', '5 弦 2 品', ''], ['食指', '4 弦 1 品', ''], ['无名指', '3 弦 2 品', ''], ['小指', '1 弦 2 品', '']] }),
  ] },
  { name: 'Bm', root: 'B', quality: 'minor', notes: ['B', 'D', 'F#'], desc: '2 品横按小和弦，D 调常用。', voicings: [
    v([-1, 2, 4, 4, 3, 2], { base: 2, barre: { from: 1, to: 5, fret: 2 }, isDefault: true, note: '食指横按 5–1 弦 2 品', fingers: [['食指', '5–1 弦 2 品', '横按'], ['无名指', '4 弦 4 品', ''], ['小指', '3 弦 4 品', ''], ['中指', '2 弦 3 品', '']] }),
  ] },
  { name: 'Bm7', root: 'B', quality: 'm7', notes: ['B', 'D', 'F#', 'A'], desc: '小七和弦，比 Bm 少按一个 3 弦音。', voicings: [
    v([-1, 2, 4, 2, 3, 2], { base: 2, barre: { from: 1, to: 5, fret: 2 }, isDefault: true, note: '食指横按 5–1 弦 2 品', fingers: [['食指', '5–1 弦 2 品', '横按'], ['无名指', '4 弦 4 品', ''], ['中指', '2 弦 3 品', '']] }),
  ] },
];

// ------------------------------------------------------------------
// 歌曲示例
// ------------------------------------------------------------------
const POOL = [
  '把晚风装进口袋', '沿着河岸慢慢走', '路灯把影子拉长', '琴弦上落满星光',
  '旧车站的钟声很轻', '云从山那边飘来', '我把没说完的话', '写进副歌的第一行',
  '雨停之后的天台', '还有半首没唱完', '如果你也听见了', '就跟着节拍轻轻和',
  '窗外的蝉鸣停了', '风扇转过了夏天', '书页折角那一行', '留着去年的心愿',
  '吉他靠在墙边等', '等一个熟悉的和弦', '把心事调成静音', '只留下鼓点很浅',
];

const CHORD_MAP = Object.fromEntries(CHORDS.map((c) => [c.name, c]));

function makeTab(chordRow, variant = 0) {
  const strPattern = [2, 3, 4, 3];
  const pairs = [];
  for (let k = 0; k < 4; k++) {
    const c = CHORD_MAP[chordRow[k % chordRow.length]];
    const fretArr = c ? c.voicings.find((x) => x.isDefault).frets : [0, 0, 0, 0, 0, 0];
    for (let j = 0; j < 4; j++) {
      const s = strPattern[(j + variant) % 4];
      const f = fretArr[s] > 0 ? fretArr[s] + (j === 3 && s === 2 ? 1 : 0) * 0 : 0;
      pairs.push({ s, f });
    }
  }
  return pairs;
}

const line = (a, b, c, d) => [{ chord: a, text: b }, { chord: c, text: d }];

/** 生成通用段落（原创占位歌词 + 示例六线谱） */
function genSections(verseChords, chorusChords, offset, opts = {}) {
  const sections = [];
  const pick = (i) => POOL[(i + offset) % POOL.length];
  // 主歌
  const vLines = [];
  for (let k = 0; k < 4; k++) {
    vLines.push([
      { chord: verseChords[k % verseChords.length], text: pick(k * 2) },
      { chord: verseChords[(k + 1) % verseChords.length], text: pick(k * 2 + 1) },
    ]);
  }
  sections.push({
    name: opts.verseName || '主歌 A', kind: 'verse', highlight: false, chordRow: verseChords,
    lines: opts.noLyrics ? [] : vLines,
    tabs: [makeTab(verseChords, 0), makeTab(verseChords, 1)],
  });
  // 副歌
  const cLines = [];
  for (let k = 0; k < 3; k++) {
    cLines.push([
      { chord: chorusChords[k % chorusChords.length], text: pick(11 + k * 2) },
      { chord: chorusChords[(k + 1) % chorusChords.length], text: pick(12 + k * 2) },
    ]);
  }
  sections.push({
    name: opts.chorusName || '副歌 B', kind: 'chorus', highlight: true, chordRow: chorusChords,
    lines: opts.noLyrics ? [] : cLines,
    tabs: [makeTab(chorusChords, 1)],
  });
  return sections;
}

const SONG_SPECS = [
  {
    title: '晴天', artist: '周杰伦', album: '叶惠美', type: '弹唱谱', key: 'C', capo: 2, difficulty: 1, bpm: 72,
    pages: 2, coverKey: 'qt', coverChar: '晴', favCount: 32000, rating: 4.9,
    description: '经典的校园民谣弹唱曲，前奏与副歌都围绕 C–G–Am–F 进行，适合练习换和弦与分解节奏。',
    tags: ['民谣', '校园', '入门必练'],
    sections: [
      { name: '主歌 A', kind: 'verse', highlight: false, chordRow: ['C', 'G', 'Am', 'F'], lines: [
        line('C', '风把旧巷的午后', 'G', '吹得很慢'),
        line('Am', '单车后座的心事', 'F', '还没讲完'),
        line('C', '你在操场边数着', 'G', '云朵几瓣'),
        line('Am', '我把晴天写进', 'F', '折好的信笺'),
      ], tabs: [makeTab(['C', 'G', 'Am', 'F'], 0)] },
      { name: '副歌 B', kind: 'chorus', highlight: true, chordRow: ['F', 'G', 'Em', 'Cadd9'], lines: [
        line('F', '等风吹散这场雨', 'G', '我就去见你'),
        line('Em', '带上没寄出的信', 'Cadd9', '和晴天一起'),
        line('F', '等云漫过旧屋顶', 'G', '我就弹起琴'),
      ], tabs: [makeTab(['F', 'G', 'Em', 'Cadd9'], 1)] },
    ],
  },
  {
    title: '成都', artist: '赵雷', album: '无法长大', type: '弹唱谱', key: 'C', capo: 4, difficulty: 1, bpm: 68,
    pages: 2, coverKey: 'cd', coverChar: '成', favCount: 28000, rating: 4.9,
    description: '民谣弹唱代表作，和弦以 C–Em–F–G 为主，节奏舒缓，适合练习 3/4 拍分解与情绪控制。',
    tags: ['民谣', '城市', '慢歌'],
    sections: [
      { name: '主歌 A', kind: 'verse', highlight: false, chordRow: ['C', 'Em', 'F', 'G'], lines: [
        line('C', '小酒馆的灯还亮着', 'Em', '夜风很软'),
        line('F', '我把故事折成纸船', 'G', '放进河湾'),
        line('C', '巷口的梧桐叶', 'Em', '落得很慢'),
        line('F', '谁在檐下弹着吉他', 'G', '唱到很晚'),
      ], tabs: [makeTab(['C', 'Em', 'F', 'G'], 0)] },
      { name: '副歌 B', kind: 'chorus', highlight: true, chordRow: ['Am', 'F', 'C', 'G'], lines: [
        line('Am', '和我在晚风里走一走', 'F', '直到路灯都熄灭'),
        line('C', '也不必回头', 'G', '也不必说再见'),
        line('Am', '等下一班车来的时候', 'F', '把这首歌再唱一遍'),
      ], tabs: [makeTab(['Am', 'F', 'C', 'G'], 1)] },
    ],
  },
  { title: '平凡之路', artist: '朴树', album: '猎户星座', type: '弹唱谱', key: 'G', capo: 0, difficulty: 2, bpm: 84, pages: 2, coverKey: 'pf', coverChar: '平', favCount: 19000, rating: 4.8,
    description: '扫弦节奏型的练习曲，副歌换和弦速度较快，注意右手保持稳定的八分音符律动。', tags: ['摇滚', '公路', '扫弦'],
    sections: genSections(['G', 'D', 'Em', 'C'], ['Em', 'C', 'G', 'D'], 0) },
  { title: '稻香', artist: '周杰伦', album: '魔杰座', type: '弹唱谱', key: 'C', capo: 0, difficulty: 1, bpm: 88, pages: 2, coverKey: 'dx', coverChar: '稻', favCount: 24000, rating: 4.8,
    description: '轻快的校园回忆，副歌结尾用 Cadd9 收束，色彩明亮。', tags: ['流行', '轻快', '校园'],
    sections: genSections(['C', 'G', 'Am', 'F'], ['F', 'G', 'C', 'Cadd9'], 2) },
  { title: '七里香', artist: '周杰伦', album: '七里香', type: '弹唱谱', key: 'C', capo: 3, difficulty: 1, bpm: 66, pages: 2, coverKey: 'ql', coverChar: '七', favCount: 21000, rating: 4.8,
    description: '温柔的前奏与副歌，适合练习分解和弦与延音。', tags: ['流行', '抒情', '慢歌'],
    sections: genSections(['C', 'G', 'Am', 'Em'], ['F', 'G', 'C', 'Am'], 4) },
  { title: '起风了', artist: '买辣椒也用券', album: '起风了', type: '弹唱谱', key: 'C', capo: 2, difficulty: 1, bpm: 76, pages: 2, coverKey: 'ai', coverChar: '起', favCount: 26000, rating: 4.8,
    description: '副歌高音区的气息与扫弦层次是重点，变调夹 2 品更接近原曲音高。', tags: ['流行', '治愈', '副歌'],
    sections: genSections(['C', 'G', 'Am', 'Em'], ['F', 'G', 'Em', 'Am'], 6) },
  { title: '夜曲', artist: '周杰伦', album: '十一月的萧邦', type: '弹唱谱', key: 'C', capo: 3, difficulty: 2, bpm: 70, pages: 2, coverKey: 'yq', coverChar: '夜', favCount: 16000, rating: 4.7,
    description: '小调色彩浓厚，适合练习 Am 与 F 之间的连贯换和弦。', tags: ['流行', '忧郁', '小调'],
    sections: genSections(['Am', 'F', 'C', 'G'], ['Dm', 'Am', 'F', 'E'], 8) },
  { title: '搁浅', artist: '周杰伦', album: '七里香', type: '弹唱谱', key: 'D', capo: 0, difficulty: 2, bpm: 64, pages: 2, coverKey: 'gs', coverChar: '搁', favCount: 12000, rating: 4.7,
    description: '大调抒情慢歌，副歌高音与 Bm 横按是练习重点。', tags: ['流行', '抒情', '高音'],
    sections: genSections(['D', 'A', 'Bm', 'G'], ['G', 'A', 'F#m', 'Bm'], 10) },
  { title: '卡农（指弹版）', artist: '帕赫贝尔', album: '古典改编', type: '指弹谱', key: 'C', capo: 0, difficulty: 2, bpm: 72, pages: 3, coverKey: 'kn', coverChar: '卡', favCount: 14000, rating: 4.9,
    description: '经典的卡农和弦进行，练习旋律与低音同时进行的指弹入门曲。', tags: ['指弹', '古典', '独奏'],
    sections: genSections(['C', 'G', 'Am', 'Em'], ['F', 'C', 'F', 'G'], 0, { noLyrics: true }) },
  { title: '天空之城（指弹）', artist: '久石让', album: '动画配乐改编', type: '指弹谱', key: 'C', capo: 0, difficulty: 2, bpm: 66, pages: 3, coverKey: 'tc', coverChar: '天', favCount: 11000, rating: 4.9,
    description: '旋律线条清晰的指弹曲，建议先熟悉低音走向再加入装饰音。', tags: ['指弹', '治愈', '独奏'],
    sections: genSections(['C', 'G', 'Am', 'Em'], ['F', 'G', 'Em', 'Am'], 3, { noLyrics: true }) },

  // ---- 演示用户「阿弦」自己的谱（来源：手动录入），用于展示谱夹 / 我的上传 ----
  { title: '小星星（入门版）', artist: '儿歌', album: '', type: '独奏谱', key: 'C', capo: 0, difficulty: 1, bpm: 92, pages: 1, coverKey: 'xx', coverChar: '星', favCount: 0, rating: 4.8,
    owner: 'demo', sourceType: 'manual', description: '单音旋律入门练习，认识 1–6 弦空弦与 1、2、3 品的位置。', tags: ['入门', '儿歌', '单音'],
    sections: [
      { name: '主歌 A', kind: 'verse', highlight: false, chordRow: ['C', 'F', 'C', 'G'], lines: [], tabs: [
        [{ s: 2, f: 0 }, { s: 2, f: 0 }, { s: 3, f: 2 }, { s: 3, f: 2 }, { s: 4, f: 3 }, { s: 4, f: 3 }, { s: 3, f: 2 }, { s: 2, f: 0 }, { s: 1, f: 3 }, { s: 1, f: 3 }, { s: 2, f: 1 }, { s: 2, f: 1 }, { s: 3, f: 0 }, { s: 3, f: 0 }, { s: 4, f: 2 }, { s: 4, f: 2 }],
      ] },
    ], tags2: [] },
  { title: 'River Flows in You', artist: 'Yiruma', album: '', type: '指弹谱', key: 'A', capo: 0, difficulty: 2, bpm: 66, pages: 2, coverKey: 'rv', coverChar: '河', favCount: 0, rating: 4.8,
    owner: 'demo', sourceType: 'manual', description: '手动录入的指弹练习谱：A–E–F#m–D 进行，重点练习分解和弦的均匀度。', tags: ['指弹', '抒情', '分解'],
    sections: genSections(['A', 'E', 'F#m', 'D'], ['D', 'E', 'A', 'F#m'], 5, { noLyrics: true }) },
];

const TAGS = [
  ['style', '民谣', 1], ['style', '流行', 2], ['style', '摇滚', 3], ['style', '指弹', 4], ['style', '古典', 5], ['style', '儿歌', 6],
  ['scene', '校园', 11], ['scene', '慢歌', 12], ['scene', '治愈', 13], ['scene', '入门必练', 14], ['scene', '扫弦', 15], ['scene', '独奏', 16], ['scene', '分解', 17], ['scene', '高音', 18], ['scene', '公路', 19], ['scene', '副歌', 20], ['scene', '单音', 21], ['scene', '小调', 22], ['scene', '忧郁', 23], ['scene', '轻快', 24], ['scene', '入门', 25],
];

// ------------------------------------------------------------------
// 演示用户与个人数据
// ------------------------------------------------------------------
const U = {
  demo: '11111111-1111-4111-8111-111111111111',
  lu: '22222222-2222-4222-8222-222222222222',
  qi: '33333333-3333-4333-8333-333333333333',
  nan: '44444444-4444-4444-8444-444444444444',
  jie: '55555555-5555-4555-8555-555555555555',
};

const DEMO_USERS = [
  { id: U.demo, openid: 'dev_default', nickname: '阿弦', bio: '学琴第 128 天', beans: 860, avatarText: '弦' },
  { id: U.lu, openid: 'dev_lu', nickname: '小鹿求谱', bio: '', beans: 300, avatarText: '鹿' },
  { id: U.qi, openid: 'dev_qi', nickname: '七号琴房', bio: '', beans: 300, avatarText: '七' },
  { id: U.nan, openid: 'dev_nan', nickname: '南风知我意', bio: '', beans: 300, avatarText: '南' },
  { id: U.jie, openid: 'dev_jie', nickname: '阿杰弹琴', bio: '', beans: 300, avatarText: '杰' },
];

/** 阿弦的收藏夹（默认收藏夹「我的收藏」不计入我的收藏夹列表） */
const DEMO_FAVORITES = {
  folders: [
    { name: '我的收藏', isDefault: true, songs: ['晴天', '七里香'] },
    { name: '弹唱练习', songs: ['晴天', '成都', '平凡之路', '稻香', '七里香', '起风了'] },
    { name: '指弹曲目', songs: ['卡农（指弹版）', '天空之城（指弹）', 'River Flows in You', '小星星（入门版）'] },
    { name: '想学的歌', songs: ['夜曲', '搁浅'] },
    { name: '演出曲目', songs: ['晴天', '平凡之路', '稻香', '起风了', '成都'] },
  ],
};

/** 阿弦的谱夹 */
const DEMO_SHELVES = [
  { name: '弹唱必练', description: '', songs: ['晴天', '成都', '平凡之路', '稻香', '七里香', '起风了', '夜曲', '搁浅'] },
  { name: '指弹挑战', description: '', songs: ['卡农（指弹版）', '天空之城（指弹）', 'River Flows in You', '小星星（入门版）'] },
  { name: '演出曲目', description: '', songs: ['晴天', '平凡之路', '稻香', '起风了', '成都'] },
];

/** 演示练习记录：过去 6 天（由远到近）的分钟数 + 今天 20 分钟 → 连续打卡 7 天 */
const DEMO_PRACTICE = { past6: [25, 15, 40, 22, 28, 30], today: 20 };

const DEMO_REQUESTS = [
  { user: U.lu, title: '夜曲', artist: '周杰伦', type: '弹唱谱', key: 'C', capo: 3, days: 3, reward: 300, status: 'wait', createdOffsetDays: 0, tags: ['弹唱谱', 'C调', '变调夹 3品', '3 天内'] },
  { user: U.qi, title: '爱人错过', artist: '告五人', type: '指弹谱', key: 'G', capo: 0, days: 3, reward: 200, status: 'doing', acceptedBy: U.demo, createdOffsetDays: 1, tags: ['指弹谱', 'G调', '独奏', '已接单 1 人'] },
  { user: U.jie, title: '搁浅', artist: '周杰伦', type: '弹唱谱', key: 'D', capo: 0, days: 5, reward: 260, status: 'wait', createdOffsetDays: 0, tags: ['弹唱谱', 'D调', '变调夹 0品', '5 天内'] },
  { user: U.nan, title: '起风了', artist: '买辣椒也用券', type: '弹唱谱', key: 'C', capo: 2, days: 3, reward: 150, status: 'done', acceptedBy: U.qi, createdOffsetDays: 3, tags: ['弹唱谱', 'C调', '变调夹 2品'] },
];

/** 首页配置（与 S02 设计稿一致）；songTitle 在种子脚本中解析为 song_id */
const HOME = {
  hero: { sectionTitle: '本周热门', songTitle: '晴天', badge: '3.2 万人收藏', cta: '打开曲谱' },
  sections: [
    { title: '为你推荐', sectionType: 'song_list', position: 20, config: { limit: 2, actionText: '换一批' }, songs: ['成都', '平凡之路', '稻香', '七里香', '起风了', '夜曲'] },
    { title: '和弦速查', sectionType: 'chord_quick', position: 30, config: { actionText: '全部和弦' }, chords: ['C', 'Am', 'F', 'G', 'Em', 'Dm'] },
    { title: '没找到想要的谱？', sectionType: 'request_strip', position: 40, config: { subtitle: '去求谱墙发个悬赏，谱友帮你扒谱', actionText: '去求谱' } },
  ],
};

const HOT_SEARCHES = [
  { keyword: '晴天 吉他谱', targetType: 'all', badge: '热', heat: 124000 },
  { keyword: '成都 弹唱谱', targetType: 'all', badge: '新', heat: 98000 },
  { keyword: '卡农 指弹', targetType: 'all', badge: '升', heat: 81000 },
  { keyword: '平凡之路', targetType: 'song', badge: '', heat: 72000 },
  { keyword: 'Cadd9', targetType: 'chord', badge: '', heat: 65000 },
  { keyword: '起风了 变调夹', targetType: 'song', badge: '', heat: 59000 },
];

const APP_CONFIG = {
  search_guesses: ['晴天 弹唱谱', '周杰伦 合集', 'Cadd9 指法', '晴天 教学'],
  import_tips: {
    image: '支持 JPG / PNG，最多 9 页；自动校正透视并去阴影',
    file: '支持 PDF / 图片文件，单个不超过 20MB',
    manual: '每行一句，和弦写在歌词前，如「C 风把旧巷的午后」',
  },
  preview_defaults: { keyShift: 0, capoOverride: null, fontScale: 1, scrollSpeed: 3, showChords: true, eyeCare: false, keepAwake: true },
  agreements: { user: '《用户协议》', privacy: '《隐私政策》' },
  notices: { listen: '试听音色正在接入示范音频，敬请期待', ocr: '图片谱已保存，OCR 识别接入后将自动生成可移调电子谱' },
};

module.exports = {
  pc, CHORD_QUALITIES, CHORD_FILTERS, CHORDS, SONG_SPECS, TAGS, U, DEMO_USERS, DEMO_FAVORITES, DEMO_SHELVES,
  DEMO_PRACTICE, DEMO_REQUESTS, HOME, HOT_SEARCHES, APP_CONFIG,
};
