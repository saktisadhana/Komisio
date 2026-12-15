import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ImageIcon, Plus, Search, SlidersHorizontal } from "lucide-react";
import {
  ApiState,
  Badge,
  Confirm,
  Empty,
  Field,
  Notice,
  Pagination,
  useApi,
} from "./ui";
import { berkas, date, label, request, rupiah } from "./api";

const filterKeys = [
  "search",
  "status",
  "tahap",
  "kategoriId",
  "paketId",
  "sortBy",
  "order",
];
const sorts = [
  ["createdAt:desc", "Terbaru"],
  ["createdAt:asc", "Terlama"],
  ["totalHarga:asc", "Harga terendah"],
  ["totalHarga:desc", "Harga tertinggi"],
  ["batasDP:asc", "Batas DP"],
  ["batasPelunasan:asc", "Batas pelunasan"],
  ["batasReview:asc", "Batas review"],
];

function filtersFrom(params) {
  return Object.fromEntries(
    filterKeys.filter((k) => params.get(k)).map((k) => [k, params.get(k)]),
  );
}
function Filters({ options, params, update, dashboard, artist }) {
  const active = filtersFrom(params);
  const packages = options.artis
    .filter((a) => !artist || a.id === artist)
    .flatMap((a) =>
      a.paket.map((pkg) => ({
        ...pkg,
        nama: artist ? pkg.nama : a.nama + " · " + pkg.nama,
      })),
    );
  const [open, setOpen] = useState(false);
  const set = (changes) =>
    update(
      Object.fromEntries(
        Object.entries({ ...active, ...changes }).filter(([, v]) => v),
      ),
    );
  const select = (key) => ({
    value: active[key] ?? "",
    onChange: (event) => set({ [key]: event.target.value }),
  });
  const count = filterKeys
    .slice(1, 5)
    .filter((key) => key in active).length;
  return (
    <form
      className={"live-filters" + (open ? " open" : "")}
      aria-label="Filter pesanan"
      onSubmit={(event) => {
        event.preventDefault();
        set({ search: new FormData(event.currentTarget).get("search").trim() });
      }}
    >
      <Field title="Cari pesanan">
        <span className="search">
          <Search size={17} aria-hidden="true" />
          <input
            key={active.search ?? ""}
            type="search"
            name="search"
            defaultValue={active.search ?? ""}
            placeholder={artist ? "Judul atau nama pembeli" : "Judul atau nama artis"}
            onChange={(event) =>
              !event.target.value && active.search && set({ search: "" })
            }
          />
        </span>
      </Field>
      <button
        type="button"
        className="outline filter-toggle"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <SlidersHorizontal size={17} />
        Filter{count ? ` (${count})` : ""}
      </button>
      <Field title="Status">
        <select {...select("status")}>
          <option value="">Semua status</option>
          {options.status.map((v) => (
            <option value={v} key={v}>
              {label(v)}
            </option>
          ))}
        </select>
      </Field>
      <Field title="Tahap">
        <select {...select("tahap")}>
          <option value="">Semua tahap</option>
          {options.tahap.map((v) => (
            <option value={v} key={v}>
              {label(v)}
            </option>
          ))}
        </select>
      </Field>
      <Field title="Gaya">
        <select {...select("kategoriId")}>
          <option value="">Semua gaya</option>
          {options.kategori.map((v) => (
            <option value={v.id} key={v.id}>
              {v.nama}
            </option>
          ))}
        </select>
      </Field>
      <Field title="Listing">
        <select {...select("paketId")}>
          <option value="">Semua listing</option>
          {packages.map((v) => (
            <option value={v.id} key={v.id}>
              {v.nama}
            </option>
          ))}
        </select>
      </Field>
      {!dashboard && (
        <Field title="Urutkan">
          <select
            value={
              (active.sortBy ?? "createdAt") + ":" + (active.order ?? "desc")
            }
            onChange={(event) => {
              const [sortBy, order] = event.target.value.split(":");
              set({ sortBy, order });
            }}
          >
            {sorts.map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
          </select>
        </Field>
      )}
      {Object.keys(active).length > 0 && (
        <button
          type="button"
          className="text filter-reset"
          onClick={() => update({})}
        >
          Hapus filter
        </button>
      )}
    </form>
  );
}

export function Manage({ user, options, dashboard = false }) {
  const [params, update] = useSearchParams();
  const query = new URLSearchParams(filtersFrom(params));
  const dashboardLink = "/dashboard?" + query;
  const ordersLink = "/orders?" + query;
  const artist = user.role === "ARTIS";
  if (!dashboard) {
    query.set("page", params.get("page") || "1");
    query.set("limit", "5");
  }
  const state = useApi((dashboard ? "dashboard" : "orders") + "?" + query, {
    interval: dashboard ? 8000 : 15000,
    keep: true,
  });
  return (
    <main className="wrap live-shell">
      <div className="live-heading">
        <div>
          <h1>
            {dashboard
              ? "Rekap pesanan"
              : artist
                ? "Antrean kerja"
                : "Pesanan saya"}
          </h1>
          {dashboard && <p>Data diperbarui otomatis setiap 8 detik.</p>}
        </div>
        <div className="live-actions">
          <Link className="outline" to={dashboard ? ordersLink : dashboardLink}>
            {dashboard ? "Lihat daftar pesanan" : "Lihat rekap"}
          </Link>
          {!dashboard && !artist && (
            <Link className="primary" to="/">
              <Search size={18} />
              Cari listing
            </Link>
          )}
        </div>
      </div>
      <ApiState state={options}>
        {(data) => (
          <Filters
            options={data}
            params={params}
            update={update}
            dashboard={dashboard}
            artist={artist && user.id}
          />
        )}
      </ApiState>
      <ApiState state={state}>
        {(data) =>
          dashboard ? (
            <Dashboard data={data} options={options.data} />
          ) : (
            <>
              {data.length > 0 ? (
                <div className="live-orders">
                  <div className="live-order-head" aria-hidden="true">
                    <span>Pesanan</span>
                    <span>Status</span>
                    <span>Tahap</span>
                    <span>Total</span>
                    <span>Diajukan</span>
                  </div>
                  {data.map((order) => (
                    <Link
                      className="live-order-row"
                      to={"/orders/" + order.id}
                      key={order.id}
                    >
                      <div>
                        <strong>{order.judul}</strong>
                        <small>
                          #{order.id} ·{" "}
                          {artist ? order.buyer.nama : order.artis.nama} ·{" "}
                          {order.paket.nama}
                        </small>
                      </div>
                      <Badge status={order.status} />
                      <span>{label(order.tahap)}</span>
                      <strong>{rupiah(order.totalHarga)}</strong>
                      <time dateTime={order.createdAt}>
                        {date(order.createdAt)}
                      </time>
                    </Link>
                  ))}
                </div>
              ) : (
                <Empty title="Belum ada pesanan di halaman ini">
                  {params.size ? (
                    <button className="outline" onClick={() => update({})}>
                      Lihat semua pesanan
                    </button>
                  ) : artist ? (
                    <p>Pengajuan pembeli akan muncul di sini.</p>
                  ) : (
                    <Link className="outline" to="/">
                      Cari listing
                    </Link>
                  )}
                </Empty>
              )}
              <div className="row list-foot">
                <p>{state.meta?.total ?? 0} pesanan</p>
                <Pagination
                  meta={state.meta}
                  go={(page) => update({ ...filtersFrom(params), page })}
                />
              </div>
            </>
          )
        }
      </ApiState>
    </main>
  );
}

function Dashboard({ data, options }) {
  const metrics = [
    ["Pesanan sesuai filter", data.total],
    ["Terlambat", data.terlambat],
    ["Pembayaran terverifikasi", rupiah(data.terverifikasi)],
  ];
  if (data.slot)
    metrics.splice(1, 0, [
      "Slot artis terisi",
      data.slot.slotTerpakai + " / " + data.slot.slotMaks,
    ]);
  return (
    <div className="live-stack">
      <dl className="live-metrics">
        {metrics.map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {data.total === 0 && (
        <p role="status">Belum ada pesanan yang cocok dengan filter.</p>
      )}
      <div className="monitor-grid">
        <Breakdown
          title="Status pesanan"
          values={options?.status.map((v) => [label(v), data.status[v] ?? 0])}
        />
        <Breakdown
          title="Tahap pengerjaan"
          values={options?.tahap.map((v) => [label(v), data.tahap[v] ?? 0])}
        />
        <Breakdown
          title="Gaya gambar"
          values={options?.kategori.map((v) => [
            v.nama,
            data.kategori[v.id] ?? 0,
          ])}
        />
        <section className="live-panel">
          <h2>Rata-rata durasi</h2>
          <dl>
            {options?.tahap.map((stage) => (
              <div className="pair" key={stage}>
                <dt>{label(stage)}</dt>
                <dd>
                  {data.durasi[stage] == null
                    ? "—"
                    : new Intl.NumberFormat("id-ID", {
                        maximumFractionDigits: 1,
                      }).format(data.durasi[stage]) + " hari"}
                </dd>
              </div>
            ))}
          </dl>
          <small>Dihitung dari tahap yang sudah disetujui.</small>
        </section>
      </div>
    </div>
  );
}

function Breakdown({ title, values = [] }) {
  const max = Math.max(1, ...values.map(([, value]) => value));
  return (
    <section className="live-panel breakdown">
      <h2>{title}</h2>
      <dl>
        {values.map(([name, value]) => (
          <div className="breakdown-row" key={name}>
            <div className="pair">
              <dt>{name}</dt>
              <dd>{value}</dd>
            </div>
            <div className="track" aria-hidden="true">
              <span style={{ width: (value / max) * 100 + "%" }} />
            </div>
          </div>
        ))}
      </dl>
    </section>
  );
}

const catalog = [
  { path: "listings/saya", title: "Listing" },
  {
    path: "addons",
    title: "Tambahan",
    fields: [
      ["nama", "Nama tambahan"],
      ["harga", "Harga (Rp)", 0, 999999999],
    ],
  },
  { path: "categories", title: "Gaya gambar", fields: [["nama", "Nama gaya"]] },
];

export function Catalog({ user, options }) {
  const [section, setSection] = useState(0);
  const [record, edit] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [status, setStatus] = useState({});
  const [version, refresh] = useState(0);
  const spec = catalog[section];
  const listings = section === 0;
  const state = useApi(spec.path, { version });
  async function save(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setStatus({ busy: true });
    try {
      const payload = Object.fromEntries(
        spec.fields.map(([key, , min]) => [
          key,
          min === undefined ? form.get(key) : Number(form.get(key)),
        ]),
      );
      await request(spec.path + (record.id ? "/" + record.id : ""), {
        method: record.id ? "PATCH" : "POST",
        body: payload,
      });
      edit(null);
      refresh((n) => n + 1);
      options.retry();
      setStatus({ message: "Perubahan disimpan." });
    } catch (error) {
      setStatus({ error });
    }
  }
  async function remove() {
    setStatus({ busy: true });
    try {
      await request(
        (listings ? "packages" : spec.path) + "/" + confirm.id,
        { method: "DELETE" },
      );
      setConfirm(null);
      refresh((n) => n + 1);
      options.retry();
      setStatus({ message: "Data dihapus." });
    } catch (error) {
      setStatus({ error });
    }
  }
  async function toggle(item) {
    setStatus({ busy: true });
    try {
      await request("packages/" + item.id, {
        method: "PATCH",
        body: { terbit: !item.terbit },
      });
      refresh((n) => n + 1);
      options.retry();
      setStatus({
        message: item.terbit
          ? item.nama + " ditutup. Pesanan yang sudah ada tetap berjalan."
          : item.nama + " tampil di Jelajah.",
      });
    } catch (error) {
      setStatus({ error });
    }
  }
  function ask(item) {
    setConfirm(item);
    setStatus({});
  }
  return (
    <main className="wrap live-shell">
      <div className="live-heading">
        <div>
          <h1>Listing saya</h1>
          <Link className="inline-link" to={"/artis/" + user.id}>
            Lihat profil publik
          </Link>
        </div>
        {listings ? (
          <Link className="primary" to="/katalog/listing/baru">
            <Plus size={18} />
            Buat listing
          </Link>
        ) : (
          <button
            className="primary"
            onClick={() => {
              edit({});
              setStatus({});
            }}
          >
            <Plus size={18} />
            Tambah {spec.title.toLowerCase()}
          </button>
        )}
      </div>
      <div className="tabs" role="group" aria-label="Bagian listing">
        {catalog.map((item, index) => (
          <button
            key={item.path}
            aria-pressed={index === section}
            className={index === section ? "active" : ""}
            onClick={() => {
              setSection(index);
              edit(null);
              setStatus({});
            }}
          >
            {item.title}
          </button>
        ))}
      </div>
      {status.message && (
        <p className="live-success" role="status">
          {status.message}
        </p>
      )}
      {listings && !confirm && <Notice error={status.error} />}
      {record && (
        <form
          className="live-panel live-stack catalog-editor"
          onSubmit={save}
          key={record.id ?? "new"}
        >
          <h2>
            {record.id ? "Ubah " : "Tambah "}
            {spec.title.toLowerCase()}
          </h2>
          {spec.fields.map(([key, title, min, max, step]) => (
            <Field key={key} title={title}>
              <input
                required
                type={min == null ? "text" : "number"}
                name={key}
                min={min}
                max={max}
                step={step}
                maxLength={100}
                defaultValue={record[key] ?? ""}
              />
            </Field>
          ))}
          <Notice error={status.error} />
          <div className="live-actions">
            <button className="primary" disabled={status.busy}>
              Simpan
            </button>
            <button
              type="button"
              className="outline"
              disabled={status.busy}
              onClick={() => {
                edit(null);
                setStatus({});
              }}
            >
              Batal
            </button>
          </div>
        </form>
      )}
      <ApiState state={state}>
        {(all) => {
          if (listings)
            return all.length ? (
              <ul className="my-listings">
                {all.map((item) => (
                  <li key={item.id}>
                    {item.gambar[0] ? (
                      <img src={berkas(item.gambar[0])} alt="" />
                    ) : (
                      <span className="no-cover">
                        <ImageIcon size={22} aria-hidden="true" />
                      </span>
                    )}
                    <div>
                      <span
                        className={"badge " + (item.terbit ? "green" : "grey")}
                      >
                        {item.terbit ? "Terbit" : "Ditutup"}
                      </span>
                      <h2>{item.nama}</h2>
                      <p>
                        {rupiah(item.harga)} · {item.pertanyaan.length}{" "}
                        pertanyaan · {item._count.orders} pesanan
                      </p>
                    </div>
                    <div className="live-actions">
                      <Link
                        className="outline"
                        to={"/katalog/listing/" + item.id}
                        aria-label={"Ubah " + item.nama}
                      >
                        Ubah
                      </Link>
                      <button
                        className="text"
                        disabled={status.busy}
                        onClick={() => toggle(item)}
                        aria-label={
                          (item.terbit ? "Tutup " : "Terbitkan ") + item.nama
                        }
                      >
                        {item.terbit ? "Tutup" : "Terbitkan"}
                      </button>
                      {item._count.orders === 0 && (
                        <button
                          className="text danger"
                          onClick={() => ask(item)}
                          aria-label={"Hapus " + item.nama}
                        >
                          Hapus
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty title="Belum ada listing">
                <p>
                  Tunjukkan karyamu, tentukan harga, dan siapkan pertanyaan
                  untuk pembeli.
                </p>
                <Link className="primary" to="/katalog/listing/baru">
                  <Plus size={18} />
                  Buat listing pertama
                </Link>
              </Empty>
            );
          const rows = all.filter(
            (item) => spec.path === "categories" || item.artisId === user.id,
          );
          return rows.length ? (
            <div className="live-panel">
              {rows.map((item) => (
                <div className="catalog-line" key={item.id}>
                  <div>
                    <h3>{item.nama}</h3>
                  </div>
                  {item.harga != null && <strong>{rupiah(item.harga)}</strong>}
                  <div className="live-actions">
                    <button
                      className="outline"
                      onClick={() => {
                        edit(item);
                        setStatus({});
                      }}
                      aria-label={"Ubah " + item.nama}
                    >
                      Ubah
                    </button>
                    <button
                      className="text danger"
                      onClick={() => ask(item)}
                      aria-label={"Hapus " + item.nama}
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <Empty title={"Belum ada " + spec.title.toLowerCase()}>
              <p>Tambahkan data agar tersedia saat pembeli membuat pesanan.</p>
            </Empty>
          );
        }}
      </ApiState>
      {confirm && (
        <Confirm
          title={"Hapus " + confirm.nama + "?"}
          confirmLabel="Hapus"
          busy={status.busy}
          error={status.error}
          onClose={() => {
            setConfirm(null);
            setStatus({});
          }}
          onConfirm={remove}
        />
      )}
    </main>
  );
}
