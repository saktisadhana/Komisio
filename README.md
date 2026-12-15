# Komisio

**Laporan Proyek Akhir Pemrograman Web ET234305**

Institut Teknologi Sepuluh Nopember · Kelompok 10

| Nama | NRP |
| --- | --- |
| Naoval James Osamah | 5027251092 |
| Bambang Nasarillah K | 5027251110 |
| Putu Putra Sakti Sadhana | 5027251101 |
| Daffa Rifqi As Shidiq | 5027251038 |

Komisio adalah aplikasi web untuk mengelola pesanan komisi gambar dari pengajuan brief sampai penyerahan file final. Pembeli mengikuti progres, memberi masukan, dan menyetujui setiap tahap. Artis mengelola listing, slot, pengerjaan, serta pembayaran dalam satu aplikasi.

[Website Komisio](https://komisio-its.web.app) · [Studio gambar](https://komisio-its.web.app/studio) · [Studio cloud](https://komisio-its.web.app/awan/) · [Repositori](https://github.com/saktisadhana/Komisio)

**18 entitas · 152 kolom · 25 relasi** · [Daftar entitas](#daftar-entitas) · [ERD Crow’s Foot](#erd-lengkap) · [Semua relasi](#daftar-relasi) · [9 enum](#nilai-enum)

**Akses cepat** · [Alur pesanan](#dari-listing-sampai-penyerahan) · [Pembayaran](#pembayaran-dp-dan-pelunasan) · [ERD lengkap](#erd-lengkap) · [Instalasi lokal](#8-cara-menjalankan-aplikasi) · [Akun demo](#akun-demo-lokal)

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

| Alur bisnis | Data yang terlibat |
| --- | --- |
| [Akun, profil dan katalog](#akun-profil-dan-katalog) | `User`, `ProfilArtis`, `MetodeBayar`, `Paket`, `Kategori`, `AddOn` |
| [Pengajuan sampai penyerahan](#dari-listing-sampai-penyerahan) | `Order`, `OrderAddOn`, `LogAktivitas` |
| [Pengerjaan, revisi dan persetujuan](#pengerjaan-revisi-dan-persetujuan) | `ProgressUpdate`, `Order` |
| [DP dan pelunasan](#pembayaran-dp-dan-pelunasan) | `Pembayaran`, `MetodeBayar`, `Order` |
| [Pembatalan dan pelepasan slot](#pembatalan-dan-pelepasan-slot) | `User`, `Order`, `Pembayaran`, `LogAktivitas` |
| [Percakapan, notifikasi dan ulasan](#percakapan-notifikasi-dan-ulasan) | `Pesan`, `Notifikasi`, `LanggananPush`, `Ulasan` |
| [Moderasi dan pengembalian dana](#laporan-moderasi-dan-pengembalian-dana) | `Laporan`, `LogAdmin`, `Pengembalian` |
| [Studio dan penyimpanan gambar](#studio-dan-penyimpanan-gambar) | Draf lokal, proyek Firestore, `ProgressUpdate` |
| [Dashboard dan rekap](#7-dashboard-monitoring) | `Order`, `User`, `Kategori`, `LogAktivitas`, `Pembayaran`, `Pengembalian` |

### Akun, profil dan katalog

```mermaid
flowchart TD
    A["Pengunjung"] -->|Jelajah tanpa masuk| B["Cari listing dan lihat profil artis"]
    A --> C["Daftar atau masuk melalui Firebase"]
    C --> D{"Sudah punya profil Komisio?"}
    D -->|Belum| E["Isi nama dan pilih pembeli atau artis"]
    D -->|Sudah| F["Periksa status akun"]
    E --> F
    F -->|Ditutup| G["Akses marketplace ditolak"]
    F -->|Aktif| H{"Peran dalam sesi Komisio"}
    H -->|Pembeli| B
    H -->|Artis| I["Kelola profil, metode bayar, paket dan tambahan"]
    I --> J{"Terbitkan paket?"}
    J -->|Tidak| K["Simpan sebagai draf"]
    K --> I
    J -->|Ya| L{"Data lengkap dan bebas penahanan admin?"}
    L -->|Tidak| I
    L -->|Ya| B
    H -->|Admin| M["Buka panel moderasi"]
```

Saat mendaftar, artis menentukan kapasitas slot. Admin dibuat terpisah melalui skrip `npm run admin` di backend. Pengguna dapat mengatur ulang kata sandi melalui `/atur-ulang`. Profil artis dapat memuat galeri dan ketentuan. Pembeli bisa membagikan tautan profil atau listing sebelum memesan.

### Dari listing sampai penyerahan

Artis menerbitkan paket, menentukan harga, persentase DP, kuota revisi, target hari per tahap, dan hak pakai. Pembeli memilih paket, mengisi brief, serta menambahkan referensi dan layanan tambahan bila diperlukan. Backend mengambil artis dari paket, memeriksa pilihan pembeli, lalu menyimpan ketentuan saat pemesanan.

**Status** menjawab siapa yang perlu bertindak. **Tahap** menunjukkan bagian gambar yang sedang dikerjakan. Misalnya, pesanan pada tahap `LINEART` bisa berstatus `DIKERJAKAN` saat artis menggambar atau `MENUNGGU_REVIEW` saat pembeli meninjau hasilnya.

```mermaid
flowchart TD
    A["Artis menerbitkan paket"] --> B["Pembeli mengirim brief dan pilihan tambahan"]
    B --> C["DIAJUKAN"]
    C -->|Artis menolak| D["DITOLAK"]
    C -->|Pembeli membatalkan| X["DIBATALKAN"]
    C -->|Artis menerima| S{"Slot tersedia?"}
    S -->|Tidak, status tetap| C
    S -->|Ya, pakai satu slot| E["MENUNGGU_DP"]
    E -->|Artis membatalkan sesuai syarat| X
    E -->|DP terverifikasi, mulai SKETSA| F["DIKERJAKAN"]
    F -->|Pembeli batal saat sketsa| X
    F -->|Artis mengirim progres| G["MENUNGGU_REVIEW"]
    G -->|Revisi dalam kuota| R["Kerjakan ulang tahap yang sama"]
    R --> F
    G -->|Progres disetujui| H{"Tahap FINAL?"}
    H -->|Belum| I["Lanjut ke tahap berikutnya"]
    I --> F
    H -->|Ya| J["MENUNGGU PELUNASAN"]
    J -->|Artis membatalkan setelah tenggat tanpa pembayaran tertunda| X
    J -->|Pelunasan terverifikasi| K["SELESAI · slot kembali"]
    K --> L["Pembeli dapat mengunduh hasil dan memberi ulasan"]
```

### Keputusan per status

| Status | Pelaku dan tindakan | Dampak pada slot artis |
| --- | --- | --- |
| `DIAJUKAN` | Pembeli dapat memperbarui judul, deskripsi atau jawaban, atau membatalkan. Artis menerima jika ada slot atau menolak pengajuan. | Belum terpakai |
| `MENUNGGU_DP` | Pembeli membayar. Setelah tenggat dua hari, artis boleh membatalkan jika tidak ada pembayaran DP berstatus `MENUNGGU`. | Terpakai |
| `DIKERJAKAN` | Artis mengunggah pratinjau. Pada tahap `FINAL`, berkas akhir juga wajib disertakan. Pembeli hanya dapat membatalkan saat `SKETSA` dengan konsekuensi DP hangus. | Terpakai |
| `MENUNGGU_REVIEW` | Pembeli menyetujui atau meminta revisi. Setelah tenggat tiga hari, artis dapat memicu persetujuan melalui `auto-approve`. | Terpakai |
| `MENUNGGU_PELUNASAN` | Pembeli punya waktu 72 jam sejak persetujuan final oleh pembeli atau artis. Setelah tenggat, artis dapat membatalkan jika tidak ada pelunasan yang menunggu. | Terpakai |
| `SELESAI` | Pembeli pemilik pesanan dapat mengunduh berkas akhir dan membuat atau mengubah satu ulasan bernilai 1–5. | Dikembalikan |
| `DITOLAK` | Artis menolak pengajuan. | Tidak pernah terpakai |
| `DIBATALKAN` | Pesanan berhenti dan riwayatnya tetap tersimpan. | Dikembalikan jika pernah terpakai |

Urutan tahap adalah **SKETSA → LINEART → PEWARNAAN → FINAL**. Tenggat DP dihitung dari penerimaan pesanan dan tenggat review dari unggahan progres. Lewatnya tenggat memberi hak untuk bertindak. Status berubah ketika backend memproses tindakan tersebut.

**Jika pembeli tidak merespons setelah final**, artis dapat memilih Batalkan setelah tenggat pelunasan. Pembayaran masih bisa dilakukan selama pesanan belum dibatalkan. Bukti manual yang menunggu pemeriksaan atau tagihan QRIS/VA yang masih aktif menghalangi pembatalan. Pembatalan melepaskan slot satu kali, mempertahankan riwayat DP, dan membuat file final tetap terkunci. Pengembalian dana ditangani terpisah.

### Pengerjaan, revisi dan persetujuan

```mermaid
flowchart TD
    A["Artis mengerjakan tahap aktif"] --> B{"Tahap FINAL?"}
    B -->|Belum| C["Unggah pratinjau"]
    B -->|Ya| D["Unggah pratinjau dan file final"]
    C --> E["Simpan ProgressUpdate dan mulai review 72 jam"]
    D --> E
    E --> F{"Keputusan atas versi terbaru"}
    F -->|Minta revisi| G{"Kuota tahap masih ada?"}
    G -->|Tidak| H["Tolak permintaan dan pertahankan review"]
    H --> F
    G -->|Ya| I["Simpan catatan dan coretan opsional"]
    I --> A
    F -->|Pembeli setuju| J{"Final disetujui?"}
    F -->|Belum ada keputusan setelah 72 jam| K["Artis dapat memicu persetujuan"]
    K --> J
    J -->|Belum| L["Naik satu tahap"]
    L --> A
    J -->|Ya| M["Mulai tenggat pelunasan 72 jam"]
```

Revisi memakai kuota tahap saat ini. Waktu menunggu keputusan pembeli dikecualikan dari hitungan keterlambatan saat pengerjaan dilanjutkan. Mengirim catatan melalui percakapan saja tidak mengubah keputusan progres.

### Pembayaran DP dan pelunasan

Kedua pembayaran menggunakan proses verifikasi yang sama. Backend menentukan jenis tagihan dari status pesanan. QRIS yang disediakan artis untuk transfer manual diperiksa oleh artis. QRIS dari gateway diverifikasi melalui status tagihan.

```mermaid
flowchart TD
    A["Backend menghitung kewajiban DP atau pelunasan"] --> B{"Cara bayar"}
    B -->|Manual| C["Pembeli mengunggah bukti dan nomor referensi"]
    C --> D{"Artis memeriksa bukti"}
    D -->|Tolak| E["DITOLAK · pembeli dapat mengirim bukti baru"]
    B -->|QRIS atau VA| F["Backend membuat tagihan gateway"]
    F --> G{"Hasil pemeriksaan gateway"}
    G -->|Belum dibayar| H["MENUNGGU · periksa lagi"]
    H --> G
    G -->|Berakhir tanpa pembayaran| I["KEDALUWARSA · tagihan dapat dibuat ulang"]
    G -->|Lunas| J["TERVERIFIKASI"]
    D -->|Terima| J
    J --> K{"Status pesanan sesuai?"}
    K -->|DP sesuai| L["Mulai SKETSA"]
    K -->|Pelunasan sesuai| M["Selesaikan pesanan dan lepaskan slot"]
    K -->|Gateway terlambat| N["Catat pembayaran untuk ditinjau tanpa mengubah pesanan"]
```

Penolakan bukti mengubah status **pembayaran**. Pesanan tetap menunggu DP atau pelunasan. Untuk tagihan gateway, backend menetapkan masa berlaku 15 menit bagi QRIS dan 24 jam bagi VA. Tenggat tagihan ini terpisah dari batas DP dan pelunasan. Lihat [controller pembayaran](backend/src/controllers/payment.controller.ts) dan [proses verifikasi](backend/src/services/pembayaran.ts).

### Pembatalan dan pelepasan slot

```mermaid
flowchart TD
    A{"Siapa yang membatalkan?"}
    A -->|Pembeli| B{"Status pengajuan atau pengerjaan?"}
    B -->|DIAJUKAN| C["Batalkan tanpa mengubah slot"]
    B -->|DIKERJAKAN saat SKETSA| D["Batalkan dengan DP hangus"]
    B -->|Lainnya| X["Tolak pembatalan"]
    A -->|Artis| E{"DP lewat 48 jam atau pelunasan lewat 72 jam?"}
    E -->|Tidak| X
    E -->|Ya| F["Perbarui status tagihan dan periksa pesanan"]
    F --> G{"Masih menunggu pembayaran yang sama dan tanpa transaksi tertunda?"}
    G -->|Tidak| X
    G -->|Ya| H["Batalkan karena jatuh tempo"]
    A -->|Admin| I{"Status pesanan?"}
    I -->|DIAJUKAN| C
    I -->|Sedang memakai slot| J["Batalkan dengan alasan dan catat tindakan admin"]
    I -->|Status akhir| X
    D --> K["Kembalikan satu slot"]
    H --> K
    J --> K
    K --> L["DIBATALKAN · simpan riwayat dan kunci hasil akhir"]
    C --> L
```

### Percakapan, notifikasi dan ulasan

```mermaid
flowchart TD
    A["Halaman pesanan"] --> B["Kirim pesan"]
    B --> C["Simpan pesan dan perbarui notifikasi percakapan"]
    D["Perubahan status atau pengingat tenggat"] --> E["Buat notifikasi untuk penerima"]
    C --> F["Pusat notifikasi"]
    E --> F
    F --> G["Buka tautan dan tandai dibaca"]
    F -->|Langganan aktif| H["Web Push ke perangkat"]
    E -->|Memenuhi syarat email| I["Brevo"]
    A -->|SELESAI| J["Pembeli dapat memberi atau mengubah ulasan"]
    J --> K["Simpan satu ulasan per pesanan"]
    K --> L["Tampilkan di profil artis jika tidak disembunyikan"]
```

Pengingat dikirim paling banyak sekali per jenis, pesanan, tenggat dan fase. Pembeli mendapat pengingat dalam 24 jam terakhir, lalu artis mendapat pengingat setelah tenggat. Pengingat pembayaran dilewati selama ada transaksi yang menunggu. Pesan beruntun memperbarui notifikasi percakapan yang sama.

### Laporan, moderasi, dan pengembalian dana

```mermaid
flowchart TD
    A["Pengguna melaporkan pesanan, listing, profil, atau ulasan"] --> B["Admin meninjau laporan"]
    B --> C["Admin menjawab dan menutup laporan"]
    C --> D["Pelapor menerima notifikasi"]
    B -->|Jika perlu| E["Tindakan terpisah pada akun, konten, atau pesanan"]
    E --> F["Catat tindakan di LogAdmin"]
    C --> F
    E -->|Jika dana dikembalikan| G["Transfer dilakukan di luar aplikasi"]
    G --> H["Admin memasukkan nominal dan referensi transfer"]
    H --> I{"Dalam batas dana tersisa?"}
    I -->|Ya| J["Simpan Pengembalian dan LogAktivitas"]
    J --> F
    I -->|Tidak| K["Tolak pencatatan"]
```

Admin dapat membatalkan pengajuan atau pesanan yang masih memakai slot. Tindakan ini melepas slot jika terpakai dan menolak bukti manual yang masih menunggu. Pencatatan pengembalian dana merupakan tindakan terpisah. Admin dapat mencatat beberapa transfer selama jumlahnya tidak melampaui total pembayaran terverifikasi dikurangi pengembalian sebelumnya.

**Acuan implementasi** · [Pengajuan](backend/src/controllers/order.controller.ts) · [Keputusan dan progres](backend/src/controllers/order-action.controller.ts) · [Percakapan dan laporan](backend/src/controllers/percakapan.controller.ts) · [Tindakan admin](backend/src/routes/admin.routes.ts)

Admin dapat menutup atau membuka akun, menurunkan atau memulihkan izin publikasi listing, mengosongkan profil, serta menyembunyikan atau menampilkan ulasan. Pemulihan izin publikasi menghapus penahanan. Artis tetap perlu menerbitkan ulang listing. Pelapor dengan sepuluh laporan terbuka harus menunggu penanganan sebelum membuat laporan lagi.

### Studio dan penyimpanan gambar

```mermaid
flowchart TD
    A{"Tujuan membuka studio"}
    A -->|Kanvas bebas| B["Buat atau impor gambar"]
    B --> C["Simpan draf lokal atau ekspor hasil"]
    A -->|Proyek cloud| D["Masuk dengan Firebase dan pilih slot"]
    D --> E["Buka atau buat proyek"]
    E --> F["Simpan metadata dan arsip ke Firestore"]
    A -->|Pesanan artis| G["Gambar pada tahap aktif"]
    G --> H["Kirim progres untuk ditinjau"]
    A -->|Review pembeli| I["Buka pratinjau artis"]
    I --> J["Gambar di layer masukan"]
    J --> K["Kirim revisi untuk versi yang ditinjau"]
```

Menyimpan proyek atau mengekspor gambar tidak memindahkan status pesanan. Perpindahan status terjadi melalui tindakan pada pesanan, seperti pengiriman progres, persetujuan atau permintaan revisi.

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
    U["Pembeli, artis, admin"] --> M["Marketplace React"]
    M -->|Login akun Firebase| A["Firebase Authentication"]
    M -->|Sesi dan permintaan API| B["Express dan TypeScript"]
    B --> P["Prisma"] --> DB[("PostgreSQL")]
    B --> F["Berkas lokal atau Neon Object Storage"]
    B -->|Tagihan dan cek status| G["Midtrans"]
    G -->|Notifikasi pembayaran| B
    B --> N["Web Push dan email Brevo"]
    M --> S["Studio gambar"]
    S --> L[("IndexedDB di browser")]
    U --> C["Studio cloud"]
    C --> A
    C --> D[("Firestore")]
```

Build lokal standar menyajikan marketplace dan API dari Express. Pada konfigurasi publik, Firebase Hosting menyajikan marketplace dan studio cloud, sedangkan Neon Functions menjalankan API marketplace. Akun Firebase menukar ID token melalui `/api/auth/sesi` untuk memperoleh JWT Komisio. Akun contoh menggunakan `/api/auth/login`.

Studio cloud menyimpan metadata di `users/{uid}/drawings/{slot}` dan arsip di `users/{uid}/drawingData/{slot}` pada Firestore. Setiap akun memiliki delapan slot dengan batas 768 KiB per arsip. ERD PostgreSQL di bawah mencakup data marketplace. Kolom seperti `gambarPreviewPath` dan `fileFinalPath` menyimpan lokasi berkas, sedangkan isi berkas disimpan terpisah.

[Panduan deployment marketplace](docs/deploy-neon.md) · [Konfigurasi Firebase](docs/firebase.md) · [Penyimpanan studio](frontend/src/cloud/drawings.js)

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

### Daftar entitas

[Skema Prisma](backend/prisma/schema.prisma) memuat **18 entitas, 152 kolom, 25 foreign key, dan 9 enum**. Semua FK mengacu ke kolom `id` pada tabel tujuan.

| Entitas | Fungsi | Referensi FK |
| --- | --- | --- |
| `User` | Identitas, peran, kapasitas artis dan status akun | — |
| `ProfilArtis` | Halaman publik, portofolio dan tampilan artis | `artisId` → User |
| `MetodeBayar` | Tujuan transfer manual milik artis | `artisId` → User |
| `Paket` | Listing, harga, pertanyaan brief dan ketentuan | `artisId` → User, `kategoriId` → Kategori |
| `AddOn` | Layanan tambahan yang dijual artis | `artisId` → User |
| `Kategori` | Gaya gambar dalam katalog dan pesanan | — |
| `Order` | Brief, pihak terkait, ketentuan saat pesan, status dan tenggat | `buyerId` → User, `artisId` → User, `paketId` → Paket, `kategoriId` → Kategori |
| `OrderAddOn` | Jumlah dan harga tiap tambahan saat dipesan | `orderId` → Order, `addOnId` → AddOn |
| `ProgressUpdate` | Pratinjau per tahap, masukan pembeli dan keputusan | `orderId` → Order |
| `Pembayaran` | Upaya pembayaran DP atau pelunasan dan hasil verifikasi | `orderId` → Order |
| `LogAktivitas` | Riwayat tindakan dan perubahan status pesanan | `orderId` → Order, `userId` → User |
| `Notifikasi` | Pemberitahuan pengguna dan waktu baca atau kirim | `userId` → User |
| `LanggananPush` | Endpoint Web Push milik pengguna | `userId` → User |
| `Pesan` | Percakapan dalam pesanan beserta pengirim | `orderId` → Order, `pengirimId` → User |
| `Ulasan` | Nilai dan komentar untuk artis dari satu pesanan selesai | `orderId` → Order, `artisId` → User |
| `Laporan` | Aduan, jenis sasaran dan jawaban admin | `pelaporId` → User |
| `Pengembalian` | Catatan transfer balik yang dilakukan di luar aplikasi | `orderId` → Order, `adminId` → User |
| `LogAdmin` | Pelaku, alasan dan sasaran tindakan moderasi | `adminId` → User |

### ERD lengkap

Setiap garis diberi nama kolom FK pada anak. Dua garis tegak berarti tepat satu, lingkaran dan garis berarti nol atau satu, lingkaran dan kaki gagak berarti nol atau banyak. Garis penuh menunjukkan FK yang ikut membentuk PK anak. Garis putus-putus menunjukkan FK di luar PK.

`PK` = kunci utama · `FK` = kunci asing · `UK` = nilai unik · `nullable` = boleh NULL · `String[]` = larik teks · `Decimal` = presisi 12 digit, 2 angka desimal.

```mermaid
erDiagram
    User ||--o| ProfilArtis : artisId
    User ||..o{ MetodeBayar : artisId
    User ||..o{ Paket : artisId
    Kategori |o..o{ Paket : kategoriId
    User ||..o{ AddOn : artisId
    User ||..o{ Order : buyerId
    User ||..o{ Order : artisId
    Paket ||..o{ Order : paketId
    Kategori ||..o{ Order : kategoriId
    Order ||--o{ OrderAddOn : orderId
    AddOn ||--o{ OrderAddOn : addOnId
    Order ||..o{ ProgressUpdate : orderId
    Order ||..o{ Pembayaran : orderId
    Order ||..o{ LogAktivitas : orderId
    User ||..o{ LogAktivitas : userId
    User ||..o{ Notifikasi : userId
    User ||..o{ LanggananPush : userId
    Order ||..o{ Pesan : orderId
    User ||..o{ Pesan : pengirimId
    Order ||--o| Ulasan : orderId
    User ||..o{ Ulasan : artisId
    User ||..o{ Laporan : pelaporId
    Order ||..o{ Pengembalian : orderId
    User ||..o{ Pengembalian : adminId
    User ||..o{ LogAdmin : adminId
    User {
        Int id PK
        String nama
        String email UK
        String password "nullable"
        String firebaseUid UK "nullable"
        Role role
        Int slotMaks
        Int slotTerpakai
        DateTime ditutupPada "nullable"
        String alasanTutup "nullable"
        DateTime createdAt
    }
    ProfilArtis {
        Int artisId PK, FK
        String bio
        String ketentuan
        String avatar "nullable"
        String banner "nullable"
        String warna
        Json galeri
        String html
        String css
        String js
    }
    MetodeBayar {
        Int id PK
        Int artisId FK
        JenisMetode jenis
        String penyedia
        String nomor "nullable"
        String atasNama
        String qrisPath "nullable"
    }
    Paket {
        Int id PK
        Int artisId FK
        String nama
        Decimal harga "12,2"
        Int kuotaRevisiPerTahap
        Int targetHariPerTahap
        Int persenDP
        Int kategoriId FK "nullable"
        String deskripsi
        String termasuk
        String hakPakai
        String[] gambar
        Json pertanyaan
        Boolean terbit
        String ditahan "nullable"
        DateTime createdAt
    }
    AddOn {
        Int id PK
        Int artisId FK
        String nama
        Decimal harga "12,2"
    }
    Kategori {
        Int id PK
        String nama UK
    }
    Order {
        Int id PK
        String judul
        Int buyerId FK
        Int artisId FK
        Int paketId FK
        Int kategoriId FK
        Decimal hargaSaatPesan "12,2"
        Decimal totalHarga "12,2"
        Int persenDPSaatPesan
        Int kuotaRevisiSaatPesan
        Int targetHariSaatPesan
        StatusOrder status
        Tahap tahap
        String deskripsiBrief
        Json jawaban
        String hakPakaiSaatPesan
        DateTime batasDP "nullable"
        DateTime batasPelunasan "nullable"
        DateTime batasReview "nullable"
        String fileFinalPath "nullable"
        DateTime tahapDimulaiPada "nullable"
        DateTime createdAt
        DateTime updatedAt
    }
    OrderAddOn {
        Int orderId PK, FK
        Int addOnId PK, FK
        Int jumlah
        Decimal hargaSaatPesan "12,2"
    }
    ProgressUpdate {
        Int id PK
        Int orderId FK
        Tahap tahap
        String gambarPreviewPath
        String catatanArtis "nullable"
        Keputusan keputusan
        String catatanBuyer "nullable"
        String gambarRevisiPath "nullable"
        DateTime createdAt
        DateTime diputuskanPada "nullable"
    }
    Pembayaran {
        Int id PK
        Int orderId FK
        JenisPembayaran jenis
        Decimal nominal "12,2"
        CaraBayar cara
        String nomorReferensi UK
        String buktiPath "nullable"
        Json tagihan "nullable"
        DateTime kedaluwarsaPada "nullable"
        StatusPembayaran status
        DateTime createdAt
        DateTime diverifikasiPada "nullable"
    }
    LogAktivitas {
        Int id PK
        Int orderId FK
        Int userId FK
        String aksi
        StatusOrder statusLama "nullable"
        StatusOrder statusBaru "nullable"
        DateTime waktu
    }
    Notifikasi {
        Int id PK
        Int userId FK
        String judul
        String isi
        String tautan
        String kunci UK "nullable"
        DateTime dibacaPada "nullable"
        DateTime dikirimPada "nullable"
        DateTime createdAt
    }
    LanggananPush {
        Int id PK
        Int userId FK
        String endpoint UK
        String p256dh
        String auth
    }
    Pesan {
        Int id PK
        Int orderId FK
        Int pengirimId FK
        String isi
        DateTime createdAt
    }
    Ulasan {
        Int orderId PK, FK
        Int artisId FK
        Int nilai
        String isi
        Boolean disembunyikan
        DateTime createdAt
    }
    Laporan {
        Int id PK
        Int pelaporId FK
        JenisLaporan jenis
        Int targetId
        String alasan
        String jawaban "nullable"
        DateTime selesaiPada "nullable"
        DateTime createdAt
    }
    Pengembalian {
        Int id PK
        Int orderId FK
        Decimal nominal "12,2"
        String nomorReferensi UK
        String catatan
        Int adminId FK
        DateTime createdAt
    }
    LogAdmin {
        Int id PK
        Int adminId FK
        String aksi
        String sasaran
        String alasan
        DateTime waktu
    }
```

### Cara menelusuri relasi

- **Dua peran pada satu tabel.** `Order.buyerId` dan `Order.artisId` masing-masing menunjuk satu `User`.
- **Satu ke nol atau satu.** `ProfilArtis.artisId` dan `Ulasan.orderId` sekaligus PK dan FK. Satu artis dapat menerima banyak ulasan dari pesanan berbeda.
- **Induk dan detail.** Pesanan baru dapat memiliki nol progres. Setiap unggahan menambah satu `ProgressUpdate` untuk satu `Order`. Riwayat keputusan tetap tersedia saat tahap yang sama diulang.
- **Banyak ke banyak.** `OrderAddOn` menghubungkan `Order` dan `AddOn`. PK gabungan `(orderId, addOnId)` memastikan satu baris per pasangan. Banyaknya unit disimpan dalam `jumlah`.
- **Kategori opsional pada paket.** Backend memakai kategori paket jika tersedia. Jika kosong, pembeli harus memilih kategori agar `Order.kategoriId` terisi.
- **Sasaran laporan.** Aplikasi menafsirkan `Laporan.targetId` menurut `jenis`. Hanya `pelaporId` yang menjadi FK di tabel tersebut.

### Daftar relasi

Setiap nama kolom di baris yang sama mewakili satu relasi tersendiri. Misalnya, satu pengguna dapat membuat 0..N pesanan sebagai pembeli dan mengerjakan 0..N pesanan sebagai artis.

| Induk | Anak dan kolom FK | Induk per anak | Anak per induk |
|---|---|:---:|:---:|
| `User.id` | `ProfilArtis.artisId` | 1 | 0..1 |
| `User.id` | `MetodeBayar.artisId` | 1 | 0..N |
| `User.id` | `Paket.artisId` | 1 | 0..N |
| `User.id` | `AddOn.artisId` | 1 | 0..N |
| `User.id` | `Order.buyerId` | 1 | 0..N |
| `User.id` | `Order.artisId` | 1 | 0..N |
| `User.id` | `LogAktivitas.userId` | 1 | 0..N |
| `User.id` | `Notifikasi.userId` | 1 | 0..N |
| `User.id` | `LanggananPush.userId` | 1 | 0..N |
| `User.id` | `Pesan.pengirimId` | 1 | 0..N |
| `User.id` | `Ulasan.artisId` | 1 | 0..N |
| `User.id` | `Laporan.pelaporId` | 1 | 0..N |
| `User.id` | `Pengembalian.adminId` | 1 | 0..N |
| `User.id` | `LogAdmin.adminId` | 1 | 0..N |
| `Kategori.id` | `Paket.kategoriId` | 0..1 | 0..N |
| `Kategori.id` | `Order.kategoriId` | 1 | 0..N |
| `Paket.id` | `Order.paketId` | 1 | 0..N |
| `AddOn.id` | `OrderAddOn.addOnId` | 1 | 0..N |
| `Order.id` | `OrderAddOn.orderId` | 1 | 0..N |
| `Order.id` | `ProgressUpdate.orderId` | 1 | 0..N |
| `Order.id` | `Pembayaran.orderId` | 1 | 0..N |
| `Order.id` | `LogAktivitas.orderId` | 1 | 0..N |
| `Order.id` | `Pesan.orderId` | 1 | 0..N |
| `Order.id` | `Ulasan.orderId` | 1 | 0..1 |
| `Order.id` | `Pengembalian.orderId` | 1 | 0..N |

### Nilai enum

| Tipe | Nilai yang diizinkan |
|---|---|
| `Role` | `ARTIS`, `BUYER`, `ADMIN` |
| `StatusOrder` | `DIAJUKAN`, `MENUNGGU_DP`, `DIKERJAKAN`, `MENUNGGU_REVIEW`, `MENUNGGU_PELUNASAN`, `SELESAI`, `DITOLAK`, `DIBATALKAN` |
| `Tahap` | `SKETSA`, `LINEART`, `PEWARNAAN`, `FINAL` |
| `Keputusan` | `MENUNGGU`, `SETUJU`, `REVISI` |
| `JenisPembayaran` | `DP`, `PELUNASAN` |
| `StatusPembayaran` | `MENUNGGU`, `TERVERIFIKASI`, `DITOLAK`, `KEDALUWARSA` |
| `CaraBayar` | `MANUAL`, `QRIS`, `VA` |
| `JenisLaporan` | `PESANAN`, `LISTING`, `PROFIL`, `ULASAN` |
| `JenisMetode` | `QRIS`, `BANK`, `EWALLET` |

[Dokumentasi desain database](backend/docs/02-erd.md) · [Migrasi SQL](backend/prisma/migrations/) · [Data demo](backend/prisma/seed.ts)

## 5. Aturan bisnis dan transaksi

### Contoh perhitungan satu pesanan

Misalkan harga paket Rp200.000, dua unit tambahan masing-masing Rp25.000, dan DP 40%. Server menghitung total **Rp250.000**, DP **Rp100.000**, dan sisa pelunasan **Rp150.000** setelah DP terverifikasi.

| Nilai | Perhitungan dan sumber data |
| --- | --- |
| Total | Harga paket ditambah jumlah seluruh hasil perkalian harga tambahan dengan kuantitasnya. Tambahan harus berasal dari artis yang sama dan jumlahnya minimal satu. |
| DP | `totalHarga × persenDPSaatPesan / 100`, dibulatkan ke rupiah penuh oleh [hitungDP](backend/src/services/order.helpers.ts). |
| Pelunasan | Total dikurangi jumlah DP terverifikasi. |
| Sisa yang dapat dikembalikan | Jumlah pembayaran terverifikasi dikurangi seluruh pengembalian yang sudah tercatat untuk pesanan itu. |
| Revisi terpakai | Jumlah progres berkeputusan `REVISI` untuk pesanan dan tahap yang sama. Kuota berlaku per tahap. |

Saat pesanan dibuat, server menyalin harga paket dan tambahan, persentase DP, kuota revisi, target hari, hak pakai, serta pertanyaan dan jawaban brief. Perubahan katalog berikutnya tidak mengubah nilai yang sudah disalin.

### Validasi di backend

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
| `POST` | `/orders/:id/accept`, `/orders/:id/reject`, `/orders/:id/cancel` | Keputusan artis dan pembatalan sesuai aturan |
| `POST` | `/orders/:id/progress`, `/orders/:id/approve`, `/orders/:id/revise` | Unggahan progres dan keputusan review |
| `POST` | `/orders/:id/payments` | Unggah bukti transfer manual |
| `POST` | `/orders/:id/payments/:paymentId/verify` | Verifikasi transfer manual oleh artis |
| `GET` | `/orders/:id/final` | Unduh final sesuai hak akses |
| CRUD | `/packages`, `/addons`, `/categories` | Pengelolaan data pendukung oleh artis sesuai hak akses |
| `GET` | `/options` | Pilihan formulir dari backend |
| `GET` | `/dashboard` | Rekap seluruh pesanan sesuai filter dan pengguna |
| `GET` | `/bagikan/:jenis/:id` | HTML pratinjau listing atau profil artis untuk tautan yang dibagikan |
| `POST` | `/orders/:id/auto-approve` | Persetujuan oleh artis setelah tenggat review |
| `GET`, `POST` | `/orders/:id/pesan` | Membaca dan mengirim pesan |
| `PUT` | `/orders/:id/ulasan` | Membuat atau mengubah ulasan |
| `GET` | `/orders/:id/cara-bayar` | Nominal, jenis tagihan dan metode yang tersedia |
| `POST` | `/orders/:id/tagihan` | Membuat tagihan QRIS atau VA |
| `POST` | `/orders/:id/payments/:paymentId/reject` | Artis menolak bukti manual |
| `POST` | `/orders/:id/payments/:paymentId/cek`, `/orders/:id/payments/:paymentId/tutup` | Memeriksa atau menutup tagihan |
| `POST` | `/pembayaran/notifikasi` | Penerimaan notifikasi Midtrans |
| `GET` | `/listings`, `/listings/:id`, `/profil/:id` | Jelajah publik, detail listing dan profil artis |
| `GET` | `/notifikasi`, `/media` | Notifikasi akun atau akses media privat |
| `POST` | `/laporan` | Pengajuan laporan pengguna |
| `GET` | `/admin/ringkas`, `/admin/laporan`, `/admin/riwayat` | Ringkasan, laporan dan riwayat admin |
| `POST` | `/admin/pesanan/:id/batalkan`, `/admin/pesanan/:id/pengembalian` | Pembatalan administratif dan pencatatan dana kembali |

`DELETE /orders/:id` membatalkan pengajuan dan mempertahankan riwayat, bukan menghapus pesanan secara permanen. Daftar utama mendukung `search`, `status`, `tahap`, `kategoriId`, `paketId`, `sortBy`, `order`, `page`, dan `limit`. Contoh:

```http
GET /api/orders?status=DIKERJAKAN&sortBy=createdAt&order=desc&page=1&limit=5
```

Pencarian mencakup judul, nama pembeli dan nama artis. Pilihan `sortBy` adalah `createdAt`, `totalHarga`, `batasDP`, `batasPelunasan` dan `batasReview`. Urutan bawaan memakai `createdAt` terbaru dahulu. Respons daftar menyertakan `data` dan `meta` berisi `page`, `limit`, `total`, dan `totalPages`. Ukuran halaman bawaan 10, maksimal 50. Kode error membedakan input tidak valid (`400`), autentikasi (`401`), akses (`403`), data tidak ditemukan (`404`), serta konflik aturan bisnis (`409`). Lihat [router aktif](backend/src/routes/) dan [controller](backend/src/controllers/) untuk seluruh endpoint dan validasi. [Kontrak API awal](backend/docs/03-kontrak-api.md) mencatat rancangan awal proyek.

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
| Masuk, daftar dan pemulihan | `/masuk`, `/daftar`, `/atur-ulang` | `akun.jsx` |
| Halaman dan editor profil artis | `/artis/:id`, `/profil` | `profile.jsx` |
| Pusat notifikasi | `/notifikasi` | `notifikasi.jsx` |
| Panel pengelola | `/admin` | `admin.jsx` |
| Kanvas bebas | `/studio` | `studio.jsx` |
| Ketentuan, pengembalian dan kontak | `/syarat`, `/pengembalian-dana`, `/kontak` | `info.jsx` |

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

```mermaid
flowchart TD
    A["Pembeli atau artis membuka dashboard"] --> B["Pilih pencarian, status, tahap, kategori atau paket"]
    B --> C["Backend membatasi pesanan sesuai akun dan filter"]
    C --> D["Hitung seluruh hasil tanpa paginasi"]
    D --> E["Total, distribusi, keterlambatan dan durasi tahap"]
    D --> F["Pembayaran terverifikasi dikurangi pengembalian"]
    D -->|Artis| G["Tampilkan pemakaian slot akun"]
    E --> H["Tampilkan rekap"]
    F --> H
    G --> H
```

Dashboard menampilkan jumlah pesanan, distribusi status/tahap/gaya, keterlambatan, rata-rata durasi tahap, pembayaran terverifikasi setelah dikurangi catatan pengembalian, serta slot untuk akun artis.

Filter diterapkan pada backend dan mencakup **seluruh hasil yang sesuai**, sehingga rekap tidak bergantung pada halaman daftar yang sedang dibuka. [Service monitoring](backend/src/services/monitoring.ts) menggunakan agregasi serta pembacaan data dalam transaksi `RepeatableRead`. Frontend meminta pembaruan setiap delapan detik saat tab aktif.

Rata-rata durasi dihitung dari waktu pada `LogAktivitas`. Verifikasi DP memulai pengukuran sketsa. Persetujuan progres menutup pengukuran tahap berjalan dan menjadi titik awal tahap berikutnya. Durasi ini mencakup waktu review.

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
[backend/.env.example](backend/.env.example) memuat contoh konfigurasi. Build lokal memakai API pada alamat yang sama dengan frontend;
biarkan `VITE_API` kosong pada lingkungan build lokal.

### 3. Jalankan PostgreSQL dan siapkan data demo

Untuk instalasi yang sudah berjalan, jalankan `npm run db:generate` dan `npm run db:deploy` dari `backend/` sebelum menjalankan versi baru. [Migrasi tenggat pelunasan](backend/prisma/migrations/20261215120000_batas_pelunasan/migration.sql) memberi pesanan lama yang masih menunggu pelunasan waktu 72 jam sejak migrasi. Lewati seed untuk mempertahankan data yang ada.

```powershell
Set-Location backend
docker compose up -d
docker compose exec db pg_isready -U komisio -d komisio
```

Lanjutkan setelah `pg_isready` menampilkan `accepting connections`. Jika
PostgreSQL masih memulai layanan, ulangi perintah `pg_isready`.

**Periksa `DATABASE_URL` sebelum menjalankan seed.** Seed lokal menghapus dan mengganti data aplikasi. Gunakan database demo terpisah.

```powershell
npm run db:deploy
npm run db:seed
Set-Location ..
```

Migrasi membentuk tabel. Seed lokal menyiapkan enam akun dan 13 pesanan contoh.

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

### Mode build dan layanan tambahan

| Kebutuhan | Perintah dari root | Hasil |
| --- | --- | --- |
| Marketplace lokal | `npm run build --prefix frontend` | `frontend/dist` disajikan oleh Express. Kanvas `/studio` tersedia di sini. |
| Pengembangan studio cloud | `npm run dev:firebase --prefix frontend` | Vite menjalankan aplikasi studio cloud di alamat yang dicetak terminal. |
| Build gabungan untuk hosting | `npm run build:live --prefix frontend` | `frontend/dist-live` berisi marketplace dan subfolder `awan/` untuk studio cloud. Build ini tidak melakukan deploy. |

Build gabungan memerlukan `VITE_KONTAK_NAMA` dan `VITE_KONTAK_EMAIL` sesuai [konfigurasi Vite](frontend/vite.config.js). Periksa `VITE_API` untuk tujuan API marketplace sebelum build. Mode `npm run demo --prefix frontend` memakai API pengembangan Neon secara bawaan. Gunakan `npm run dev --prefix frontend` untuk API lokal.

### Akun demo lokal

| Nama | Email | Peran |
| --- | --- | --- |
| Rina Ilustrasi | `rina@komisio.test` | Artis, tersedia satu slot setelah seed |
| Bima Art | `bima@komisio.test` | Artis, slot penuh setelah seed |
| Andi Pratama | `andi@komisio.test` | Pembeli |
| Dewi Anggraini | `dewi@komisio.test` | Pembeli |
| Sari Lestari | `sari@komisio.test` | Pembeli |
| Admin Komisio | `admin@komisio.test` | Admin |

Kata sandi seed lokal adalah `password123` kecuali `SEED_PASSWORD` diatur. Gunakan profil atau konteks browser terpisah untuk demonstrasi artis dan pembeli. Kredensial ini ditujukan untuk database demo lokal; akun deployment online bergantung pada konfigurasi dan data yang digunakan.

## 9. Pengujian dan bukti

Pengujian mencakup alur pesanan, penolakan tindakan yang melanggar aturan, dan kecocokan dashboard dengan seluruh hasil filter. Suite marketplace mengubah data. Gunakan database demo yang baru di-seed dengan kata sandi bawaan sebelum setiap suite. Pengujian studio pada situs publik memakai konteks browser terpisah dan draf kanvas lokal.

### Skenario yang dicakup

| Skenario | Langkah utama | Kondisi yang diperiksa | Skrip dan bukti |
| --- | --- | --- | --- |
| Alur berhasil | Buat pesanan, terima, bayar DP, selesaikan empat tahap, lunasi, unduh | Pesanan `SELESAI`, final dapat diunduh, slot kembali | `frontend/check-flow.cjs`, screenshot 01–05 |
| Pelunasan lewat tenggat | Uji persetujuan otomatis, bukti tertunda, pembatalan serentak dan notifikasi pembayaran terlambat | Slot kembali sekali, DP tetap tercatat dan file final terkunci | `backend/check-payment.ts` |
| Slot penuh | Bima mencoba menerima pengajuan | `409`, status tetap `DIAJUKAN`, slot tidak berubah | `backend/check-order.ts`, screenshot 06 |
| Kuota revisi habis | Pembeli meminta revisi melebihi kuota tahap | `409`, tidak ada revisi tambahan | `backend/check-order.ts`, `frontend/check-flow.cjs` |
| Persetujuan berulang | Kirim persetujuan untuk progres yang sama dua kali | Satu berhasil, permintaan berikutnya `409`, tahap naik sekali | `backend/check-order.ts` |
| Unduh sebelum lunas | Pemilik meminta file final sebelum `SELESAI` | `403` | `backend/check-order.ts`, `frontend/check-flow.cjs` |
| Dashboard lintas halaman | Ambil semua halaman dengan filter sama, bandingkan total dan status | Ringkasan sama dengan gabungan seluruh halaman | `frontend/check-flow.cjs`, screenshot 07 |

### Menjalankan pengujian browser

Dengan server lokal menyala, dependency sudah terpasang, dan database demo baru di-seed, jalankan dari root:

```powershell
$env:KOMISIO_URL = 'http://localhost:3000'
$env:KOMISIO_API = $env:KOMISIO_URL
$env:KOMISIO_EVIDENCE = Join-Path $env:TEMP 'komisio-screens'
node frontend/check-flow.cjs
```

Alur ini membutuhkan `PEMBAYARAN_SIMULASI=true`, `MIDTRANS_SERVER_KEY` kosong, dan `NODE_ENV` selain `production`. Skrip juga mencakup listing, referensi gambar, studio, serta profil artis. Simpan keluaran terminal untuk mencatat hasil pada revisi yang benar-benar diuji.

### Menjalankan pengujian backend

Dari folder `backend`, pada database demo baru di-seed dan server API menyala:

```powershell
npx tsx check-order.ts
```

`npx tsx --env-file=.env check-payment.ts` memeriksa pembayaran dengan gateway tiruan. `npx tsx --env-file=.env check-akun.ts` memeriksa akun, admin, percakapan, ulasan, laporan, dan notifikasi. Suite akun juga memeriksa perhitungan keterlambatan saat `DIKERJAKAN`, pengecualian waktu tunggu review, HTML pratinjau Bagikan, dan email dengan layanan Brevo tiruan. Siapkan ulang seed sebelum menjalankan suite yang membutuhkan kondisi awal.

### Hasil pengujian backend yang dicatat tim

[Pengujian business logic](backend/docs/04-backend-business-logic.md#7-pengujian-dengan-data-seed) mencatat **88/88 pemeriksaan lulus** untuk commit `521df74` pada 15 Desember 2026, menggunakan database Neon setelah seed.

Suite akun memakai token/sertifikat Firebase dan layanan Brevo tiruan untuk pemeriksaan integrasi. Cakupan ini mengecualikan pendaftaran Firebase dan tagihan Midtrans sungguhan.

Skrip pengujian memeriksa respons API dan kondisi data. Screenshot pada bagian 10 menunjukkan tampilan alur yang didokumentasikan tim.

### Hasil pengujian studio dan deployment

Tabel berikut merangkum catatan pengujian tim pada 15 Desember 2026. Status layanan publik dapat berubah setelah pengujian tersebut.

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
