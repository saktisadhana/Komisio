# Marketplace online: Neon + Firebase Hosting

Tanpa Blaze dan tanpa kartu. Firebase Hosting menyajikan halaman, Neon menjalankan sisanya di Singapura.

| Bagian | Tempat |
| --- | --- |
| Halaman marketplace `/` dan studio cloud `/awan/` | Firebase Hosting, `komisio-its.web.app` |
| API Express | Neon Functions, fungsi `api` |
| Data | Neon Postgres |
| Gambar unggahan | Neon Object Storage, bucket `uploads` (privat) |

Firebase gratis tidak bisa meneruskan `/api` ke server lain, jadi browser memanggil alamat Neon langsung. Alamat itu ada di `frontend/.env.marketplace`, dan server hanya menerima halaman dari alamat di `FRONTEND_URL`.

Login memakai satu akun Firebase untuk marketplace dan studio cloud. Server Neon memeriksa token Firebase, lalu membuat sesi sendiri. Kata sandi, verifikasi email, dan atur ulang sandi ditangani Firebase. Peran, pesanan, dan slot ada di Postgres.

## Dua branch

| Branch | Untuk | Pengaturan |
| --- | --- | --- |
| `production` | Situs online | `backend/.env.production` |
| `dev` | Kerja lokal dan uji | `backend/.env` |

Kedua file berisi rahasia dan tidak di-commit. Kunci JWT-nya berbeda, jadi sesi `dev` tidak berlaku di production. **Jangan `neon checkout production`**: perintah itu mengarahkan `backend/.env` ke data sungguhan, sedangkan `prisma migrate reset` menghapus semuanya.

## Memasang di komputer lain

Perlu akses ke proyek Neon "Komisio".

```powershell
npm i -g neon@latest
```

```powershell
neon login
```

Dari folder `backend`, jalankan `neon link`, pilih proyek Komisio dan branch `dev`, lalu isi `JWT_SECRET`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `FRONTEND_URL`, `NODE_ENV`, dan `PEMBAYARAN_SIMULASI` di `.env`. Untuk deploy production, minta `.env.production` dari pemilik proyek.

## Deploy server

Dari folder `backend`. Kalau skema database berubah, jalankan migration dulu:

```powershell
$env:DATABASE_URL = neon connection-string --branch production; npm run db:deploy; Remove-Item Env:DATABASE_URL
```

```powershell
neon deploy --branch production --env .env.production --no-env-pull
```

Log server: `neon logs query --branch production --source function --since 1h`

`neon deploy` juga memasang pemicu `pengingat`, yang memeriksa batas DP dan batas review setiap 3 jam. Server menolak panggilan ke `/tugas/pengingat` yang bukan dari Neon.

## Akun admin

Admin tidak bisa dibuat lewat pendaftaran. Dari folder `backend`, untuk production:

```powershell
$env:DATABASE_URL = neon connection-string --branch production; npm run admin -- email@kamu.com "Nama Admin"; Remove-Item Env:DATABASE_URL
```

Setelah itu masuk di `/masuk` dengan email yang sama. Kalau belum punya akun Firebase, daftar dan verifikasi emailnya dulu. Halaman `/admin` berisi laporan, pesanan, akun, listing, dan riwayat tindakan.

Pengembalian dana tidak memindahkan uang. Transfer dulu, lalu catat nominal dan nomor referensinya di halaman pesanan.

## Deploy halaman

Dari root repositori:

```powershell
npx -y firebase-tools@latest deploy --project komisio-its --only hosting --config firebase.marketplace.json
```

Selalu pakai `--config firebase.marketplace.json`. Deploy dengan `firebase.json` biasa mengembalikan situs ke studio saja. Itu juga cara tercepat untuk membatalkan; data di Neon tidak ikut terhapus.

## Isi awal

Production dimulai kosong. Artis pertama mendaftar, lalu membuat gaya gambar di **Listing → Gaya gambar** sebelum membuat listing.

Untuk demo kelas, isi dengan data contoh. Seed hanya mau berjalan di production selama belum ada akun, dan butuh kata sandi sendiri karena kata sandi bawaan tertulis di README publik. Dari folder `backend`:

```powershell
$env:SEED_PASSWORD = Read-Host "Kata sandi akun demo"
```

```powershell
npx -y --package=@neon/env neon-env run --branch production -- node --import tsx prisma/seed.ts
```

```powershell
Remove-Item Env:SEED_PASSWORD
```

## QRIS dan virtual account

Tanpa kunci Midtrans, pembeli hanya melihat transfer langsung ke artis. Mode simulasi selalu mati di production.

1. Uji dulu di branch `dev`: isi `MIDTRANS_SERVER_KEY` (sandbox) di `backend/.env`, lalu jalankan `neon deploy --env .env` dari folder `backend`. Jangan pasang kunci sandbox di production, karena pembayaran pura-pura akan menandai pesanan lunas.
2. Di dashboard Midtrans, isi Payment Notification URL dengan `<VITE_API>/api/pembayaran/notifikasi`. Nilai `VITE_API` ada di `frontend/.env.marketplace`.
3. Bayar satu pesanan lewat [simulator Midtrans](https://simulator.sandbox.midtrans.com/v2/qris/index). Setelah QRIS, VA, dan tagihan kedaluwarsa terbukti benar, isi kunci production dan `MIDTRANS_PRODUCTION=true` di `backend/.env.production`, lalu deploy ke production.

## Uji terhadap server Neon

Pakai `dev`, bukan production, karena uji ini membuat pesanan. Build dengan `VITE_API` berisi alamat server `dev`, jalankan `vite preview` di salah satu alamat dalam `FRONTEND_URL`, lalu:

```powershell
$env:KOMISIO_URL = "http://localhost:5199"; $env:KOMISIO_API = "<alamat server dev>"; node frontend/check-flow.cjs
```

## Batas

- Satu file maksimal 9 MB dan satu permintaan maksimal 10 MB, karena Neon menolak yang lebih besar. Referensi, galeri, dan bukti yang totalnya lebih besar dikecilkan otomatis di browser. File final tidak pernah diubah.
- Paket gratis Neon per proyek: 1 GB database, 5 GB gambar, 5 GB lalu lintas keluar per bulan, dan 1 juta panggilan server per bulan. [Harga Neon](https://neon.com/pricing)
- Kunjungan pertama setelah lama sepi lebih lambat karena server dan database menyala dari nol.
- Batas 10 kali salah kata sandi per 15 menit dihitung per email dan per instance server.
- Batas itu hanya untuk akun contoh `@komisio.test`. Pendaftaran, salah sandi, dan email verifikasi akun lain dibatasi Firebase. Email wajib terverifikasi sebelum akun marketplace dibuat. [Batas Firebase Authentication](https://firebase.google.com/docs/auth/limits)
- Notifikasi perangkat di iPhone hanya jalan setelah Komisio ditambahkan ke Layar Utama. Notifikasi lewat email belum ada.
- Pengingat bisa terlambat sampai 3 jam, karena jadwalnya 3 jam sekali.
- Pratinjau tautan di WhatsApp sama untuk semua halaman. Pratinjau per listing butuh halaman yang dibuat server, sedangkan Hosting gratis hanya menyajikan berkas tetap.
- Menutup akun di `/admin` menutup marketplace. Studio cloud tetap terbuka sampai akunnya dinonaktifkan juga di Firebase Console.

## Kontak bisnis

Halaman `/kontak` membaca `VITE_KONTAK_*` dari `frontend/.env.marketplace`. Isinya tampil untuk umum. Build situs live berhenti kalau nama atau email masih kosong. Teks syarat dan pengembalian dana ada di `frontend/src/info.jsx`; perbarui tanggal `DIPERBARUI` setiap kali isinya berubah.
