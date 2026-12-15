# Komisio

**Laporan Proyek Akhir Pemrograman Web ET234305**

Institut Teknologi Sepuluh Nopember · Kelompok 10

| Nama | NRP | Nama dalam pembagian tugas |
| --- | --- | --- |
| Naoval James Osamah | 5027251092 | Naoval |
| Bambang Nasarillah K | 5027251110 | Nasar |
| Putu Putra Sakti Sadhana | 5027251101 | Sakti |
| Daffa Rifqi As Shidiq | 5027251038 | Dappa |

Komisio adalah aplikasi web untuk mengelola pesanan komisi gambar dari pengajuan brief sampai penyerahan file final. Pembeli mengikuti progres, memberi masukan, dan menyetujui setiap tahap. Artis mengelola listing, slot, pengerjaan, serta pembayaran dalam satu aplikasi.

[Website Komisio](https://komisio-its.web.app) · [Studio gambar](https://komisio-its.web.app/studio) · [Studio cloud](https://komisio-its.web.app/awan/) · [Repositori](https://github.com/saktisadhana/Komisio)

## Daftar isi

1. [Analisis masalah dan kebutuhan](#1-analisis-masalah-dan-kebutuhan)
2. [Proses bisnis](#2-proses-bisnis)
3. [Arsitektur dan teknologi](#3-arsitektur-dan-teknologi)
4. [Rancangan database dan ERD](#4-rancangan-database-dan-erd)
5. [Aturan bisnis dan transaksi](#5-aturan-bisnis-dan-transaksi)
6. [Implementasi API dan frontend](#6-implementasi-api-dan-frontend)
7. [Dashboard monitoring](#7-dashboard-monitoring)
8. [Cara menjalankan aplikasi](#8-cara-menjalankan-aplikasi)
9. [Pengujian dan bukti](#9-pengujian-dan-bukti)
10. [Tangkapan layar](#10-tangkapan-layar)
11. [Kontribusi anggota](#11-kontribusi-anggota)
12. [Batasan implementasi](#12-batasan-implementasi)

## 1. Analisis masalah dan kebutuhan

### Latar belakang

Pemesanan ilustrasi melalui percakapan terpisah membuat brief, gambar progres, catatan revisi, dan bukti pembayaran sulit ditelusuri sebagai satu riwayat. Pembeli perlu mengetahui tahap pengerjaan dan tindakan berikutnya. Artis perlu membatasi pesanan sesuai kapasitas serta memastikan revisi dan pembayaran mengikuti ketentuan yang disepakati.

Komisio menyatukan brief, progres, revisi, dan pembayaran dalam satu pesanan. Persetujuan pembeli menentukan perpindahan tahap. Backend memeriksa slot, kuota revisi, pembayaran, dan hak akses file. [Rancangan produk](PRODUCT.md) menjadi dasar kebutuhan aplikasi.

### Pengguna dan kebutuhan

| Pengguna | Kebutuhan utama | Dukungan aplikasi |
| --- | --- | --- |
| Pembeli (`BUYER`) | Memilih ilustrator, menyampaikan brief, memantau progres, dan menerima hasil | Pencarian listing, formulir pesanan, detail progres, review, pembayaran, dan unduhan final |
| Artis (`ARTIS`) | Menawarkan jasa, mengendalikan kapasitas, dan mengelola pengerjaan | Pengelolaan listing/profil, slot, penerimaan pesanan, studio, unggahan progres, dan verifikasi transfer manual |
| Pengelola (`ADMIN`) | Menindaklanjuti laporan dan mencatat tindakan moderasi | Panel laporan, akun, listing, pembatalan, catatan pengembalian dana, dan log admin |

### Tujuan dan ruang lingkup

Komisio mencatat alur komisi dari brief sampai file final. Ruang lingkupnya meliputi pengajuan, keputusan artis, DP, empat tahap pengerjaan, revisi, pelunasan, dan penyerahan hasil. Marketplace, percakapan, ulasan, notifikasi, moderasi, dan studio cloud mendukung alur tersebut.

Satu pesanan melibatkan satu pembeli dan satu artis. Aplikasi mencatat pembayaran dan pengembalian dana. Pencairan dana gateway serta transfer pengembalian berlangsung di luar aplikasi.

## 2. Proses bisnis

Pesanan memiliki dua atribut berbeda: **status** menunjukkan kondisi pesanan, sedangkan **tahap** menunjukkan kemajuan gambar. Tahapnya adalah `SKETSA → LINEART → PEWARNAAN → FINAL`.

```mermaid
stateDiagram-v2
    [*] --> DIAJUKAN
    DIAJUKAN --> MENUNGGU_DP: Artis menerima, slot tersedia
    DIAJUKAN --> DITOLAK: Artis menolak
    DIAJUKAN --> DIBATALKAN: Pembeli membatalkan
    MENUNGGU_DP --> DIKERJAKAN: DP terverifikasi
    MENUNGGU_DP --> DIBATALKAN: Artis membatalkan setelah tenggat dan syarat terpenuhi
    DIKERJAKAN --> MENUNGGU_REVIEW: Artis mengirim progres
    DIKERJAKAN --> DIBATALKAN: Pembeli membatalkan saat sketsa
    MENUNGGU_REVIEW --> DIKERJAKAN: Revisi, tahap tetap
    MENUNGGU_REVIEW --> DIKERJAKAN: Setuju, lanjut tahap sebelum final
    MENUNGGU_REVIEW --> MENUNGGU_PELUNASAN: Final disetujui
    MENUNGGU_PELUNASAN --> SELESAI: Pelunasan terverifikasi
    SELESAI --> [*]
    DITOLAK --> [*]
    DIBATALKAN --> [*]
```

Diagram menunjukkan alur utama pembeli–artis. Pembatalan administratif ditangani terpisah melalui panel admin.

| Status | Tindakan utama yang diizinkan |
| --- | --- |
| `DIAJUKAN` | Artis menerima/menolak; pembeli mengubah atau membatalkan pengajuan |
| `MENUNGGU_DP` | Pembeli membayar DP; transfer manual diperiksa artis, pembayaran gateway diverifikasi melalui integrasi |
| `DIKERJAKAN` | Artis menggambar dan mengunggah progres; pembeli dapat membatalkan pada tahap sketsa dengan DP hangus |
| `MENUNGGU_REVIEW` | Pembeli menyetujui atau meminta revisi sesuai kuota; artis dapat menyetujui setelah tenggat review lewat |
| `MENUNGGU_PELUNASAN` | Pembeli melunasi; verifikasi pembayaran menentukan penyelesaian pesanan |
| `SELESAI` | Pembeli pemilik pesanan dapat mengunduh file final dan memberi ulasan |
| `DITOLAK` | Alur pengerjaan berakhir karena pengajuan ditolak |
| `DIBATALKAN` | Alur pengerjaan berakhir karena pembatalan |

Percabangan keputusan utama terjadi ketika artis menerima/menolak dan pembeli menyetujui/meminta revisi. Tenggat DP adalah dua hari setelah diterima; tenggat review tiga hari setelah progres diunggah. Lewatnya tenggat tidak langsung mengubah status: server memeriksa syarat saat tindakan dilakukan. Dokumentasi lengkap: [proses bisnis](backend/docs/01-proses-bisnis.md) dan [aturan implementasi](backend/docs/04-backend-business-logic.md).

## 3. Arsitektur dan teknologi

| Lapisan | Teknologi | Peran |
| --- | --- | --- |
| Frontend | React, React Router, Tailwind CSS, Vite | Halaman, navigasi, formulir, dan komunikasi API |
| Backend | Express dan TypeScript | Autentikasi sesi, otorisasi, validasi, dan aturan bisnis |
| Akses data | Prisma | Query, migrasi, dan transaksi PostgreSQL |
| Database | PostgreSQL lokal atau Neon Postgres | Data akun, katalog, pesanan, pembayaran, dan log |
| Identitas pengguna | Firebase Authentication dan JWT Komisio | Login akun Firebase lalu pertukaran token menjadi sesi API |
| Berkas marketplace | Folder `uploads/` lokal atau Neon Object Storage | Referensi, progres, bukti, dan file final |
| Pembayaran | Transfer manual dan integrasi Midtrans | Verifikasi manual atau tagihan QRIS/virtual account sesuai konfigurasi |
| Notifikasi | Notifikasi aplikasi, Web Push, dan integrasi Brevo | Pemberitahuan pesanan; pengiriman perangkat dan email bergantung pada konfigurasi |
| Studio cloud | Firebase Authentication dan Firestore | Pustaka proyek gambar pribadi |
| Hosting online | Firebase Hosting dan Neon Functions | Penyajian halaman dan API marketplace |

```mermaid
flowchart LR
    Browser[Browser pembeli dan artis] --> UI[React dan React Router]
    UI --> Auth[Firebase Authentication]
    Auth -. ID token .-> UI
    UI --> API[Express API dan JWT Komisio]
    API --> Prisma[Prisma]
    Prisma --> DB[(PostgreSQL)]
    API --> Files[Penyimpanan berkas]
    API --> Gateway[Midtrans jika dikonfigurasi]
    UI --> Cloud[Studio cloud]
    Cloud --> Firestore[(Firestore)]
```

Pada versi lokal, Express menyajikan frontend dan API pada satu alamat. Pada versi online, Firebase Hosting menyajikan frontend, Neon menjalankan API dan PostgreSQL, sedangkan Firestore menyimpan proyek gambar pribadi.

### Struktur repositori

```text
Komisio/
├── frontend/                  # React, halaman, komponen, dan uji browser
│   └── src/
├── backend/
│   ├── src/                   # Router, controller, service, dan middleware
│   ├── prisma/
│   │   ├── schema.prisma
│   │   ├── migrations/
│   │   └── seed.ts
│   └── docs/                  # Proses bisnis, ERD, API, dan penjelasan backend
├── modern/                    # Mesin studio gambar dan proses bundle
├── docs/                      # Deployment, presentasi, dan screenshot
└── README.md
```

## 4. Rancangan database dan ERD

Database memiliki **18 model relasional** yang didefinisikan dalam [schema Prisma](backend/prisma/schema.prisma).

| Kelompok | Tabel | Fungsi |
| --- | --- | --- |
| Akun dan profil | `User`, `ProfilArtis`, `MetodeBayar` | Identitas, peran, slot, profil, dan tujuan transfer artis |
| Katalog | `Paket`, `AddOn`, `Kategori` | Listing jasa, tambahan, dan gaya gambar |
| Pesanan | `Order`, `OrderAddOn`, `ProgressUpdate` | Transaksi komisi, rincian tambahan, dan riwayat progres |
| Pembayaran dan riwayat | `Pembayaran`, `LogAktivitas`, `Pengembalian` | Pembayaran, jejak aksi, dan catatan dana kembali |
| Interaksi | `Pesan`, `Ulasan` | Percakapan pesanan dan penilaian hasil |
| Notifikasi dan moderasi | `Notifikasi`, `LanggananPush`, `Laporan`, `LogAdmin` | Pemberitahuan, perangkat, laporan pengguna, dan jejak tindakan admin |

### ERD ringkas

```mermaid
erDiagram
    User ||--o| ProfilArtis : memiliki
    User ||--o{ MetodeBayar : menyediakan
    User ||--o{ Paket : menawarkan
    User ||--o{ AddOn : menawarkan
    Kategori |o--o{ Paket : mengelompokkan
    User ||--o{ Order : membeli
    User ||--o{ Order : mengerjakan
    Paket ||--o{ Order : dipilih
    Kategori ||--o{ Order : mengelompokkan
    Order ||--o{ OrderAddOn : memuat
    AddOn ||--o{ OrderAddOn : digunakan
    Order ||--o{ ProgressUpdate : memiliki
    Order ||--o{ Pembayaran : dibayar
    Order ||--o{ LogAktivitas : dicatat
    User ||--o{ LogAktivitas : melakukan
    Order ||--o{ Pesan : memiliki
    User ||--o{ Pesan : mengirim
    Order ||--o| Ulasan : dinilai
    User ||--o{ Ulasan : menerima
    Order ||--o{ Pengembalian : memiliki
    User ||--o{ Pengembalian : mencatat
    User ||--o{ Notifikasi : menerima
    User ||--o{ LanggananPush : mendaftarkan
    User ||--o{ Laporan : mengirim
    User ||--o{ LogAdmin : melakukan
```

Diagram ringkas menampilkan seluruh entitas dan relasi utamanya. Atribut, primary key, foreign key, dan penjelasan desain tersedia pada [ERD terperinci](backend/docs/02-erd.md) serta schema Prisma.

Relasi **induk–detail** diwujudkan oleh `Order → ProgressUpdate`: satu pesanan memiliki banyak unggahan progres. Relasi **many-to-many** diwujudkan oleh `Order ↔ AddOn` melalui `OrderAddOn`. Tabel penghubung menyimpan jumlah dan harga tambahan saat dipesan, dengan primary key gabungan `(orderId, addOnId)`.

Harga, persentase DP, kuota revisi, target hari, dan hak pakai disalin ke pesanan saat dibuat agar perubahan listing tidak mengubah kesepakatan pesanan lama. Kolom uang menggunakan `Decimal`; nomor referensi pembayaran memiliki batasan unik. Migrasi ada di [folder migrations](backend/prisma/migrations/), sedangkan data demo disiapkan melalui [seed](backend/prisma/seed.ts).

## 5. Aturan bisnis dan transaksi

| Aturan | Penerapan backend | Contoh penolakan |
| --- | --- | --- |
| Perpindahan status harus sah | Aksi memeriksa status dan kepemilikan pesanan | Menyetujui pesanan yang belum masuk review menghasilkan `409` |
| Batas berdasarkan data tersimpan | Kapasitas slot dan kuota revisi diperiksa dari database | Slot penuh atau kuota revisi habis menghasilkan `409` |
| Aksi ganda harus dicegah | Update bersyarat di dalam transaksi | Persetujuan kedua ditolak tanpa menaikkan tahap lagi |
| File final harus terlindungi | Unduhan memeriksa pembeli pemilik dan status `SELESAI` | Unduhan sebelum lunas menghasilkan `403` |
| Pembayaran harus konsisten | Nominal dihitung server dan nomor referensi unik | Referensi yang telah dipakai tidak diterima lagi |

### Aksi yang mengubah beberapa record

| Transaksi | Perubahan yang dijalankan bersama |
| --- | --- |
| T1: menerima pesanan | Tambah slot secara bersyarat, ubah `DIAJUKAN` menjadi `MENUNGGU_DP`, isi tenggat DP, dan catat log |
| T2: menyetujui progres | Tandai progres disetujui, naikkan tahap atau masuk pelunasan, dan catat log |
| T3: memverifikasi pelunasan | Tandai pembayaran terverifikasi, ubah pesanan menjadi `SELESAI`, kembalikan slot, dan catat log |
| Pembatalan | Ubah status, kembalikan slot bila sebelumnya terpakai, dan catat log |

Operasi tersebut menggunakan `prisma.$transaction`. Kegagalan salah satu langkah membatalkan seluruh perubahan dalam transaksi. Contohnya, jika status pesanan sudah berubah ketika T1 dijalankan, penambahan slot juga dibatalkan. Penjelasan implementasi dan atribusi pengembang tersedia pada [dokumentasi business logic](backend/docs/04-backend-business-logic.md#4-cara-kerja-transaksi-t1-t2-t3-batal).

## 6. Implementasi API dan frontend

### API Express

Seluruh path berikut menggunakan awalan `/api`. Endpoint privat memakai `Authorization: Bearer <token>` dan tetap memeriksa peran serta kepemilikan di backend.

| Method | Path | Fungsi |
| --- | --- | --- |
| `POST` | `/auth/sesi` | Menukar ID token Firebase menjadi sesi Komisio |
| `POST` | `/auth/login` | Login khusus akun contoh dari seed |
| `GET`, `POST` | `/orders` | Daftar dan pembuatan pesanan |
| `GET`, `PATCH`, `DELETE` | `/orders/:id` | Detail, perubahan, dan pembatalan pengajuan |
| `POST` | `/orders/:id/accept`, `/reject`, `/cancel` | Keputusan artis dan pembatalan sesuai aturan |
| `POST` | `/orders/:id/progress`, `/approve`, `/revise` | Unggahan progres dan keputusan review |
| `POST` | `/orders/:id/payments` | Unggah bukti transfer manual |
| `POST` | `/orders/:id/payments/:paymentId/verify` | Verifikasi transfer manual oleh artis |
| `GET` | `/orders/:id/final` | Unduh final sesuai hak akses |
| CRUD | `/packages`, `/addons`, `/categories` | Pengelolaan data pendukung oleh artis sesuai hak akses |
| `GET` | `/options` | Pilihan formulir dari backend |
| `GET` | `/dashboard` | Rekap seluruh pesanan sesuai filter dan pengguna |
| `GET` | `/bagikan/:jenis/:id` | HTML pratinjau listing atau profil artis untuk tautan yang dibagikan |

`DELETE /orders/:id` membatalkan pengajuan dan mempertahankan riwayat, bukan menghapus pesanan secara permanen. Daftar utama mendukung `search`, `status`, `tahap`, `kategoriId`, `paketId`, `sortBy`, `order`, `page`, dan `limit`. Contoh:

```http
GET /api/orders?status=DIKERJAKAN&sortBy=createdAt&order=desc&page=1&limit=5
```

Respons daftar menyertakan `data` dan `meta` pagination. Kode error membedakan input tidak valid (`400`), autentikasi (`401`), akses (`403`), data tidak ditemukan (`404`), serta konflik aturan bisnis (`409`). Detail endpoint tambahan ada pada [kontrak API](backend/docs/03-kontrak-api.md). Router dan controller merupakan acuan ketika contoh respons dokumen lama berbeda dari kode.

### Frontend React

| Halaman | Route | Implementasi utama |
| --- | --- | --- |
| Jelajah dan listing | `/`, `/listing/:id` | `discover.jsx`, `listing.jsx` |
| Daftar pesanan | `/orders` | `manage.jsx` |
| Detail pesanan | `/orders/:id` | `order.jsx` |
| Formulir pemesanan | `/orders/new` | `listing.jsx` |
| Rekap | `/dashboard` | `manage.jsx` |
| Listing artis | `/katalog`, `/katalog/listing/:id` | `manage.jsx`, `listing-editor.jsx` |
| Studio pesanan | `/orders/:id/studio` | `studio.jsx` dan mesin `modern/` |
| Masuk dan daftar | `/masuk`, `/daftar` | `akun.jsx` |

React Router menangani navigasi dan parameter URL. Komponen menerima data melalui props, menggunakan state untuk interaksi, dan effect untuk sinkronisasi. Pemanggilan API menggunakan Fetch API melalui [api.js](frontend/src/api.js). Komponen bersama dan hook pada [ui.jsx](frontend/src/ui.jsx) menangani pemuatan, kondisi kosong, error, serta percobaan ulang. Struktur halaman dan pembatasan route dapat dilihat di [main.jsx](frontend/src/main.jsx).

### Notifikasi, berbagi tautan, dan status akun

Komisio menampilkan notifikasi dalam aplikasi dan mengirim notifikasi perangkat melalui Web Push. Backend mengirim email melalui Brevo ketika `BREVO_API_KEY` dan `EMAIL_PENGIRIM` terisi. Pengiriman email mengecualikan pesan percakapan dan akun contoh `@komisio.test`. [Service notifikasi](backend/src/services/notifikasi.ts) menangani alur tersebut.

Tombol **Bagikan** pada listing dan profil artis menggunakan halaman HTML dari backend yang menyertakan judul serta gambar pratinjau. Pengunjung kemudian diarahkan ke halaman frontend. Tautan yang disalin langsung dari bilah alamat tetap menggunakan pratinjau umum; pratinjau khusus memakai URL tombol Bagikan. Lihat [router listing](backend/src/routes/listing.routes.ts) dan [komponen Share](frontend/src/percakapan.jsx).

Saat studio cloud dalam deployment marketplace dibuka, frontend memeriksa status akun melalui API dan mengeluarkan akun jika pemeriksaan ditolak dengan `403`. Pemeriksaan ini berjalan di browser; penonaktifan akses Firebase sepenuhnya tetap memerlukan penonaktifan akun di Firebase Console. Detailnya ada pada [aplikasi studio cloud](frontend/src/cloud/app.jsx) dan [panduan deployment](docs/deploy-neon.md).

### Studio gambar

Studio mendukung pengerjaan ilustrasi pada kanvas lokal maupun progres pesanan.
Pada mode pemesan, coretan revisi berada pada lapisan masukan terpisah dari karya
artis. Kanvas bebas tersedia di `/studio`; pustaka pribadi cloud berada di `/awan/`.

| Bagian | Implementasi |
| --- | --- |
| Alat gambar | Kuas, pensil, pena tinta, airbrush, penghapus, isi warna, pipet kanvas, dan garis; fondasi mendukung tekanan pena simulasi, stabilisasi, dan simetri |
| Bentuk dan teks | Persegi, elips, segitiga, bintang, pilihan isi/garis tepi, serta teks dengan pengaturan font, ukuran, warna, dan posisi |
| Layer | Visibilitas, opasitas, blend mode, urutan, duplikasi, kunci layer, dan kunci transparansi; petunjuk menjelaskan kondisi layer yang menghalangi goresan |
| Menggambar di atas gambar | Impor gambar sebagai layer bawah, lalu **Coret di atas gambar** membuat layer transparan teratas. Gambar acuan tetap terlihat dan gambar asli tidak berubah |
| Seleksi dan transformasi | Seleksi area persegi, pemindahan, skala, rotasi, serta pembalikan horizontal dan vertikal |
| Warna | Palet tematik, input HEX, salin HEX, dan pipet layar pada browser yang mendukung EyeDropper; pipet kanvas tetap tersedia sebagai alternatif |
| Impor dan ekspor | Impor PNG/JPG/WebP, ekspor PNG/JPG/WebP 1×/2×, transparansi PNG/WebP, serta file proyek `.komisio` yang mempertahankan layer dan metadata teks |
| Penyimpanan dan riwayat | Draf lokal di IndexedDB, Undo/Redo, dan reset semua layer dengan konfirmasi. Penyimpanan cloud dilakukan manual sesuai kuota proyek |
| Antarmuka | Panel layer/properti, pratinjau alat, ukuran kuas cepat, tema terang/gelap, mode fokus, dan tata letak desktop/ponsel |

Pengembangan studio Dappa memanfaatkan mesin raster yang sudah ada dan
menambahkan alat, interaksi, tampilan, serta pengujiannya. Panel referensi
terpisah tidak digunakan; gambar acuan ditempatkan langsung sebagai layer bawah.
Rincian implementasi dan batasan: [panduan studio](modern/FIGCRAFT-STUDIO.md).

## 7. Dashboard monitoring

Dashboard menampilkan jumlah pesanan, distribusi status/tahap/gaya, keterlambatan, rata-rata durasi tahap, pembayaran terverifikasi setelah dikurangi catatan pengembalian, serta slot untuk akun artis.

Filter diterapkan pada backend dan mencakup **seluruh hasil yang sesuai**, sehingga rekap tidak bergantung pada halaman daftar yang sedang dibuka. [Service monitoring](backend/src/services/monitoring.ts) menggunakan agregasi serta pembacaan data dalam transaksi `RepeatableRead`. Frontend meminta pembaruan setiap delapan detik saat tab aktif.

Hanya pesanan berstatus `DIKERJAKAN` yang dihitung terlambat apabila durasi sejak `tahapDimulaiPada` melampaui `targetHariSaatPesan`. Pesanan `MENUNGGU_REVIEW` tidak dihitung karena sedang menunggu pembeli. Ketika pembeli meminta revisi, backend menggeser `tahapDimulaiPada` maju sebesar waktu tunggu tinjauan agar waktu tersebut tidak dibebankan ke artis. Aturan penanda pada detail pesanan mengikuti aturan dashboard. Penanda ini berbeda dari tenggat DP dan tenggat review.

## 8. Cara menjalankan aplikasi

### Prasyarat

- Node.js 24 dan npm.
- Git.
- Docker Desktop dengan engine Linux aktif untuk menjalankan PostgreSQL lokal.
- Port 3000 dan 5432 tersedia.

Perintah berikut menggunakan PowerShell dan database lokal dari
`backend/docker-compose.yml`. Jalankan Docker Desktop terlebih dahulu.

### 1. Ambil repositori

```powershell
git clone https://github.com/saktisadhana/Komisio.git
Set-Location Komisio
```

Jika repositori sudah ada, mulai dari folder root Komisio dan lanjutkan ke
langkah berikutnya.

### 2. Konfigurasi dan pasang dependency

```powershell
if (-not (Test-Path backend/.env)) {
  Copy-Item backend/.env.example backend/.env
}
npm ci --prefix backend
npm ci --prefix modern
npm ci --prefix frontend
```

Salin `.env.example` hanya pada pengaturan awal; pertahankan `.env` yang sudah
terisi. Gunakan nilai berikut untuk PostgreSQL lokal dan simulasi pembayaran:

```dotenv
DATABASE_URL="postgresql://komisio:komisio@localhost:5432/komisio"
PORT=3000
FRONTEND_URL="http://localhost:5173"
MIDTRANS_SERVER_KEY=""
MIDTRANS_PRODUCTION="false"
PEMBAYARAN_SIMULASI="true"
```

Isi `JWT_SECRET` dengan string acak milik lingkungan lokal. Berkas
[backend/.env.example](backend/.env.example) memuat variabel konfigurasi
lengkap. Build lokal memakai API pada alamat yang sama dengan frontend;
biarkan `VITE_API` kosong pada lingkungan build lokal.

### 3. Jalankan PostgreSQL dan siapkan data demo

```powershell
Set-Location backend
docker compose up -d
docker compose exec db pg_isready -U komisio -d komisio
```

Lanjutkan setelah `pg_isready` menampilkan `accepting connections`. Jika
PostgreSQL masih memulai layanan, ulangi perintah `pg_isready`.

```powershell
npm run db:deploy
npm run db:seed
Set-Location ..
```

Migrasi membentuk tabel dan seed mengisi akun serta pesanan contoh. **Seed
lokal mengganti data aplikasi; jalankan pada database demo.**

### 4. Build dan jalankan aplikasi

```powershell
node modern/bundle.cjs
npm run build --prefix frontend
Set-Location backend
npm start
```

Buka [http://localhost:3000](http://localhost:3000). Periksa
[http://localhost:3000/api/health](http://localhost:3000/api/health); server
mengembalikan `success: true` dan pesan `Server dan database berjalan` ketika
terhubung ke PostgreSQL.

Untuk pengembangan dengan hot reload, jalankan `npm run dev` dari folder
`backend` dan `npm run dev --prefix frontend` dari root pada terminal terpisah.
Buka alamat yang dicetak Vite; konfigurasi bawaan meneruskan `/api` ke backend
di port 3000. Google Chrome diperlukan untuk menjalankan suite uji browser.

### Akun demo lokal

| Nama | Email | Peran |
| --- | --- | --- |
| Rina Ilustrasi | `rina@komisio.test` | Artis, tersedia satu slot setelah seed |
| Bima Art | `bima@komisio.test` | Artis, slot penuh setelah seed |
| Andi Pratama | `andi@komisio.test` | Pembeli |
| Dewi Anggraini | `dewi@komisio.test` | Pembeli |
| Sari Lestari | `sari@komisio.test` | Pembeli |
| Admin Komisio | `admin@komisio.test` | Admin |

Kata sandi bawaan seed lokal: `password123`. Gunakan profil atau konteks browser terpisah untuk demonstrasi artis dan pembeli. Kredensial ini ditujukan untuk database demo lokal; akun deployment online bergantung pada konfigurasi dan data yang digunakan.

## 9. Pengujian dan bukti

Pengujian mencakup alur pesanan, penolakan tindakan yang melanggar aturan, dan kecocokan dashboard dengan seluruh hasil filter. Suite marketplace memakai database demo dengan data seed. Pengujian studio pada situs publik memakai konteks browser terpisah dan draf kanvas lokal.

### Skenario yang dicakup

| Skenario | Langkah utama | Kondisi yang diperiksa | Skrip dan bukti |
| --- | --- | --- | --- |
| Alur berhasil | Buat pesanan, terima, bayar DP, selesaikan empat tahap, lunasi, unduh | Pesanan `SELESAI`, final dapat diunduh, slot kembali | `frontend/check-flow.cjs`, screenshot 01–05 |
| Slot penuh | Bima mencoba menerima pengajuan | `409`, status tetap `DIAJUKAN`, slot tidak berubah | `backend/check-order.ts`, screenshot 06 |
| Kuota revisi habis | Pembeli meminta revisi melebihi kuota tahap | `409`, tidak ada revisi tambahan | `backend/check-order.ts`, `frontend/check-flow.cjs` |
| Persetujuan berulang | Kirim persetujuan untuk progres yang sama dua kali | Satu berhasil, permintaan berikutnya `409`, tahap naik sekali | `backend/check-order.ts` |
| Unduh sebelum lunas | Pemilik meminta file final sebelum `SELESAI` | `403` | `backend/check-order.ts`, `frontend/check-flow.cjs` |
| Dashboard lintas halaman | Ambil semua halaman dengan filter sama, bandingkan total dan status | Ringkasan sama dengan gabungan seluruh halaman | `frontend/check-flow.cjs`, screenshot 07 |

### Menjalankan pengujian browser

Dengan server lokal menyala, dependency sudah terpasang, dan database demo baru di-seed, jalankan dari root:

```powershell
$env:KOMISIO_URL = 'http://localhost:3000'
$env:KOMISIO_EVIDENCE = Join-Path (Get-Location) 'docs/screens'
node frontend/check-flow.cjs
```

Alur ini membutuhkan backend dengan simulasi pembayaran aktif dan tanpa kunci Midtrans. Skrip juga mencakup listing, referensi gambar, studio, serta profil artis. Simpan keluaran terminal untuk mencatat hasil pada revisi yang benar-benar diuji.

### Menjalankan pengujian backend

Dari folder `backend`, pada database demo baru di-seed dan server API menyala:

```powershell
npx tsx check-order.ts
```

`npx tsx check-payment.ts` memeriksa pembayaran dengan gateway tiruan. `npx tsx check-akun.ts` memeriksa akun, admin, percakapan, ulasan, laporan, dan notifikasi. Suite akun juga memeriksa perhitungan keterlambatan saat `DIKERJAKAN`, pengecualian waktu tunggu review, HTML pratinjau Bagikan, dan email dengan layanan Brevo tiruan. Siapkan ulang seed sebelum menjalankan suite yang membutuhkan kondisi awal.

### Hasil pengujian backend

[Pengujian business logic](backend/docs/04-backend-business-logic.md#7-pengujian-dengan-data-seed) mencatat **88/88 pemeriksaan lulus** pada 15 Desember 2026, menggunakan database Neon setelah seed.

Suite akun memakai token/sertifikat Firebase dan layanan Brevo tiruan untuk pemeriksaan integrasi. Cakupan ini mengecualikan pendaftaran Firebase dan tagihan Midtrans sungguhan.

Skrip pengujian memeriksa respons API dan kondisi data. Screenshot pada bagian 10 menunjukkan tampilan alur yang didokumentasikan tim.

### Hasil pengujian studio dan deployment

Pengujian studio dan deployment berlangsung pada 15 Desember 2026.
Tabel berikut mencatat hasilnya.

| Pemeriksaan | Hasil dan cakupan |
| --- | --- |
| `node modern/check-studio.cjs` | Lulus pada route React dan situs publik `/studio`: bentuk, teks editable, Undo/Redo, pemulihan setelah reload, impor, ekspor, transformasi, reset, dan tampilan responsif |
| Gambar impor dan layer coretan | Lulus: gambar impor dapat dicoret langsung; goresan pada layer bawah tertutup gambar opak; layer coretan teratas terlihat, gambar asli tetap utuh, dan Undo memulihkan keadaan sebelumnya |
| `node modern/check-colors.cjs` | Lulus: alpha-lock, hasil EyeDropper yang disimulasikan, pembatalan/error, browser tanpa dukungan, salin HEX, dan alternatif saat clipboard ditolak |
| `node modern/check-paint.cjs` | Lulus untuk alur kanvas lokal dan perlindungan pratinjau artis pada reset coretan pemesan |
| `npm run build:live --prefix frontend` | Berhasil membangun marketplace dan studio cloud `/awan/` |
| Firebase Hosting | Deploy berhasil memakai `firebase.marketplace.json`; halaman utama, `/studio`, `/awan/`, `/awan/studio`, `/kontak`, dan asetnya merespons dengan benar |
| Kesesuaian build publik | Berkas studio marketplace/cloud yang disajikan situs publik cocok dengan build produksi lokal yang diperiksa |

Cakupan pengujian studio mencakup interaksi browser dan draf lokal. Pengujian ini
mengecualikan tablet fisik, pemilihan piksel melalui pipet sistem, pembayaran
nyata, dan penyimpanan cloud dengan akun sungguhan.

## 10. Tangkapan layar

Gambar alur marketplace berasal dari bukti pengujian tim di `docs/screens/`.

### Formulir pesanan pada ponsel

![Pembeli mengisi brief pesanan pada tampilan ponsel](docs/screens/01-brief-mobile.png)

### Studio artis dan masukan pembeli

![Artis mengerjakan gambar dalam studio pesanan](docs/screens/02-studio-artis.png)

![Pembeli memberi masukan melalui kanvas](docs/screens/03-studio-pemesan.png)

### Review dan penyelesaian

![Pembeli meninjau progres pada tampilan ponsel](docs/screens/04-review-mobile.png)

![Pesanan selesai setelah pelunasan](docs/screens/05-selesai.png)

### Kasus negatif dan dashboard

![Penerimaan pengajuan ditolak karena slot artis penuh](docs/screens/06-slot-penuh.png)

![Dashboard rekap dengan filter pesanan](docs/screens/07-dashboard-filter.png)

## 11. Kontribusi anggota

Naoval mengerjakan fondasi sistem dan database. Nasar mengimplementasikan aturan
bisnis backend. Sakti membangun frontend marketplace, API pendukung, dashboard,
studio cloud, dan integrasi layanan.
Dappa mengembangkan studio gambar di atas mesin raster yang sudah ada.

| Anggota | Bagian yang dikerjakan |
| --- | --- |
| Naoval James Osamah | Rancangan sistem, proses bisnis, ERD, schema Prisma, migrasi, seed, kerangka backend, dan rancangan kontrak API. |
| Bambang Nasarillah K | Autentikasi JWT, otorisasi peran dan kepemilikan, CRUD pesanan, perpindahan status, pembayaran manual, transaksi database, log aktivitas, serta pengujian business logic. |
| Putu Putra Sakti Sadhana | Frontend React dan integrasi API; halaman jelajah, listing, profil artis, pesanan, pembayaran, dashboard, dan admin; Firebase Authentication dan studio cloud Firestore; API katalog, brief dinamis, percakapan, ulasan, laporan, dan notifikasi; integrasi Midtrans, Neon Functions, dan Object Storage; pengujian alur marketplace dan dokumentasi deployment. |
| Daffa Rifqi As Shidiq | Pengembangan studio gambar: workspace responsif, teks editable, bentuk tambahan, ekspor, petunjuk layer/alpha-lock, layer coretan teratas, pipet layar, salin HEX, pengujian studio, dokumentasi, dan deployment frontend. |

### Pengembangan frontend dan integrasi oleh Sakti

Sakti menghubungkan halaman React dengan backend melalui `frontend/src/api.js`
dan menyusun navigasi di `frontend/src/main.jsx`. Halaman pesanan menampilkan
brief, progres, keputusan review, pembayaran, dan tindakan sesuai peran.
Halaman dashboard membaca agregasi pesanan dari service monitoring backend.

Pengembangannya juga mencakup:

- **Listing dan profil artis:** editor listing, pertanyaan brief per listing,
  paket/tambahan, portofolio, dan profil dengan konten khusus.
- **Akun dan studio cloud:** integrasi Firebase Authentication dengan sesi
  Komisio, pustaka gambar Firestore, dan penghubung studio dengan pesanan.
- **Pembayaran:** QRIS dan virtual account Midtrans, pemeriksaan status
  pembayaran, serta penyesuaian penyimpanan ketentuan paket pada pesanan.
- **Interaksi dan moderasi:** percakapan, ulasan, laporan, panel admin,
  notifikasi aplikasi/perangkat, integrasi email, dan pratinjau tautan Bagikan.
- **Backend dan deployment:** endpoint pendukung, penyimpanan file privat,
  pengamanan akses media dan keputusan progres, konfigurasi Neon/Firebase,
  pengujian alur marketplace, serta panduan menjalankan dan menayangkan situs.

## 12. Batasan implementasi

- Ketersediaan QRIS dan virtual account bergantung pada konfigurasi Midtrans; mode simulasi ditujukan untuk latihan lokal.
- Aplikasi mencatat pengembalian dana; transfer uang dan pencairan dana kepada artis berlangsung di luar aplikasi.
- Pengiriman email bergantung pada konfigurasi Brevo dan alamat pengirim yang terverifikasi; pesan percakapan dan akun contoh dilewati. Pengingat terjadwal dapat memiliki jeda sesuai jadwal server.
- Performa, kepuasan pengguna, dan transaksi pembayaran nyata tidak dievaluasi dalam laporan ini.
- Studio memakai kanvas raster 1600 × 1200 px dengan maksimal 12 layer dan 12 langkah Undo. Ekspor 2× memperbesar piksel. Pengujian input pena memakai simulasi browser.
