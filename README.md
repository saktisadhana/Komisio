# Komisio

Komisio membantu ilustrator dan pembeli mengelola komisi dari brief hingga file final. Pembeli melacak progres dan memberi masukan langsung di kanvas. Artis membuat listing dengan pertanyaan sendiri, menata profil dengan gambar dan kode sendiri, lalu mengelola slot dan tahap pengerjaan. Pembayaran memakai QRIS, virtual account, atau transfer langsung ke artis. File final hanya bisa diunduh pemesan setelah pelunasan diverifikasi.

Proyek Akhir Pemrograman Web ET234305 · ITS · Kelompok 10.

Marketplace tayang di [komisio-its.web.app](https://komisio-its.web.app), dengan server, database, dan gambar di Neon. Lihat [panduan Neon + Firebase Hosting](docs/deploy-neon.md). [Studio cloud](https://komisio-its.web.app/awan/) memakai akun terpisah dari Firebase Authentication dan pustaka gambar pribadi di Firestore. Lihat [panduan Firebase dan batas kuota](docs/firebase.md). Bagian berikut menjelaskan demo lokal dengan alur komisi lengkap.

| Bagian | Lokasi |
| --- | --- |
| Frontend · React, React Router, Tailwind CSS, Vite | [frontend/](frontend/) |
| Backend · Express, Prisma, PostgreSQL | [backend/](backend/) |
| Mesin kanvas dan transfer file proyek melalui Wi-Fi | [modern/](modern/) |
| Studio gambar: alat, teks, layer, transformasi, dan ekspor | [Panduan studio](modern/FIGCRAFT-STUDIO.md) |
| Proses bisnis dan ERD | [Alur status](backend/docs/01-proses-bisnis.md) · [ERD](backend/docs/02-erd.md) |
| Presentasi | [Urutan slide dan diagram](docs/presentasi.md) |
| Brief | [Brief dosen](https://docs.google.com/document/d/1DdF6iUL6740VvTgaAowZbFk0TQzlr4uEkerDvEFx090/edit) · [Brief Komisio](https://docs.google.com/document/d/1xvseZA6do93LJ60PzHriUHoalBLSx8DROBAMW4mcwdo/edit) |

## Jalankan demo lokal

Gunakan Node.js 22.12+ dan PostgreSQL. Dari folder `backend`, salin `.env.example` ke `.env`, isi `DATABASE_URL` dan `JWT_SECRET`, lalu jalankan:

```pwsh
npm ci
docker compose up -d
npm run db:deploy
npm run db:seed
```

Tanpa kunci Midtrans, `PEMBAYARAN_SIMULASI="true"` menampilkan QRIS dan virtual account contoh yang bisa disimulasikan. Lihat [pengaturan pembayaran](backend/README.md#pembayaran).

Lewati perintah Docker jika menggunakan PostgreSQL yang sudah berjalan atau database Neon. Jalankan seed hanya di database demo. Seed mengganti tabel aplikasi dengan data contoh dan menyiapkan gambar untuk preview, pembayaran, dan unduhan.

Dari root repositori:

```pwsh
npm ci --prefix frontend
npm run build --prefix frontend
Set-Location backend
npm start
```

Buka [Komisio di localhost](http://localhost:3000). Express menyajikan build React dan API di alamat yang sama. Untuk pengembangan dengan hot reload, jalankan `npm run dev --prefix frontend` dari root sambil backend berjalan. Vite meneruskan permintaan `/api` ke backend.

| Akun demo | Email | Peran |
| --- | --- | --- |
| Rina Ilustrasi | rina@komisio.test | Artis dengan satu slot kosong |
| Bima Art | bima@komisio.test | Artis dengan slot penuh |
| Andi Pratama | andi@komisio.test | Pembeli |
| Dewi Anggraini | dewi@komisio.test | Pembeli |
| Sari Lestari | sari@komisio.test | Pembeli |
| Admin Komisio | admin@komisio.test | Admin |

Kata sandi akun demo adalah `password123`. Gunakan tab atau profil browser terpisah untuk beralih antarperan. Akun lain masuk lewat Firebase, dengan verifikasi email dan atur ulang sandi.

## Cakupan tugas

| Ketentuan | Implementasi |
| --- | --- |
| Proses bisnis | Delapan status dan empat tahap pengerjaan. Artis menerima atau menolak. Pembeli menyetujui atau meminta revisi. Tenggat DP dan review diperiksa sebelum tindakan terkait. |
| Basis data | Delapan belas tabel. Order → ProgressUpdate untuk riwayat WIP. Order ↔ AddOn lewat OrderAddOn untuk rincian tambahan. ERD, migrasi, dan seed ada di backend. |
| Aturan dan transaksi | Perpindahan status, kapasitas slot, kuota revisi, nomor referensi unik, dan pencegahan aksi ganda diperiksa backend. Terima, setujui, batalkan, dan verifikasi pelunasan mencatat log di transaksi yang sama. Harga dan ketentuan paket disalin saat dipesan. |
| Listing dan brief | Artis menyusun pertanyaan (teks, pilihan, unggah gambar). Pertanyaan dan jawaban disalin ke pesanan, jadi perubahan listing tidak mengubah pesanan lama. Gambar referensi hanya bisa dibuka pembeli dan artis pesanan itu. |
| Pembayaran | QRIS dan virtual account lewat Midtrans terverifikasi otomatis. Transfer langsung ke QRIS atau rekening artis diperiksa manual. Keduanya memakai transaksi pelunasan yang sama. |
| Profil artis | Sampul, galeri, warna, serta HTML, CSS, dan JavaScript sendiri. Kode berjalan di iframe `sandbox` tanpa akses ke sesi, halaman Komisio, atau jaringan. |
| Akun | Satu akun Firebase untuk marketplace dan studio cloud. Email harus terverifikasi. Server memeriksa token Firebase dan membaca status akun di setiap permintaan, jadi akun yang ditutup langsung kehilangan akses. |
| Notifikasi | Setiap perubahan pesanan, pesan, ulasan, dan laporan masuk ke Notifikasi, dan ke perangkat kalau dinyalakan. Pengingat dikirim sebelum batas DP dan batas review habis. |
| Percakapan dan ulasan | Pembeli dan artis berkirim pesan di halaman pesanan. Pembeli menilai artis setelah pesanan selesai. Rata-ratanya tampil di listing dan profil. |
| Admin | Menjawab laporan, menutup akun, menurunkan listing, menyembunyikan ulasan, membatalkan pesanan, dan mencatat pengembalian dana. Setiap tindakan butuh alasan dan tercatat. |
| API Express | Order mendukung buat, baca, ubah pengajuan, dan batalkan. Paket, tambahan, dan gaya mendukung CRUD. Daftar pesanan punya pencarian, filter, sortir, serta pagination. Pilihan formulir berasal dari `GET /api/options`. |
| Frontend | React Router untuk galeri, profil artis, login, daftar/detail, form pesanan, katalog artis, studio, dan rekap. Komponen menggunakan props, state, effect, dan Fetch API. Layar menangani data kosong, loading, dan kegagalan API. |
| Monitoring | Ringkasan dari seluruh hasil filter di PostgreSQL, meliputi status, tahap, gaya, keterlambatan, durasi, slot, dan pembayaran. Ringkasan diperbarui setiap 8 detik saat tab aktif. |

Menghapus pengajuan mengubah status menjadi Dibatalkan agar log tetap tersedia. File WIP, bukti, dan final diakses melalui API dengan autentikasi. Draf layer kanvas tersimpan di browser. Progres dan kontribusi yang dikirim masuk ke pesanan di backend.

## Pengujian

Jalankan pada database demo yang baru di-seed, dengan API dan UI berjalan. Uji ini membuat satu listing, lalu memesan dan menyelesaikannya. Backend harus berjalan dengan `PEMBAYARAN_SIMULASI=true` dan tanpa `MIDTRANS_SERVER_KEY`.

```pwsh
npm ci --prefix modern
node modern/bundle.cjs
$env:KOMISIO_URL = 'http://localhost:3000'
$env:KOMISIO_EVIDENCE = Join-Path (Get-Location) 'docs/screens'
node frontend/check-flow.cjs
```

Skenario mencakup pembuatan listing, pencarian, brief dengan gambar referensi, QRIS dan virtual account mode latihan, transfer manual, profil dengan kode sendiri, pesanan dengan Background sampai unduh file final, kontribusi pemesan di studio, slot penuh, revisi melebihi kuota, persetujuan berulang, penolakan unduh sebelum lunas, dan rekap yang dihitung dari beberapa halaman. Uji memakai Chrome yang terpasang. Lihat juga [skenario seed backend](backend/README.md#pesanan-seed-untuk-skenario-uji).

Aturan akun, admin, percakapan, ulasan, laporan, dan notifikasi diuji di server dengan `npx tsx check-akun.ts` dari folder `backend`, dan di browser dengan [check-akun.cjs](docs/firebase.md#login-marketplace).

| Skenario yang diperiksa | Bukti |
| --- | --- |
| Pembeli mengirim brief dengan tambahan. Artis menggambar dan mengirim progres. Pembeli menambahkan layer masukan. | [Form pesanan](docs/screens/01-brief-mobile.png) · [Kanvas artis](docs/screens/02-studio-artis.png) · [Kanvas pembeli](docs/screens/03-studio-pemesan.png) |
| Tahap disetujui satu per satu. Percobaan unduh sebelum pelunasan menghasilkan 403. Setelah pembayaran diverifikasi, file berhasil diunduh dan slot kembali. | [Tinjauan lineart](docs/screens/04-review-mobile.png) · [Pesanan selesai](docs/screens/05-selesai.png) |
| Bima menolak menerima pesanan karena slot penuh. Status dan slot tetap. Kuota habis dan persetujuan ganda menghasilkan 409. | [Penolakan slot penuh](docs/screens/06-slot-penuh.png) · [Pemeriksaan API](frontend/check-flow.cjs) |
| Jumlah dan rincian status pada dashboard sama dengan gabungan semua halaman pesanan dengan filter Anime. | [Rekap terfilter](docs/screens/07-dashboard-filter.png) · [Pemeriksaan pagination](frontend/check-flow.cjs) |

## Kontribusi

| Anggota | Bagian terdokumentasi |
| --- | --- |
| Naoval | Rancangan sistem dan database, ERD, Prisma schema, migrasi, seed, struktur backend dan draf kontrak API |
| Nasar | Autentikasi JWT, otorisasi, bisnis pesanan dan pembayaran, transaksi serta log |
| Sakti dan Dappa | Frontend, API pendukung, dashboard, pengujian dan dokumentasi. Pembagian individu perlu dikonfirmasi tim sebelum pengumpulan. |

Ilustrasi contoh bersumber dari aset prototipe Komisio. Gambar bukti pembayaran di seed dibuat khusus untuk demo.
