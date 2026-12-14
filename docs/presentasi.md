# Diagram presentasi Komisio

Pakai **empat diagram**. ERD diminta langsung oleh brief dosen. Alur status, arsitektur, dan contoh transaksi membantu menjelaskan rancangan dan membuktikan bahwa aplikasi memenuhi aturan bisnis.

| Urutan | Diagram | Yang perlu ditunjukkan |
| --- | --- | --- |
| 1 | [Alur status pesanan](../backend/docs/01-proses-bisnis.md#diagram-status) | Delapan status, masing-masing aksi pembeli dan artis, serta cabang terima/tolak dan setujui/revisi. Bedakan status pesanan dari tahap Sketsa → Lineart → Pewarnaan → Final. |
| 2 | [ERD PostgreSQL](../backend/docs/02-erd.md#relasi-yang-diminta-brief) | Sorot `Order → ProgressUpdate` sebagai induk–detail, `Order ↔ AddOn` lewat `OrderAddOn` sebagai many-to-many, serta `Pembayaran` dan `LogAktivitas`. Diagram lengkap ada di awal dokumen ERD. |
| 3 | Arsitektur aplikasi | Tunjukkan build localhost untuk demo komisi dan build Firebase untuk studio pribadi. Keduanya memakai mesin kanvas yang sama dan penyimpanan berbeda. |
| 4 | Sequence diagram T1 | Tunjukkan terima pesanan dengan slot tersedia, respons 409 ketika slot penuh, dan rollback jika status sudah berubah. |

## Arsitektur aplikasi

```mermaid
flowchart LR
  subgraph Demo["Demo komisi di localhost"]
    Browser["Pembeli dan artis"] --> React["React Router, Tailwind, Fetch API"]
    React --> API["Express dan autentikasi JWT"]
    API --> Prisma["Prisma"]
    Prisma --> DB[("PostgreSQL")]
    API --> Files["Berkas WIP, bukti, dan final"]
  end
  subgraph Hosted["Studio cloud"]
    Device["Browser laptop, tablet, atau ponsel"] --> Hosting["Firebase Hosting"]
    Hosting --> Studio["React dan studio gambar"]
    Studio --> Auth["Firebase Authentication"]
    Studio --> Rules["Aturan akses dan batas penyimpanan"]
    Auth -. "ID token" .-> Rules
    Rules --> Firestore[("Firestore Jakarta")]
  end
```

Saat menunjuk bagian Firebase, sebutkan bahwa akun menyimpan maksimal delapan proyek berlayer dan penulisan dilakukan saat pengguna memilih **Simpan cloud**.

## Transaksi T1 · Artis menerima pesanan

```mermaid
sequenceDiagram
    actor A as Artis
    participant UI as React
    participant API as Express
    participant DB as Prisma dan PostgreSQL
    A->>UI: Pilih Terima pesanan
    UI->>API: POST /api/orders/:id/accept
    API->>DB: Periksa kepemilikan dan status Diajukan
    API->>DB: Mulai transaksi dan tambah slot secara bersyarat
    alt Slot penuh
      API->>DB: Rollback
      API-->>UI: 409 Slot penuh
    else Slot tersedia
      API->>DB: Ubah status bersyarat dan isi tenggat DP
      alt Status sudah berubah
        API->>DB: Rollback, termasuk penambahan slot
        API-->>UI: 409 Konflik
      else Pesanan berhasil diubah
        API->>DB: Catat log dan commit
        API-->>UI: Pesanan masuk Menunggu DP
      end
    end
```

## Urutan presentasi

1. Masalah pembeli dan artis, lalu tujuan Komisio.
2. Alur status dan ERD.
3. Arsitektur serta transaksi T1.
4. Demo localhost dan bukti uji. Tampilkan satu alur sukses, satu kegagalan slot penuh, dan rekap yang sama dengan total data lintas halaman.
5. Demo studio cloud jika waktu cukup. Tunjukkan login dan satu gambar yang dibuka kembali dari sesi browser lain.

[Tangkapan layar dan skenario uji](../README.md#pengujian)
