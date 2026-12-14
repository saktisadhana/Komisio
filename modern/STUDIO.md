# Studio Komisio

[Buka panduan perangkat, QR Wi-Fi, file proyek dan alat baru](PERANGKAT.md).

## Coba dalam satu browser

Buka **Komisio.html** untuk galeri dengan animasi Three.js. **Studio.html** membuka kanvas pada file yang sama. Biarkan keduanya berdampingan. Komisio.html bisa dipakai mandiri. Browser yang mendukung WebGL 2 akan menampilkan adegan 3D. Perangkat lain mendapat gambar statis dari adegan yang sama.

- Pilih **Buka kanvas** untuk mencoba pesanan contoh Angin sore. Gambar di layer kosong di atas lineart. Pilih **Kirim progres** dan tulis pesan untuk pemesan.
- Di peran **Pemesan**, beri coretan pada layer transparan. Pilih **Kirim revisi** dan jelaskan perubahan yang diminta. Satu pengiriman menggunakan satu revisi. Jika karya sudah sesuai, pilih **Setujui**. Persetujuan tidak menyertakan coretan.
- Di peran **Artis**, ikon mata di samping layer pemesan menampilkan atau menyembunyikan masukan. Pilih **Salin ke layer baru** bila ingin menjadikannya bagian dari gambar. Ekspor PNG dan progres mengabaikan layer masukan asli.
- Setelah dua versi terkirim, geser kontrol **Bandingkan** untuk memeriksa perubahan. Kuota revisi diperbarui setiap tahap.
- Untuk pesanan baru, buka salah satu karya di Jelajah, isi brief, lalu pilih **Demo terima & verifikasi DP**. Setiap pesanan lokal memiliki kanvas sendiri. Untuk latihan tanpa pesanan, pilih **Kanvas kosong** di panel kanan. Di ponsel tekan ikon layer untuk membuka panel.
- Pesanan, pembayaran, dan perubahan peran di galeri adalah simulasi. Menu pembayaran contoh lama terpisah dari editor. Alur menggambar dan revisi di studio dapat dipakai dengan backend melalui langkah di bawah.

## Kontrol

Kuas B, pensil P, pena tinta I, penghapus E, isi warna F, pipet K, garis L, geser H atau tahan spasi. Gunakan roda mouse atau dua jari untuk memperbesar dan menggeser. Tekan persentase zoom untuk kembali pas layar. Ctrl/Cmd Z membatalkan dan Ctrl/Cmd Shift Z mengulangi. Gunakan pena yang mendukung Pointer Events untuk variasi tekanan.

Kanvas berukuran 1600 × 1200 piksel, maksimal 12 layer artis dan 12 langkah undo. Pratinjau pesanan dikirim pada 800 × 600 piksel. PNG pemesan merupakan layer transparan. Aplikasi tidak mengekspor PSD. Cache draf dan layer sumber berada di IndexedDB browser masing-masing. Jangan bersihkan data situs atau berpindah browser jika membutuhkan layer draf asli. Ekspor PNG untuk salinan datar. Berbagi dilakukan bergiliran, tanpa sinkronisasi sapuan langsung.

## Dua akun dan PostgreSQL

Gunakan backend yang sudah dikonfigurasi sesuai backend/README.md. Pastikan DATABASE_URL dan JWT_SECRET di backend/.env terisi. Dari folder backend jalankan npm ci, npm run db:deploy dan npm start. Migrasi menambah kolom gambarRevisiPath opsional ke ProgressUpdate. Tidak diperlukan reset database. Untuk menguji data seed gunakan database percobaan khusus. Jangan menjalankan seed pada data penting.

Buka http://localhost:3000/paint#akun-studio pada dua tab. Masuk sekali per tab sebagai artis dan pembeli untuk pesanan yang sama. Contoh setelah seed baru adalah Rina dan Dewi pada pesanan “Ilustrasi karakter game”. Artis dapat menggambar saat status DIKERJAKAN. Setelah kiriman, pemesan memilih Muat ulang untuk melihat update. Setelah keputusan, artis juga memuat ulang. Hanya pemilik yang bisa mengirim lewat API masing-masing. Progres tahap final menyertakan file penuh pada endpoint yang sudah ada. Download pembeli tetap melalui GET /api/orders/:id/final setelah lunas.

Pada aplikasi React, kanvas pesanan terbuka melalui `/orders/:id/studio` dengan sesi tab yang sama. Preview dan layer masukan diambil lewat API yang memeriksa kepemilikan pesanan. Pada halaman prototipe `/paint`, token login disimpan di memori tab dan daftar menampilkan maksimal 50 pesanan terbaru.

## Pengembangan dan tes

Di folder modern, jalankan npm ci dan npm run build setelah mengubah kode. File sumber utama adalah paint.js, scene.js, paint.css dan app.js. Bundel HTML berisi aset lokal dan lisensi sehingga dapat dibuka tanpa CDN. Aset contoh digenerasikan untuk demo.

- node check-paint.cjs memakai Chrome untuk menguji drawing, undo/redo, persistensi draf dan pemisahan layer kontribusi.
- node check-accounts.cjs memerlukan TEST_PAINT_URL berisi alamat loopback backend dengan database uji terpisah yang baru di-seed. Tes mengubah satu pesanan dan menyimpan beberapa PNG di backend/uploads/preview.
- Dari folder backend, npm run typecheck memeriksa integrasi API.
