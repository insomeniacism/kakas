# Kakas

Extension Chrome gratis dan open source berisi alat bantu untuk Instagram di desktop. Tanpa server, tanpa akun, tanpa versi berbayar.

Kakas bukan produk Instagram atau Meta, dan tidak berafiliasi dengan keduanya.

## Pasang

1. Unduh dan ekstrak proyek ini.
2. Buka `chrome://extensions`, nyalakan **Developer mode**.
3. Klik **Load unpacked**, pilih folder `extension`.
4. Muat ulang tab Instagram, lalu klik ikon Kakas untuk membuka panel.

Butuh Chrome 116 atau lebih baru. Matikan extension Instagram lain agar tidak bentrok.

## Fitur

| Fitur | Cara kerja |
|---|---|
| Unduh foto, video, carousel, story | Arahkan kursor ke media, klik **Unduh** |
| Mode hantu story dan pesan | Menahan sinyal "sudah dilihat" di browser |
| Tema gelap, kontrol video, angka notifikasi | Diatur di panel |
| Insight dan CSV | Dari postingan yang dimuat saat Anda membuka profil |
| Pelacak follower | Membandingkan dua pemindaian akun Anda |
| Template pesan, tagar, koleksi | Disimpan lokal |
| Asisten posting | Draf dan pengingat. Anda sendiri yang menekan Bagikan |
| Sembunyikan iklan di feed | Eksperimental |
| MCP | Agen AI lokal membaca data dan membuat draf caption |

Kakas sengaja tidak punya auto-follow, auto-like, atau kirim pesan otomatis.

## Risiko

Kakas memakai web Instagram secara tidak resmi. Hal ini bisa melanggar ketentuan Instagram, dan risikonya Anda tanggung sendiri. Pindai follower seperlunya. Unduh dan unggah ulang hanya konten yang berhak Anda pakai.

Mode hantu bergantung pada nama sinyal yang bisa berubah kapan saja. Pantau angka "Sinyal ditahan" di panel.

## Hubungkan agen AI (MCP)

Butuh Node.js 18+. Di panel buka **Setelan**, nyalakan **Hubungkan agen AI**, lalu salin konfigurasinya ke aplikasi AI Anda dan sesuaikan lokasi `mcp/server.mjs`. Server hanya mendengarkan di `127.0.0.1` dan memerlukan token. Data yang dibaca agen dikirim ke penyedia AI yang Anda pakai.

## Privasi

Data disimpan di browser Anda dan bisa dihapus lewat **Setelan**. Kakas tidak mengirim data ke pihak lain, kecuali Anda menyalakan MCP.

## Pengembangan

Tidak ada langkah build.

```sh
npm install
npx playwright install chromium
npm test          # uji unit
npm run test:e2e  # uji di Chromium dengan Instagram tiruan
```

- `extension/page/hook.js`: mode hantu dan pembacaan respons
- `extension/content/`: tombol di halaman dan pengolah data
- `extension/panel/`: panel samping
- `extension/background/`: unduhan, pengingat, jembatan MCP
- `mcp/server.mjs`: server MCP

Lisensi MIT.
