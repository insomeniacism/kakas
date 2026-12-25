// Menjalankan extension di Chromium terhadap tiruan Instagram (tanpa akun asli).
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
const OUT = new URL('./out/', import.meta.url).pathname; mkdirSync(OUT, { recursive: true });
const dir = mkdtempSync(join(tmpdir(), 'kakas-')), ext = join(dir, 'ext');
cpSync(new URL('../extension', import.meta.url).pathname, ext, { recursive: true });
const mf = JSON.parse(readFileSync(join(ext, 'manifest.json')));
mf.host_permissions.push('http://127.0.0.1/*'); delete mf.optional_host_permissions; // izin opsional tak bisa diklik otomatis
writeFileSync(join(ext, 'manifest.json'), JSON.stringify(mf));

const cdn = 'https://scontent.cdninstagram.com/v/';
const img = (n) => ({ candidates: [{ url: cdn + n + '.jpg', width: 1080, height: 1080 }] });
const mk = (code, i, x = {}) => ({ pk: String(3500000000000000000n + BigInt(i) * 700000000000000n), code, media_type: 1, user: { username: 'kopi.pagi', pk: 7 }, taken_at: 1764500000 + i * 90000, like_count: 100 + i * 7, comment_count: i, caption: { text: `Seduh ke-${i} <b>x</b> #kopi #pagi${i % 3}` }, image_versions2: img(code), ...x });
const posts = Array.from({ length: 24 }, (_, i) => mk('CODEAAA' + String.fromCharCode(65 + i), i));
const page = (body) => `<!doctype html><html class="__fb-light-mode _aa1"><head><title>(3) Instagram</title><style>._aa1{--ig-primary-background:255, 255, 255}._aa2{--ig-primary-background:12, 16, 20}body{background:rgb(var(--ig-primary-background));margin:0}img{width:300px;height:300px;display:block}</style></head><body>${body}
<script>const gql=(n)=>new Promise(r=>{const x=new XMLHttpRequest();x.open('POST','/api/graphql');x.setRequestHeader('X-FB-Friendly-Name',n);x.onload=()=>r(x.responseText);x.send(new URLSearchParams({fb_api_req_friendly_name:n}).toString())});</script></body></html>`;
const seen = [];
let round = 0;
const person = (i) => ({ pk: String(i), username: i % 9 ? `teman${i}` : `user${10000 + i}`, full_name: i % 9 ? `Teman ${i}` : '', has_anonymous_profile_picture: i % 9 === 0 });

const ctx = await chromium.launchPersistentContext(join(dir, 'profile'), { channel: 'chromium', headless: true, viewport: { width: 1100, height: 800 }, args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`] });
await ctx.route('https://scontent.cdninstagram.com/**', (r) => r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="#9ab"/></svg>' }));
await ctx.route('https://www.instagram.com/**', async (r) => {
  const u = new URL(r.request().url());
  const json = (o) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(o) });
  if (u.pathname === '/api/graphql') {
    const n = new URLSearchParams(r.request().postData()).get('fb_api_req_friendly_name'); seen.push(n);
    return json(n === 'Profile' ? { data: { user: { username: 'kopi.pagi', pk: 7, follower_count: 2000 }, items: posts } } : { data: { real: true } });
  }
  if (u.pathname.includes('/friendships/')) {
    const all = Array.from({ length: 60 }, (_, i) => person(i + 1)).filter((p) => (u.pathname.includes('followers') ? !(round && p.pk === '5') : +p.pk % 2));
    const at = +(u.searchParams.get('max_id') || 0);
    return json({ users: all.slice(at, at + 50), next_max_id: at + 50 < all.length ? String(at + 50) : null });
  }
  if (u.pathname.startsWith('/direct/')) return r.fulfill({ contentType: 'text/html', body: page('<div contenteditable="true" role="textbox" style="height:40px">.</div>') });
  if (u.pathname === '/') return r.fulfill({ contentType: 'text/html', body: page(`<article id="ad"><span>Sponsored</span><a href="/p/ADADADAD/"><img src="${cdn}ad.jpg"></a></article><div id="create"><a href="#" onclick="document.body.append(document.getElementById('tpl').content.cloneNode(true));return false"><svg aria-label="New post" width="20" height="20"></svg></a></div><template id="tpl"><div role="dialog" id="dlg"><input type="file" multiple onchange="window.got=[...this.files].map(f=>f.name+':'+f.size);const c=document.createElement('div');c.contentEditable='true';c.id='cap';c.innerHTML='<p><br></p>';this.parentNode.append(c)"></div></template>`) });
  return r.fulfill({ contentType: 'text/html', body: page(`<main><a href="/kopi.pagi/p/CODEAAAB/"><img src="${cdn}CODEAAAB.jpg"></a></main>`) });
});
let sw = ctx.serviceWorkers()[0] || (await ctx.waitForEvent('serviceworker'));
const id = new URL(sw.url()).host;
const ok = (n) => console.log('ok  ' + n);
const wait = async (fn, what, ms = 15000) => { const end = Date.now() + ms; let v; while (!(v = await fn())) { if (Date.now() > end) throw new Error('Waktu habis: ' + what); await new Promise((r) => setTimeout(r, 150)); } return v; };
await ctx.addCookies([{ name: 'ds_user_id', value: '7', domain: '.instagram.com', path: '/' }]);
const errors = [];
const ig = await ctx.newPage(); ig.on('pageerror', (e) => errors.push(e.message));
await ig.goto('https://www.instagram.com/kopi.pagi/');
const panel = await ctx.newPage(); panel.on('pageerror', (e) => errors.push(e.message)); panel.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await panel.setViewportSize({ width: 380, height: 820 });
await panel.goto(`chrome-extension://${id}/panel/panel.html`);
// Panel di sini berupa tab, jadi "tab aktif" diarahkan ke tab Instagram.
await panel.evaluate(() => { const q = chrome.tabs.query.bind(chrome.tabs); chrome.tabs.query = async (o) => { const { active, currentWindow, ...rest } = o; return q(rest); }; });
const set = (s) => panel.evaluate(async (s) => { const { settings = {} } = await chrome.storage.local.get('settings'); await chrome.storage.local.set({ settings: { ...settings, ...s } }); await new Promise((r) => setTimeout(r, 200)); }, s);
const go = async (p, shot) => { await panel.click(`[data-page=${p}]`); await panel.waitForTimeout(200); if (shot) await panel.screenshot({ path: OUT + p + '.png' }); };

// Mode hantu
await ig.evaluate(() => gql('PolarisAPIReelSeenMutation')); assert.ok(seen.includes('PolarisAPIReelSeenMutation')); ok('sinyal lewat saat mode hantu mati');
seen.length = 0; await set({ ghostStory: true, ghostDm: true });
const fake = await ig.evaluate(async () => [await gql('PolarisAPIReelSeenMutation'), await gql('PolarisAPIForceStorySeenMutation'), await gql('useIGDMarkThreadAsReadMutation'), await gql('LainnyaQuery')]);
assert.deepEqual(seen, ['LainnyaQuery']); assert.match(fake[0], /"ok"/); assert.match(fake[3], /real/);
await ig.reload(); await ig.evaluate(() => gql('PolarisAPIReelSeenMutation')); assert.equal(seen.length, 1); ok('mode hantu menahan story dan DM, juga setelah muat ulang');
await wait(async () => (await panel.evaluate(async () => (await chrome.storage.local.get('counters')).counters?.ghostStory)) === 3, 'penghitung'); ok('penghitung sinyal');
await set({ theme: 'dark' }); assert.equal(await ig.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(12, 16, 20)');
await set({ theme: 'auto' }); assert.equal(await ig.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(255, 255, 255)'); ok('tema gelap dan kembali');
assert.equal(await panel.evaluate(() => chrome.action.getBadgeText({})), '3'); ok('angka notifikasi');

// Insight dan unduhan
await ig.evaluate(() => gql('Profile'));
await go('insight'); await wait(async () => { await go('insight'); return (await panel.textContent('main')).includes('2.000'); }, 'insight');
assert.match(await panel.textContent('main'), /180,5/); assert.equal(await panel.locator('main b').count(), 0); await panel.screenshot({ path: OUT + 'insight.png' }); ok('insight dan caption berisi HTML aman');
await panel.evaluate(() => { window.dl = []; });
await sw.evaluate(() => { globalThis.dl = []; chrome.downloads.download = async (o) => { dl.push(o); return 1; }; });
await ig.bringToFront(); await ig.mouse.move(100, 100); await ig.mouse.move(120, 140);
await wait(() => ig.evaluate(() => !document.querySelector('#kakas-layer').shadowRoot.querySelector('.bar').hidden), 'tombol unduh');
await ig.screenshot({ path: OUT + 'hover.png', clip: { x: 0, y: 0, width: 420, height: 320 } });
await ig.locator('#kakas-layer [data-a=download]').click();
const dl = await wait(() => sw.evaluate(() => dl[0]), 'unduhan'); assert.match(dl.filename, /^Kakas\/kopi\.pagi\/kopi\.pagi_[\d-]+_CODEAAAB\.jpg$/); ok('unduh: ' + dl.filename);
await ig.locator('#kakas-layer [data-a=pin]').click(); await wait(async () => { await go('koleksi'); return (await panel.textContent('main')).includes('Seduh ke-1'); }, 'koleksi'); ok('koleksi');
assert.equal((await panel.evaluate(() => chrome.runtime.sendMessage({ type: 'download', items: [{ url: 'https://jahat.example/x.jpg', name: 'x' }] }))).ok, false); ok('alamat unduhan asing ditolak');

// Follower
for (round = 0; round < 2; round++) { await go('follower'); await panel.click('[data-do=scan]'); await wait(async () => (await panel.locator('#toast').textContent()).includes('selesai') && (await panel.locator('[data-do=scan]').count()), 'pindai', 30000); await panel.evaluate(() => (document.querySelector('#toast').textContent = '')); }
assert.match(await panel.textContent('main'), /Mungkin berhenti mengikuti \(1\)[\s\S]*@teman5/); await go('follower', true); ok('pelacak follower');

// Pesan
await ig.goto('https://www.instagram.com/direct/inbox/'); await go('pesan');
await panel.fill('#n', 'Salam'); await panel.fill('#x', 'Halo, terima kasih!'); await panel.click('form .p'); await wait(() => panel.locator('[data-insert]').count(), 'template');
await panel.click('[data-insert]'); await wait(async () => (await ig.textContent('[role=textbox]')).includes('Halo, terima kasih!'), 'sisip'); await go('pesan', true); ok('sisipkan template');

// Beranda: iklan dan asisten posting
await ig.goto('https://www.instagram.com/'); await set({ ads: true }); await wait(() => ig.evaluate(() => document.querySelector('#ad').offsetHeight <= 1), 'iklan');
await set({ ads: false }); assert.ok((await ig.evaluate(() => document.querySelector('#ad').offsetHeight)) > 100); ok('iklan disembunyikan dan dipulihkan');
await go('posting'); await panel.setInputFiles('#fl', [{ name: 'a.jpg', mimeType: 'image/jpeg', buffer: Buffer.alloc(7e6, 1) }, { name: 'b.png', mimeType: 'image/png', buffer: Buffer.alloc(500, 2) }]);
await panel.fill('#c', 'Caption uji #kopi'); await panel.fill('#at', '2030-01-02T09:00'); await panel.click('form .p'); await wait(() => panel.locator('[data-fill]').count(), 'draf');
assert.equal(await panel.evaluate(async () => (await chrome.alarms.getAll()).filter((a) => a.name.startsWith('draft:')).length), 1);
await panel.click('[data-fill]'); assert.deepEqual(await wait(() => ig.evaluate(() => window.got), 'isi media'), ['a.jpg:7000000', 'b.png:500']);
await wait(async () => (await ig.textContent('#cap')) === 'Caption uji #kopi', 'caption'); await go('posting', true); ok('asisten posting mengisi media dan caption');

// MCP
const token = 'uji'.repeat(8), port = 18791;
const srv = spawn('node', [new URL('../mcp/server.mjs', import.meta.url).pathname], { env: { ...process.env, KAKAS_TOKEN: token, KAKAS_PORT: port }, stdio: ['pipe', 'pipe', 'inherit'] });
const waiters = new Map(); createInterface({ input: srv.stdout }).on('line', (l) => { const m = JSON.parse(l); waiters.get(m.id)?.(m); });
let n = 0; const rpc = (method, params) => new Promise((r) => { waiters.set(++n, r); srv.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: n, method, params }) + '\n'); });
await rpc('initialize', { protocolVersion: '2025-06-18' }); assert.equal((await rpc('tools/list')).result.tools.length, 6);
assert.equal((await fetch(`http://127.0.0.1:${port}/poll`)).status, 401);
assert.equal((await fetch(`http://127.0.0.1:${port}/poll`, { headers: { origin: 'https://jahat.example', authorization: 'Bearer ' + token } })).status, 403);
await panel.evaluate((mcp) => chrome.storage.local.set({ mcp }), { on: true, token, port });
const tool = async (name, args) => { const r = (await rpc('tools/call', { name, arguments: args })).result; assert.ok(!r.isError, r.content[0].text); return JSON.parse(r.content[0].text); };
assert.equal((await tool('get_insights', { username: 'kopi.pagi' })).count, 24); await tool('create_draft', { caption: 'Dari agen' });
await go('posting'); assert.match(await panel.textContent('main'), /Dari agen/); await go('setelan', true); assert.match(await panel.textContent('main'), /terhubung/); ok('MCP membaca insight dan membuat draf');
await go('tagar', true); await go('utama', true);
await panel.emulateMedia({ colorScheme: 'dark' }); await panel.screenshot({ path: OUT + 'utama-gelap.png' });
srv.kill(); await go('setelan'); await panel.click('[data-do=wipe]'); await panel.click('[data-do=wipe]'); await go('insight'); assert.match(await panel.textContent('main'), /Belum ada data/); ok('hapus semua data');
assert.deepEqual(errors, []); ok('tanpa galat di konsol');
await ctx.close();
