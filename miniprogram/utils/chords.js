/**
 * 和弦工具（小程序端本地指法库）：
 *  - getVoicing(name) → { frets, baseFret, barre } 或 null
 *  - transpose(name, semitones) / transposeKey(key, semitones)
 * 说明：常用开放和弦使用精选指法；其余按 E 型 / A 型可移动横按指型自动生成，保证移调后尽量都有图。
 */
const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const PC = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };

const b = (from, to, fret) => ({ from, to, fret });
const CURATED = {
  C: { frets: [-1, 3, 2, 0, 1, 0] },
  Cm: { frets: [-1, 3, 5, 5, 4, 3], baseFret: 3, barre: b(1, 5, 3) },
  C7: { frets: [-1, 3, 2, 3, 1, 0] },
  Cmaj7: { frets: [-1, 3, 2, 0, 0, 0] },
  Cm7: { frets: [-1, 3, 5, 3, 4, 3], baseFret: 3, barre: b(1, 5, 3) },
  Csus4: { frets: [-1, 3, 3, 0, 1, 1] },
  Cadd9: { frets: [-1, 3, 2, 0, 3, 3] },
  C6: { frets: [-1, 3, 2, 2, 1, 0] },
  Csus2: { frets: [-1, 3, 0, 0, 3, 3] },
  D: { frets: [-1, -1, 0, 2, 3, 2] },
  Dm: { frets: [-1, -1, 0, 2, 3, 1] },
  D7: { frets: [-1, -1, 0, 2, 1, 2] },
  Dmaj7: { frets: [-1, -1, 0, 2, 2, 2] },
  Dm7: { frets: [-1, -1, 0, 2, 1, 1] },
  Dsus4: { frets: [-1, -1, 0, 2, 3, 3] },
  E: { frets: [0, 2, 2, 1, 0, 0] },
  Em: { frets: [0, 2, 2, 0, 0, 0] },
  E7: { frets: [0, 2, 0, 1, 0, 0] },
  Em7: { frets: [0, 2, 2, 0, 3, 0] },
  Esus4: { frets: [0, 2, 2, 2, 0, 0] },
  F: { frets: [1, 3, 3, 2, 1, 1], barre: b(0, 5, 1) },
  Fmaj7: { frets: [-1, -1, 3, 2, 1, 0] },
  'F#m': { frets: [2, 4, 4, 2, 2, 2], baseFret: 2, barre: b(0, 5, 2) },
  G: { frets: [3, 2, 0, 0, 0, 3] },
  G7: { frets: [3, 2, 0, 0, 0, 1] },
  Gmaj7: { frets: [3, 2, 0, 0, 0, 2] },
  Gsus4: { frets: [3, 3, 0, 0, 1, 3] },
  A: { frets: [-1, 0, 2, 2, 2, 0] },
  Am: { frets: [-1, 0, 2, 2, 1, 0] },
  A7: { frets: [-1, 0, 2, 0, 2, 0] },
  Am7: { frets: [-1, 0, 2, 0, 1, 0] },
  Amaj7: { frets: [-1, 0, 2, 1, 2, 0] },
  Asus2: { frets: [-1, 0, 2, 2, 0, 0] },
  Asus4: { frets: [-1, 0, 2, 2, 3, 0] },
  B7: { frets: [-1, 2, 1, 2, 0, 2] },
  Bm: { frets: [-1, 2, 4, 4, 3, 2], baseFret: 2, barre: b(1, 5, 2) },
  Bm7: { frets: [-1, 2, 4, 2, 3, 2], baseFret: 2, barre: b(1, 5, 2) },
};

const E_SHAPES = {
  major: [0, 2, 2, 1, 0, 0], minor: [0, 2, 2, 0, 0, 0], '7': [0, 2, 0, 1, 0, 0],
  m7: [0, 2, 2, 0, 3, 0], maj7: [0, 2, 1, 1, 0, 0], sus4: [0, 2, 2, 2, 0, 0],
};
const A_SHAPES = {
  major: [-1, 0, 2, 2, 2, 0], minor: [-1, 0, 2, 2, 1, 0], '7': [-1, 0, 2, 0, 2, 0],
  m7: [-1, 0, 2, 0, 1, 0], maj7: [-1, 0, 2, 1, 2, 0], sus4: [-1, 0, 2, 2, 3, 0], sus2: [-1, 0, 2, 2, 0, 0],
};
const QUALITY_MAP = { '': 'major', m: 'minor', '7': '7', m7: 'm7', maj7: 'maj7', sus4: 'sus4', sus2: 'sus2', add9: 'add9', '6': '6' };

function parseChord(name) {
  const m = /^([A-G][#b]?)(.*)$/.exec(String(name || '').trim());
  if (!m) return null;
  return { root: m[1], rest: m[2], quality: QUALITY_MAP[m[2]] || '' };
}

function shiftShape(shape, base) {
  if (!base) return { frets: shape.slice(), baseFret: 1, barre: null };
  const frets = shape.map((f) => (f < 0 ? -1 : f + base));
  const idx = [];
  shape.forEach((f, i) => { if (f >= 0) idx.push(i); });
  return { frets, baseFret: base, barre: { from: idx[0], to: idx[idx.length - 1], fret: base } };
}

function generate(root, quality) {
  const pc = PC[root];
  if (pc === undefined || !quality) return null;
  const shiftE = (pc - 4 + 12) % 12;
  const shiftA = (pc - 9 + 12) % 12;
  const cands = [];
  if (E_SHAPES[quality]) cands.push({ shape: E_SHAPES[quality], base: shiftE });
  if (A_SHAPES[quality]) cands.push({ shape: A_SHAPES[quality], base: shiftA });
  if (!cands.length) return null;
  cands.sort((x, y) => x.base - y.base);
  return shiftShape(cands[0].shape, cands[0].base);
}

/** 取和弦指法（默认把位）：先查精选，再按横按指型生成；没有则返回 null（仅显示和弦名） */
function getVoicing(name) {
  if (!name) return null;
  const clean = String(name).trim();
  if (CURATED[clean]) {
    const c = CURATED[clean];
    return { frets: c.frets.slice(), baseFret: c.baseFret || 1, barre: c.barre || null };
  }
  const p = parseChord(clean);
  if (!p) return null;
  return generate(p.root, p.quality);
}

function transpose(name, semitones) {
  const s = ((Number(semitones) || 0) % 12 + 12) % 12;
  if (!s || !name) return name;
  const p = parseChord(name);
  if (!p || PC[p.root] === undefined) return name;
  return SHARP[(PC[p.root] + s) % 12] + p.rest;
}

function transposeKey(key, semitones) {
  const s = ((Number(semitones) || 0) % 12 + 12) % 12;
  if (PC[key] === undefined) return key;
  return SHARP[(PC[key] + s) % 12];
}

/** 生成一组移调选项（供预览设置弹层使用） */
function keyOptions(key) {
  const list = [];
  for (let i = 0; i < 12; i++) {
    list.push({ shift: i, label: i === 0 ? '原调' : transposeKey(key, i), full: transposeKey(key, i) });
  }
  return list;
}

module.exports = { SHARP, PC, getVoicing, transpose, transposeKey, parseChord, keyOptions, CURATED };
