// Mengubah JSON Instagram yang bentuknya berubah-ubah menjadi data sederhana.
// Tidak bergantung pada nama query, hanya pada ciri objeknya.
globalThis.KakasExtract = (() => {
  const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const num = (v) => (typeof v === 'number' && v >= 0 ? v : null);

  function codeToPk(code) {
    let id = 0n;
    for (const ch of String(code).slice(0, 11)) {
      const i = ALPHA.indexOf(ch);
      if (i < 0) return null;
      id = id * 64n + BigInt(i);
    }
    return id.toString();
  }
  // ID media Instagram memuat waktu unggah pada bit atasnya.
  function pkToTime(pk) {
    try { return Math.floor(Number((BigInt(pk) >> 23n) + 1314220021721n) / 1000); } catch { return null; }
  }

  const area = (c) => (c.width || 0) * (c.height || 0);
  function pick(list) {
    const s = (list || []).filter((c) => c?.url).sort((a, b) => area(b) - area(a));
    if (!s.length) return null;
    return { hd: s[0].url, sd: (s.filter((c) => (c.width || 0) >= 640).pop() || s[0]).url };
  }
  function fileOf(o) {
    const v = pick(o.video_versions);
    if (v) return { kind: 'video', ...v };
    const i = pick(o.image_versions2?.candidates);
    return i ? { kind: 'image', ...i } : null;
  }

  function media(o) {
    const pk = String(o.pk || o.id || '').split('_')[0] || (o.code && codeToPk(o.code));
    if (!pk || !/^\d+$/.test(pk)) return null;
    const user = o.user || o.owner || {};
    const kids = Array.isArray(o.carousel_media) ? o.carousel_media : [];
    const files = (kids.length ? kids : [o]).map(fileOf).filter(Boolean);
    const hidden = o.like_and_view_counts_disabled === true;
    return {
      pk, code: o.code || null,
      user: user.username || null, userId: user.pk ? String(user.pk) : null,
      type: kids.length || o.media_type === 8 ? 'carousel' : o.video_versions || o.media_type === 2 ? 'video' : 'foto',
      takenAt: num(o.taken_at) || pkToTime(pk),
      caption: typeof o.caption === 'string' ? o.caption : o.caption?.text ?? null,
      likes: hidden ? null : num(o.like_count),
      comments: num(o.comment_count),
      plays: num(o.play_count) ?? num(o.ig_play_count) ?? num(o.view_count),
      files,
      // Data sebagian: unduhan harus meminta detail lengkap dulu.
      partial: !files.length || (o.media_type === 8 && !kids.length) || (o.media_type === 2 && !o.video_versions),
    };
  }

  function walk(root) {
    const out = { media: [], users: [], ads: [] };
    const stack = [[root, false]];
    let steps = 0;
    while (stack.length && steps++ < 400000) {
      const [o, inAd] = stack.pop();
      if (!o || typeof o !== 'object') continue;
      if (Array.isArray(o)) { for (const v of o) stack.push([v, inAd]); continue; }
      const ad = inAd || !!(o.ad_id || o.ad_tracking_token || o.is_ad === true);
      const looksMedia = (o.image_versions2 || o.video_versions || o.carousel_media) && (o.code || o.taken_at);
      if (looksMedia) {
        const m = media(o);
        if (m) { out.media.push(m); if (ad && m.code) out.ads.push(m.code); }
      }
      if (typeof o.follower_count === 'number' && o.username) {
        out.users.push({ username: o.username, id: String(o.pk || o.id || ''), followers: o.follower_count, following: num(o.following_count), posts: num(o.media_count) });
      }
      for (const v of Object.values(o)) if (v && typeof v === 'object') stack.push([v, ad]);
    }
    return out;
  }

  function parse(text) {
    const clean = String(text).replace(/^for \(;;\);/, '');
    try { return walk(JSON.parse(clean)); } catch {}
    const roots = [];
    for (const line of clean.split('\n')) { try { roots.push(JSON.parse(line)); } catch {} }
    return walk(roots);
  }
  return { parse, walk, media, codeToPk, pkToTime };
})();
