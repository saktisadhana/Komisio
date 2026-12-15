# ERD Komisio

11 tabel. Diagram ini otomatis tampil sebagai gambar di GitHub.

```mermaid
erDiagram
    User ||--o| ProfilArtis : "punya halaman (artis)"
    User ||--o{ MetodeBayar : "menerima transfer (artis)"
    User ||--o{ Paket : "memiliki (artis)"
    Kategori |o--o{ Paket : "gaya listing"
    User ||--o{ AddOn : "memiliki (artis)"
    User ||--o{ Order : "memesan (buyer)"
    User ||--o{ Order : "mengerjakan (artis)"
    User ||--o{ LogAktivitas : "melakukan"
    Paket ||--o{ Order : "dipilih di"
    Kategori ||--o{ Order : "mengelompokkan"
    Order ||--o{ OrderAddOn : "punya"
    AddOn ||--o{ OrderAddOn : "dipakai di"
    Order ||--o{ ProgressUpdate : "punya WIP"
    Order ||--o{ Pembayaran : "dibayar lewat"
    Order ||--o{ LogAktivitas : "dicatat di"
    Order ||--o{ Pesan : "percakapan"
    User ||--o{ Pesan : "mengirim"
    Order ||--o| Ulasan : "dinilai"
    Order ||--o{ Pengembalian : "dana kembali"
    User ||--o{ Notifikasi : "menerima"
    User ||--o{ LanggananPush : "perangkat"
    User ||--o{ Laporan : "melapor"
    User ||--o{ LogAdmin : "tindakan admin"

    User {
        int id PK
        string nama
        string email UK
        string password "nullable, hanya akun contoh"
        string firebaseUid "nullable, UK"
        Role role "ARTIS | BUYER | ADMIN"
        datetime ditutupPada "nullable"
        string alasanTutup "nullable"
        int slotMaks "default 0"
        int slotTerpakai "default 0"
        datetime createdAt
    }
    ProfilArtis {
        int artisId PK,FK
        string bio
        string ketentuan
        string avatar "nullable"
        string banner "nullable"
        string warna
        json galeri "file + judul"
        string html
        string css
        string js
    }
    MetodeBayar {
        int id PK
        int artisId FK
        JenisMetode jenis "QRIS | BANK | EWALLET"
        string penyedia
        string nomor "nullable"
        string atasNama
        string qrisPath "nullable"
    }
    Paket {
        int id PK
        int artisId FK
        string nama "Headshot | Halfbody | Fullbody"
        decimal harga
        int kuotaRevisiPerTahap
        int targetHariPerTahap
        int persenDP "default 50"
        int kategoriId FK "nullable"
        string deskripsi
        string termasuk
        string hakPakai
        string_array gambar "pertama = sampul"
        json pertanyaan "teks, tipe, wajib, opsi"
        boolean terbit "false = draf / ditutup"
        datetime createdAt
    }
    AddOn {
        int id PK
        int artisId FK
        string nama "Background | Karakter tambahan"
        decimal harga
    }
    Kategori {
        int id PK
        string nama UK "Anime | Semi-realis | Chibi"
    }
    Order {
        int id PK
        string judul
        int buyerId FK
        int artisId FK
        int paketId FK
        int kategoriId FK
        decimal hargaSaatPesan
        decimal totalHarga
        int persenDPSaatPesan
        int kuotaRevisiSaatPesan
        int targetHariSaatPesan
        StatusOrder status "8 nilai"
        Tahap tahap "SKETSA..FINAL"
        string deskripsiBrief
        json jawaban "salinan pertanyaan + jawaban"
        string hakPakaiSaatPesan
        datetime batasDP "nullable"
        datetime batasReview "nullable"
        string fileFinalPath "nullable"
        datetime tahapDimulaiPada "nullable"
        datetime createdAt
        datetime updatedAt
    }
    OrderAddOn {
        int orderId PK,FK
        int addOnId PK,FK
        int jumlah
        decimal hargaSaatPesan
    }
    ProgressUpdate {
        int id PK
        int orderId FK
        Tahap tahap
        string gambarPreviewPath
        string catatanArtis "nullable"
        Keputusan keputusan "MENUNGGU | SETUJU | REVISI"
        string catatanBuyer "nullable"
        datetime createdAt
        datetime diputuskanPada "nullable"
    }
    Pembayaran {
        int id PK
        int orderId FK
        JenisPembayaran jenis "DP | PELUNASAN"
        decimal nominal
        string nomorReferensi UK
        CaraBayar cara "MANUAL | QRIS | VA"
        string buktiPath "nullable, hanya MANUAL"
        json tagihan "nullable, data gateway"
        datetime kedaluwarsaPada "nullable"
        StatusPembayaran status "MENUNGGU | TERVERIFIKASI | DITOLAK | KEDALUWARSA"
        datetime createdAt
        datetime diverifikasiPada "nullable"
    }
    LogAktivitas {
        int id PK
        int orderId FK
        int userId FK
        string aksi
        StatusOrder statusLama "nullable"
        StatusOrder statusBaru "nullable"
        datetime waktu
    }
    Notifikasi {
        int id PK
        int userId FK
        string judul
        string isi
        string tautan
        string kunci UK "nullable"
        datetime dibacaPada "nullable"
        datetime dikirimPada "nullable"
        datetime createdAt
    }
    LanggananPush {
        int id PK
        int userId FK
        string endpoint UK
        string p256dh
        string auth
    }
    Pesan {
        int id PK
        int orderId FK
        int pengirimId FK
        string isi
        datetime createdAt
    }
    Ulasan {
        int orderId PK,FK
        int artisId FK
        int nilai
        string isi
        boolean disembunyikan
        datetime createdAt
    }
    Laporan {
        int id PK
        int pelaporId FK
        JenisLaporan jenis
        int targetId
        string alasan
        string jawaban "nullable"
        datetime selesaiPada "nullable"
        datetime createdAt
    }
    Pengembalian {
        int id PK
        int orderId FK
        decimal nominal
        string nomorReferensi UK
        string catatan
        int adminId FK
        datetime createdAt
    }
    LogAdmin {
        int id PK
        int adminId FK
        string aksi
        string sasaran
        string alasan
        datetime waktu
    }
```

Keterangan: `PK` = primary key, `FK` = foreign key, `UK` = unique.

## Relasi yang diminta brief

| Syarat brief | Di Komisio |
|---|---|
| Minimal 4 tabel | 18 tabel |
| Relasi induk–detail | **Order → ProgressUpdate** (satu pesanan punya banyak WIP). Juga Order → Pembayaran dan Order → LogAktivitas. |
| Many-to-many lewat tabel penghubung | **Order ↔ AddOn** lewat **OrderAddOn**. Satu pesanan bisa punya banyak add-on, satu add-on bisa dipakai banyak pesanan. |

## Keputusan desain

| Keputusan | Alasan |
|---|---|
| Artis dan pembeli dalam satu tabel `User` dengan kolom `role` | Login cukup satu tabel; JWT cukup menyimpan `id` dan `role`. |
| Jumlah revisi **tidak** disimpan sebagai kolom | Dihitung dari `COUNT(ProgressUpdate WHERE keputusan = REVISI AND tahap = tahap sekarang)`. Satu sumber data, tidak bisa saling berbeda. |
| `hargaSaatPesan` di Order dan OrderAddOn | Harga disalin saat memesan. Kalau artis mengubah harga paket nanti, pesanan lama tidak ikut berubah. |
| Kolom uang memakai `Decimal(12,2)` | `Float` bisa meleset karena pembulatan, contoh `0.1 + 0.2 = 0.30000000000000004`. |
| `nomorReferensi` unik | Satu bukti transfer tidak bisa dipakai untuk dua pembayaran; database langsung menolak (error Prisma `P2002`). |
| Primary key OrderAddOn = `(orderId, addOnId)` | Satu add-on hanya bisa muncul sekali per pesanan; jumlahnya diatur lewat kolom `jumlah`. |
| `onDelete: Cascade` pada tabel detail pesanan | Kalau sebuah Order dihapus, OrderAddOn, ProgressUpdate, Pembayaran, dan LogAktivitas miliknya ikut terhapus. |
| `tahapDimulaiPada` di Order | Untuk mengecek **Terlambat**: status `DIKERJAKAN` dan `now − tahapDimulaiPada > targetHariSaatPesan`. `MENUNGGU_REVIEW` tidak dihitung. Saat pembeli meminta revisi, nilainya digeser maju sebanyak lama WIP menunggu tinjauan, jadi waktu tunggu itu tidak dibebankan ke artis. |
| `diputuskanPada` (ProgressUpdate) dan `diverifikasiPada` (Pembayaran) | Untuk menghitung **rata-rata lama setiap tahap** di dashboard. |
| Listing memakai tabel `Paket` | Listing adalah paket yang ditampilkan ke publik. Satu tabel menghindari harga ganda yang bisa berbeda. |
| `pertanyaan` dan `jawaban` berupa JSON | Selalu dibaca utuh bersama listing atau pesanannya dan tidak pernah difilter. Pertanyaan disalin ke pesanan agar brief lama tetap terbaca. |
| `html`, `css`, `js` di `ProfilArtis` | Disimpan apa adanya dan hanya dijalankan di iframe `sandbox`. Keamanan bergantung pada sandbox, bukan penyaringan teks. |
| Login lewat Firebase, peran di Postgres | Kata sandi, verifikasi email, dan atur ulang sandi tidak perlu dibuat sendiri. `firebaseUid` menyambungkan keduanya. |
| `Laporan.targetId` tanpa foreign key | Satu tabel untuk laporan pesanan, listing, profil, dan ulasan. Jenisnya ada di kolom `jenis`. |
| `Pengembalian` terpisah dari `Pembayaran` | Dana kembali bisa sebagian dan lebih dari sekali. Catatan pembayaran asli tidak diubah. |
| Persentase DP, kuota revisi, target hari | Ketentuan paket disalin ke Order saat dibuat agar perubahan katalog berlaku untuk pesanan baru. Nominal DP dihitung dari total harga dan persentase yang disalin. |

## Contoh menghitung lama tahap (untuk dashboard)

Pesanan "Potret keluarga" di seed:

| Kejadian | Sumber kolom | Waktu (hari lalu) |
|---|---|---|
| DP diverifikasi → Sketsa mulai | `Pembayaran.diverifikasiPada` (DP) | 28 |
| Sketsa disetujui | `ProgressUpdate.diputuskanPada` (SKETSA, SETUJU) | 25 |
| Lineart disetujui | `ProgressUpdate.diputuskanPada` (LINEART, SETUJU) | 20 |
| Pewarnaan disetujui | `ProgressUpdate.diputuskanPada` (PEWARNAAN, SETUJU) | 16 |
| Final disetujui | `ProgressUpdate.diputuskanPada` (FINAL, SETUJU) | 13 |

Lama tahap: Sketsa = 28 − 25 = **3 hari**, Lineart = 25 − 20 = **5 hari**, Pewarnaan = 20 − 16 = **4 hari**, Final = 16 − 13 = **3 hari**.
