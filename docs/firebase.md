# Komisio di Firebase

Aplikasi cloud tersedia di [komisio-its.web.app](https://komisio-its.web.app). Web App terdaftar sebagai **Komisio Web** di proyek **komisio-its**. Firestore Standard memakai database `(default)` di Jakarta (`asia-southeast2`).

Email/password, Google, dan Phone provider aktif. Akun email harus diverifikasi sebelum dapat menyimpan gambar. Firebase membatasi pengiriman SMS ke Indonesia. Pada paket Spark, kode SMS sungguhan memerlukan aktivasi billing, sehingga UI produksi mengarahkan pengguna ke email atau Google. Alur OTP tetap bisa dicoba lewat emulator lokal. [Batas Firebase Authentication](https://firebase.google.com/docs/auth/limits)

Jika tim memilih mengaktifkan billing dan penggunaan SMS, set `VITE_FIREBASE_SMS_ENABLED=true` pada lingkungan build Firebase, lalu deploy ulang Hosting. Kebijakan wilayah SMS tetap diberlakukan di Firebase Authentication.

## Gambar dan kuota

- Setiap akun punya delapan slot pribadi dengan batas 768 KiB per proyek berlayer dan jarak minimum 15 detik antarpenulisan di slot yang sama. Firestore Security Rules menerapkan ukuran, kepemilikan, skema, dan pasangan metadata serta file.
- Goresan disimpan sebagai draf browser. Firebase hanya ditulis setelah memilih **Simpan cloud**. Menekan tombol tanpa perubahan tidak menulis lagi. Transaksi menolak penyimpanan jika versi sudah diganti di perangkat lain.
- Pustaka mengambil metadata melalui satu query terbatas. Isi layer diambil saat gambar dibuka. Berkas biner tidak diindeks. Firestore Lite dipakai untuk akses sesuai kebutuhan tanpa polling atau listener data.
- Untuk proyek yang lebih besar, simpan berkas `.komisio` dari **Perangkat & proyek** atau ekspor PNG. Proyek lokal lama dapat dipindahkan ke akun melalui ekspor `.komisio`, impor pada kanvas cloud, lalu **Simpan cloud** jika ukurannya memenuhi batas.
- Hosting menyimpan aset ber-hash di cache browser. Paket Spark memiliki kuota proyek yang juga mencakup aktivitas di luar aplikasi. [Kuota Firestore](https://firebase.google.com/docs/firestore/pricing) · [Kuota Hosting](https://firebase.google.com/docs/hosting/usage-quotas-pricing)

## Jalankan atau deploy

```pwsh
npm ci --prefix frontend
npm run build:firebase --prefix frontend
npx -y firebase-tools@latest deploy --project komisio-its --only firestore,hosting
```

Perintah Hosting melakukan build ulang melalui hook `predeploy`. Jangan menaruh service account, refresh token, atau kredensial Google Cloud di repo. Konfigurasi SDK Web yang diregistrasi melalui Firebase CLI memang dikirim ke browser. Akses data diperiksa oleh Firebase Authentication dan aturan Firestore.

## Uji tanpa mengirim email atau SMS

Jalankan terminal pertama dari root repositori.

```pwsh
npx -y firebase-tools@latest emulators:start --project demo-komisio --only auth,firestore
```

Di terminal kedua.

```pwsh
$env:VITE_FIREBASE_EMULATORS='true'
npm run dev:firebase --prefix frontend -- --host 127.0.0.1 --port 5184 --strictPort
```

Di terminal ketiga, jalankan `node frontend/check-firebase.cjs`. Uji memakai Chrome dan Playwright dari dependency `modern`. Uji mencakup verifikasi email dan OTP emulasi, penyimpanan layer lintas perangkat, pencegahan akses antar akun, limit slot, dan hapus data. Tidak ada pesan yang dikirim kepada pengguna sungguhan.

## Versi tugas kuliah

Versi cloud menyediakan akun, kanvas, dan pustaka gambar pribadi. Alur pesanan, pembayaran, revisi pesanan, serta dashboard tetap ada di build lokal dengan Express dan PostgreSQL. Lihat [panduan demo kelas](../README.md#jalankan-demo-lokal). Akun seed dari database demo dan data lokal tidak disalin ke proyek Firebase.
