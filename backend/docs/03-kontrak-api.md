# Kontrak API Komisio (DRAF — untuk disepakati bersama)

> Dokumen ini adalah **usulan** dari bagian System Design. Nama endpoint, format JSON, dan kode status di bawah
> perlu disepakati Naoval, Nasar, Sakti, dan Dappa **sebelum** implementasi paralel dimulai.
> Kalau ada perubahan, ubah dokumen ini dulu, baru kodenya.

## 1. Aturan umum

| Hal | Kesepakatan |
|---|---|
| Base URL | `http://localhost:3000/api` |
| Nama path URL | bahasa Inggris, huruf kecil, jamak: `/orders`, `/packages`, `/addons`, `/categories` |
| Nama field JSON | **sama persis** dengan nama kolom di Prisma (`totalHarga`, `slotTerpakai`, ...) supaya tidak perlu mapping |
| Nilai enum | huruf besar sesuai schema: `MENUNGGU_REVIEW`, `SKETSA`, `ARTIS` |
| Tanggal | string ISO 8601, contoh `"2026-12-08T13:00:00.000Z"` |
| Uang (`Decimal`) | dikirim sebagai **string**, contoh `"250000"`. Frontend memakai `Number(x)` sebelum menghitung/menampilkan. |
| Autentikasi | header `Authorization: Bearer <token>`. Payload JWT: `{ id, role }`. |
| Upload file | `multipart/form-data`, disimpan di folder `uploads/` backend |

## 2. Format respons

**Berhasil:**
```json
{ "success": true, "message": "Pesanan diterima", "data": { } }
```

**Berhasil, untuk daftar (pagination):**
```json
{
  "success": true,
  "message": "OK",
  "data": [ ],
  "meta": { "page": 1, "limit": 10, "total": 13, "totalPages": 2 }
}
```

**Gagal:**
```json
{ "success": false, "message": "Slot penuh", "details": null }
```

Untuk error validasi, `details` berisi daftar field yang salah:
```json
{ "success": false, "message": "Input tidak valid", "details": { "judul": "Judul wajib diisi" } }
```

## 3. Kode status HTTP

| Kode | Dipakai saat | Contoh |
|---|---|---|
| 200 | Berhasil | GET, aksi berhasil |
| 201 | Data baru dibuat | POST /orders |
| 400 | Input tidak valid | judul kosong, jumlah add-on 0 |
| 401 | Belum login / token salah | tanpa header Authorization |
| 403 | Sudah login tapi tidak berhak | pembeli menyetujui pesanan orang lain, unduh file final sebelum SELESAI |
| 404 | Data tidak ada | /orders/999 |
| 409 | Bertentangan dengan aturan bisnis / data saat ini | slot penuh, kuota revisi habis, klik setujui dua kali, status tidak sesuai, nomorReferensi sudah dipakai |

## 4. Daftar endpoint

### 4.1 Autentikasi — *Nasar*

| Method | Path | Role | Body / Keterangan |
|---|---|---|---|
| POST | `/auth/sesi` | publik | `{ idToken, nama?, role?, slotMaks? }` → `{ token, user }`, atau `{ perluProfil: true, nama, email }` kalau akun baru belum memilih peran |
| POST | `/auth/login` | publik | `{ email, password }` → `{ token, user }`. Hanya untuk akun contoh dari seed |
| GET | `/auth/me` | login | `user` yang sedang login |

`user` = `{ id, nama, email, role, slotMaks, slotTerpakai, createdAt }` (password tidak pernah dikirim).

Pengguna masuk lewat Firebase di browser, lalu browser mengirim ID token ke `/auth/sesi`:
- Token palsu, kedaluwarsa, atau dari proyek Firebase lain → **401**. Email belum diverifikasi → **403**. Akun ditutup → **403** beserta alasannya.
- `role` = `ARTIS` / `BUYER`. `ADMIN` tidak bisa diminta dari sini.
- `slotMaks` hanya untuk `ARTIS`: bilangan bulat 1–20, default **3**.

Login akun contoh gagal → **401** "Email atau password salah". Token berlaku **1 hari**. Akun dibaca dari database di setiap permintaan, jadi akun yang ditutup langsung mendapat **401**.

### 4.2 Pesanan (CRUD) — *Nasar + Anggota 4*

| Method | Path | Role | Keterangan |
|---|---|---|---|
| GET | `/orders` | login | Daftar. Pembeli hanya melihat pesanannya, artis hanya pesanan untuknya. |
| GET | `/orders/:id` | pemilik | Detail + addOns + progress (riwayat WIP) + pembayaran + logs |
| POST | `/orders` | BUYER | Buat pesanan |
| PATCH | `/orders/:id` | BUYER pemilik | Ubah `judul`/`deskripsiBrief`, hanya saat `DIAJUKAN` |

**Query `GET /orders`:**

| Parameter | Contoh | Fungsi |
|---|---|---|
| `search` | `armor` | cari di `judul`, nama pembeli, atau nama artis (tidak peka huruf besar/kecil) |
| `status` | `DIKERJAKAN` | filter |
| `tahap` | `LINEART` | filter |
| `kategoriId` | `1` | filter |
| `paketId` | `2` | filter |
| `sortBy` | `createdAt` \| `totalHarga` \| `batasDP` \| `batasReview` | kolom urutan (default `createdAt`) |
| `order` | `asc` \| `desc` | arah urutan (default `desc`) |
| `page` | `1` | halaman (default 1) |
| `limit` | `10` | jumlah per halaman (default 10, maksimal 50) |

**Body `POST /orders`:**
```json
{
  "judul": "OC aku versi armor",
  "artisId": 1,
  "paketId": 2,
  "kategoriId": 1,
  "deskripsiBrief": "Catatan tambahan, boleh kosong jika listing punya pertanyaan",
  "jawaban": { "q1": "Ksatria dengan armor perak" },
  "addOns": [{ "addOnId": 1, "jumlah": 1 }]
}
```
Jika ada gambar referensi, kirim `multipart/form-data`: field `data` berisi JSON di atas, gambar di field `ref_<idPertanyaan>` (maksimal 5 per pertanyaan).

`hargaSaatPesan` dan `totalHarga` **tidak** dikirim frontend; backend menghitungnya dari paket dan add-on.

### 4.3 Aksi perpindahan status — *Nasar*

| Method | Path | Role | Body | Status sebelum → sesudah |
|---|---|---|---|---|
| POST | `/orders/:id/accept` | ARTIS | — | DIAJUKAN → MENUNGGU_DP **[T1]** |
| POST | `/orders/:id/reject` | ARTIS | — | DIAJUKAN → DITOLAK |
| POST | `/orders/:id/cancel` | BUYER / ARTIS | — | lihat syarat di `01-proses-bisnis.md` |
| POST | `/orders/:id/payments` | BUYER | multipart: `bukti` (file), `nomorReferensi` | tetap; jenis DP/PELUNASAN ditentukan backend dari status |
| POST | `/orders/:id/payments/:paymentId/verify` | ARTIS | — | MENUNGGU_DP → DIKERJAKAN, atau MENUNGGU_PELUNASAN → SELESAI **[T3]** |
| POST | `/orders/:id/payments/:paymentId/reject` | ARTIS | — | pembayaran → DITOLAK, status pesanan tetap |
| POST | `/orders/:id/progress` | ARTIS | multipart: `gambar` (file), `catatanArtis`; pada tahap FINAL juga `fileFinal` | DIKERJAKAN → MENUNGGU_REVIEW |
| POST | `/orders/:id/approve` | BUYER | — | MENUNGGU_REVIEW → DIKERJAKAN (tahap +1) / MENUNGGU_PELUNASAN **[T2]** |
| POST | `/orders/:id/revise` | BUYER | `{ catatanBuyer }` | MENUNGGU_REVIEW → DIKERJAKAN (tahap sama) |
| POST | `/orders/:id/auto-approve` | ARTIS | — | sama seperti approve, hanya jika `batasReview` lewat |
| GET | `/orders/:id/final` | BUYER pemilik | — | unduh file penuh, hanya jika `SELESAI` (selain itu 403) |

#### Aturan aksi yang sudah diimplementasikan (Nasar)

| Hal | Aturan |
|---|---|
| Kepemilikan | Setiap endpoint `/orders/:id/...` mengecek pemilik: pembeli = `buyerId`, artis = `artisId`. Bukan pemilik → **403**, pesanan tidak ada → **404**, `:id` bukan angka → **400**. |
| Status salah | Aksi di status yang tidak sesuai → **409** dengan pesan status sekarang dan status yang dibutuhkan. |
| Aksi ganda | Perpindahan status memakai update bersyarat (`WHERE status = ...`) di dalam transaksi. Permintaan kedua / bersamaan → **409**, tidak ada perubahan ganda. |
| Batas DP | `batasDP` = waktu diterima + **2 hari**. |
| Batas review | `batasReview` = waktu WIP diunggah + **3 hari**. Dikosongkan lagi setelah pembeli memutuskan. |
| Nominal pembayaran | Dihitung backend, tidak dikirim frontend. DP = `totalHarga × Paket.persenDP / 100` (dibulatkan). Pelunasan = `totalHarga − DP terverifikasi`. |
| Unggah bukti | Ditolak **409** jika masih ada bukti jenis yang sama berstatus MENUNGGU, atau `nomorReferensi` sudah pernah dipakai (termasuk bukti yang ditolak). |
| Batalkan | Pembeli: `DIAJUKAN`, atau `DIKERJAKAN` + tahap `SKETSA` (DP hangus, slot kembali). Artis: `MENUNGGU_DP` setelah `batasDP` lewat **dan** tidak ada bukti DP yang belum diperiksa (slot kembali). Selain itu **409**. |
| Revisi | `catatanBuyer` wajib. Kuota habis (`jumlah REVISI tahap ini ≥ kuotaRevisiPerTahap`) → **409**. |
| Unggah WIP | `gambar` wajib. `fileFinal` wajib di tahap FINAL dan ditolak di tahap lain. |
| File | `bukti` & `gambar`: jpg/jpeg/png/webp. `fileFinal`: jpg/jpeg/png/webp/zip/psd/pdf. Maks 9 MB per file dan 10 MB per permintaan. Nama file diacak. Request yang gagal menghapus lagi file yang sudah terunggah. |
| Akses file | `/uploads/preview/*` dan `/uploads/bukti/*` bisa dibuka langsung. `/uploads/final/*` **tidak**; hanya lewat `GET /orders/:id/final`. |
| Respons aksi | `data` = pesanan terbaru setelah aksi (atau pembayaran, untuk unggah/tolak bukti). |

Nama `aksi` di `LogAktivitas`: `BUAT_PESANAN`, `UBAH_PESANAN`, `TERIMA_PESANAN`, `TOLAK_PESANAN`,
`BATALKAN_PESANAN`, `BATALKAN_DP_HANGUS`, `BATALKAN_DP_LEWAT`, `UNGGAH_BUKTI_DP`, `UNGGAH_BUKTI_PELUNASAN`,
`VERIFIKASI_DP`, `VERIFIKASI_PELUNASAN`, `TOLAK_BUKTI_DP`, `TOLAK_BUKTI_PELUNASAN`, `UNGGAH_WIP_<TAHAP>`,
`SETUJUI_WIP_<TAHAP>`, `SETUJUI_OTOMATIS_<TAHAP>`, `MINTA_REVISI_<TAHAP>`.

### 4.4 Data pendukung (CRUD) — *Anggota 4*

| Resource | Path | Siapa boleh ubah |
|---|---|---|
| Paket | `GET/POST /packages`, `GET/PATCH/DELETE /packages/:id` | ARTIS pemilik |
| Add-on | `GET/POST /addons`, `GET/PATCH/DELETE /addons/:id` | ARTIS pemilik |
| Kategori | `GET/POST /categories`, `PATCH/DELETE /categories/:id` | ARTIS, selama gaya tidak dipakai artis lain (**409**) |

Menghapus paket/add-on/kategori yang sudah dipakai pesanan akan ditolak database (foreign key). Backend mengubahnya menjadi **409** "Data masih dipakai pesanan".

### 4.5 Pilihan dropdown — *Anggota 4*

| Path | Isi |
|---|---|
| `GET /options/artists` | `[{ id, nama, slotMaks, slotTerpakai }]` |
| `GET /options/packages?artisId=1` | paket milik artis tsb |
| `GET /options/addons?artisId=1` | add-on milik artis tsb |
| `GET /options/categories` | semua kategori |
| `GET /options/statuses` | 8 status (dari enum Prisma) |
| `GET /options/stages` | 4 tahap (dari enum Prisma) |

### 4.6 Dashboard — *Anggota 4*

`GET /dashboard/summary` menerima filter yang **sama** dengan `GET /orders` (`search`, `status`, `tahap`, `kategoriId`, `paketId`), tanpa `page`/`limit`.

```json
{
  "success": true,
  "data": {
    "perStatus":   [{ "status": "DIKERJAKAN", "jumlah": 3 }],
    "perTahap":    [{ "tahap": "SKETSA", "jumlah": 7 }],
    "slotArtis":   [{ "artisId": 1, "nama": "Rina Ilustrasi", "slotTerpakai": 5, "slotMaks": 6 }],
    "pendapatan":  { "dp": "876000", "pelunasan": "165000", "total": "1041000" },
    "terlambat":   2,
    "rataRataHariPerTahap": [{ "tahap": "SKETSA", "hari": 3.0 }]
  }
}
```
Rekap dihitung di database (`groupBy` / `count`) dari **seluruh** data yang memenuhi filter, bukan dari data satu halaman.

### 4.7 Listing, profil, dan tujuan transfer

| Method | Path | Role | Keterangan |
|---|---|---|---|
| GET | `/listings` | publik | Listing terbit. Filter pencarian, gaya, harga maksimal, dan slot; sortir; pagination |
| GET | `/listings/:id` | publik | Detail listing terbit. Draf menghasilkan **404** |
| GET | `/listings/saya`, `/listings/saya/:id` | ARTIS | Termasuk draf. Buat dan ubah lewat `/packages` |
| POST | `/gambar` | ARTIS | multipart `publik`, maksimal 8 gambar. Mengembalikan nama file |
| GET | `/berkas/:nama` | publik | Gambar publik |
| GET | `/profil/:id` | publik | Profil dan listing artis |
| PUT | `/profil` | ARTIS | Simpan profil sendiri |
| GET/POST/DELETE | `/metode-bayar`, `/metode-bayar/:id` | ARTIS | QRIS, rekening, atau e-wallet milik sendiri |

### 4.8 Tagihan QRIS dan virtual account

| Method | Path | Role | Keterangan |
|---|---|---|---|
| GET | `/orders/:id/cara-bayar` | BUYER pemilik | Cara yang aktif dan tujuan transfer artis |
| POST | `/orders/:id/tagihan` | BUYER pemilik | Buat tagihan QRIS atau VA. Satu tagihan aktif per pesanan |
| POST | `/orders/:id/payments/:paymentId/cek` | BUYER pemilik | Baca ulang status dari gateway |
| POST | `/orders/:id/payments/:paymentId/tutup` | BUYER pemilik | Tutup tagihan untuk ganti cara |
| POST | `/orders/:id/payments/:paymentId/simulasi` | BUYER pemilik | Hanya mode latihan |
| POST | `/pembayaran/notifikasi` | Midtrans | Tanda tangan diperiksa, lalu status dibaca ulang dari Midtrans |

### 4.9 Percakapan, ulasan, dan laporan

| Method | Path | Role | Keterangan |
|---|---|---|---|
| GET/POST | `/orders/:id/pesan` | pemilik pesanan, ADMIN | 200 pesan terakhir / kirim `{ isi }`, maks. 1.000 karakter dan 20 pesan per menit |
| PUT | `/orders/:id/ulasan` | BUYER pemilik | `{ nilai 1–5, isi? }`, hanya saat SELESAI, boleh diubah |
| POST | `/laporan` | login | `{ jenis: PESANAN\|LISTING\|PROFIL\|ULASAN, targetId, alasan }`. Untuk ulasan, `targetId` = id pesanan |

### 4.10 Notifikasi

| Method | Path | Role | Keterangan |
|---|---|---|---|
| GET | `/notifikasi` | login | `data[]` dan `meta { belum, kunciPush }` |
| POST | `/notifikasi/baca` | login | `{ id }` untuk satu, kosong untuk semua |
| POST/DELETE | `/notifikasi/push` | login | Simpan / lepas langganan Web Push perangkat ini |

### 4.11 Admin

Semua hanya untuk ADMIN. Setiap POST wajib membawa `alasan` (5–500 karakter) dan tercatat di `LogAdmin`.

| Method | Path | Keterangan |
|---|---|---|
| GET | `/admin/ringkas`, `/admin/laporan`, `/admin/pesanan`, `/admin/akun`, `/admin/listing`, `/admin/riwayat` | Daftar. `search`, `selesai=1`, dan `ditinjau=1` opsional |
| POST | `/admin/laporan/:id/selesai` | Jawab laporan |
| POST | `/admin/akun/:id/tutup`, `/buka` | Tutup akun beserta listingnya / buka lagi |
| POST | `/admin/listing/:id/turunkan`, `/pulihkan` | Artis tidak bisa menerbitkan selama diturunkan |
| POST | `/admin/ulasan/:orderId/sembunyikan`, `/tampilkan` | |
| POST | `/admin/profil/:id/kosongkan` | Hapus isi profil, permanen |
| POST | `/admin/pesanan/:id/batalkan` | |
| POST | `/admin/pesanan/:id/pengembalian` | `{ nominal, nomorReferensi }`. Mencatat transfer yang sudah dilakukan, maksimal dana masuk dikurangi yang sudah kembali |

## 5. Yang perlu diputuskan kelompok

1. Persen DP per paket (`Paket.persenDP`, sudah ada di schema) atau angka tetap untuk semua?
2. Apakah `judul` pesanan wajib diisi? (Schema saat ini: **wajib**.)
3. Order tidak punya endpoint DELETE; "hapus" diganti aksi **Batalkan** supaya riwayat dan log tetap ada. Setuju?
4. Apakah pesanan berstatus `MENUNGGU_REVIEW` ikut dihitung **Terlambat**? (Usulan: tidak, karena yang ditunggu adalah pembeli, bukan artis.)
