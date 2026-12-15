# Backend Business Logic — Bagian Nasar

Dokumen ini menjelaskan apa saja yang sudah dibangun untuk bagian **Backend Business Logic** (Nasar),
file dan folder yang ditambahkan, serta bagaimana semuanya bergantung pada fondasi yang dibuat
**Naoval** (System Design & Database).

> Ringkasnya: Naoval membuat **"bentuk data dan aturannya di atas kertas"** (ERD, schema, seed, dokumen
> proses bisnis, draf kontrak API, kerangka Express). Bagian Nasar **menjalankan aturan itu di kode**:
> siapa boleh melakukan apa, kapan status boleh pindah, dan bagaimana data berubah bersama-sama dalam transaksi.

> **Perubahan sesudah dokumen ini:** `POST /auth/register` diganti `POST /auth/sesi`, yang menukar token Firebase
> dengan sesi Komisio. Percakapan, ulasan, laporan, notifikasi, dan admin dijelaskan di `03-kontrak-api.md` bagian 4.9–4.11.

---

## 1. Apa saja yang sudah dibangun

| No | Fitur | Endpoint | Status |
|---|---|---|---|
| 1 | Autentikasi JWT | `POST /auth/register`, `POST /auth/login`, `GET /auth/me` | ✅ diuji |
| 2 | Middleware role | `requireAuth`, `requireRole("ARTIS" \| "BUYER")` | ✅ diuji |
| 3 | Cek kepemilikan pesanan | dipakai di semua `/orders/:id/...` | ✅ diuji |
| 4 | CRUD pesanan | `GET /orders`, `GET /orders/:id`, `POST /orders`, `PATCH /orders/:id` | ✅ diuji |
| 5 | Terima / tolak pesanan | `POST /orders/:id/accept` **[T1]**, `POST /orders/:id/reject` | ✅ diuji |
| 6 | Pembatalan + pengembalian slot | `POST /orders/:id/cancel` | ✅ diuji |
| 7 | Unggah & verifikasi DP | `POST /orders/:id/payments`, `POST /orders/:id/payments/:paymentId/verify` | ✅ diuji |
| 8 | Tolak bukti pembayaran | `POST /orders/:id/payments/:paymentId/reject` | ✅ diuji |
| 9 | Unggah WIP | `POST /orders/:id/progress` | ✅ diuji |
| 10 | Setujui WIP + pindah tahap | `POST /orders/:id/approve` **[T2]**, `POST /orders/:id/auto-approve` **[T2]** | ✅ diuji |
| 11 | Minta revisi + cek kuota | `POST /orders/:id/revise` | ✅ diuji |
| 12 | Verifikasi pelunasan | `POST /orders/:id/payments/:paymentId/verify` **[T3]** | ✅ diuji |
| 13 | Unduh file final | `GET /orders/:id/final` | ✅ diuji |
| 14 | Log aktivitas | semua aksi di atas menulis ke `LogAktivitas` | ✅ diuji |
| 15 | Pencegahan aksi ganda | update bersyarat di dalam transaksi | ✅ diuji |

Hasil uji end-to-end ke database Neon: **74 dari 75 cek lolos.** Satu-satunya yang gagal adalah salah hitung di
skrip uji: alur lengkap menghasilkan tepat 14 baris log, sedangkan skrip mengharapkan minimal 15. Semua
skenario uji di dokumen pembagian tugas lolos (lihat bagian 6).

---

## 2. File dan folder yang ditambahkan / diubah

### 2.1 Struktur akhir `backend/src`

```
src/
├── index.ts                         (Naoval)  titik masuk server
├── app.ts                           (Naoval, DIUBAH Nasar)
├── lib/
│   ├── prisma.ts                    (Naoval)  PrismaClient bersama
│   └── upload.ts                    ★ BARU   konfigurasi multer untuk upload file
├── middlewares/
│   ├── error-handler.ts             (Naoval, DIUBAH Nasar)
│   └── auth.ts                      ★ BARU   requireAuth & requireRole
├── utils/
│   ├── http-error.ts                (Naoval)  class HttpError
│   └── jwt.ts                       ★ BARU   signToken & verifyToken
├── types/
│   └── express.d.ts                 ★ BARU   menambah req.user = { id, role }
├── services/
│   └── order.helpers.ts             ★ BARU   aturan bisnis yang dipakai bersama
├── controllers/                     ★ BARU (folder)
│   ├── auth.controller.ts           ★ BARU   register, login, me
│   ├── order.controller.ts          ★ BARU   daftar, detail, buat, ubah pesanan
│   ├── order-action.controller.ts   ★ BARU   accept, reject, cancel, progress, approve, revise, auto-approve, final
│   └── payment.controller.ts        ★ BARU   unggah bukti, verifikasi, tolak bukti
├── routes/
│   ├── index.ts                     (Naoval, DIUBAH Nasar)  mendaftarkan /auth dan /orders
│   ├── auth.routes.ts               ★ BARU
│   └── order.routes.ts              ★ BARU
└── generated/prisma/                (hasil `prisma generate` dari schema Naoval, tidak di-commit)
```

Folder `controllers/`, `services/`, dan `types/` adalah folder baru. README Naoval memang sudah menyebut
`src/controllers/`, `src/services/`, dan `src/middlewares/auth.ts` sebagai folder yang akan ditambahkan anggota lain.

### 2.2 Penjelasan setiap file baru

| File | Isi | Kenapa perlu |
|---|---|---|
| `types/express.d.ts` | Menambah properti `req.user` (`{ id, role }`) ke tipe `Request` Express | Supaya controller bisa membaca user yang login dengan aman di TypeScript |
| `utils/jwt.ts` | `signToken()` membuat token berisi `{ id, role }` (berlaku 1 hari), `verifyToken()` memeriksanya | Format payload sesuai kontrak API Naoval: `{ id, role }` |
| `middlewares/auth.ts` | `requireAuth` membaca header `Authorization: Bearer <token>` → 401 jika salah. `requireRole(...)` → 403 jika role tidak cocok | Pembatasan fitur artis vs pembeli |
| `lib/upload.ts` | Multer: field `bukti` → `uploads/bukti`, `gambar` → `uploads/preview`, `fileFinal` → `uploads/final`. Nama file acak, cek tipe file, maks 9 MB. Juga fungsi hapus file jika request gagal | Folder `uploads/bukti|preview|final` sudah disiapkan Naoval, tinggal diisi |
| `services/order.helpers.ts` | Fungsi bersama: `ambilPesananMilik` (cek pemilik), `pastikanStatus`, `ubahStatusBersyarat` (anti aksi ganda), `pakaiSlot` / `kembalikanSlot`, `catatLog`, `hitungDP`, konstanta batas waktu | Aturan yang sama dipakai banyak endpoint, ditulis sekali saja |
| `controllers/auth.controller.ts` | Register (hash bcrypt, validasi, email huruf kecil), login, me | Tugas autentikasi |
| `controllers/order.controller.ts` | Daftar pesanan (filter, search, sort, pagination), detail lengkap, buat pesanan (harga dihitung backend), ubah judul/brief | CRUD pesanan |
| `controllers/order-action.controller.ts` | Semua aksi perpindahan status kecuali pembayaran | Inti business logic |
| `controllers/payment.controller.ts` | Unggah bukti DP / pelunasan, verifikasi (termasuk T3), tolak bukti | Alur pembayaran |
| `routes/auth.routes.ts` | Memetakan URL `/auth/*` ke controller | — |
| `routes/order.routes.ts` | Memetakan URL `/orders/*` ke controller, memasang `requireAuth`, `requireRole`, dan multer | — |

### 2.3 File milik Naoval yang diubah

| File | Perubahan | Alasan |
|---|---|---|
| `src/app.ts` | Static file hanya untuk `/uploads/preview` dan `/uploads/bukti`. `/uploads/final` **tidak** dibuka | Sebelumnya `express.static("uploads")` membuka semua folder, sehingga file final bisa diunduh lewat URL langsung tanpa lunas |
| `src/routes/index.ts` | Menambahkan `router.use("/auth", ...)` dan `router.use("/orders", ...)`. Komentar `/paket` diganti `/packages` agar sesuai kontrak | Mendaftarkan router baru |
| `src/middlewares/error-handler.ts` | Ditambah: hapus file upload jika request gagal, error multer → 400, JSON rusak → 400 | Format error tetap sama: `{ success:false, message, details }` |
| `docs/03-kontrak-api.md` | Detail validasi auth + tabel "Aturan aksi yang sudah diimplementasikan" + daftar nama aksi log | Supaya frontend & anggota 4 tahu perilaku backend yang sebenarnya |
| `README.md` | Struktur folder baru + catatan `filterDariQuery()` untuk dashboard | — |
| `package.json` | Dependency baru: `multer`, `@types/multer` | Untuk upload file |
| `.env.example` | Contoh URL Neon memakai `sslmode=verify-full` | Menghilangkan peringatan SSL dari library `pg` |

File Naoval yang **tidak** diubah sama sekali: `prisma/schema.prisma`, `prisma/migrations/`, `prisma/seed.ts`,
`prisma.config.ts`, `src/lib/prisma.ts`, `src/utils/http-error.ts`, `src/index.ts`, `docs/01-proses-bisnis.md`, `docs/02-erd.md`.

---

## 3. Hubungan dengan pekerjaan Naoval

Dokumen pembagian tugas menyebut: *"Nasar memerlukan Prisma Schema dan database dari Nauval."*
Berikut bagaimana setiap hasil Naoval dipakai.

```mermaid
flowchart LR
    subgraph N["Naoval — Fondasi"]
        A[01-proses-bisnis.md<br/>diagram status & aturan]
        B[schema.prisma<br/>9 tabel + 6 enum]
        C[seed.ts<br/>akun & 13 pesanan uji]
        D[03-kontrak-api.md<br/>endpoint & format JSON]
        E[Kerangka Express<br/>prisma.ts, HttpError, error-handler]
    end
    subgraph S["Nasar — Business Logic"]
        F[Aturan status & transaksi<br/>T1, T2, T3, batal]
        G[Query Prisma bertipe<br/>controllers & helpers]
        H[Pengujian skenario]
        I[Endpoint /auth & /orders]
        J[Error & respons seragam]
    end
    A --> F
    B --> G
    C --> H
    D --> I
    E --> J
```

### 3.1 `docs/01-proses-bisnis.md` → aturan di kode

Tabel "aksi yang diizinkan per status" dari Naoval diterjemahkan satu per satu menjadi pengecekan di controller:

| Baris di dokumen Naoval | Di kode Nasar |
|---|---|
| DIAJUKAN → Artis Terima, syarat `slotTerpakai < slotMaks` | `terimaPesanan` → `pakaiSlot()` memakai `slotTerpakai < slotMaks` (contoh field reference dari README Naoval) |
| MENUNGGU_DP → Artis Verifikasi DP → DIKERJAKAN, tahap SKETSA | `verifikasiPembayaran` (jenis DP) |
| MENUNGGU_DP → Artis Batalkan jika `now > batasDP` | `batalkanPesanan` cabang artis |
| DIKERJAKAN → Pembeli Batalkan hanya tahap SKETSA | `batalkanPesanan` cabang pembeli |
| MENUNGGU_REVIEW → Setujui / Minta revisi (percabangan keputusan) | `setujuiProgress` / `mintaRevisi` |
| Jumlah REVISI di tahap ini < `kuotaRevisiPerTahap` | `mintaRevisi` menghitung `ProgressUpdate` berkeputusan REVISI |
| MENUNGGU_REVIEW → Artis Setujui otomatis jika `batasReview` lewat | `setujuiOtomatis` |
| SELESAI → Pembeli unduh file final | `unduhFinal` (selain SELESAI → 403) |
| Tabel "Kapan slot terpakai?" (+1 saat terima, −1 saat lunas/batal) | `pakaiSlot()` di T1, `kembalikanSlot()` di T3 dan pembatalan |
| Tabel transaksi T1, T2, T3, pembatalan | Masing-masing dibungkus `prisma.$transaction(...)` dengan langkah yang sama persis |

### 3.2 `prisma/schema.prisma` → semua query

- Semua controller memakai **Prisma Client hasil generate dari schema Naoval** (`src/generated/prisma`).
  Nama tabel, kolom, dan enum (`StatusOrder`, `Tahap`, `Keputusan`, `JenisPembayaran`, `StatusPembayaran`, `Role`)
  dipakai apa adanya, sehingga kesalahan nama kolom langsung ketahuan saat `npm run typecheck`.
- Desain Naoval yang dimanfaatkan langsung:
  - Dua kolom `status` dan `tahap` di `Order` → `approve` menaikkan `tahap`, `progress` memindah `status`.
  - `ProgressUpdate` sebagai tabel detail → jumlah revisi dihitung dengan `COUNT`, tanpa kolom tambahan.
  - `Pembayaran.nomorReferensi @unique` → satu bukti transfer tidak bisa dipakai dua kali.
  - `Paket.persenDP` → nominal DP dihitung dari sini.
  - `hargaSaatPesan` di `Order` dan `OrderAddOn` → diisi backend saat pesanan dibuat.
  - `User.slotMaks` / `slotTerpakai` → dasar T1 dan pengembalian slot.
  - `LogAktivitas` (`aksi`, `statusLama`, `statusBaru`) → ditulis di setiap aksi.
- **Schema tidak diubah sama sekali.** Semua kebutuhan business logic sudah tertampung oleh rancangan Naoval.

### 3.3 `prisma/seed.ts` → konsistensi dan pengujian

- Nama aksi log di kode **disamakan dengan seed** (`TERIMA_PESANAN`, `VERIFIKASI_DP`, `SETUJUI_WIP_<TAHAP>`, `BATALKAN_DP_LEWAT`, …),
  supaya riwayat dari seed dan dari aplikasi terlihat seragam.
- Batas DP **2 hari** dan rumus DP `round(totalHarga × persenDP / 100)` disamakan dengan seed.
- Pesanan seed yang disiapkan Naoval dipakai langsung untuk pengujian (lihat bagian 6).

### 3.4 `docs/03-kontrak-api.md` → endpoint

- Semua path, method, role, body, dan kode status mengikuti draf Naoval (bagian 4.1 dan 4.3).
- Format respons `{ success, message, data }` / `{ success:false, message, details }` dan `meta` untuk pagination mengikuti bagian 2.
- Hal yang belum diatur draf ditambahkan ke dokumen itu (bukan dokumen terpisah), sesuai aturan Naoval:
  *"Kalau ada perubahan, ubah dokumen ini dulu, baru kodenya."*

### 3.5 Kerangka Express → error dan respons seragam

- `HttpError` dari Naoval dipakai di semua controller: `throw new HttpError(409, "Slot penuh")`.
- `error-handler.ts` Naoval tetap jadi satu-satunya tempat error diubah jadi JSON. Penanganan P2002 (unique) dan P2025 (not found)
  dari Naoval tetap dipakai, Nasar hanya menambah kasus multer dan JSON rusak.
- `lib/prisma.ts` (satu `PrismaClient` dengan adapter `pg`) dipakai bersama oleh semua controller.

---

## 4. Cara kerja transaksi (T1, T2, T3, batal)

Semua transaksi memakai pola yang sama:

1. **Cek awal di luar transaksi**: pesanan ada? pemiliknya benar? status sesuai? Jika tidak → 404 / 403 / 409 dengan pesan yang jelas.
2. **Di dalam `prisma.$transaction`**, setiap perubahan memakai **update bersyarat** (`updateMany` + `WHERE status = ...`).
   Jika 0 baris berubah, artinya ada permintaan lain yang lebih dulu → lempar 409 → **seluruh transaksi di-rollback**.

| Kode | Langkah di dalam transaksi |
|---|---|
| **T1** accept | slot +1 `WHERE slotTerpakai < slotMaks` (0 baris → "Slot penuh") → Order `WHERE status = DIAJUKAN` → MENUNGGU_DP + batasDP → log |
| **T2** approve / auto-approve | ProgressUpdate `WHERE keputusan = MENUNGGU` → SETUJU → Order `WHERE status = MENUNGGU_REVIEW AND tahap = X` → tahap+1 (atau MENUNGGU_PELUNASAN jika FINAL) → log |
| **T3** verify pelunasan | Pembayaran `WHERE status = MENUNGGU` → TERVERIFIKASI → Order `WHERE status = MENUNGGU_PELUNASAN` → SELESAI → slot −1 → log |
| Batal | Order `WHERE status = ...` → DIBATALKAN → slot −1 jika sebelumnya terpakai → log |

Karena itu, klik "Setujui" dua kali (bahkan bersamaan) hanya diproses sekali.

---

## 5. Keputusan yang diambil (perlu disepakati kelompok)

| Keputusan | Nilai | Catatan |
|---|---|---|
| Batas bayar DP | 2 hari setelah diterima | Sama dengan seed |
| Batas review pembeli | 3 hari setelah WIP diunggah | Setelah lewat, artis boleh "Setujui otomatis" |
| Besar DP | `Paket.persenDP` (default 50%) | Menjawab poin 1 bagian "Yang perlu diputuskan" di kontrak |
| Hapus pesanan | Tidak ada DELETE, diganti Batalkan | Poin 3 di kontrak |
| `slotMaks` saat register artis | Opsional, default 3, rentang 1–20 | Tanpa ini artis baru punya slot 0 dan tidak bisa menerima pesanan |
| Artis membatalkan saat ada bukti DP menunggu | Ditolak, harus verifikasi/tolak bukti dulu | Agar pembeli yang sudah bayar tidak dirugikan |
| Nomor referensi dari bukti yang ditolak | Tidak bisa dipakai ulang | Akibat `@unique` di schema |
| `GET /orders` lengkap | Dibuat Nasar | Di dokumen tugas ini bagian bersama Anggota 4; `filterDariQuery()` bisa dipakai ulang untuk dashboard |

---

## 6. Pengujian dengan data seed Naoval

| Skenario (dari dokumen tugas) | Pesanan seed | Hasil |
|---|---|---|
| Alur berhasil | "OC aku versi armor" | ✅ terima → DP → 4 tahap disetujui → pelunasan → unduh. Slot Rina 5 → 6 → 5 |
| Slot penuh | "Stiker chibi teman" (Bima) | ✅ 409, status tetap DIAJUKAN, slot tetap 2 |
| Kuota revisi habis | "Couple art anniversary" | ✅ 409, status tetap MENUNGGU_REVIEW |
| Permintaan berulang | "Couple art anniversary" | ✅ 2 approve bersamaan → satu 200, satu 409, tahap naik sekali |
| Akses sebelum lunas | "Headshot vtuber" | ✅ 403 |
| Setujui otomatis | "Pin-up poster" | ✅ berhasil, log `SETUJUI_OTOMATIS_SKETSA` |

Pengujian tambahan yang juga lolos: kepemilikan (403), role salah (403), tanpa token (401), ID tidak valid (400),
pembatalan di tiap status, tolak bukti lalu unggah ulang, file `.exe` ditolak, upload gagal tidak meninggalkan file,
file final tidak bisa dibuka lewat URL statis, filter/search/sort/pagination, dan konsistensi akhir
`slotTerpakai` = jumlah pesanan aktif untuk setiap artis.

---

## 7. Catatan untuk anggota lain

- **Frontend**: semua aksi mengembalikan pesanan terbaru di `data`, jadi halaman bisa langsung memperbarui tampilan.
  Upload memakai `multer` dengan nama field `bukti`, `gambar`, dan `fileFinal`. Gambar WIP dibuka lewat `http://localhost:3000/<gambarPreviewPath>`.
- **Anggota 4 (dashboard)**: pakai `filterDariQuery(req.query)` dari `order.controller.ts` agar filter dashboard sama dengan `GET /orders`.
  Router `/packages`, `/addons`, `/categories`, `/options`, `/dashboard` belum dibuat.
- **Pesanan seed yang sudah SELESAI** punya `fileFinalPath`, tapi file aslinya tidak ada di folder `uploads`, sehingga unduhannya → 404.
  Ini wajar untuk data seed.
