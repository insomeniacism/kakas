// Jembatan opsional ke server MCP di komputer yang sama (127.0.0.1).
// Agen AI hanya bisa membaca data lokal dan membuat draf teks.
import * as db from '../lib/db.js';
import * as st from '../lib/stats.js';

const cut = (n, max = 100) => Math.min(Math.max(1, Number(n) || 20), max);
const post = (m) => ({ url: `https://www.instagram.com/p/${m.code}/`, user: m.user, type: m.type, date: m.takenAt && new Date(m.takenAt * 1000).toISOString(), likes: m.likes ?? null, comments: m.comments ?? null, plays: m.plays ?? null, caption: m.caption ?? null });
export const tools = {
  async list_profiles() { const n = {}; for (const m of await db.all('media')) n[m.user] = (n[m.user] || 0) + 1; return n; },
  async get_insights({ username }) {
    const media = await db.mediaOf(String(username));
    const s = st.summary(media, await db.get('users', String(username)));
    return { ...s, top: s.top.map(post), perDay: st.byDay(media), hashtags: st.hashtags(media).slice(0, 20) };
  },
  async list_posts({ username, limit }) { return (await db.mediaOf(String(username))).sort((a, b) => b.takenAt - a.takenAt).slice(0, cut(limit)).map(post); },
  async list_collection({ limit }) { return (await db.all('pins')).sort((a, b) => b.savedAt - a.savedAt).slice(0, cut(limit)).map(post); },
  async get_follower_changes() {
    const s = (await db.all('snapshots')).sort((a, b) => b.at - a.at);
    if (!s.length) return { note: 'Belum ada pemindaian.' };
    const d = st.diff(s.slice(1).find((x) => x.owner === s[0].owner), s[0]);
    const names = (l) => l.slice(0, 200).map((u) => u.username);
    return { at: new Date(s[0].at).toISOString(), followers: s[0].followers.length, following: s[0].following.length, lost: names(d.lost), gained: names(d.gained), notFollowingBack: names(d.notBack) };
  },
  async create_draft({ caption }) {
    const d = { id: crypto.randomUUID(), caption: String(caption || '').slice(0, 2200), files: [], at: null, createdAt: Date.now(), from: 'AI' };
    await db.put('drafts', d);
    return { id: d.id, note: 'Draf tersimpan di Kakas. Pengguna menambahkan media dan memposting sendiri.' };
  },
};

let loop = 0;
const status = (s) => chrome.storage.session.set({ mcpStatus: s });
export async function startBridge() {
  const { mcp } = await chrome.storage.local.get('mcp');
  const mine = ++loop;
  if (!mcp?.on || !mcp.token) { chrome.alarms.clear('bridge'); return status('mati'); }
  // Alarm menghidupkan kembali jembatan setelah worker ditidurkan Chrome.
  if (!(await chrome.alarms.get('bridge'))) chrome.alarms.create('bridge', { periodInMinutes: 0.5 });
  const url = `http://127.0.0.1:${mcp.port || 8791}`, headers = { authorization: `Bearer ${mcp.token}` };
  while (mine === loop) {
    try {
      const r = await fetch(url + '/poll', { headers });
      if (r.status === 401) return status('token salah');
      await status('terhubung');
      if (r.status === 204) continue;
      const { id, tool, args } = await r.json();
      let body;
      try {
        if (!Object.hasOwn(tools, tool)) throw new Error('Alat tidak dikenal');
        body = { id, result: await tools[tool](args || {}) };
      } catch (e) { body = { id, error: e.message }; }
      await fetch(url + '/result', { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    } catch { if (mine === loop) await status('menunggu server'); return; }
  }
}
