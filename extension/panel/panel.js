import * as db from '../lib/db.js';
import * as st from '../lib/stats.js';

const $ = (s, r = document) => r.querySelector(s);
const view = $('#view');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const fmt = (n, d = 0) => (typeof n === 'number' ? n.toLocaleString('id-ID', { maximumFractionDigits: d }) : '–');
const when = (ms) => new Date(ms).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
const store = chrome.storage.local;
const DEFAULTS = { ghostStory: false, ghostDm: false, theme: 'auto', video: true, hd: true, folders: true, ads: false, badge: true, record: true };
const read = async (k, d) => (await store.get(k))[k] ?? d;
const settings = async () => ({ ...DEFAULTS, ...(await read('settings', {})) });

function toast(t) { const e = $('#toast'); e.textContent = t; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (e.hidden = true), 5000); }
async function tab() {
  const [t] = await chrome.tabs.query({ active: true, currentWindow: true, url: 'https://www.instagram.com/*' });
  if (!t) throw new Error('Buka tab Instagram dulu, lalu coba lagi.');
  return t;
}
async function ask(type, data = {}, id) {
  let r;
  try { r = await chrome.tabs.sendMessage(id ?? (await tab()).id, { type, ...data }); }
  catch (e) { throw /Receiving end|Could not establish/.test(e.message) ? new Error('Muat ulang tab Instagram, lalu coba lagi.') : e; }
  if (!r?.ok) throw new Error(r?.error || 'Tab Instagram tidak menjawab.');
  return r.value;
}
async function save(name, text, type = 'text/csv') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  await chrome.downloads.download({ url, filename: `Kakas/${name}` });
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
const copy = async (t) => { await navigator.clipboard.writeText(t); toast('Disalin.'); };
const sw = (k, on, title, note = '') => `<label class="sw"><span>${title}${note && `<small>${note}</small>`}</span><input type="checkbox" role="switch" data-set="${k}" ${on ? 'checked' : ''}></label>`;
const post = (m, extra = '') => `<li><a href="https://www.instagram.com/p/${encodeURIComponent(m.code)}/" target="_blank" rel="noreferrer">${esc(m.type)} · ${m.takenAt ? new Date(m.takenAt * 1000).toLocaleDateString('id-ID') : ''}</a> <span class="mute small">${m.user ? '@' + esc(m.user) + ' · ' : ''}${fmt(m.likes)} suka · ${fmt(m.comments)} komentar</span><div class="clip small">${esc(m.caption)}</div>${extra}</li>`;

// ---------- Halaman ----------
const pages = {
  utama: ['Utama', '<path d="M4 11l8-7 8 7v9H4z"/>', async () => {
    const s = await settings(), c = await read('counters', {});
    view.innerHTML = `<h1>Alat cepat</h1><p class="mute">Arahkan kursor ke foto, video, atau story untuk memunculkan tombol Unduh.</p>
      <button class="b p" data-do="current">Unduh yang sedang dibuka</button>
      <h2>Mode hantu</h2>
      ${sw('ghostStory', s.ghostStory, 'Story', `Sinyal ditahan: ${fmt(c.ghostStory || 0)}`)}
      ${sw('ghostDm', s.ghostDm, 'Pesan (eksperimental)', `Sinyal ditahan: ${fmt(c.ghostDm || 0)}`)}
      <p class="mute small" style="margin-top:8px">Jika angka tidak naik saat Anda membuka story atau chat baru, Instagram mungkin sudah mengubah sinyalnya dan Anda bisa tercatat melihat.</p>
      <h2>Tampilan</h2>
      <label class="f" for="theme">Tema Instagram</label><select id="theme" data-set="theme">${[['auto', 'Ikuti Instagram'], ['light', 'Terang'], ['dark', 'Gelap']].map(([v, l]) => `<option value="${v}" ${s.theme === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
      ${sw('video', s.video, 'Kontrol video', 'Posisi, kecepatan, suara, gambar dalam gambar')}
      ${sw('ads', s.ads, 'Sembunyikan iklan di feed (eksperimental)', `Disembunyikan: ${fmt(c.ads || 0)}`)}
      ${sw('badge', s.badge, 'Angka notifikasi di ikon')}
      <h2>Unduhan</h2>
      ${sw('hd', s.hd, 'Kualitas tertinggi')}${sw('folders', s.folders, 'Folder per akun')}`;
  }],
  insight: ['Insight', '<path d="M4 20V10m5 10V4m5 16v-7m5 7V8"/>', async () => {
    const media = await db.all('media'), names = [...new Set(media.map((m) => m.user))].sort();
    const here = await ask('page-info').then((p) => p.profile, () => null);
    const user = names.includes(state.user) ? state.user : names.includes(here) ? here : names[0];
    view.innerHTML = `<h1>Insight profil</h1><p class="mute">Buka sebuah profil dan gulir ke bawah. Postingan yang dimuat Instagram masuk ke sini.</p>`;
    if (!user) return void (view.innerHTML += '<p>Belum ada data. Buka profil Instagram, lalu kembali ke sini.</p><button class="b" data-do="refresh">Periksa lagi</button>');
    state.user = user;
    const mine = media.filter((m) => m.user === user), s = st.summary(mine, await db.get('users', user)), d = st.byDay(mine), top = Math.max(...d.map((x) => x.avg || 0), 1);
    view.innerHTML += `<select data-pick="user" aria-label="Profil">${names.map((n) => `<option ${n === user ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
      <dl style="margin-top:8px"><dt>Postingan terbaca</dt><dd>${fmt(s.count)}</dd><dt>Follower</dt><dd>${fmt(s.followers)}</dd><dt>Rata-rata suka</dt><dd>${fmt(s.likes, 1)}</dd><dt>Rata-rata komentar</dt><dd>${fmt(s.comments, 1)}</dd><dt>Rata-rata tayangan</dt><dd>${fmt(s.plays)}</dd><dt>Tingkat interaksi</dt><dd>${s.rate === null ? '–' : fmt(s.rate, 2) + '%'}</dd></dl>
      <h2>Rata-rata interaksi per hari</h2><div class="days">${d.map((x, i) => `<div title="${x.n} postingan">${x.avg === null ? '' : fmt(x.avg)}<i style="height:${((x.avg || 0) / top) * 70}px"></i>${['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'][i]}</div>`).join('')}</div>
      ${s.count < 20 ? '<p class="mute small" style="margin-top:8px">Data masih sedikit, jadi polanya belum bisa dipegang.</p>' : ''}
      <h2>Interaksi tertinggi</h2><ul>${s.top.map((m) => post(m)).join('') || '<li class="mute">Belum ada angka suka atau komentar.</li>'}</ul>
      <div class="row" style="margin-top:16px"><button class="b p" data-do="csv">Ekspor CSV</button><button class="b" data-do="refresh">Muat ulang</button></div>`;
  }],
  follower: ['Follower', '<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-4 2.5-6 6-6s6 2 6 6M16 5a3.5 3.5 0 0 1 0 6.5M18 14.500c2 .8 3 2.700 3 5.500"/>', async () => {
    const snaps = (await db.all('snapshots')).sort((a, b) => b.at - a.at), now = snaps[0], before = now && snaps.slice(1).find((s) => s.owner === now.owner);
    const running = state.scan;
    view.innerHTML = `<h1>Follower Anda</h1><p class="mute">Memindai akun yang sedang masuk, pelan-pelan agar tidak dibatasi Instagram. Biarkan tab Instagram terbuka.</p>
      <div class="row">${running ? '<button class="b d" data-do="stop">Hentikan</button>' : '<button class="b p" data-do="scan">Pindai sekarang</button>'}<span id="prog" class="mute">${esc(running || '')}</span></div>`;
    if (!now) return;
    const d = st.diff(before, now);
    const lists = { lost: ['Mungkin berhenti mengikuti', d.lost], gained: ['Baru', d.gained], notBack: ['Tidak mengikuti balik', d.notBack], fans: ['Belum Anda ikuti', d.fans], suspect: ['Perlu ditinjau', d.suspect] };
    const k = state.list || 'lost', rows = lists[k][1];
    const empty = !before && (k === 'lost' || k === 'gained') ? 'Pindai sekali lagi di lain waktu untuk melihat perubahan.' : 'Tidak ada akun di daftar ini.';
    view.innerHTML += `<p class="small mute" style="margin-top:12px">Pindaian terakhir ${when(now.at)}${before ? `, dibanding ${when(before.at)}` : ''}. ${fmt(now.followers.length)} follower, ${fmt(now.following.length)} diikuti.</p>
      <div class="seg">${Object.entries(lists).map(([id, [l, r]]) => `<button data-list="${id}" aria-pressed="${id === k}">${l} (${r.length})</button>`).join('')}</div>
      ${k === 'suspect' ? '<p class="small mute">Hanya perkiraan dari ciri akun. Periksa sendiri sebelum menghapus.</p>' : k === 'lost' ? '<p class="small mute">Akun yang dinonaktifkan atau memblokir Anda juga muncul di sini.</p>' : ''}
      <ul>${rows.slice(0, 300).map((u) => `<li><a href="https://www.instagram.com/${encodeURIComponent(u.username)}/" target="_blank" rel="noreferrer">@${esc(u.username)}</a> <span class="mute small">${esc(u.name)}${u.why ? ' · ' + u.why.join(', ') : ''}</span></li>`).join('') || `<li class="mute">${empty}</li>`}</ul>
      ${rows.length ? '<button class="b" style="margin-top:12px" data-do="csv-list">Ekspor CSV</button>' : ''}`;
    state.rows = rows;
  }],
  pesan: ['Pesan', '<path d="M4 5h16v11H9l-5 4z"/>', async () => {
    const l = await read('templates', []);
    view.innerHTML = `<h1>Template pesan</h1><p class="mute">Buka chat, lalu sisipkan template. Pesan tidak terkirim sampai Anda menekan kirim.</p>
      <ul>${l.map((t) => `<li><b>${esc(t.name)}</b><div class="clip small">${esc(t.text)}</div><div class="row"><button class="t" data-insert="${t.id}">Sisipkan</button><button class="t" data-copy="${esc(t.text)}">Salin</button><button class="t d" data-del="templates:${t.id}">Hapus</button></div></li>`).join('') || '<li class="mute">Belum ada template.</li>'}</ul>
      <h2>Template baru</h2><form data-form="templates"><label class="f" for="n">Nama</label><input id="n" name="name" required maxlength="60"><label class="f" for="x">Isi pesan</label><textarea id="x" name="text" required maxlength="1000"></textarea><button class="b p" style="margin-top:8px">Simpan template</button></form>`;
  }],
  tagar: ['Tagar', '<path d="M9 4L7 20M17 4l-2 16M4 9h16M3.500 15h16"/>', async () => {
    const l = await read('tags', []), used = st.hashtags(await db.all('media')).slice(0, 30);
    view.innerHTML = `<h1>Koleksi tagar</h1><ul>${l.map((t) => `<li><b>${esc(t.name)}</b><div class="small">${esc(t.text)}</div><div class="row"><button class="t" data-insert="${t.id}">Sisipkan</button><button class="t" data-copy="${esc(t.text)}">Salin</button><button class="t d" data-del="tags:${t.id}">Hapus</button></div></li>`).join('') || '<li class="mute">Belum ada koleksi.</li>'}</ul>
      <h2>Koleksi baru</h2><form data-form="tags"><label class="f" for="n">Nama</label><input id="n" name="name" required maxlength="60"><label class="f" for="x">Tagar</label><textarea id="x" name="text" required placeholder="#kopi #jakarta"></textarea><button class="b p" style="margin-top:8px">Simpan koleksi</button></form>
      <h2>Dipakai di profil yang Anda buka</h2><ul>${used.map((t) => `<li>${esc(t.tag)} <span class="mute small">${t.n} postingan · rata-rata ${fmt(t.avg)} interaksi</span></li>`).join('') || '<li class="mute">Muncul setelah Anda membuka profil yang memakai tagar.</li>'}</ul>`;
  }],
  posting: ['Posting', '<path d="M12 5v14M5 12h14"/><rect x="3" y="3" width="18" height="18" rx="4"/>', async () => {
    const l = (await db.all('drafts')).sort((a, b) => (a.at || Infinity) - (b.at || Infinity) || b.createdAt - a.createdAt);
    view.innerHTML = `<h1>Asisten posting</h1><p class="mute">Siapkan draf dan pengingatnya. Saat waktunya tiba, Kakas mengisi media dan caption, lalu Anda yang menekan Bagikan.</p>
      <ul>${l.map((d) => `<li><b>${d.at ? when(d.at) : 'Tanpa jadwal'}</b> <span class="mute small">${d.files.length} file${d.from ? ' · dibuat AI' : ''}</span><div class="clip small">${esc(d.caption) || '<span class="mute">Tanpa caption</span>'}</div><div class="row"><button class="t" data-fill="${d.id}" ${d.files.length ? '' : 'disabled title="Tambahkan media dulu"'}>Isi di Instagram</button><label class="t">Ganti media<input type="file" data-media="${d.id}" accept="image/jpeg,image/png,video/mp4" multiple hidden></label><button class="t" data-copy="${esc(d.caption)}">Salin caption</button><button class="t d" data-del="drafts:${d.id}">Hapus</button></div></li>`).join('') || '<li class="mute">Belum ada draf.</li>'}</ul>
      <h2>Draf baru</h2><form data-form="drafts"><label class="f" for="fl">Foto atau video (maksimal 10)</label><input type="file" id="fl" name="files" accept="image/jpeg,image/png,video/mp4" multiple><label class="f" for="c">Caption</label><textarea id="c" name="caption" maxlength="2200" data-count></textarea><span id="cnt" class="mute small">0 dari 2.200 karakter · 0 tagar</span><label class="f" for="at">Ingatkan pada</label><input type="datetime-local" id="at" name="at"><button class="b p" style="margin-top:12px">Simpan draf</button></form>`;
  }],
  koleksi: ['Koleksi', '<path d="M6 4h12v16l-6-4.500L6 20z"/>', async () => {
    const l = (await db.all('pins')).sort((a, b) => b.savedAt - a.savedAt);
    view.innerHTML = `<h1>Koleksi</h1><p class="mute">Postingan yang Anda simpan lewat tombol penanda.</p><ul>${l.map((m) => post(m, `<div class="row"><button class="t" data-copy="${esc(m.caption)}">Salin caption</button><button class="t d" data-del="pins:${m.pk}">Hapus</button></div>`)).join('') || '<li class="mute">Belum ada postingan tersimpan.</li>'}</ul>`;
  }],
  setelan: ['Setelan', '<path d="M4 7h10m4 0h2M4 17h2m4 0h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>', async () => {
    const s = await settings(), m = await read('mcp', { on: false, token: '', port: 8791 }), { mcpStatus = 'mati' } = await chrome.storage.session.get('mcpStatus');
    const cfg = JSON.stringify({ mcpServers: { kakas: { command: 'node', args: ['/lokasi/kakas/mcp/server.mjs'], env: { KAKAS_TOKEN: m.token || '(nyalakan dulu)' } } } }, null, 2);
    view.innerHTML = `<h1>Setelan</h1><h2>Agen AI (MCP)</h2><p class="mute">Agen AI di komputer ini bisa membaca insight, koleksi, dan perubahan follower, serta menyimpan draf caption. Agen tidak bisa mengirim pesan, mengikuti akun, atau memposting.</p>
      <label class="sw"><span>Hubungkan agen AI<small>Status: ${esc(mcpStatus)}</small></span><input type="checkbox" role="switch" data-mcp ${m.on ? 'checked' : ''}></label>
      ${m.on ? `<p class="small" style="margin-top:12px">Tempel ini di konfigurasi aplikasi AI Anda dan sesuaikan lokasinya:</p><pre>${esc(cfg)}</pre><div class="row"><button class="b" data-copy="${esc(cfg)}">Salin konfigurasi</button><button class="b" data-do="token">Ganti token</button></div>` : ''}
      <h2>Data</h2>${sw('record', s.record, 'Catat profil yang dibuka', 'Dipakai untuk insight dan tagar')}
      <p class="mute small" style="margin-top:8px">Semua data tersimpan di browser ini. Kakas tidak punya server.</p><button class="b d" data-do="wipe">${state.wipe ? 'Klik lagi untuk menghapus permanen' : 'Hapus semua data'}</button>`;
  }],
};
const state = { page: 'utama' };
$('#nav').innerHTML = Object.entries(pages).map(([k, [l, i]]) => `<button data-page="${k}"><svg class="i" viewBox="0 0 24 24" aria-hidden="true">${i}</svg>${l}</button>`).join('');
async function show(p = state.page) {
  if (p !== 'setelan') state.wipe = false;
  state.page = p;
  for (const b of document.querySelectorAll('[data-page]')) b.toggleAttribute('aria-current', b.dataset.page === p);
  await pages[p][2]();
}
const guard = (fn) => async (e) => { try { await fn(e); } catch (err) { toast(err.message); } };

// ---------- Aksi ----------
const B64 = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1] || ''); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
async function fill(id) {
  const d = await db.get('drafts', id), t = await tab(), SIZE = 6e6, files = [];
  toast('Mengirim media ke Instagram…');
  for (const f of d.files) {
    const fid = crypto.randomUUID(), chunks = Math.max(1, Math.ceil(f.size / SIZE));
    for (let i = 0; i < chunks; i++) await ask('chunk', { id: fid, index: i, data: await B64(f.slice(i * SIZE, (i + 1) * SIZE)) }, t.id);
    files.push({ id: fid, name: f.name, type: f.type, chunks });
  }
  await ask('fill-post', { files, caption: d.caption }, t.id);
  toast('Media terisi. Lanjutkan di tab Instagram.');
}
const doIt = {
  current: async () => { const n = await ask('download-current'); toast(`${n} file diunduh.`); },
  refresh: () => show(),
  csv: async () => {
    const rows = (await db.mediaOf(state.user)).sort((a, b) => b.takenAt - a.takenAt).map((m) => ({ tautan: `https://www.instagram.com/p/${m.code}/`, jenis: m.type, tanggal: m.takenAt ? new Date(m.takenAt * 1000).toISOString() : '', suka: m.likes, komentar: m.comments, tayangan: m.plays, caption: m.caption }));
    await save(`insight_${state.user}.csv`, st.csv(rows, ['tautan', 'jenis', 'tanggal', 'suka', 'komentar', 'tayangan', 'caption']));
    toast('CSV disimpan di folder unduhan.');
  },
  'csv-list': async () => { await save(`follower_${state.list || 'lost'}.csv`, st.csv(state.rows.map((u) => ({ username: u.username, nama: u.name, catatan: (u.why || []).join(', ') })), ['username', 'nama', 'catatan'])); toast('CSV disimpan di folder unduhan.'); },
  scan: async () => {
    const t = await tab();
    state.scan = 'Memulai…'; state.scanTab = t.id; await show('follower');
    try { await ask('scan', {}, t.id); toast('Pemindaian selesai.'); } finally { state.scan = null; if (state.page === 'follower') await show(); }
  },
  stop: () => ask('scan-stop', {}, state.scanTab),
  token: async () => { await store.set({ mcp: { ...(await read('mcp', {})), token: newToken() } }); await show(); toast('Token diganti. Perbarui konfigurasi aplikasi AI Anda.'); },
  wipe: async () => {
    if (!state.wipe) { state.wipe = true; return show(); }
    state.wipe = false; await db.clearAll(); await store.clear(); await chrome.alarms.clearAll(); await show(); toast('Semua data Kakas dihapus.');
  },
};
const newToken = () => [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, '0')).join('');

document.addEventListener('click', guard(async (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.page) await show(d.page);
  else if (d.do) await doIt[d.do]();
  else if (d.list) { state.list = d.list; await show(); }
  else if ('copy' in d) await copy(d.copy);
  else if (d.fill) await fill(d.fill);
  else if (d.insert) { const l = [...(await read('templates', [])), ...(await read('tags', []))]; await ask('insert-text', { text: l.find((x) => x.id === d.insert).text }); }
  else if (d.del) {
    const [kind, id] = d.del.split(':');
    if (kind === 'templates' || kind === 'tags') await store.set({ [kind]: (await read(kind, [])).filter((x) => x.id !== id) });
    else { await db.del(kind, id); if (kind === 'drafts') await chrome.runtime.sendMessage({ type: 'schedule', id, at: null }); }
    await show();
  }
}));
document.addEventListener('change', guard(async (e) => {
  const t = e.target, d = t.dataset;
  if (d.set) await store.set({ settings: { ...(await settings()), [d.set]: t.type === 'checkbox' ? t.checked : t.value } });
  else if (d.pick) { state[d.pick] = t.value; await show(); }
  else if ('mcp' in d) {
    const on = t.checked && (await chrome.permissions.request({ origins: ['http://127.0.0.1/*'] }));
    const m = await read('mcp', { port: 8791 });
    await store.set({ mcp: { ...m, on, token: m.token || newToken() } });
    if (!on) await chrome.permissions.remove({ origins: ['http://127.0.0.1/*'] }).catch(() => {});
    await show();
  } else if (d.media && t.files.length) { await db.put('drafts', { ...(await db.get('drafts', d.media)), files: check(t.files) }); await show(); }
}));
function check(list) {
  const files = [...list];
  if (files.length > 10) throw new Error('Maksimal 10 file per draf.');
  if (files.reduce((a, f) => a + f.size, 0) > 200e6) throw new Error('Total media maksimal 200 MB.');
  return files;
}
document.addEventListener('input', (e) => { if ('count' in e.target.dataset) $('#cnt').textContent = `${fmt(e.target.value.length)} dari 2.200 karakter · ${(e.target.value.match(/#[\p{L}\p{N}_]+/gu) || []).length} tagar`; });
document.addEventListener('submit', (e) => {
  e.preventDefault();
  guard(async () => {
    const kind = e.target.dataset.form, f = new FormData(e.target), id = crypto.randomUUID();
    if (kind === 'drafts') {
      const at = f.get('at') ? new Date(f.get('at')).getTime() : null;
      if (at && at < Date.now()) throw new Error('Waktu pengingat sudah lewat.');
      const files = check(f.getAll('files').filter((x) => x.size));
      if (!files.length && !f.get('caption').trim()) throw new Error('Tambahkan media atau caption dulu.');
      await db.put('drafts', { id, caption: f.get('caption'), files, at, createdAt: Date.now() });
      if (at) await chrome.runtime.sendMessage({ type: 'schedule', id, at });
    } else await store.set({ [kind]: [...(await read(kind, [])), { id, name: f.get('name'), text: f.get('text') }] });
    await show(); toast('Tersimpan.');
  })();
});
chrome.runtime.onMessage.addListener((m) => {
  if (m?.type !== 'scan-progress' || !state.scan) return;
  state.scan = `${fmt(m.count)} ${m.kind === 'followers' ? 'follower' : 'akun diikuti'} terbaca`;
  if ($('#prog')) $('#prog').textContent = state.scan;
});
chrome.storage.onChanged.addListener((c, area) => { if ((area === 'session' && state.page === 'setelan') || (c.counters && state.page === 'utama')) show(); });
show();
