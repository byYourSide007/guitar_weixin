/** 展示格式化工具 */
function formatCount(n) {
  n = Number(n) || 0;
  if (n >= 10000) {
    const v = (n / 10000).toFixed(1).replace(/\.0$/, '');
    return v + ' 万';
  }
  return String(n);
}

function difficultyText(d) {
  d = Number(d) || 1;
  return d >= 3 ? '高级' : d === 2 ? '中级' : '初级';
}

function difficultyLevel(d) {
  d = Number(d) || 1;
  return Math.min(3, Math.max(1, d));
}

function pad(n) { return n < 10 ? '0' + n : '' + n; }

function fromNow(iso) {
  if (!iso) return '';
  let t = Date.parse(iso);
  if (isNaN(t)) t = new Date(String(iso).replace(/-/g, '/').replace('T', ' ').replace(/\.\d+Z?$/, '')).getTime();
  if (isNaN(t)) return '';
  const diff = Date.now() - t;
  const m = Math.floor(diff / 60000);
  if (m < 1) return '刚刚';
  if (m < 60) return m + ' 分钟前';
  const h = Math.floor(m / 60);
  if (h < 24) return h + ' 小时前';
  const d = Math.floor(h / 24);
  if (d === 1) return '昨天';
  if (d < 30) return d + ' 天前';
  const dt = new Date(t);
  return (dt.getMonth() + 1) + ' 月 ' + dt.getDate() + ' 日';
}

function dateText(iso) {
  if (!iso) return '';
  const t = new Date(iso);
  if (isNaN(t.getTime())) return '';
  return (t.getMonth() + 1) + ' 月 ' + t.getDate() + ' 日';
}

/** 分钟 → "2h 20m" / "45m" */
function durationText(min) {
  min = Math.round((Number(min) || 0) * 10) / 10;
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  if (h && m) return h + 'h ' + m + 'm';
  if (h) return h + 'h';
  return m + 'm';
}

/** 给歌曲补充展示字段（列表 / 详情通用） */
function decorateSong(song) {
  if (!song) return song;
  return Object.assign({}, song, {
    coverChar: song.coverChar || (song.title || '谱').slice(0, 1),
    difficultyText: difficultyText(song.difficulty),
    difficultyLevel: difficultyLevel(song.difficulty),
    favText: formatCount(song.favoritedCount),
  });
}

function decorateSongs(list) {
  return (list || []).map(decorateSong);
}

module.exports = { formatCount, difficultyText, difficultyLevel, fromNow, dateText, durationText, decorateSong, decorateSongs, pad };
