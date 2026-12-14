# Studio gambar dan review

[Buka panduan perangkat, QR Wi-Fi, file proyek dan alat baru](PERANGKAT.md).

Lihat [panduan studio](STUDIO.md) untuk fitur terbaru, penyimpanan lokal, dan pengujian dua akun. Paket Figma berikut hanya mencakup desain galeri versi 07 sebelum penambahan studio.

# Komisio 07

Untuk prototipe mandiri, jalankan `npm ci --prefix modern` dan `node modern/bundle.cjs` dari root proyek, lalu buka `modern/Komisio.html`. Build tersebut juga diperlukan sebelum menjalankan skrip pemeriksaan studio atau membuka rute `/paint` di Express.

## Coba desain

- Jelajah komisi. Cari Rina, filter gaya atau harga, pilih gambar, tambahkan latar dan tulis brief. Ikon hati menyimpan favorit di browser.
- Pesanan. Buka Angin sore, lalu Bandingkan. Coba minta revisi dua kali untuk melihat batas paket. Pilih Setujui untuk meneruskan tahap sampai pelunasan.
- Meja artis. Tinjau pesanan masuk, simulasi verifikasi dan lihat perubahan slot. Menu Mode pembeli kembali ke galeri.

Draf brief dan pilihan latar tersimpan per paket sampai tab ditutup atau pesanan diajukan. Pesanan baru menyimpan harga saat diajukan. Untuk mencoba alur bersama, pilih Simulasi terima DP di Pesanan saya, gambar sketsa, lalu pilih Kirim progres. Peran akan berganti ke pemesan di perangkat yang sama.

Di ponsel, geser deretan alat di bawah kanvas untuk menemukan alat lain. Ketuk warna aktif untuk membuka palet atau ikon layer untuk mengatur susunannya. Di komputer, tekan G untuk mode fokus, Esc untuk keluar, dan Tab untuk berpindah kontrol.

## Pemeriksaan antarmuka

Setelah memperbarui Komisio.html, jalankan perintah berikut dari root proyek dengan Chrome terpasang.

- `node modern/check-site.cjs` memeriksa galeri, brief, studio, revisi dan meja artis di empat ukuran layar.
- `node modern/check-paint.cjs` memeriksa WebGL, penyimpanan gambar dan kontribusi pemesan.
- `node modern/check-devices.cjs` memeriksa pertukaran layer antarbrowser di komputer yang sama, termasuk pembatalan impor dan konflik versi.

## Impor Figma

Di Figma Desktop buka file Design yang bisa diedit, lalu halaman kosong. Pilih Plugins › Development › Import plugin from manifest, pilih figma/manifest.json dan jalankan Komisio 07 — Modern dari menu Development. Jika memakai ZIP, ekstrak semua file lebih dulu. Jalankan sekali agar frame tidak terduplikasi. Plugin menambahkan 50 frame di kanan konten halaman, dengan gambar, teks, dan ikon terpisah. Font utama Plus Jakarta Sans, cadangan Inter. Layout berupa posisi tetap pada lebar 1440 dan 390 px. Navigasi dasar memakai interaksi klik. Form, filter dan perubahan status lengkap bisa dicoba di HTML.

Paket diperiksa secara struktural. Impor langsung belum diuji karena batas konektor Figma Starter. Untuk membuat ulang plugin dari kode terbaru, gunakan Chrome dan playwright-core yang bisa diakses Node, lalu jalankan node modern/figma/export.cjs dari root proyek.

## Ruang lingkup

Prototipe ini menggunakan data simulasi, ilustrasi demo buatan AI dan aset ikon Lucide. Ganti ilustrasi dengan karya tim sebelum demo publik. Pembeli dan artis memakai skenario terpisah. Simulasi galeri menyimpan favorit dan brief di browser. Integrasi akun dan unggahan tersedia di studio saat terhubung ke backend. Rancangan sebelumnya tetap ada di folder studio.

Pilihan desain mengikuti brief Komisio. Karya menjadi titik awal di Jelajah, sementara review menyandingkan gambar dengan keputusan, tenggat dan kuota revisi. Di ponsel, aksi review tetap di bawah saat menggulir. Di laptop, antrean dan perubahan slot menjadi fokus artis.
