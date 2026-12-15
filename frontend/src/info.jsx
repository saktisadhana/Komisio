import { Link } from "react-router-dom";
import { Mail, MapPin, MessageCircle, UserRound } from "lucide-react";
import { CopyButton, useTitle } from "./ui";

// Diisi di frontend/.env.marketplace. Build live gagal kalau nama atau email kosong (vite.config.js).
const env = import.meta.env;
const KONTAK = {
  nama: env.VITE_KONTAK_NAMA,
  email: env.VITE_KONTAK_EMAIL,
  wa: env.VITE_KONTAK_WA, // format 628xxxxxxxxxx
  alamat: env.VITE_KONTAK_ALAMAT,
};

// Janji layanan. Ubah di sini supaya ketiga halaman tetap sama.
const DIPERBARUI = "15 Desember 2026";
const BALAS = "2 hari kerja";
const PROSES_REFUND = "7 hari kerja";
const ARTIS_HILANG = "14 hari";

function Document({ title, lead, sections }) {
  useTitle(title);
  return (
    <main className="wrap live-shell doc">
      <header>
        <h1>{title}</h1>
        <p>{lead}</p>
        <small>Berlaku sejak {DIPERBARUI}</small>
      </header>
      <nav aria-label="Isi halaman">
        <strong>Isi halaman</strong>
        <ul>
          {sections.map(([id, heading]) => (
            <li key={id}>
              <a href={"#" + id}>{heading}</a>
            </li>
          ))}
        </ul>
      </nav>
      <article>
        {sections.map(([id, heading, body]) => (
          <section key={id} id={id}>
            <h2>{heading}</h2>
            {body}
          </section>
        ))}
      </article>
    </main>
  );
}

const refund = <Link to="/pengembalian-dana">Kebijakan Pengembalian Dana</Link>;
const kontak = <Link to="/kontak">halaman Kontak</Link>;

export function Terms() {
  return (
    <Document
      title="Syarat & Ketentuan"
      lead="Aturan memakai Komisio untuk pembeli dan artis. Dengan membuat akun atau mengajukan pesanan, kamu menyetujui ketentuan ini."
      sections={[
        [
          "layanan",
          "Layanan Komisio",
          <>
            <p>
              Komisio mempertemukan pembeli dengan artis yang menerima pesanan
              gambar digital. Artis menentukan harga, isi listing, jumlah
              revisi, dan hak pakainya sendiri. Komisio menyediakan tempat untuk
              mengirim brief, bertukar pesan, meninjau progres, mencatat
              pembayaran, dan menyerahkan file.
            </p>
            <p>
              Perjanjian pembuatan gambar berlaku antara pembeli dan artis.
              Semua hasil berbentuk file digital, jadi tidak ada barang yang
              dikirim.
            </p>
          </>,
        ],
        [
          "akun",
          "Akun",
          <ul>
            <li>
              Usia minimal 18 tahun. Pengguna di bawah 18 tahun perlu izin dan
              pendampingan orang tua atau wali.
            </li>
            <li>
              Isi nama dan email yang benar dan masih aktif. Email perlu
              diverifikasi sebelum akun bisa dipakai.
            </li>
            <li>Satu akun berlaku untuk pesanan, listing, dan studio cloud.</li>
            <li>
              Jaga kata sandimu. Segera hubungi kami kalau ada orang lain yang
              memakai akunmu.
            </li>
          </ul>,
        ],
        [
          "pesanan",
          "Alur pesanan",
          <>
            <ol>
              <li>
                Pembeli mengisi brief dan mengajukan pesanan. Belum ada biaya
                pada langkah ini.
              </li>
              <li>Artis menerima atau menolak brief.</li>
              <li>
                Setelah diterima, pembeli membayar uang muka (DP) dalam 2 hari.
                Setelah tenggat, artis boleh membatalkan jika tidak ada bukti atau tagihan yang menunggu.
              </li>
              <li>
                Artis mengerjakan sketsa, lineart, pewarnaan, lalu final.
                Pembeli meninjau setiap tahap.
              </li>
              <li>Pembeli punya 3 hari untuk melunasi sejak tahap final disetujui, termasuk lewat persetujuan otomatis. Setelah itu artis boleh membatalkan jika tidak ada bukti atau tagihan yang menunggu.</li>
              <li>Pesanan selesai dan pembeli mengunduh file final.</li>
            </ol>
            <p>
              Harga, persentase DP, dan jumlah revisi dikunci saat pesanan
              diajukan. Perubahan listing sesudahnya tidak memengaruhi pesanan
              yang sudah ada.
            </p>
          </>,
        ],
        [
          "revisi",
          "Peninjauan dan revisi",
          <>
            <p>
              Pembeli punya waktu 3 hari untuk menyetujui gambar atau meminta
              revisi setelah artis mengunggah progres. Kalau batas itu lewat
              tanpa jawaban, artis boleh menyetujui tahap tersebut dan lanjut.
            </p>
            <p>
              Jumlah revisi per tahap tertulis di listing. Setelah kuotanya
              habis, pembeli hanya bisa menyetujui tahap itu. Perubahan ide di
              luar brief awal perlu disepakati lagi dengan artis.
            </p>
          </>,
        ],
        [
          "pembayaran",
          "Harga dan pembayaran",
          <>
            <p>
              Semua harga dalam Rupiah. Total pesanan adalah harga listing
              ditambah add-on yang dipilih, dan rinciannya terlihat sebelum
              pesanan diajukan.
            </p>
            <p>
              Pilihan pembayaran yang tersedia terlihat di halaman pesanan. Pada
              transfer langsung, uang masuk ke rekening atau QRIS milik artis
              dan artis memeriksa bukti bayarnya. Pada QRIS atau virtual account
              dari Komisio, uang masuk lewat penyedia pembayaran, lalu Komisio
              meneruskannya ke artis.
            </p>
            <p>
              Periksa nama penerima dan nominal sebelum membayar. Bayar hanya ke
              tujuan yang tampil di halaman pesananmu.
            </p>
          </>,
        ],
        [
          "pembatalan",
          "Pembatalan",
          <p>
            Pembeli bebas membatalkan sebelum artis menerima brief. Setelah DP
            dibayar, pembeli hanya bisa membatalkan saat sketsa berstatus dikerjakan dan DP
            tidak kembali. Aturan lengkapnya ada di {refund}.
          </p>,
        ],
        [
          "hak",
          "Hak cipta dan hak pakai",
          <>
            <p>
              Hak cipta gambar tetap milik artis, kecuali kedua pihak membuat
              perjanjian tertulis lain. Pembeli boleh memakai gambar sesuai hak
              pakai yang tertulis di listing setelah pesanan lunas.
            </p>
            <p>
              Pembeli bertanggung jawab atas referensi yang diunggah. Artis
              bertanggung jawab atas keaslian karyanya dan tidak boleh menjual
              karya orang lain sebagai miliknya.
            </p>
          </>,
        ],
        [
          "larangan",
          "Yang tidak boleh",
          <>
            <ul>
              <li>Konten seksual yang melibatkan anak, dalam bentuk apa pun.</li>
              <li>
                Konten yang melanggar hukum Indonesia, mengancam, atau
                menyebarkan kebencian.
              </li>
              <li>Karya jiplakan atau pemakaian identitas orang lain.</li>
              <li>Bukti pembayaran palsu.</li>
              <li>
                Ulasan atau pesan yang menghina, mengancam, atau membuka data
                pribadi orang lain.
              </li>
              <li>
                Upaya membuka akun, pesanan, atau file milik pengguna lain.
              </li>
            </ul>
            <p>
              Laporkan pelanggaran lewat tombol Laporkan di listing, profil, dan
              ulasan. Kami dapat menghapus konten atau menutup akun yang
              melanggar, dan menuliskan alasannya kepada pemiliknya.
              Pesanan yang masih berjalan kami tinjau satu per satu sesuai{" "}
              {refund}.
            </p>
          </>,
        ],
        [
          "data",
          "Data pribadi",
          <>
            <p>
              Kami menyimpan nama, email, isi pesanan, percakapan, ulasan,
              laporan, gambar yang diunggah, dan catatan pembayaran. Data ini
              dipakai untuk menjalankan akun dan pesananmu. Server kami berada
              di Singapura.
            </p>
            <p>
              Login dikelola Firebase Authentication milik Google, jadi kata
              sandimu disimpan di sana dan tidak masuk ke server kami. Kalau
              kamu menyalakan notifikasi di perangkat, alamat pengirimannya kami
              simpan sampai kamu mematikannya atau keluar. Notifikasi itu lewat
              layanan milik pembuat browsermu.
            </p>
            <p>
              Profil artis, listing, dan ulasan dengan nama depan pembeli bisa
              dilihat semua orang. Brief, percakapan, progres, bukti bayar, dan
              file final hanya bisa dibuka oleh pembeli dan
              artis pada pesanan itu, serta pengelola Komisio saat menangani
              masalah. Data pembayaran QRIS dan virtual account diproses juga
              oleh penyedia pembayaran.
            </p>
            <p>
              Kamu bisa meminta salinan, perbaikan, atau penghapusan data lewat{" "}
              {kontak}. Catatan transaksi dapat kami simpan lebih lama kalau
              hukum mewajibkannya.
            </p>
          </>,
        ],
        [
          "tanggung-jawab",
          "Tanggung jawab dan sengketa",
          <>
            <p>
              Artis bertanggung jawab atas hasil dan waktu pengerjaan. Pembeli
              bertanggung jawab atas brief dan pembayarannya. Komisio
              bertanggung jawab atas layanan situs dan dana yang masuk lewat
              Komisio.
            </p>
            <p>
              Kalau ada masalah pada pesanan, tekan Minta bantuan admin di
              halaman pesanan itu. Kami meninjau brief, percakapan, progres, dan catatan pembayaran bersama kedua
              pihak. Kalau belum selesai, sengketa mengikuti hukum Indonesia.
              Ketentuan ini tidak mengurangi hak konsumen yang dijamin
              undang-undang.
            </p>
          </>,
        ],
        [
          "perubahan",
          "Perubahan ketentuan",
          <p>
            Kami dapat mengubah halaman ini dan akan memperbarui tanggal di
            bagian atas. Pesanan yang sudah diajukan tetap memakai ketentuan
            pada tanggal pengajuannya. Pertanyaan bisa dikirim lewat {kontak}.
          </p>,
        ],
      ]}
    />
  );
}

const STAGES = [
  ["Brief belum diterima artis", "Belum ada pembayaran. Pembeli bebas membatalkan."],
  ["Brief ditolak artis", "Belum ada pembayaran."],
  [
    "Menunggu DP",
    "Pembeli tidak ditagih kalau DP belum dibayar. Setelah 2 hari, artis boleh membatalkan jika tidak ada pembayaran yang menunggu.",
  ],
  ["Tahap sketsa", "Pembeli hanya boleh membatalkan saat sketsa berstatus dikerjakan. DP tidak kembali."],
  [
    "Lineart, pewarnaan, dan final",
    "Pembeli tidak bisa membatalkan sepihak. DP tidak kembali.",
  ],
  [
    "Menunggu pelunasan",
    "Setelah 3 hari sejak persetujuan final, artis boleh membatalkan jika tidak ada pembayaran yang menunggu. File final tetap terkunci dan DP tidak otomatis dikembalikan.",
  ],
  [
    "Selesai",
    "Pembayaran tidak kembali, kecuali file final bermasalah seperti dijelaskan di bawah.",
  ],
];

export function Refunds() {
  return (
    <Document
      title="Kebijakan Pengembalian Dana"
      lead="Kapan uang kembali, siapa yang mengembalikannya, dan cara mengajukannya."
      sections={[
        [
          "tahap",
          "Pembatalan menurut tahap pesanan",
          <>
            <table>
              <thead>
                <tr>
                  <th scope="col">Posisi pesanan</th>
                  <th scope="col">Yang berlaku</th>
                </tr>
              </thead>
              <tbody>
                {STAGES.map(([stage, rule]) => (
                  <tr key={stage}>
                    <th scope="row">{stage}</th>
                    <td>{rule}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p>
              DP membayar slot dan waktu kerja artis, jadi tidak kembali kalau
              pembeli berubah pikiran.
            </p>
          </>,
        ],
        [
          "kembali",
          "Kapan uang kembali",
          <>
            <p>
              Pembeli berhak menerima kembali seluruh uang yang terkait kalau:
            </p>
            <ul>
              <li>pembayaran yang sama masuk dua kali,</li>
              <li>
                nominal yang dibayar melebihi tagihan (selisihnya yang kembali),
              </li>
              <li>uang masuk setelah pesanan dibatalkan,</li>
              <li>
                artis berhenti mengerjakan pesanan dan tidak menjawab selama{" "}
                {ARTIS_HILANG} setelah kami hubungi,
              </li>
              <li>
                file final rusak, kosong, atau bukan gambar yang disetujui, dan
                artis tidak memperbaikinya.
              </li>
            </ul>
          </>,
        ],
        [
          "produk",
          "Pengembalian produk",
          <p>
            Semua pesanan dibuat khusus dan diserahkan sebagai file digital,
            jadi tidak ada produk yang perlu dikirim balik. Kalau gambar belum
            sesuai brief, pakai kuota revisi sebelum menyetujui tahapnya. File
            yang rusak atau salah bisa dilaporkan paling lambat 7 hari setelah
            pesanan selesai.
          </p>,
        ],
        [
          "pengirim",
          "Siapa yang mengembalikan",
          <>
            <p>
              Untuk QRIS atau virtual account dari Komisio, kami yang
              mengembalikan. Uang kembali ke sumber pembayaran kalau metodenya
              mendukung. Kalau tidak, kami transfer ke rekening atas nama
              pembeli.
            </p>
            <p>
              Untuk transfer langsung, uang ada di artis dan artis yang wajib
              mengembalikannya. Kami membantu menghubungi artis dan memeriksa
              catatan pesanan. Artis yang menolak kewajiban ini dapat kami tutup
              akunnya.
            </p>
          </>,
        ],
        [
          "cara",
          "Cara mengajukan",
          <>
            <ol>
              <li>
                Buka pesananmu dan tekan Minta bantuan admin. Kalau tidak bisa
                masuk ke akun, kirim email lewat {kontak} dan sebutkan nomor
                pesanannya.
              </li>
              <li>
                Tulis nominal, alasan, serta bank dan nomor rekening tujuan.
              </li>
              <li>
                Kami membalas dalam {BALAS} lewat Notifikasi atau percakapan di
                pesanan itu.
              </li>
              <li>
                Setelah disetujui, dana dari Komisio kami kirim dalam{" "}
                {PROSES_REFUND}. Waktu sampai di rekening bergantung pada bank
                atau e-wallet. Nominal dan nomor referensinya tercatat di
                halaman pesanan.
              </li>
            </ol>
            <p>
              Kami tidak pernah meminta kata sandi, PIN, atau kode OTP untuk
              pengembalian dana.
            </p>
          </>,
        ],
      ]}
    />
  );
}

export function Contact() {
  useTitle("Kontak");
  const rows = [
    [UserRound, "Pengelola", KONTAK.nama],
    [Mail, "Email", KONTAK.email, "mailto:" + KONTAK.email],
    [MessageCircle, "WhatsApp", KONTAK.wa && "+" + KONTAK.wa, "https://wa.me/" + KONTAK.wa],
    [MapPin, "Alamat", KONTAK.alamat],
  ].filter(([, , value]) => value);
  return (
    <main className="wrap live-shell doc contact">
      <header>
        <h1>Kontak Komisio</h1>
        <p>
          Untuk pertanyaan akun, masalah pesanan, pembayaran, atau pengembalian
          dana. Kami membalas dalam {BALAS}.
        </p>
      </header>
      <section className="live-panel" aria-label="Informasi kontak">
        {rows.length ? (
          <dl>
            {rows.map(([Icon, label, value, href]) => (
              <div key={label}>
                <Icon size={20} aria-hidden="true" />
                <dt>{label}</dt>
                <dd>
                  {href ? <a href={href}>{value}</a> : value}
                  {href && <CopyButton text={value} />}
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <p>Kontak belum diisi pada versi pengembangan ini.</p>
        )}
      </section>
      <article>
        <section>
          <h2>Yang perlu ditulis</h2>
          <ul>
            <li>Masalah pesanan: nomor pesanan dan bagian yang bermasalah.</li>
            <li>
              Pembayaran atau pengembalian dana: nomor pesanan, nominal, tanggal
              bayar, dan bukti bayar. Baca dulu {refund}.
            </li>
            <li>Akun: email yang terdaftar. Jangan kirim kata sandimu.</li>
            <li>
              Laporan konten atau hak cipta: tautan halaman dan bukti
              kepemilikan.
            </li>
          </ul>
        </section>
      </article>
    </main>
  );
}
