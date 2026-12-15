# Proses Bisnis Komisio

## Aktor

| Aktor | Peran |
|---|---|
| **Artis** (`role = ARTIS`) | Ilustrator yang membuka jasa komisi. Mengelola paket & add-on, menerima/menolak pesanan, mengunggah WIP, memverifikasi pembayaran. |
| **Pembeli** (`role = BUYER`) | Memesan gambar, membayar DP dan pelunasan, menyetujui WIP atau meminta revisi, mengunduh file final. |
| **Admin** (`role = ADMIN`) | Menangani laporan, membatalkan pengajuan atau pesanan aktif, serta mencatat transfer pengembalian dana. |

## Dua kolom penanda posisi pesanan

| Kolom | Arti | Nilai |
|---|---|---|
| `status` | Siapa yang harus bertindak sekarang | 8 nilai (lihat diagram) |
| `tahap` | Gambar sudah sampai mana | `SKETSA → LINEART → PEWARNAAN → FINAL` |

Contoh: pesanan dengan `status = MENUNGGU_REVIEW` dan `tahap = LINEART` artinya artis sudah mengunggah lineart dan sekarang **pembeli** yang harus menyetujui atau meminta revisi.

## Diagram status

```mermaid
stateDiagram-v2
    [*] --> DIAJUKAN : Pembeli membuat pesanan

    DIAJUKAN --> MENUNGGU_DP : Artis TERIMA (slot masih ada) [T1]
    DIAJUKAN --> DITOLAK : Artis TOLAK
    DIAJUKAN --> DIBATALKAN : Pembeli BATALKAN

    MENUNGGU_DP --> MENUNGGU_DP : Pembeli unggah bukti DP
    MENUNGGU_DP --> DIKERJAKAN : DP terverifikasi secara manual atau lewat gateway (tahap = SKETSA)
    MENUNGGU_DP --> DIBATALKAN : Artis BATALKAN (batasDP lewat tanpa pembayaran tertunda) — slot kembali

    DIKERJAKAN --> MENUNGGU_REVIEW : Artis unggah WIP tahap ini
    DIKERJAKAN --> DIBATALKAN : Pembeli BATALKAN (hanya tahap SKETSA, DP hangus) — slot kembali

    MENUNGGU_REVIEW --> DIKERJAKAN : Pembeli SETUJUI (tahap naik) [T2]
    MENUNGGU_REVIEW --> MENUNGGU_PELUNASAN : Pembeli setuju FINAL atau artis setuju FINAL setelah tenggat review [T2]
    MENUNGGU_REVIEW --> DIKERJAKAN : Pembeli MINTA REVISI (kuota ada, tahap sama)
    MENUNGGU_REVIEW --> DIKERJAKAN : Artis SETUJUI OTOMATIS sebelum tahap FINAL (batasReview lewat) [T2]

    MENUNGGU_PELUNASAN --> MENUNGGU_PELUNASAN : Pembeli unggah bukti pelunasan
    MENUNGGU_PELUNASAN --> DIBATALKAN : Artis membatalkan setelah 72 jam tanpa pelunasan tertunda
    MENUNGGU_PELUNASAN --> SELESAI : Pelunasan terverifikasi secara manual atau lewat gateway — slot kembali [T3]

    SELESAI --> [*] : Pembeli unduh file resolusi penuh
    DITOLAK --> [*]
    DIBATALKAN --> [*]
```

**Percabangan keputusan** (syarat brief: minimal satu):
1. Pada `DIAJUKAN`, artis memilih **Terima** atau **Tolak**.
2. Pada `MENUNGGU_REVIEW`, pembeli memilih **Setujui** atau **Minta revisi**.

## Tabel aksi yang diizinkan per status

| Status | Pelaku | Aksi | Syarat (dicek di backend) | Status berikutnya | Efek ke data lain |
|---|---|---|---|---|---|
| DIAJUKAN | Artis | Terima | `slotTerpakai < slotMaks` | MENUNGGU_DP | slotTerpakai +1, batasDP diisi, log |
| DIAJUKAN | Artis | Tolak | — | DITOLAK | log |
| DIAJUKAN | Pembeli | Batalkan | pemilik pesanan | DIBATALKAN | log |
| MENUNGGU_DP | Pembeli | Unggah bukti DP | nomorReferensi unik, total bayar ≤ totalHarga | tetap | Pembayaran baru (MENUNGGU) |
| MENUNGGU_DP | Artis | Verifikasi DP | ada pembayaran DP berstatus MENUNGGU | DIKERJAKAN | Pembayaran → TERVERIFIKASI, diverifikasiPada, tahap = SKETSA, tahapDimulaiPada, log |
| MENUNGGU_DP | Artis | Batalkan | `now >= batasDP` dan tidak ada bukti atau tagihan DP yang menunggu | DIBATALKAN | slotTerpakai −1, log |
| DIKERJAKAN | Artis | Unggah WIP | — | MENUNGGU_REVIEW | ProgressUpdate baru (MENUNGGU), batasReview diisi, log |
| DIKERJAKAN | Pembeli | Batalkan | `tahap = SKETSA` (DP hangus) | DIBATALKAN | slotTerpakai −1, log |
| MENUNGGU_REVIEW | Pembeli | Setujui | WIP terakhir masih MENUNGGU | DIKERJAKAN (tahap +1) / MENUNGGU_PELUNASAN jika FINAL | ProgressUpdate → SETUJU, diputuskanPada, tahapDimulaiPada, log |
| MENUNGGU_REVIEW | Pembeli | Minta revisi | jumlah REVISI di tahap ini < `kuotaRevisiSaatPesan` | DIKERJAKAN (tahap sama) | ProgressUpdate → REVISI, diputuskanPada, log |
| MENUNGGU_REVIEW | Artis | Setujui otomatis | `now >= batasReview` | sama seperti Setujui | sama seperti Setujui |
| MENUNGGU_PELUNASAN | Pembeli | Unggah bukti pelunasan | nomorReferensi unik, total bayar ≤ totalHarga | tetap | Pembayaran baru (MENUNGGU) |
| MENUNGGU_PELUNASAN | Artis | Batalkan | `now >= batasPelunasan` dan tidak ada bukti atau tagihan pelunasan yang menunggu | DIBATALKAN | slotTerpakai −1, log, DP tetap tercatat dan file final terkunci |
| MENUNGGU_PELUNASAN | Artis | Verifikasi pelunasan | ada pembayaran PELUNASAN berstatus MENUNGGU | SELESAI | Pembayaran → TERVERIFIKASI, slotTerpakai −1, log |
| SELESAI | Pembeli | Unduh file final | pemilik pesanan & `status = SELESAI` | — | — |
| DITOLAK / DIBATALKAN | — | Tidak ada aksi | status akhir | — | — |

## Kapan slot artis terpakai?

Slot dihitung terpakai sejak pesanan **diterima** sampai **selesai**:

```
slotTerpakai = jumlah pesanan artis dengan status
               MENUNGGU_DP, DIKERJAKAN, MENUNGGU_REVIEW, atau MENUNGGU_PELUNASAN
```

| Kejadian | Perubahan slot |
|---|---|
| Artis menerima pesanan (T1) | +1 |
| Pelunasan diverifikasi (T3) | −1 |
| Dibatalkan dari MENUNGGU_DP, DIKERJAKAN, MENUNGGU_REVIEW (admin) atau MENUNGGU_PELUNASAN | −1 |
| Ditolak / dibatalkan dari DIAJUKAN | tidak berubah (slot belum pernah dipakai) |

## Transaksi database

| Kode | Aksi | Langkah di dalam `prisma.$transaction` |
|---|---|---|
| T1 | Artis menerima pesanan | (1) `UPDATE User SET slotTerpakai+1 WHERE slotTerpakai < slotMaks` → kalau 0 baris berubah: batal, "Slot penuh" (2) Order: DIAJUKAN → MENUNGGU_DP, isi batasDP (3) catat log |
| T2 | Pembeli menyetujui WIP atau artis menyetujui setelah tenggat | (1) ProgressUpdate → SETUJU (2) Order dengan syarat `status = MENUNGGU_REVIEW`: tahap naik atau status → MENUNGGU_PELUNASAN dengan batasPelunasan 72 jam sejak persetujuan → kalau 0 baris berubah: batal, 409 (3) catat log |
| T3 | Artis atau gateway memverifikasi pelunasan | (1) Pembayaran → TERVERIFIKASI (2) Order → SELESAI (3) slotTerpakai −1 (4) catat log |
| — | Pembatalan | (1) Order → DIBATALKAN (2) slotTerpakai −1 jika sebelumnya memakai slot (3) catat log |

Kalau salah satu langkah gagal, **semua** perubahan pada aksi itu dibatalkan (rollback).
