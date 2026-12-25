// Fungsi murni untuk insight, follower, dan CSV.
const known = (a) => a.filter((v) => typeof v === 'number');
const avg = (a) => { const k = known(a); return k.length ? k.reduce((x, y) => x + y, 0) / k.length : null; };
export const score = (m) => (typeof m.likes === 'number' || typeof m.comments === 'number' ? (m.likes || 0) + (m.comments || 0) : null);

export function summary(media, user) {
  const engagement = avg(media.map(score));
  return {
    count: media.length,
    likes: avg(media.map((m) => m.likes)), comments: avg(media.map((m) => m.comments)), plays: avg(media.map((m) => m.plays)),
    followers: user?.followers ?? null,
    rate: user?.followers && engagement !== null ? (engagement / user.followers) * 100 : null,
    top: media.filter((m) => score(m) !== null).sort((a, b) => score(b) - score(a)).slice(0, 5),
  };
}
export function byDay(media) {
  const days = Array.from({ length: 7 }, () => []);
  for (const m of media) if (m.takenAt && score(m) !== null) days[new Date(m.takenAt * 1000).getDay()].push(score(m));
  return days.map((d) => ({ n: d.length, avg: avg(d) }));
}
export function hashtags(media) {
  const map = new Map();
  for (const m of media) for (const t of new Set((m.caption || '').toLowerCase().match(/#[\p{L}\p{N}_]+/gu) || [])) (map.get(t) || map.set(t, []).get(t)).push(score(m));
  return [...map].map(([tag, s]) => ({ tag, n: s.length, avg: avg(s) })).sort((a, b) => b.n - a.n || (b.avg || 0) - (a.avg || 0));
}
export function diff(before, now) {
  const ids = (l) => new Set(l.map((u) => u.id));
  const f = ids(now.followers), g = ids(now.following), p = before && ids(before.followers);
  return {
    lost: before ? before.followers.filter((u) => !f.has(u.id)) : [],
    gained: before ? now.followers.filter((u) => !p.has(u.id)) : [],
    notBack: now.following.filter((u) => !f.has(u.id)),
    fans: now.followers.filter((u) => !g.has(u.id)),
    suspect: now.followers.map((u) => ({ ...u, why: suspicion(u) })).filter((u) => u.why.length >= 2),
  };
}
export function suspicion(u) {
  if (u.verified) return [];
  const why = [];
  if (u.noPhoto) why.push('tanpa foto');
  if (/\d{4,}$/.test(u.username)) why.push('berakhiran banyak angka');
  if (!u.name) why.push('tanpa nama');
  return why;
}
export function csv(rows, cols) {
  const cell = (v) => {
    let s = v === null || v === undefined ? '' : String(v);
    if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(s)) s = "'" + s; // cegah rumus di Excel
    return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  return '\ufeff' + [cols, ...rows.map((r) => cols.map((c) => r[c]))].map((r) => r.map(cell).join(',')).join('\r\n');
}
