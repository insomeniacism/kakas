(() => {
  const X = globalThis.KakasExtract;
  const APP_ID = '936619743392459'; // ID publik aplikasi web Instagram
  const DEFAULTS = { ghostStory: false, ghostDm: false, theme: 'auto', video: true, hd: true, folders: true, ads: false, badge: true, record: true };
  let S = { ...DEFAULTS };
  const byCode = new Map(), byPk = new Map(), adCodes = new Set();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const alive = () => !!chrome.runtime?.id;
  const send = (m) => (alive() ? chrome.runtime.sendMessage(m).catch(() => null) : Promise.resolve(null));

  // ---------- Setelan ----------
  function apply() {
    const flags = { ghostStory: S.ghostStory, ghostDm: S.ghostDm };
    try { localStorage.setItem('kakas:flags', JSON.stringify(flags)); } catch {}
    postMessage({ tag: 'kakas:flags', flags }, location.origin);
    theme(); badge(); hideAds();
    if (ghostEl) ghostEl.hidden = !(S.ghostStory || S.ghostDm);
  }
  chrome.storage.local.get('settings').then((r) => { S = { ...DEFAULTS, ...r.settings }; apply(); });
  chrome.storage.onChanged.addListener((c) => { if (c.settings) { S = { ...DEFAULTS, ...c.settings.newValue }; apply(); } });

  // Instagram menaruh warna tema di class bernama acak pada <html>.
  // Pasangan terang/gelapnya dicari dari stylesheet, bukan ditulis tetap.
  let nativeDark = null, pair = null;
  function themePair() {
    if (pair) return pair;
    const found = {};
    for (const sheet of document.styleSheets) {
      let rules; try { rules = sheet.cssRules; } catch { continue; }
      for (const r of rules) {
        const name = (r.selectorText?.match(/^\.([\w-]+)$/) || [])[1];
        if (!name || name.startsWith('__fb-')) continue;
        const rgb = r.style.getPropertyValue('--ig-primary-background').match(/^\s*(\d+),\s*(\d+),\s*(\d+)\s*$/);
        if (rgb) found[+rgb[1] < 128 ? 'dark' : 'light'] ||= name;
      }
    }
    return found.dark && found.light ? (pair = found) : null;
  }
  function theme() {
    const c = document.documentElement?.classList;
    if (!c) return;
    const dark = c.contains('__fb-dark-mode');
    if (!dark && !c.contains('__fb-light-mode')) return;
    if (nativeDark === null) nativeDark = dark;
    const want = S.theme === 'auto' ? nativeDark : S.theme === 'dark';
    if (want !== dark) { c.toggle('__fb-dark-mode', want); c.toggle('__fb-light-mode', !want); }
    const p = themePair(), [on, off] = want ? ['dark', 'light'] : ['light', 'dark'];
    if (p && c.contains(p[off])) c.replace(p[off], p[on]);
  }
  function badge() {
    const n = S.badge ? (document.title.match(/^\((\d+)\+?\)/) || [])[1] || '' : '';
    if (n !== badge.last) { badge.last = n; send({ type: 'badge', text: n }); }
  }

  // ---------- Data yang lewat ----------
  const remember = (m) => {
    const old = byPk.get(m.pk);
    if (old && !old.partial && m.partial) m = { ...m, files: old.files, partial: false };
    byPk.set(m.pk, m);
    if (m.code) byCode.set(m.code, m);
    if (byPk.size > 3000) { const k = byPk.keys().next().value; byCode.delete(byPk.get(k).code); byPk.delete(k); }
  };
  const profileName = () => (location.pathname.match(/^\/([A-Za-z0-9._]+)\/?(?:reels\/?|tagged\/?)?$/) || [])[1] || null;
  function ingest(found) {
    found.media.forEach(remember);
    found.ads.forEach((c) => adCodes.add(c));
    if (found.ads.length) hideAds();
    // Hanya profil yang sedang dibuka yang disimpan, bukan seluruh feed.
    const who = profileName();
    if (!S.record || !who) return;
    const media = found.media.filter((m) => m.user === who && m.code).map(({ files, partial, ...m }) => m);
    const users = found.users.filter((u) => u.username === who);
    if (media.length || users.length) send({ type: 'capture', media, users });
  }
  addEventListener('message', (e) => {
    if (e.source !== window || e.data?.tag !== 'kakas:page') return;
    if (e.data.type === 'blocked') send({ type: 'blocked', kind: e.data.kind === 'ghostDm' ? 'ghostDm' : 'ghostStory' });
    if (e.data.type === 'response' && typeof e.data.text === 'string') { try { ingest(X.parse(e.data.text)); } catch {} }
  });
  function readEmbedded() {
    for (const s of document.querySelectorAll('script[type="application/json"]')) {
      if (s.textContent.includes('image_versions2') || s.textContent.includes('follower_count')) { try { ingest(X.parse(s.textContent)); } catch {} }
    }
  }

  // ---------- API (hanya saat diminta pengguna) ----------
  async function api(path) {
    const r = await fetch(path, { credentials: 'include', headers: { 'X-IG-App-ID': APP_ID, 'X-Requested-With': 'XMLHttpRequest' } });
    if (r.status === 429) throw new Error('Instagram membatasi permintaan. Coba lagi beberapa jam lagi.');
    if (!r.ok) throw new Error(`Instagram membalas ${r.status}.`);
    try { return await r.json(); } catch { throw new Error('Balasan Instagram tidak terbaca. Pastikan Anda sudah masuk.'); }
  }
  async function resolve(t) {
    const pk = t.pk || (t.code && X.codeToPk(t.code));
    const hit = (t.code && byCode.get(t.code)) || byPk.get(pk);
    if (hit && !hit.partial) return hit;
    if (!pk) throw new Error('Postingan ini belum dikenali. Buka postingannya lalu coba lagi.');
    const j = await api(`/api/v1/media/${pk}/info/`);
    const m = j.items?.[0] && X.media(j.items[0]);
    if (!m) throw new Error('Media tidak ditemukan.');
    remember(m);
    return m;
  }
  async function download(t) {
    const m = await resolve(t);
    const day = m.takenAt ? new Date(m.takenAt * 1000).toISOString().slice(0, 10) : 'tanpa-tanggal';
    const user = m.user || 'instagram';
    const items = m.files.map((f, i) => ({
      url: S.hd ? f.hd : f.sd,
      name: `Kakas/${S.folders ? user + '/' : ''}${user}_${day}_${m.code || m.pk}${m.files.length > 1 ? '_' + (i + 1) : ''}`,
      kind: f.kind,
    }));
    const r = await send({ type: 'download', items });
    if (!r?.ok) throw new Error(r?.error || 'Unduhan gagal.');
    return r.count;
  }

  // ---------- Mengenali media di bawah kursor ----------
  const CODE = /\/(?:p|reel|reels|tv)\/([A-Za-z0-9_-]{5,})/;
  const codeIn = (s) => (String(s || '').match(CODE) || [])[1] || null;
  const base = (u) => { try { return new URL(u).pathname.split('/').pop(); } catch { return ''; } };
  function identify(el) {
    const story = location.pathname.match(/^\/stories\/[^/]+\/(\d+)/);
    if (story && !location.pathname.startsWith('/stories/highlights/')) return { pk: story[1] };
    const link = el?.closest?.('a[href]');
    let code = codeIn(link?.getAttribute('href'));
    if (!code) {
      const box = el?.closest?.('article,[role="dialog"]');
      const a = box && (box.querySelector('a[href] time')?.closest('a') || [...box.querySelectorAll('a[href]')].find((x) => codeIn(x.getAttribute('href'))));
      code = codeIn(a?.getAttribute('href'));
    }
    if (!code && el?.tagName === 'IMG') {
      const b = base(el.currentSrc || el.src);
      if (b) for (const m of byPk.values()) if (m.files.some((f) => base(f.hd) === b || base(f.sd) === b)) return { pk: m.pk, code: m.code };
    }
    code ||= codeIn(location.pathname);
    return code ? { code } : null;
  }

  // ---------- Lapisan tombol (satu lapisan sendiri, tidak mengubah DOM React) ----------
  let bar, vbar, toastEl, ghostEl, current = null, video = null, hideT;
  const ICON = {
    down: '<path d="M12 4v11m0 0 4.5-4.5M12 15l-4.5-4.5M5 20h14"/>', pin: '<path d="M6 4h12v16l-6-4.5L6 20z"/>',
    play: '<path d="M8 5l11 7-11 7z"/>', pause: '<path d="M8 5v14M16 5v14"/>', pip: '<path d="M3 5h18v14H3zM13 12h5v4h-5z"/>',
    sound: '<path d="M4 9v6h4l5 4V5L8 9zM17 9a4 4 0 0 1 0 6"/>', mute: '<path d="M4 9v6h4l5 4V5L8 9zM17 9l4 6M21 9l-4 6"/>',
  };
  const svg = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;
  function mount() {
    const host = document.createElement('div');
    host.id = 'kakas-layer';
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>
      :host{all:initial}
      *{box-sizing:border-box;font:500 13px/1.2 system-ui,sans-serif}
      [hidden]{display:none!important}
      .bar,.vbar,.toast,.ghost{position:fixed;z-index:2147483000;color:#fff;background:#14211deb;border-radius:8px}
      .bar,.vbar{display:flex;gap:2px;padding:3px}
      button{display:flex;align-items:center;gap:6px;min-width:32px;height:32px;justify-content:center;padding:0 8px;border:0;border-radius:6px;background:none;color:#fff;cursor:pointer}
      button:hover{background:#ffffff26}button:focus-visible{outline:2px solid #ffc14d;outline-offset:-2px}
      svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linejoin:round;stroke-linecap:round;flex:none}
      .vbar{align-items:center}input{flex:1;min-width:40px;accent-color:#ffc14d;cursor:pointer}
      time{font-variant-numeric:tabular-nums;padding:0 6px;white-space:nowrap}
      .toast{left:50%;bottom:28px;transform:translateX(-50%);padding:12px 16px;max-width:min(420px,90vw);line-height:1.4}
      .ghost{left:50%;top:10px;transform:translateX(-50%);padding:6px 12px;pointer-events:none;background:#7a4d00f0}
    </style>
    <div class="bar" hidden><button data-a="download">${svg('down')}Unduh</button><button data-a="pin" aria-label="Simpan ke koleksi" title="Simpan ke koleksi">${svg('pin')}</button></div>
    <div class="vbar" hidden><button data-v="play" aria-label="Putar atau jeda"></button><input type="range" min="0" max="1000" aria-label="Posisi video"><time></time><button data-v="speed" aria-label="Kecepatan"></button><button data-v="mute" aria-label="Suara"></button><button data-v="pip" aria-label="Gambar dalam gambar">${svg('pip')}</button></div>
    <div class="ghost" hidden>Mode hantu aktif</div><div class="toast" role="status" hidden></div>`;
    document.documentElement.append(host);
    [bar, vbar, ghostEl, toastEl] = ['.bar', '.vbar', '.ghost', '.toast'].map((s) => root.querySelector(s));
    ghostEl.hidden = !(S.ghostStory || S.ghostDm);
    root.addEventListener('click', onClick);
    const seek = vbar.querySelector('input');
    seek.addEventListener('input', () => { if (video?.duration) video.currentTime = (seek.value / 1000) * video.duration; });
    setInterval(paintVideo, 250);
    document.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('scroll', hide, { passive: true, capture: true });
  }
  function toast(t) { toastEl.textContent = t; toastEl.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (toastEl.hidden = true), 4500); }
  function hide() { bar.hidden = vbar.hidden = true; current = null; }

  let last = 0;
  function onMove(e) {
    if (e.composedPath()[0]?.getRootNode?.()?.host?.id === 'kakas-layer' || e.target?.id === 'kakas-layer') { clearTimeout(hideT); return; }
    if (e.timeStamp - last < 80) return;
    last = e.timeStamp;
    const el = document.elementsFromPoint(e.clientX, e.clientY).find((n) => /^(IMG|VIDEO)$/.test(n.tagName) && n.clientWidth >= 150 && n.clientHeight >= 150);
    const target = el && !location.pathname.startsWith('/direct/') ? identify(el) : null;
    if (!target) { clearTimeout(hideT); hideT = setTimeout(hide, 250); return; }
    clearTimeout(hideT);
    current = target;
    const r = el.getBoundingClientRect();
    const isStory = location.pathname.startsWith('/stories/');
    bar.hidden = false;
    bar.style.left = Math.max(8, r.left + 10) + 'px';
    bar.style.top = Math.max(8, r.top + (isStory ? 76 : 10)) + 'px';
    video = el.tagName === 'VIDEO' ? el : null;
    vbar.hidden = !(video && S.video && r.width >= 240);
    if (!vbar.hidden) {
      vbar.style.left = r.left + 10 + 'px';
      vbar.style.width = r.width - 20 + 'px';
      vbar.style.top = Math.min(innerHeight, r.bottom) - (isStory ? 110 : 50) + 'px';
      paintVideo();
    }
  }
  const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  function paintVideo() {
    if (!video || vbar.hidden) return;
    const q = (a) => vbar.querySelector(`[data-v=${a}]`);
    const put = (b, h) => { if (b.dataset.h !== h) { b.dataset.h = h; b.innerHTML = h; } };
    put(q('play'), svg(video.paused ? 'play' : 'pause'));
    put(q('mute'), svg(video.muted ? 'mute' : 'sound'));
    put(q('speed'), `${video.playbackRate}×`);
    if (video.duration) {
      vbar.querySelector('input').value = (video.currentTime / video.duration) * 1000;
      vbar.querySelector('time').textContent = `${mmss(video.currentTime)} / ${mmss(video.duration)}`;
    }
  }
  async function onClick(e) {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.v && video) {
      const v = b.dataset.v, rates = [1, 1.25, 1.5, 2, 0.5];
      if (v === 'play') video.paused ? video.play() : video.pause();
      if (v === 'mute') video.muted = !video.muted;
      if (v === 'speed') video.playbackRate = rates[(rates.indexOf(video.playbackRate) + 1) % rates.length];
      if (v === 'pip') video.requestPictureInPicture().catch(() => toast('Video ini tidak mendukung gambar dalam gambar.'));
      paintVideo();
      return;
    }
    if (!current) return;
    const t = current;
    try {
      if (b.dataset.a === 'download') { const n = await download(t); toast(n > 1 ? `${n} file diunduh.` : 'File diunduh.'); }
      if (b.dataset.a === 'pin') { await pin(t); toast('Disimpan ke koleksi.'); }
    } catch (err) { toast(err.message); }
  }
  async function pin(t) {
    const { files, partial, ...m } = await resolve(t);
    if (!m.code) throw new Error('Story tidak bisa disimpan ke koleksi karena tautannya sementara.');
    await send({ type: 'pin', media: m });
  }

  // ---------- Iklan ----------
  const AD = /^(Sponsored|Bersponsor|Disponsori)$/;
  function hideAds() {
    for (const a of document.querySelectorAll('article')) {
      let ad = false;
      if (S.ads) {
        const link = [...a.querySelectorAll('a[href]')].map((x) => codeIn(x.getAttribute('href'))).find(Boolean);
        ad = (link && adCodes.has(link)) || [...a.querySelectorAll('header span, header a, span')].slice(0, 60).some((s) => !s.children.length && AD.test(s.textContent.trim()));
      }
      // Dikosongkan, bukan dihapus, supaya gulir tanpa batas tetap jalan.
      if (ad && !a.dataset.kakasAd) { a.dataset.kakasAd = '1'; a.style.cssText += ';visibility:hidden;max-height:1px;overflow:hidden'; send({ type: 'blocked', kind: 'ads' }); }
      else if (!S.ads && a.dataset.kakasAd) { delete a.dataset.kakasAd; for (const p of ['visibility', 'max-height', 'overflow']) a.style.removeProperty(p); }
    }
  }

  // ---------- Follower ----------
  let scanning = false, stop = false;
  async function list(id, kind) {
    const users = new Map();
    let max = '';
    for (let page = 0; page < 400; page++) {
      if (stop) throw new Error('Pemindaian dihentikan.');
      const j = await api(`/api/v1/friendships/${id}/${kind}/?count=50${max ? '&max_id=' + encodeURIComponent(max) : ''}`);
      if (!Array.isArray(j.users)) throw new Error('Daftar tidak terbaca.');
      for (const u of j.users) users.set(String(u.pk || u.id), { id: String(u.pk || u.id), username: u.username, name: u.full_name || '', noPhoto: !!u.has_anonymous_profile_picture, verified: !!u.is_verified });
      send({ type: 'scan-progress', kind, count: users.size });
      if (!j.next_max_id) return [...users.values()];
      max = String(j.next_max_id);
      await sleep(1800 + Math.random() * 1700);
    }
    throw new Error('Daftar terlalu panjang untuk dipindai dengan aman.');
  }
  async function scan() {
    if (scanning) throw new Error('Pemindaian masih berjalan.');
    const id = (document.cookie.match(/ds_user_id=(\d+)/) || [])[1];
    if (!id) throw new Error('Masuk ke Instagram dulu.');
    scanning = true; stop = false;
    try {
      const followers = await list(id, 'followers');
      await sleep(2500);
      const following = await list(id, 'following');
      // Snapshot hanya disimpan jika kedua daftar selesai dibaca.
      return await send({ type: 'snapshot', snapshot: { owner: id, at: Date.now(), followers, following } });
    } finally { scanning = false; }
  }

  // ---------- Mengisi teks dan postingan ----------
  function insert(el, text) {
    el.focus();
    if (el.matches('textarea,input')) {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, el.value + text);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    } else {
      const s = getSelection(); s.selectAllChildren(el); s.collapseToEnd();
      document.execCommand('insertText', false, text);
    }
  }
  async function until(fn, ms) { const end = Date.now() + ms; for (;;) { const v = fn(); if (v) return v; if (Date.now() > end) return null; await sleep(250); } }
  const byLabel = (re) => [...document.querySelectorAll('svg[aria-label]')].find((s) => re.test(s.getAttribute('aria-label')))?.closest('a,button,[role="button"]');
  const parts = new Map();
  async function fillCaption(caption) {
    // Berhenti begitu jendela ditutup, supaya teks tidak masuk ke kolom lain.
    const dialog = () => document.querySelector('[role="dialog"]');
    const field = () => dialog()?.querySelector('[contenteditable="true"], textarea');
    const found = await until(() => (dialog()?.offsetParent === null && !dialog()?.getClientRects().length) || !dialog() ? 'tutup' : field(), 600000);
    if (!found || found === 'tutup') return;
    for (let i = 0; i < 3; i++) {
      await sleep(500);
      const el = field();
      if (!el) return;
      if ((el.value ?? el.textContent).trim()) break;
      insert(el, caption);
    }
    const el = field();
    toast(el && (el.value ?? el.textContent).trim() ? 'Caption terisi. Periksa lalu tekan Bagikan.' : 'Caption belum bisa diisi otomatis. Salin dari panel Kakas.');
  }
  async function fillPost({ files, caption }) {
    const input = () => document.querySelector('[role="dialog"] input[type="file"]');
    if (!input()) {
      byLabel(/^(New post|Postingan baru|Create|Buat)$/i)?.click();
      await sleep(700);
      if (!input()) byLabel(/^(Post|Postingan)$/i)?.click();
    }
    const box = await until(input, 15000);
    if (!box) throw new Error('Jendela buat postingan tidak ditemukan. Buka dulu lewat tombol Buat di Instagram, lalu coba lagi.');
    const dt = new DataTransfer();
    for (const f of files) {
      const chunks = parts.get(f.id) || [];
      if (chunks.length !== f.chunks) throw new Error('File tidak terkirim lengkap.');
      dt.items.add(new File(chunks, f.name, { type: f.type }));
      parts.delete(f.id);
    }
    box.files = dt.files;
    box.dispatchEvent(new Event('change', { bubbles: true }));
    if (caption) fillCaption(caption);
    toast('Media terisi. Lanjutkan di jendela Instagram.');
  }

  const actions = {
    'page-info': async () => ({ profile: profileName(), code: codeIn(location.pathname), story: location.pathname.startsWith('/stories/'), dm: location.pathname.startsWith('/direct/') }),
    'insert-text': async ({ text }) => {
      const el = [...document.querySelectorAll('[contenteditable="true"][role="textbox"], textarea')].filter((x) => x.offsetParent).pop();
      if (!el) throw new Error('Kotak tulis tidak ditemukan. Buka chat atau kolom komentar dulu.');
      insert(el, text);
    },
    'download-current': async () => {
      const t = identify(null);
      if (!t) throw new Error('Buka satu postingan, reel, atau story dulu.');
      return download(t);
    },
    scan, 'scan-stop': async () => { stop = true; },
    chunk: async ({ id, index, data }) => {
      const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
      if (index === 0) parts.set(id, []);
      parts.get(id)[index] = bytes;
    },
    'fill-post': fillPost,
  };
  chrome.runtime.onMessage.addListener((m, sender, reply) => {
    if (sender.id !== chrome.runtime.id || !Object.hasOwn(actions, m?.type)) return;
    actions[m.type](m).then((value) => reply({ ok: true, value }), (e) => reply({ ok: false, error: e.message }));
    return true;
  });

  function start() {
    mount(); apply(); readEmbedded();
    let t;
    new MutationObserver(() => { clearTimeout(t); t = setTimeout(() => { theme(); badge(); if (S.ads) hideAds(); }, 200); })
      .observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  }
  document.readyState === 'loading' ? addEventListener('DOMContentLoaded', start) : start();
})();
