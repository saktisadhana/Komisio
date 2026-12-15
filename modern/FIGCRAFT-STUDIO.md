# Studio gambar Komisio

Pengembangan pada cabang `dappa/studio-gambar`, berdasarkan Komisio `fe0ebaa`.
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
| Coret di atas gambar | Tombol di panel layer membuat layer kosong paling atas; petunjuk menjelaskan saat layer aktif berada di bawah gambar lain |
| Warna layar | Pipet layar lewat EyeDropper pada browser yang mendukung, serta salin kode HEX; pembatalan tidak mengganti warna |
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

### Coretan tertutup gambar impor

Gambar PNG/JPG/WebP diimpor ke layer teratas dan langsung dipilih. Kamu bisa
menggambar pada layer tersebut. Jika kemudian memilih layer di bawahnya,
latar putih gambar impor dapat menutupi goresan. Ini mengikuti urutan layer.

Untuk mencoret tanpa mengubah gambar asli, pilih **Coret di atas gambar** di
panel Susunan layer. Studio menambahkan layer kosong paling atas, memilih kuas,
dan menutup panel HP agar bisa langsung menggambar. Semua layer lama tetap ada.
Tindakan dapat dibatalkan dengan Undo dan mengikuti batas 12 layer. Pada batas
tersebut, pilih layer teratas yang dapat diedit. Mode pemesan tetap menggunakan
layer masukan terpisah yang sudah ada.

Petunjuk ditampilkan ketika ada layer bergambar yang terlihat di atas layer aktif.
Studio tidak otomatis memindahkan layer yang sedang kamu kerjakan.

### Mengambil dan menyalin warna

- Pipet **K** mengambil warna pada kanvas, lalu kembali ke kuas.
- **Ambil warna layar** tersedia di Properti warna. Klik,
  lalu pilih warna di layar (termasuk di luar jendela web); Esc membatalkan.
  Fitur memerlukan browser dengan EyeDropper dan konteks aman seperti HTTPS
  atau localhost. Jika tidak didukung, pipet kanvas tetap tersedia.
  Lihat [MDN EyeDropper](https://developer.mozilla.org/en-US/docs/Web/API/EyeDropper_API).
- **Salin HEX** menyalin kode warna aktif. Jika izin clipboard tidak tersedia,
  kode dipilih di panel Properti untuk disalin lewat Ctrl+C/menu Salin.

Pemilihan warna tidak mengubah piksel karya atau menambahkan langkah Undo.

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
| `paint.js` | Integrasi alat baru, metadata layer teks, posisi panel responsif, impor dan ekspor |
| `paint.css` | Tata letak workspace dan kontrol desktop/ponsel |
| `transfer.js` | Simpan/baca metadata teks opsional dalam arsip `.komisio` dengan validasi |
| `transform.js` | Pembalikan vertikal dan label kontrol yang dapat diakses |
| `check-studio.cjs` | Uji browser untuk fitur baru dan integrasi React |

## Pengujian

Dengan Chrome terpasang dan bundle telah dibuat:

```powershell
node modern/check-studio.cjs
node modern/check-colors.cjs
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

`check-colors.cjs` memeriksa alpha-lock pada layer kosong, batas alpha saat
mewarnai, pemilihan warna layar (hasil disimulasikan), pembatalan, error, browser
tanpa dukungan EyeDropper, salin HEX dan alternatif saat clipboard ditolak.
Pemilihan piksel lewat UI sistem masih perlu dicoba manual. Uji juga memastikan
warna yang dipilih tidak mengubah piksel karya dan tata letak tetap sesuai layar.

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
