import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import * as st from '../extension/lib/stats.js';
const ctx = vm.createContext({});
vm.runInContext(readFileSync(new URL('../extension/content/extract.js', import.meta.url), 'utf8'), ctx);
const X = ctx.KakasExtract;
const plain = (o) => JSON.parse(JSON.stringify(o));

test('kode postingan dan waktu dari ID', () => {
  assert.equal(X.codeToPk('B'), '1');
  assert.equal(X.codeToPk('BA'), '64');
  const t = 1735689600, pk = ((BigInt(t) * 1000n - 1314220021721n) << 23n).toString();
  assert.ok(Math.abs(X.pkToTime(pk) - t) <= 1);
});
test('membaca carousel, story, iklan, dan respons beberapa baris', () => {
  const img = (n, w) => ({ url: `https://x.cdninstagram.com/${n}.jpg`, width: w, height: w });
  const a = { data: { n: { pk: '10_1', code: 'AAAAAAA', media_type: 8, taken_at: 5, user: { username: 'u' }, like_count: 3, carousel_media: [{ pk: 1, image_versions2: { candidates: [img('s', 320), img('m', 640), img('l', 1080)] } }] } } };
  const b = { x: { ad_id: '9', media: { pk: '11', code: 'BBBBBBB', image_versions2: { candidates: [img('q', 640)] } } } };
  const r = plain(X.parse('for (;;);' + JSON.stringify(a) + '\n' + JSON.stringify(b)));
  const m = r.media.find((v) => v.code === 'AAAAAAA');
  assert.match(m.files[0].hd, /l\.jpg/); assert.match(m.files[0].sd, /m\.jpg/);
  assert.equal(m.partial, false); assert.deepEqual(r.ads, ['BBBBBBB']);
});
test('suka yang disembunyikan tidak dihitung sebagai nol', () => {
  const m = X.media({ pk: '1', code: 'x', like_and_view_counts_disabled: true, like_count: 3 });
  assert.equal(m.likes, null);
  assert.equal(st.summary([{ likes: null, comments: null }], null).likes, null);
});
test('selisih follower dan CSV aman', () => {
  const u = (id, x = {}) => ({ id, username: 'u' + id, name: 'N', ...x });
  const d = st.diff({ followers: [u('1'), u('2')], following: [] }, { followers: [u('2'), u('3')], following: [u('3'), u('4')] });
  assert.deepEqual([d.lost, d.gained, d.notBack].map((l) => l.map((x) => x.id)), [['1'], ['3'], ['4']]);
  assert.match(st.csv([{ a: '=1+1', b: 'x"y' }], ['a', 'b']), /'=1\+1,"x""y"/);
  assert.equal(st.csv([{ a: -5 }], ['a']).endsWith('-5'), true);
});
