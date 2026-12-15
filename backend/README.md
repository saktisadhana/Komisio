# Komisio — Backend

Backend aplikasi **Komisio: Pelacakan Pesanan Komisi Gambar**
Proyek Akhir Pemrograman Web (ET234305) — Kelompok 10: Sakti, Dappa, Nasar, Naoval

Stack: **Express 5 · TypeScript · Prisma 7 · PostgreSQL** (lokal lewat Docker atau Neon)

## Dokumentasi

| File                                                   | Isi                                                                     |
| ------------------------------------------------------ | ----------------------------------------------------------------------- |
| [`docs/01-proses-bisnis.md`](docs/01-proses-bisnis.md) | Aktor, diagram status, aksi per status, aturan slot, transaksi T1–T3    |
| [`docs/02-erd.md`](docs/02-erd.md)                     | ERD 11 tabel, relasi, dan alasan setiap keputusan desain                 |
| [`docs/03-kontrak-api.md`](docs/03-kontrak-api.md)     | Draf kontrak API: format JSON, kode status, daftar endpoint per anggota |
| [`docs/04-backend-business-logic.md`](docs/04-backend-business-logic.md) | Bagian Nasar: fitur yang dibangun, file baru, hubungan dengan fondasi Naoval, hasil uji |

## Struktur folder

```
komisio-backend/
├── prisma/
│   ├── schema.prisma          # 11 model + 8 enum
│   ├── migrations/            # file SQL migration (dibuat Prisma)
│   └── seed.ts                # data awal untuk development & demo
├── prisma.config.ts           # konfigurasi Prisma 7 (URL database, seed)
├── src/
│   ├── index.ts               # titik masuk: menyalakan server
│   ├── app.ts                 # setup Express: cors, json, router, error handler
│   ├── function.ts            # titik masuk Neon Functions (lihat neon.ts)
│   ├── lib/berkas.ts          # simpan/baca/hapus unggahan: bucket Neon atau folder uploads/
│   ├── lib/prisma.ts          # satu PrismaClient yang dipakai bersama
│   ├── routes/index.ts        # router utama /api (tiap anggota menambah router di sini)
│   ├── middlewares/
│   │   └── error-handler.ts   # semua error → JSON { success:false, message, details }
│   ├── utils/http-error.ts    # throw new HttpError(409, "Slot penuh")
│   └── generated/prisma/      # hasil `prisma generate` (tidak di-commit)
├── uploads/                   # preview WIP, bukti transfer, file final
├── docs/
├── docker-compose.yml         # PostgreSQL 16 lokal
└── .env.example
```

Sudah ditambahkan (Nasar):

```
src/
├── types/express.d.ts              # req.user = { id, role }
├── utils/jwt.ts                    # signToken / verifyToken
├── middlewares/auth.ts             # requireAuth, requireRole("ARTIS" | "BUYER")
├── lib/upload.ts                   # multer: bukti / gambar / fileFinal
├── services/order.helpers.ts       # cek pemilik, update status bersyarat, slot, log, hitung DP
├── controllers/
│   ├── auth.controller.ts          # tukar token Firebase, login akun contoh, me
│   ├── order.controller.ts         # daftar, detail, buat, ubah pesanan
│   ├── order-action.controller.ts  # accept [T1], reject, cancel, progress, approve [T2], revise, auto-approve, final
│   └── payment.controller.ts       # unggah bukti, verifikasi DP / pelunasan [T3], tolak bukti
└── routes/auth.routes.ts, order.routes.ts
```

Katalog memakai router `/packages`, `/addons`, dan `/categories`. `GET /options` mengembalikan data pilihan form, termasuk paket dan tambahan per artis. `GET /dashboard` memakai filter yang sama dengan `GET /orders` dan menghitung rekap di seluruh hasil. Preview dan bukti transfer diambil melalui `GET /media?file=...` dengan JWT pemilik pesanan.

Untuk demo dengan frontend React, lihat [README di root repositori](../README.md).

Listing, profil artis, gambar publik, dan tujuan transfer ada di `routes/listing.routes.ts`. Validasi pertanyaan dan jawaban ada di `services/brief.ts`.

## Pembayaran

| Cara | Uang masuk ke | Verifikasi |
| --- | --- | --- |
| QRIS dan virtual account | Akun Midtrans platform | Otomatis. Status selalu dibaca ulang dari Midtrans sebelum pesanan berubah. |
| Transfer langsung | QRIS, rekening, atau e-wallet artis | Artis memeriksa bukti |

`services/gateway.ts` berbicara dengan Midtrans. `services/pembayaran.ts` membuat tagihan dan mencatat pelunasan dalam satu transaksi database.

1. Isi `MIDTRANS_SERVER_KEY` dengan Server Key sandbox.
2. Di dashboard Midtrans, arahkan Payment Notification URL ke `https://<domain>/api/pembayaran/notifikasi`. Di localhost langkah ini bisa dilewati karena halaman pembayaran memeriksa status sendiri.
3. Bayar tagihan lewat simulator Midtrans dan pastikan status pesanan berubah.

Tanpa kunci, `PEMBAYARAN_SIMULASI=true` menyalakan mode latihan. Jangan nyalakan di server publik karena pembeli bisa menandai tagihannya sendiri lunas.

Batas saat ini: dana gateway berhenti di akun Midtrans platform. Pencairan ke artis dan pengembalian dana dilakukan manual.

Uji aturan pembayaran dengan Midtrans tiruan, pada database demo yang baru di-seed:

```bash
npx tsx check-payment.ts
```

Uji akun, admin, percakapan, ulasan, laporan, dan notifikasi, juga pada database yang baru di-seed:

```bash
npx tsx check-akun.ts
```

## Cara menjalankan

```bash

# 0. Clone repo dan masuk ke folder backend
git clone https://github.com/saktisadhana/Komisio.git
cd Komisio/backend

# 1. Buat file .env
cp .env.example .env          # lalu sesuaikan DATABASE_URL

# 2. Install dependency (otomatis menjalankan prisma generate)
npm install

# 3. Siapkan database — pilih salah satu
docker compose up -d          # Pilihan A: PostgreSQL lokal
#   atau buat database di Neon  # Pilihan B

# 4. Buat tabel dari migration
npx prisma migrate dev

# 5. Isi data awal
npx prisma db seed

# 6. Jalankan server
npm run dev                   # http://localhost:3000/api/health
```

Reset database ke kondisi awal (hapus semua data, jalankan ulang migration): `npx prisma migrate reset`, lalu `npx prisma db seed`.
Lihat isi tabel lewat browser: `npx prisma studio`.

## Akun seed

Semua password: **`password123`**

| Nama           | Email             | Role  | Slot                   |
| -------------- | ----------------- | ----- | ---------------------- |
| Rina Ilustrasi | rina@komisio.test | ARTIS | 5 / 6 (masih ada sisa) |
| Bima Art       | bima@komisio.test | ARTIS | 2 / 2 (**penuh**)      |
| Andi Pratama   | andi@komisio.test | BUYER | —                      |
| Sari Lestari   | sari@komisio.test | BUYER | —                      |
| Dewi Anggraini | dewi@komisio.test | BUYER | —                      |
| Admin Komisio  | admin@komisio.test | ADMIN | —                     |

Akun admin sungguhan dibuat dengan `npm run admin -- email@kamu.com "Nama"`, lalu masuk memakai email itu.

## Pesanan seed untuk skenario uji

Seed berisi 13 pesanan di **kedelapan** status. Beberapa disiapkan khusus untuk skenario uji di brief:

| Skenario uji                 | Pesanan seed                                                                                                    | Yang dicoba                                                                                                  |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Alur berhasil                | **"OC aku versi armor"** (Andi → Rina, Halfbody + Background, DIAJUKAN)                                         | Rina terima → Andi unggah DP → Rina verifikasi → 4 tahap disetujui → pelunasan → unduh. Slot Rina 5 → 6 → 5. |
| Negatif: slot penuh          | **"Stiker chibi teman"** (Dewi → Bima, DIAJUKAN)                                                                | Bima menerima → ditolak "Slot penuh", status tetap DIAJUKAN, slot tetap 2.                                   |
| Negatif: kuota revisi habis  | **"Couple art anniversary"** (Andi → Rina, Halfbody kuota 2, sudah 2× revisi di LINEART)                        | Andi minta revisi ketiga → ditolak, status tetap MENUNGGU_REVIEW.                                            |
| Negatif: permintaan berulang | **"Couple art anniversary"** atau **"Pin-up poster"**                                                           | Kirim `approve` dua kali → kedua 409, tahap naik sekali.                                                     |
| Negatif: akses sebelum lunas | **"Headshot vtuber"** (Sari, MENUNGGU_PELUNASAN)                                                                | Sari unduh file final → 403.                                                                                 |
| Setujui otomatis             | **"Pin-up poster"** (Sari → Bima, batasReview sudah lewat)                                                      | Bima menekan Setujui otomatis → berhasil.                                                                    |
| Dashboard: Terlambat         | **"Fanart kelompok band"** (9 hari di PEWARNAAN, target 4) dan **"Karakter RPG"** (4 hari di LINEART, target 3) | Muncul sebagai Terlambat.                                                                                    |

## Catatan teknis

- **Prisma 7** memakai `prisma.config.ts` (URL database tidak lagi ditulis di `schema.prisma`) dan wajib memakai driver adapter `@prisma/adapter-pg` (lihat `src/lib/prisma.ts`).
- Untuk T1, update slot bersyarat bisa ditulis tanpa SQL mentah memakai _field reference_:
  ```ts
  const r = await tx.user.updateMany({
    where: { id: artisId, slotTerpakai: { lt: tx.user.fields.slotMaks } },
    data: { slotTerpakai: { increment: 1 } },
  });
  if (r.count === 0) throw new HttpError(409, "Slot penuh");
  ```
- Kolom `Decimal` dikembalikan Prisma sebagai objek `Decimal` dan menjadi **string** di JSON. Frontend memakai `Number(x)`.

## Kontribusi anggota

| Anggota       | Bagian                                                                                                                |
| ------------- | --------------------------------------------------------------------------------------------------------------------- |
| Naoval        | System design & database: proses bisnis, ERD, Prisma schema, migration, seed, struktur repo backend, draf kontrak API |
| Nasar         | Backend business logic: autentikasi JWT, role, aksi status, transaksi T1–T3, log                                      |
| Sakti / Dappa | Frontend React (nama menyusul sesuai pembagian)                                                                       |
| Sakti / Dappa | API pendukung, dashboard, pengujian, README (nama menyusul sesuai pembagian)                                          |
