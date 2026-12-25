// Berjalan di dunia halaman (MAIN). Tugasnya hanya dua:
// 1. menahan sinyal "sudah dilihat" saat mode hantu aktif,
// 2. meneruskan salinan respons yang memang sudah diminta Instagram.
(() => {
  const SEEN = {
    ghostStory: /StorySeen|ReelSeen|mark_story_reel_seen|\/stories\/reel\/seen/i,
    ghostDm: /MarkThreadAsRead|mark_thread_seen|\/direct_v2\/threads\/[^/]+\/items\/[^/]+\/seen/i,
  };
  let flags = { ghostStory: false, ghostDm: false };
  // Salinan sinkron, supaya mode hantu sudah berlaku sejak permintaan pertama.
  try { Object.assign(flags, JSON.parse(localStorage.getItem('kakas:flags') || '{}')); } catch {}

  addEventListener('message', (e) => {
    if (e.source !== window || e.data?.tag !== 'kakas:flags') return;
    flags = { ghostStory: !!e.data.flags?.ghostStory, ghostDm: !!e.data.flags?.ghostDm };
  });

  const post = (msg) => postMessage({ tag: 'kakas:page', ...msg }, location.origin);

  function friendlyName(body) {
    try {
      if (typeof body === 'string') return new URLSearchParams(body).get('fb_api_req_friendly_name') || '';
      if (body instanceof URLSearchParams || body instanceof FormData) return String(body.get('fb_api_req_friendly_name') || '');
    } catch {}
    return '';
  }
  function blockedBy(url, name) {
    const hay = `${url} ${name}`;
    for (const key of Object.keys(SEEN)) if (flags[key] && SEEN[key].test(hay)) return key;
    return null;
  }
  const useful = (t) => typeof t === 'string' && (t.includes('image_versions2') || t.includes('follower_count'));
  const FAKE = '{"data":{},"status":"ok"}';

  const X = XMLHttpRequest.prototype;
  const { open, send, setRequestHeader } = X;
  const meta = new WeakMap();
  X.open = function (method, url) {
    meta.set(this, { url: String(url), name: '' });
    return open.apply(this, arguments);
  };
  X.setRequestHeader = function (k, v) {
    const m = meta.get(this);
    if (m && /^x-fb-friendly-name$/i.test(k)) m.name = String(v);
    return setRequestHeader.apply(this, arguments);
  };
  X.send = function (body) {
    const m = meta.get(this) || { url: '', name: '' };
    const hit = blockedBy(m.url, `${m.name} ${friendlyName(body)}`);
    if (hit) {
      post({ type: 'blocked', kind: hit });
      // Balas seolah berhasil agar Instagram tidak mencoba ulang.
      const value = this.responseType === 'json' ? JSON.parse(FAKE) : FAKE;
      const fake = { readyState: 4, status: 200, statusText: 'OK', response: value, responseURL: m.url };
      if (!this.responseType || this.responseType === 'text') fake.responseText = FAKE;
      for (const [k, v] of Object.entries(fake)) Object.defineProperty(this, k, { configurable: true, get: () => v });
      setTimeout(() => {
        this.dispatchEvent(new Event('readystatechange'));
        this.dispatchEvent(new ProgressEvent('load'));
        this.dispatchEvent(new ProgressEvent('loadend'));
      });
      return;
    }
    this.addEventListener('load', () => {
      try {
        if (!/graphql|\/api\/v1\//.test(m.url)) return;
        const t = this.responseType === 'json' ? JSON.stringify(this.response)
          : !this.responseType || this.responseType === 'text' ? this.responseText : '';
        if (useful(t)) post({ type: 'response', text: t });
      } catch {}
    });
    return send.apply(this, arguments);
  };

  const realFetch = window.fetch;
  window.fetch = async function (input, init) {
    const url = typeof input === 'string' ? input : input?.url || String(input);
    let name = friendlyName(init?.body);
    try { name += ' ' + (new Headers(init?.headers || input?.headers).get('x-fb-friendly-name') || ''); } catch {}
    const hit = blockedBy(url, name);
    if (hit) {
      post({ type: 'blocked', kind: hit });
      return new Response(FAKE, { status: 200, headers: { 'content-type': 'application/json' } });
    }
    const res = await realFetch.apply(this, arguments);
    if (/graphql|\/api\/v1\//.test(url)) {
      res.clone().text().then((t) => useful(t) && post({ type: 'response', text: t })).catch(() => {});
    }
    return res;
  };

  const beacon = navigator.sendBeacon;
  navigator.sendBeacon = function (url, body) {
    const hit = blockedBy(String(url), friendlyName(body));
    if (hit) { post({ type: 'blocked', kind: hit }); return true; }
    return beacon.apply(navigator, arguments);
  };
})();
