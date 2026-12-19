/** 练琴打卡统计：周柱状图 / 连续天数 / 累计时长（供 /practice 与 /me 复用） */
const db = require('./db');

const ymd = (d) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};
const LABELS = ['一', '二', '三', '四', '五', '六', '日'];

async function practiceSummary(uid) {
  const rows = await db.q(
    `SELECT to_char(practiced_on, 'YYYY-MM-DD') AS d, minutes FROM practice_logs WHERE user_id = $1 ORDER BY practiced_on`,
    [uid]
  );
  const map = new Map(rows.map((r) => [r.d, r.minutes]));
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dow = (today.getDay() + 6) % 7; // 周一 = 0
  const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - dow);

  const bars = [];
  let weekDays = 0;
  let weekMinutes = 0;
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    const minutes = map.get(ymd(d)) || 0;
    if (minutes > 0) { weekDays += 1; weekMinutes += minutes; }
    bars.push({ label: LABELS[i], date: ymd(d), minutes, isToday: i === dow, isFuture: i > dow });
  }

  // 连续打卡：从今天（或昨天）向前数
  let streakDays = 0;
  let cursor = new Date(today);
  if (!map.get(ymd(cursor))) cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  for (let k = 0; k < 366; k++) {
    if (map.get(ymd(cursor))) {
      streakDays += 1;
      cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() - 1);
    } else break;
  }

  const totalRow = await db.one('SELECT COALESCE(sum(minutes), 0)::int AS total FROM practice_logs WHERE user_id = $1', [uid]);
  return {
    bars,
    weekDays,
    weekMinutes,
    streakDays,
    totalMinutes: totalRow.total,
    totalHours: Math.round((totalRow.total / 60) * 10) / 10,
    todayMinutes: map.get(ymd(today)) || 0,
  };
}

module.exports = { practiceSummary, ymd };
