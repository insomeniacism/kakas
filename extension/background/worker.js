import * as db from '../lib/db.js';
import { startBridge } from './bridge.js';

chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
chrome.runtime.onInstalled.addListener(() => chrome.action.setBadgeBackgroundColor({ color: '#0b6b52' }));

const safe = (s) => String(s).split('/').map((p) => p.replace(/[^A-Za-z0-9._-]/g, '_').replace(/^\.+/, '_').slice(0, 120)).filter(Boolean).join('/');
function allowed(u) {
  try { const x = new URL(u); return x.protocol === 'https:' && /(^|\.)(cdninstagram\.com|fbcdn\.net)$/.test(x.hostname) ? x : null; } catch { return null; }
}
let counting = Promise.resolve();
const handlers = {
  async capture({ media = [], users = [] }) { await db.merge('media', media); await db.merge('users', users); },
  async pin({ media }) { await db.put('pins', { ...media, savedAt: Date.now() }); },
  async snapshot({ snapshot }) {
    await db.put('snapshots', snapshot);
    const mine = (await db.all('snapshots')).filter((s) => s.owner === snapshot.owner).sort((a, b) => b.at - a.at);
    for (const s of mine.slice(12)) await db.del('snapshots', s.at);
  },
  async download({ items }) {
    let count = 0;
    for (const it of items.slice(0, 40)) {
      const u = allowed(it.url);
      if (!u) throw new Error('Alamat media tidak dikenal.');
      const ext = (u.pathname.match(/\.(jpe?g|png|webp|heic|mp4)$/i) || [])[1]?.toLowerCase() || (it.kind === 'video' ? 'mp4' : 'jpg');
      await chrome.downloads.download({ url: u.href, filename: `${safe(it.name)}.${ext}`, conflictAction: 'uniquify' });
      count++;
    }
    return { count };
  },
  async badge({ text }) { await chrome.action.setBadgeText({ text: String(text).slice(0, 4) }); },
  blocked({ kind }) {
    return (counting = counting.then(async () => {
      const { counters = {} } = await chrome.storage.local.get('counters');
      counters[kind] = (counters[kind] || 0) + 1;
      await chrome.storage.local.set({ counters });
    }));
  },
  async schedule({ id, at }) { at ? await chrome.alarms.create(`draft:${id}`, { when: at }) : await chrome.alarms.clear(`draft:${id}`); },
};
chrome.runtime.onMessage.addListener((m, sender, reply) => {
  if (sender.id !== chrome.runtime.id || !Object.hasOwn(handlers, m?.type)) return;
  Promise.resolve(handlers[m.type](m)).then((r) => reply({ ok: true, ...r }), (e) => reply({ ok: false, error: e.message }));
  return true;
});

chrome.alarms.onAlarm.addListener(async (a) => {
  if (a.name === 'bridge') return void startBridge();
  if (!a.name.startsWith('draft:')) return;
  const d = await db.get('drafts', a.name.slice(6));
  if (d) chrome.notifications.create(a.name, { type: 'basic', iconUrl: chrome.runtime.getURL('icons/128.png'), title: 'Waktunya posting', message: (d.caption || 'Draf tanpa caption').slice(0, 120) });
});
chrome.notifications.onClicked.addListener((id) => { chrome.notifications.clear(id); chrome.tabs.create({ url: 'https://www.instagram.com/' }); });

chrome.storage.onChanged.addListener((c) => { if (c.mcp) startBridge(); });
startBridge();
