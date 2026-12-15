# Studio Komisio di ponsel dan tablet

## Pilih cara masuk

- **Tablet gambar USB atau pen display**. Hubungkan ke laptop seperti biasa. Buka Studio.html di browser laptop. Jika perangkat menyediakan tekanan pena, kekuatan sentuhan akan memengaruhi ukuran garis.
- **iPad, tablet Android, ponsel, atau PC kedua**. Buka sesi Wi-Fi di bawah. Perangkat kedua hanya memerlukan browser modern dan akses ke jaringan laptop.
- **Tanpa Wi-Fi bersama**. Ekspor proyek dari menu Perangkat dengan Simpan .komisio. Pindahkan file melalui cara yang kamu percaya lalu pilih Buka file di studio tujuan. File .komisio perlu dibuka dari studio. Untuk berbagi hasil datar, gunakan PNG.

## Sesi Wi-Fi lokal

1. Sambungkan perangkat ke jaringan lokal tepercaya yang sama. Jika sebelumnya menggambar di Komisio.html, simpan dulu file .komisio di menu Perangkat. Sesi Wi-Fi menggunakan penyimpanan browser terpisah.
2. Di Windows, buka Perangkat.cmd di folder modern. Jalankan dari folder proyek dengan Node.js terpasang. Jika paket belum tersedia, peluncur menjalankan npm ci. Alternatif lintas platform dari folder modern adalah npm ci lalu npm run devices.
3. Buka http://127.0.0.1:4173/ di laptop jika halaman QR belum terlihat. Pilih Buka kanvas di laptop. Pindai QR dari perangkat kedua. Keduanya membuka Kanvas bebas. QR memberi akses edit ke salinan sesi, jadi gunakan hanya pada perangkat artis. Untuk review pembeli gunakan alur pesanan terautentikasi.
4. Pada perangkat asal, buka proyek atau mulai menggambar. Pilih Wi-Fi (ikon ponsel di layar kecil) lalu Kirim layer. Di perangkat lain pilih ikon yang sama, Ambil layer, lalu konfirmasi penggantian kanvas. Simpan isi kanvas sebelumnya terlebih dahulu jika diperlukan.
5. Ulangi dengan arah berlawanan setelah selesai menggambar. Jika versi lebih baru sudah tersedia, simpan perubahanmu ke file sebelum mengambil versi tersebut. Tidak ada penggabungan otomatis. Draf yang diambil bisa dibatalkan dengan Undo.
6. Simpan file proyek, lalu pilih Akhiri sesi di halaman QR atau tutup proses dengan Ctrl+C. Server berhenti setelah dua jam. Sesi baru memakai kode baru. Salinan sementara di server hilang ketika server berhenti. Draf IndexedDB pada setiap perangkat tetap tersimpan sesuai kebijakan browser.

Sesi menyimpan satu proyek di RAM dengan batas 96 MB. Hanya layer gambar, urutan, layer aktif, nama, visibilitas, opasitas, kunci dan mode pencampuran yang dipindahkan. Riwayat undo, catatan pesanan dan kredensial akun tidak ikut. Koneksi HTTP lokal tidak terenkripsi. Hindari Wi-Fi publik dan jangan teruskan port ke internet. Jaringan kampus atau tamu terkadang memisahkan perangkat. Bila ponsel tidak dapat membuka halaman, coba jaringan rumah atau hotspot pribadi. Jangan nonaktifkan firewall. Bila lebih dari satu adaptor aktif, pilih alamat IPv4 privat milik komputer melalui variabel STUDIO_IP sebelum menjalankan npm run devices.

## Menggambar

- Pengaturan kuas di bar atas mengatur stabilisasi, respons tekanan, mode pena, simetri dan tema. Tekanan rendah memberi ukuran garis kecil. Naikkan kurva bila garis terasa terlalu tebal. Mode hanya pena mencegah sentuhan jari menggambar, tetapi jari tetap bisa dipakai untuk pan dan zoom. Pena kapasitif yang terdeteksi sebagai jari memerlukan mode sentuh.
- Di ponsel, geser bilah alat bawah untuk melihat seluruh alat. Ikon tumpukan layer membuka panel samping. Mode fokus menyembunyikan panel dan tombol. Gunakan tombol di sudut kanan atas atau Escape untuk kembali.
- Tekan A untuk airbrush, R untuk persegi, O untuk elips, U untuk segitiga, S untuk bintang, T untuk teks, dan V untuk seleksi/transformasi. Di dialog transformasi, pilih area, seret kotak, lalu pindahkan dan atur skala, rotasi, atau pembalikan horizontal/vertikal. Centang Pertahankan aslinya untuk menyalin. Satu kali Undo membatalkan seluruh transformasi. Piksel di luar kanvas terpotong saat diterapkan.
- Bentuk dapat memakai garis tepi, isi penuh, atau keduanya lewat panel Properti. Tahan Shift saat menyeret untuk menjaga proporsi. Teks mendukung beberapa baris, font, ukuran, warna, tebal/miring, perataan, dan posisi. Untuk artis, teks menjadi layer tersendiri yang bisa diedit kembali, termasuk setelah menyimpan file .komisio. Menggambar atau menerapkan transformasi pada layer teks menjadikannya piksel; Undo mengembalikan teks yang bisa diedit. Teks masukan pembeli digabung ke layer masukan terpisah.
- Tombol Ekspor membuka pilihan PNG, JPG, dan WebP; PNG/WebP bisa berlatar transparan. Skala 2× memperbesar piksel, bukan menambahkan detail. File proyek berlayer tetap disimpan/dibuka lewat Perangkat & proyek. Baca [rincian studio](FIGCRAFT-STUDIO.md).
- Di panel layer pilih mode pencampuran, kunci transparansi untuk mengecat bagian yang sudah berisi, atau kunci layer untuk mencegah perubahan piksel. Kunci transparansi menonaktifkan penghapus, transformasi dan ember isi.
- Tekan [ dan ] untuk mengubah ukuran kuas. Kanvas masih berukuran 1600 × 1200, maksimal 12 layer dan 12 langkah undo.

## Referensi rancangan

[PhotoCraft](https://getartcraft.dev/apps/photocraft) dari koleksi ArtCraft untuk struktur alat dan layer, [Krita](https://docs.krita.org/en/reference_manual/tools/freehand_brush.html) untuk stabilisasi serta [Drawpile](https://docs.drawpile.net/help/tech/tablet.html) untuk perbedaan input sentuh dan tekanan pena. Kode fitur dibuat untuk Komisio.

## Pemeriksaan

Jalankan node check-devices.cjs di folder modern dengan Chrome dan dependensi terpasang. Pengujian berjalan di loopback, tanpa membuka jaringan Wi-Fi. Skenario mencakup pengiriman dua arah, konflik versi, perpindahan file, transformasi, kunci layer, mode pena, tekanan simulasi serta tata letak tujuh ukuran layar. Uji perangkat fisik masih diperlukan untuk menilai latensi dan kompatibilitas driver.
