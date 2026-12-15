# Backend Business Logic — Bagian Nasar

> **Pembaruan setelah versi yang diuji di bagian 7.** Persetujuan FINAL oleh pembeli atau artis menetapkan `batasPelunasan` 72 jam kemudian. Mulai tenggat itu, artis dapat membatalkan jika tidak ada bukti atau tagihan pelunasan yang menunggu. Lihat [proses bisnis terbaru](01-proses-bisnis.md) dan [pengujian pembayaran](../check-payment.ts).

Dokumen ini menjelaskan apa yang dibangun untuk bagian **Backend Business Logic** (Nasar), file yang
ditambahkan, bagaimana semuanya bergantung pada fondasi **Naoval** (System Design & Database), dan
bagian mana yang kemudian dikembangkan **Sakti**.

> Ringkasnya: Naoval membuat **bentuk data dan aturannya di atas kertas** (ERD, schema, seed, dokumen
> proses bisnis, draf kontrak API, kerangka Express). Bagian Nasar **menjalankan aturan itu di kode**:
> siapa boleh melakukan apa, kapan status boleh pindah, dan bagaimana data berubah bersama-sama dalam transaksi.
> Sakti lalu menambahkan login Firebase, pembayaran otomatis, dan fitur marketplace di atas kode tersebut.

Kondisi dokumen: sesuai kode commit `521df74` (15 Desember 2026). Endpoint lengkap ada di
[`03-kontrak-api.md`](03-kontrak-api.md).

---

## 1. Fitur bagian Nasar dan kondisinya sekarang

| No | Fitur | Endpoint | Dibuat | Kondisi sekarang |
|---|---|---|---|---|
| 1 | Token JWT Komisio | `signToken` / `verifyToken`, `GET /auth/me` | Nasar | Tetap dipakai semua endpoint |
| 2 | Login akun | `POST /auth/login` | Nasar | Tetap, tapi **hanya untuk akun seed**. Dibatasi 10 percobaan gagal / 15 menit (Sakti) |
| 3 | Pendaftaran akun | `POST /auth/register` | Nasar | **Diganti** `POST /auth/sesi` oleh Sakti: pendaftaran dan kata sandi ditangani Firebase (lihat 5.1) |
| 4 | Middleware role | `requireAuth`, `requireRole(...)` | Nasar | Tetap. `requireAuth` kini juga menolak akun yang ditutup admin (Sakti) |
| 5 | Cek kepemilikan pesanan | semua `/orders/:id/...` | Nasar | Tetap |
| 6 | CRUD pesanan | `GET/POST /orders`, `GET/PATCH/DELETE /orders/:id` | Nasar | Tetap. Brief kini menjawab pertanyaan listing, `DELETE` = batalkan pengajuan (Sakti) |
| 7 | Terima / tolak pesanan | `POST /orders/:id/accept` **[T1]**, `/reject` | Nasar | Tetap |
| 8 | Pembatalan + pengembalian slot | `POST /orders/:id/cancel` | Nasar | Tetap, ditambah pengecekan tagihan QRIS/VA aktif (Sakti) |
| 9 | Unggah bukti transfer | `POST /orders/:id/payments` | Nasar | Tetap untuk transfer manual. QRIS/VA ditambahkan Sakti |
| 10 | Verifikasi DP dan pelunasan | `POST /orders/:id/payments/:paymentId/verify` **[T3]** | Nasar | Logika sama, dipindah ke `services/pembayaran.ts` agar dipakai juga oleh pembayaran otomatis (Sakti) |
| 11 | Tolak bukti transfer | `POST /orders/:id/payments/:paymentId/reject` | Nasar | Tetap |
| 12 | Unggah WIP | `POST /orders/:id/progress` | Nasar | Tetap, ditambah cek `versi` / `tahap` (Sakti) |
| 13 | Setujui WIP + pindah tahap | `POST /orders/:id/approve`, `/auto-approve` **[T2]** | Nasar | Tetap, ditambah cek `versi` (Sakti) |
| 14 | Minta revisi + cek kuota | `POST /orders/:id/revise` | Nasar | Tetap, kuota dari salinan di pesanan, boleh melampirkan layer PNG (Sakti) |
| 15 | Unduh file final | `GET /orders/:id/final` | Nasar | Tetap, file dibaca lewat `lib/berkas.ts` (Sakti) |
| 16 | Log aktivitas | `catatLog()` | Nasar | Tetap, setiap log kini juga membuat notifikasi (Sakti) |
| 17 | Pencegahan aksi ganda | update bersyarat dalam transaksi | Nasar | Tetap, dan dipakai juga untuk mengunci upload bukti (Sakti) |

**Hasil uji terakhir** (15 Desember 2026, kode `521df74`, database Neon setelah seed): **88 dari 88 cek lolos**,
termasuk semua skenario di dokumen pembagian tugas (bagian 7).

---

## 2. File bagian Nasar

### 2.1 Posisi di `backend/src`

```
src/
├── index.ts                         (Naoval; Sakti: notifikasi & SIGTERM)
├── app.ts                           (Naoval; Nasar & Sakti mengubah)
├── types/express.d.ts               ★ Nasar   req.user = { id, role }
├── utils/
│   ├── http-error.ts                (Naoval)
│   └── jwt.ts                       ★ Nasar   signToken & verifyToken
├── middlewares/
│   ├── error-handler.ts             (Naoval; Nasar: multer & JSON rusak)
│   └── auth.ts                      ★ Nasar   requireAuth & requireRole   (Sakti: cek akun ditutup)
├── lib/
│   ├── prisma.ts                    (Naoval)
│   ├── upload.ts                    ★ Nasar   multer                      (Sakti: simpan lewat berkas.ts)
│   └── berkas.ts                    (Sakti)   folder uploads/ atau Neon Object Storage
├── services/
│   ├── order.helpers.ts             ★ Nasar   aturan bisnis bersama       (Sakti: notifikasi dari log)
│   ├── pembayaran.ts                (Sakti)   berisi terimaPembayaran = verifikasi Nasar (T3) yang dipindah
│   └── firebase.ts, gateway.ts, notifikasi.ts, brief.ts, ...   (Sakti)
├── controllers/
│   ├── auth.controller.ts           ★ Nasar   login, me                   (Sakti: masukFirebase)
│   ├── order.controller.ts          ★ Nasar   daftar, detail, buat, ubah  (Sakti: brief & snapshot paket)
│   ├── order-action.controller.ts   ★ Nasar   accept, reject, cancel, progress, approve, revise, auto-approve, final
│   ├── payment.controller.ts        ★ Nasar   unggah bukti, verifikasi, tolak  (Sakti: tagihan QRIS/VA)
│   └── media.controller.ts, percakapan.controller.ts               (Sakti)
└── routes/
    ├── index.ts                     (Naoval; Nasar & Sakti mendaftarkan router)
    ├── auth.routes.ts               ★ Nasar   (Sakti: /sesi, rate limit)
    ├── order.routes.ts              ★ Nasar   (Sakti: DELETE, tagihan, pesan, ulasan)
    └── catalog, listing, admin, notifikasi .routes.ts             (Sakti)
```

### 2.2 Isi setiap file buatan Nasar

| File | Isi |
|---|---|
| `types/express.d.ts` | Menambah `req.user` (`{ id, role }`) ke tipe `Request` Express |
| `utils/jwt.ts` | `signToken()` membuat token `{ id, role }` berlaku 1 hari, `verifyToken()` memeriksanya |
| `middlewares/auth.ts` | `requireAuth`: header `Authorization: Bearer <token>`, salah → 401. `requireRole(...)`: role tidak cocok → 403 |
| `lib/upload.ts` | Multer: field `bukti` → `uploads/bukti`, `gambar` → `uploads/preview`, `fileFinal` → `uploads/final`. Nama file acak, cek tipe file, ukuran maksimal, dan hapus file jika request gagal |
| `services/order.helpers.ts` | `ambilPesananMilik` (cek pemilik), `pastikanStatus`, `ubahStatusBersyarat` (anti aksi ganda), `pakaiSlot` / `kembalikanSlot`, `catatLog`, `hitungDP`, batas waktu DP dan review |
| `controllers/auth.controller.ts` | Login dengan bcrypt, `me` |
| `controllers/order.controller.ts` | Daftar (filter, search, sort, pagination lewat `filterDariQuery`), detail, buat pesanan (harga dihitung backend), ubah judul/brief |
| `controllers/order-action.controller.ts` | Semua aksi perpindahan status selain pembayaran |
| `controllers/payment.controller.ts` | Unggah bukti, verifikasi, tolak bukti |
| `routes/auth.routes.ts`, `routes/order.routes.ts` | Memetakan URL ke controller dan memasang `requireAuth`, `requireRole`, multer |

---

## 3. Hubungan dengan pekerjaan Naoval

Dokumen pembagian tugas menyebut: *"Nasar memerlukan Prisma Schema dan database dari Nauval."*

```mermaid
flowchart LR
    subgraph N["Naoval — Fondasi"]
        A[01-proses-bisnis.md<br/>diagram status & aturan]
        B[schema.prisma<br/>9 tabel awal + enum]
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

| Baris di dokumen Naoval | Di kode Nasar |
|---|---|
| DIAJUKAN → Artis Terima, syarat `slotTerpakai < slotMaks` | `terimaPesanan` → `pakaiSlot()` memakai field reference `slotTerpakai < slotMaks` dari README Naoval |
| MENUNGGU_DP → Artis Verifikasi DP → DIKERJAKAN, tahap SKETSA | `verifikasiPembayaran` → `terimaPembayaran` (jenis DP) |
| MENUNGGU_DP → Artis Batalkan jika `now > batasDP` | `batalkanPesanan` cabang artis |
| DIKERJAKAN → Pembeli Batalkan hanya tahap SKETSA | `batalkanPesanan` cabang pembeli |
| MENUNGGU_REVIEW → Setujui / Minta revisi (percabangan keputusan) | `setujuiProgress` / `mintaRevisi` |
| Jumlah REVISI di tahap ini < kuota | `mintaRevisi` menghitung `ProgressUpdate` berkeputusan REVISI |
| MENUNGGU_REVIEW → Artis Setujui otomatis jika `batasReview` lewat | `setujuiOtomatis` |
| SELESAI → Pembeli unduh file final | `unduhFinal` (selain SELESAI → 403) |
| Kapan slot terpakai (+1 terima, −1 lunas/batal) | `pakaiSlot()` di T1, `kembalikanSlot()` di T3 dan pembatalan |
| Tabel transaksi T1, T2, T3, pembatalan | Masing-masing dibungkus `prisma.$transaction(...)` dengan langkah yang sama |

### 3.2 `prisma/schema.prisma` → semua query

- Semua controller memakai Prisma Client hasil generate dari schema, sehingga salah nama kolom langsung
  ketahuan saat `npm run typecheck`.
- Desain Naoval yang dimanfaatkan langsung:
  - Kolom `status` dan `tahap` di `Order` → `approve` menaikkan `tahap`, `progress` memindah `status`.
  - `ProgressUpdate` sebagai tabel detail → jumlah revisi dihitung dengan `COUNT`.
  - `Pembayaran.nomorReferensi @unique` → satu bukti transfer tidak bisa dipakai dua kali.
  - `hargaSaatPesan` di `Order` dan `OrderAddOn` → diisi backend saat pesanan dibuat.
  - `User.slotMaks` / `slotTerpakai` → dasar T1 dan pengembalian slot.
  - `LogAktivitas` → ditulis di setiap aksi.
- Nasar **tidak mengubah schema**. Sakti kemudian menambah kolom dan tabel (lihat 5.3).

### 3.3 `prisma/seed.ts` → konsistensi dan pengujian

- Nama aksi log disamakan dengan seed (`TERIMA_PESANAN`, `VERIFIKASI_DP`, `SETUJUI_WIP_<TAHAP>`, `BATALKAN_DP_LEWAT`, …).
- Batas DP **2 hari** dan DP dibulatkan ke rupiah, sama dengan seed.
- Pesanan seed dipakai langsung untuk pengujian (bagian 7).

### 3.4 `docs/03-kontrak-api.md` → endpoint

- Path, method, role, body, dan kode status mengikuti draf Naoval (bagian 4.1–4.3).
- Format `{ success, message, data }` / `{ success:false, message, details }` dan `meta` pagination mengikuti bagian 2.
- Aturan yang belum ada di draf ditulis di dokumen itu juga, sesuai aturan Naoval:
  *"Kalau ada perubahan, ubah dokumen ini dulu, baru kodenya."*

### 3.5 Kerangka Express → error dan respons seragam

- `HttpError` dipakai di semua controller: `throw new HttpError(409, "Slot penuh")`.
- `error-handler.ts` tetap satu-satunya tempat error diubah jadi JSON. Nasar hanya menambah kasus multer dan JSON rusak.
- `lib/prisma.ts` dipakai bersama oleh semua controller.

---

## 4. Cara kerja transaksi (T1, T2, T3, batal)

1. **Cek awal di luar transaksi**: pesanan ada? pemiliknya benar? status sesuai? Jika tidak → 404 / 403 / 409.
2. **Di dalam `prisma.$transaction`**, setiap perubahan memakai **update bersyarat** (`updateMany` + `WHERE status = ...`).
   Jika 0 baris berubah, ada permintaan lain yang lebih dulu → 409 → **seluruh transaksi di-rollback**.

| Kode | Langkah di dalam transaksi |
|---|---|
| **T1** accept | slot +1 `WHERE slotTerpakai < slotMaks` (0 baris → "Slot penuh") → Order `WHERE status = DIAJUKAN` → MENUNGGU_DP + batasDP → log |
| **T2** approve / auto-approve | ProgressUpdate `WHERE keputusan = MENUNGGU` → SETUJU → Order `WHERE status = MENUNGGU_REVIEW AND tahap = X` → tahap+1 (atau MENUNGGU_PELUNASAN jika FINAL) → log |
| **T3** verifikasi pelunasan | Pembayaran `WHERE status = MENUNGGU` → TERVERIFIKASI → Order `WHERE status = MENUNGGU_PELUNASAN` → SELESAI → slot −1 → log |
| Batal | Order `WHERE status = ...` → DIBATALKAN → slot −1 jika sebelumnya terpakai → log |

Klik "Setujui" dua kali, bahkan bersamaan, hanya diproses sekali.

T3 sekarang berada di `terimaPembayaran()` (`services/pembayaran.ts`). Langkahnya sama dengan yang ditulis Nasar.
Fungsi itu dipanggil dari dua tempat:
- artis memverifikasi bukti transfer manual (endpoint `verify` buatan Nasar);
- gateway menyatakan tagihan QRIS/VA lunas (log `VERIFIKASI_<JENIS>_OTOMATIS`). Jika uang gateway masuk
  setelah pesanan pindah status, statusnya tidak diubah dan dicatat `PEMBAYARAN_PERLU_DITINJAU` untuk admin.

---

## 5. Perubahan Sakti pada bagian Nasar

### 5.1 Autentikasi: Firebase + JWT Komisio

```mermaid
sequenceDiagram
    participant B as Browser
    participant F as Firebase Auth
    participant K as Backend Komisio
    B->>F: email + kata sandi / Google
    F-->>B: ID token Firebase
    B->>K: POST /auth/sesi { idToken }
    K->>K: periksa tanda tangan, proyek, masa berlaku, email terverifikasi
    K-->>B: { token (JWT Komisio), user }
    B->>K: request lain + Authorization: Bearer <JWT Komisio>
    K->>K: requireAuth → requireRole → controller
```

- Kata sandi pengguna **tidak pernah** lewat backend Komisio. Pendaftaran, verifikasi email, dan reset sandi ditangani Firebase.
- Bagian 2 diagram (JWT Komisio, `requireAuth`, `requireRole`) tetap kode Nasar.
- `POST /auth/login` dengan bcrypt hanya tersisa untuk akun seed (`password123`) agar demo bisa jalan tanpa Firebase.

### 5.2 Pembayaran

| Sebelum | Sekarang |
|---|---|
| Hanya transfer manual + bukti | Manual (kode Nasar) **atau** tagihan QRIS / virtual account lewat Midtrans, atau mode simulasi untuk latihan |
| Verifikasi selalu oleh artis | Manual: artis. QRIS/VA: otomatis setelah status dibaca ulang dari Midtrans |
| Cek "bukti masih menunggu" sebelum transaksi | Cek dilakukan di dalam transaksi setelah baris pesanan dikunci, sehingga dua upload bersamaan tidak lolos keduanya |
| DP = `Paket.persenDP` | DP = `Order.persenDPSaatPesan` (salinan saat memesan), dibulatkan ke rupiah |

Endpoint `verify` dan `reject` hanya untuk pembayaran manual. Pembayaran QRIS/VA → 409 "diverifikasi otomatis".

### 5.3 Data dan file

| Perubahan | Pengaruh ke kode Nasar |
|---|---|
| Ketentuan paket disalin ke `Order` (`persenDPSaatPesan`, `kuotaRevisiSaatPesan`, `targetHariSaatPesan`) | `mintaRevisi` dan perhitungan DP membaca salinan ini, bukan `Paket` |
| Pertanyaan brief per listing, jawaban disalin ke `Order.jawaban` | `buatPesanan` memeriksa jawaban wajib; `deskripsiBrief` boleh kosong jika listing punya pertanyaan |
| `artisId` dan `kategoriId` di `POST /orders` diambil dari listing | Body cukup `judul`, `paketId`, `jawaban`, `addOns` |
| Upload disimpan lewat `lib/berkas.ts` (folder `uploads/` atau Neon Object Storage) | `upload.ts` menampung file di memori lalu menyimpannya; batas 9 MB per file |
| URL statis `/uploads/*` dihapus | Preview, bukti, referensi, dan QRIS dibuka lewat `GET /api/media?file=...` dengan JWT pemilik pesanan. File final tetap lewat `GET /orders/:id/final` |
| Detail pesanan | `fileFinalPath` disembunyikan sebelum SELESAI; ada tambahan `antrean` (perkiraan antrean artis) |

### 5.4 Pengaman tambahan

- `versi` (opsional) di `progress`, `approve`, `auto-approve`, `revise`: id WIP terakhir yang dilihat pengguna.
  Tidak cocok → 409, sehingga keputusan tidak diambil berdasarkan gambar yang sudah usang.
- `tahap` (opsional) di `progress`: tahap yang sedang dilihat artis. Tidak cocok → 409.
- `revise` boleh melampirkan `gambar` (layer masukan PNG maksimal 2048×2048).
- `DELETE /orders/:id`: pembeli membatalkan pengajuan, hanya saat DIAJUKAN. Data dan log tetap tersimpan.
- `catatLog()` sekaligus membuat notifikasi untuk pihak lain di pesanan.

---

## 6. Keputusan yang dipakai di kode

| Keputusan | Nilai |
|---|---|
| Batas bayar DP | 2 hari setelah pesanan diterima |
| Batas review pembeli | 3 hari setelah WIP diunggah; setelah lewat artis boleh "Setujui otomatis" |
| Besar DP | Persen DP listing, disalin ke pesanan saat memesan (default 50%) |
| Hapus pesanan | Tidak ada hapus permanen. `DELETE /orders/:id` dan `cancel` sama-sama mengubah status menjadi DIBATALKAN |
| `slotMaks` artis baru | Opsional saat membuat akun, default 3, rentang 1–20 |
| Artis membatalkan saat pembeli sedang membayar DP | Ditolak 409 selama ada bukti manual atau tagihan QRIS/VA yang masih menunggu |
| Nomor referensi bukti yang ditolak | Tidak bisa dipakai ulang (`@unique`) |

---

## 7. Pengujian dengan data seed

Hasil 15 Desember 2026 pada kode `521df74`: **88 / 88 lolos**.

| Skenario (dari dokumen tugas) | Pesanan seed | Hasil |
|---|---|---|
| Alur berhasil | "OC aku versi armor" | ✅ terima → DP → 4 tahap disetujui → pelunasan → unduh. Slot Rina 5 → 6 → 5, 14 baris log |
| Slot penuh | "Stiker chibi teman" (Bima) | ✅ 409, status tetap DIAJUKAN, slot tetap 2 |
| Kuota revisi habis | "Couple art anniversary" | ✅ 409, status tetap MENUNGGU_REVIEW |
| Permintaan berulang | "Couple art anniversary" | ✅ 2 approve bersamaan → satu 200, satu 409, tahap naik sekali |
| Akses sebelum lunas | "Headshot vtuber" | ✅ 403 |
| Setujui otomatis | "Pin-up poster" | ✅ berhasil, log `SETUJUI_OTOMATIS_SKETSA` |

Pengujian tambahan yang lolos:
- **Akses:** kepemilikan (403), role salah (403), tanpa token (401), ID tidak valid (400).
- **Pembatalan dan pembayaran:** pembatalan di tiap status, tolak bukti lalu unggah ulang, dua upload bukti bersamaan (hanya satu diterima).
- **File:** file `.exe` ditolak; preview hanya bisa dibuka pemilik lewat `/api/media`; file final tidak bisa dibuka lewat URL statis; unduhan final pesanan seed SELESAI berhasil.
- **Pesanan:** brief tanpa jawaban wajib ditolak; ketentuan paket tersalin ke pesanan; `DELETE` hanya saat DIAJUKAN; `versi` lama ditolak.
- **Daftar dan dashboard:** filter, search, sort, dan pagination; dashboard dengan filter.
- **Konsistensi slot:** di akhir uji, `slotTerpakai` setiap artis sama dengan jumlah pesanan aktifnya.

Belum diuji otomatis: pendaftaran lewat Firebase (butuh akun Firebase atau emulator) dan tagihan Midtrans sungguhan.

---

## 8. Catatan untuk anggota lain

- **Frontend**: setiap aksi mengembalikan pesanan terbaru di `data`. Gambar privat dibuka lewat
  `GET /api/media?file=<path>` dengan header JWT, bukan URL langsung.
- **Dashboard**: `filterDariQuery(req.query)` dari `order.controller.ts` dipakai `GET /dashboard`, sehingga filternya sama dengan `GET /orders`.
- **Demo tanpa Firebase**: masuk dengan akun seed lewat `POST /auth/login` (semua sandi `password123`).
