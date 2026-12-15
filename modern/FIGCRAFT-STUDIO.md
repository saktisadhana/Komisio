# Studio gambar Komisio

Pengembangan pada cabang `codex/dappa-studio`, berdasarkan Komisio `fe0ebaa`.
Ruang lingkup yang disepakati: studio gambar untuk komisi, dengan tata letak
mengacu pada [Figcraft](https://github.com/storytold/figcraft). Implementasi
tambahan dibuat untuk mesin Canvas 2D Komisio yang sudah ada.

## Fitur yang dapat digunakan

| Bagian | Perilaku |
| --- | --- |
| Kuas dan pena | Kuas, pensil, pena tinta, airbrush, penghapus, stabilisasi, tekanan pena, dan simetri dari studio sebelumnya |
| Bentuk | Persegi, elips, segitiga, bintang, serta garis; pilihan garis tepi, isi, atau keduanya untuk bentuk tertutup; Shift menjaga proporsi |
| Teks | Beberapa baris, empat pilihan keluarga font, ukuran 8–320 px, warna, tebal/miring, perataan, dan posisi X/Y; klik pratinjau untuk mengatur posisi |
| Layer | Pilih, tambah, urutkan, duplikat, hapus, ubah nama, tampil/sembunyi, opasitas, blend mode, kunci dan kunci transparansi |
| Seleksi dan transformasi | Pilih area persegi atau seluruh layer, geser, skala, rotasi, balik horizontal/vertikal, serta pertahankan salinan |
| Impor | PNG, JPG, WebP sebagai layer baru, proporsi dipertahankan; file gambar maksimal 20 MB |
| Ekspor gambar | PNG/JPG/WebP pada 1× atau 2×; latar transparan untuk PNG/WebP; hanya layer terlihat, tanpa overlay masukan pembeli |
| Proyek berlayer | Simpan/buka `.komisio` lewat menu Perangkat; teks tetap bisa diedit pada studio versi ini |
| Reset kanvas | Ikon tong sampah di toolbar bawah atau tombol Reset kanvas pada panel layer; konfirmasi sebelum menghapus semua layer lokal, dengan Undo/Redo selama sesi terbuka |
| Referensi gambar | Panel terpisah dengan maksimal 6 acuan, zoom, geser gambar/panel, hitam-putih, dan penyimpanan lokal; acuan tidak masuk ke layer atau ekspor |
| Penyimpanan | Draf lokal IndexedDB; penyimpanan cloud manual menggunakan integrasi sebelumnya |
| Antarmuka | Desktop: layer di kiri, properti di kanan, toolbar mengambang; tablet/HP: panel gabungan dan toolbar yang bisa digeser |
| Ruang kreatif Atelier | Identitas Komisio, sambutan pada kanvas baru, thumbnail dokumen, deskripsi dan pratinjau alat, ukuran kuas cepat, empat palet tematik, tooltip pintasan, dan tombol tema terang/gelap |

Teks artis disimpan sebagai metadata dan bitmap. Dengan begitu, studio lama
tetap dapat membuka gambarnya. Menggambar atau menerapkan transformasi pada
layer teks mengubahnya menjadi bitmap; Undo mengembalikan metadata teks.
Teks yang dibuat pembeli digabung ke layer masukan pembeli sehingga gambar
asli artis tetap terpisah.

**Bersihkan layer** hanya mengosongkan layer aktif, termasuk metadata teksnya.
**Reset kanvas** mengganti semua layer pada kanvas aktif dengan satu layer kosong,
termasuk layer yang tersembunyi atau terkunci. Aksi ini tidak menghapus file
proyek di disk atau progres yang sudah dikirim. Pada mode pembeli tombolnya
bernama **Hapus semua coretan** dan hanya mengosongkan masukan pembeli; preview
karya artis tetap ada. Reset mengikuti aturan simpan draf yang sama; cloud
tetap memerlukan tombol Simpan cloud. Undo reset tersedia selama sesi studio
masih terbuka, bukan setelah reload.

### Memakai kunci transparansi

Matikan kunci transparansi pada layer kosong, gambar warna dasar terlebih dahulu,
lalu aktifkan untuk mengecat ulang piksel yang sudah terisi. Layer kosong yang
dikunci transparansinya akan menampilkan petunjuk dan tombol untuk mematikannya;
percobaan menggambar pada kondisi itu tidak menambah langkah Undo kosong.
Kunci layer, layer tersembunyi, dan opasitas 0 juga dapat mencegah goresan terlihat.

### Panel referensi

Pilih **Buka referensi** di panel Properti, atau ikon gambar bertumpuk pada toolbar
(geser toolbar di HP bila belum terlihat). Pilih **Tambah referensi**, lalu unggah
PNG/JPG/WebP. Maksimal 6 gambar per kanvas dan 20 MB per file sumber. Acuan dibuat
menjadi pratinjau maksimal 1200 px, sehingga berkas asli tidak diubah.

Geser judul panel untuk memindahkannya, gunakan Zoom dan seret gambar untuk melihat
detail, lalu **Pas** untuk mengembalikan tampilan. Hitam-putih membantu memeriksa
terang/gelap. Referensi disimpan di IndexedDB per kanvas. Referensi tidak ikut
ekspor gambar, file `.komisio`, transfer layer, maupun simpan cloud; ini adalah
alat bantu lokal pada perangkat tersebut. Hapus referensi tidak menghapus karya.

## Menjalankan

Dari root repositori:

```powershell
npm ci --prefix modern
node modern/bundle.cjs
npm ci --prefix frontend
npm run dev --prefix frontend
```

Buka `/studio` di alamat yang dicetak Vite. Kanvas bebas tidak memerlukan
backend; studio pesanan memerlukan backend dan akun sesuai petunjuk README.
Versi prototipe mandiri juga tersedia setelah build di `modern/Komisio.html#bebas`.

## Pintasan

| Tombol | Alat atau tindakan |
| --- | --- |
| B, P, I, A | Kuas, pensil, pena, airbrush |
| E, F, K | Penghapus, isi warna, pipet |
| R, O, U, S | Persegi, elips, segitiga, bintang |
| T | Teks; klik posisi pada kanvas untuk menambahkan |
| V | Seleksi dan transformasi |
| H atau Spasi + seret | Geser kanvas |
| Ctrl/Command + Z | Undo |
| Ctrl/Command + Shift + Z atau Ctrl + Y | Redo |
| [ dan ] | Ukuran kuas |
| G, Escape | Mode fokus, keluar |
| ? | Panduan pintasan |

## Perubahan kode

| File | Perubahan |
| --- | --- |
| `editor-tools.js` | Render dan validasi teks, editor teks, geometri bentuk, ekspor gambar, panduan pintasan |
| `atelier.js` | Palet tematik, deskripsi alat, pratinjau alat aktif, dan tooltip yang mengikuti hover/fokus |
| `references.js` | Impor, tampilan, interaksi, pembatasan, dan penyimpanan referensi lokal yang terpisah dari karya |
| `paint.js` | Integrasi alat baru, metadata layer teks, posisi panel responsif, impor dan ekspor |
| `paint.css` | Tata letak workspace dan kontrol desktop/ponsel |
| `transfer.js` | Simpan/baca metadata teks opsional dalam arsip `.komisio` dengan validasi |
| `transform.js` | Pembalikan vertikal dan label kontrol yang dapat diakses |
| `check-studio.cjs` | Uji browser untuk fitur baru dan integrasi React |

## Pengujian

Dengan Chrome terpasang dan bundle telah dibuat:

```powershell
node modern/check-studio.cjs
node modern/check-reference.cjs
node modern/check-paint.cjs
node modern/check-devices.cjs
node modern/check-site.cjs
```

Untuk menjalankan suite baru terhadap route studio React yang sudah menyala:

```powershell
$env:KOMISIO_STUDIO_URL = 'http://127.0.0.1:5178/studio'
node modern/check-studio.cjs
```

Sesuaikan port dengan server Vite. Suite baru memeriksa perubahan piksel,
undo/redo, teks yang dipulihkan setelah reload, pembatalan edit, signature dan
dimensi ekspor, transparansi, impor, roundtrip `.komisio`, transformasi, serta
tampilan 1440, 1100, 820, 390, 360, dan 844 piksel. Bukti disimpan secara lokal
di `.studio-evidence/`, atau direktori `STUDIO_EVIDENCE` jika diatur.

Suite juga memeriksa bahwa tombol mulai dan pergantian tema tidak mengubah
piksel karya, pilihan palet dipulihkan setelah reload, ukuran cepat mengubah
kuas, dan sambutan kanvas baru tetap berada di dalam kertas pada tampilan HP.
Pengujian tekanan pena memakai input kode warna agar tidak bergantung pada
warna tertentu dalam palet bawaan.

`check-reference.cjs` memeriksa petunjuk alpha-lock kosong, batas alpha saat
mewarnai, impor referensi, pan/zoom, hitam-putih, perpindahan panel, pemulihan
setelah reload, penolakan file salah, batas jumlah, hapus referensi, serta batas
panel pada layar kecil. Pengujian membandingkan piksel kanvas dan hasil ekspor
untuk memastikan acuan tidak masuk ke karya.

## Batasan

- Kanvas tetap 1600 × 1200 px, maksimal 12 layer dan 12 langkah undo.
- Bentuk dan kuas adalah raster. Ini belum menyediakan model objek vektor,
  auto-layout, komponen, prototipe, kolaborasi langsung, atau impor `.fig` Figcraft.
- Ekspor 2× memperbesar piksel; tidak menambah detail atau resolusi asli gambar.
- Cloud tetap mengikuti batas ukuran proyek dan cooldown yang sudah ada.
- Uji pena memakai simulasi browser; tekanan, palm rejection, dan latensi
  pada perangkat fisik perlu dicoba oleh pengguna.
- Uji alur lokal tidak membuktikan keberhasilan pengiriman progres ke server
  produksi atau penyimpanan Firebase pada akun sungguhan.

Nama dan aset merek Figcraft tidak disalin. Acuan digunakan untuk struktur
workspace; fitur tambahan ini tidak menyalin implementasi Rust Figcraft.
