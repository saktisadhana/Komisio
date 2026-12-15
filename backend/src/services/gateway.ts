import { createHash, timingSafeEqual } from "node:crypto";
import QRCode from "qrcode";
import { HttpError } from "../utils/http-error";

// Gateway pembayaran: Midtrans Core API (QRIS dan virtual account).
// Tanpa MIDTRANS_SERVER_KEY, PEMBAYARAN_SIMULASI=true menyalakan mode latihan untuk demo.
// Dokumentasi: https://docs.midtrans.com/docs/coreapi-e-money-integration

export const BANK_VA = ["bca", "bni", "bri"] as const;
export type BankVa = (typeof BANK_VA)[number];
export type Tagihan = {
  mode: "midtrans" | "simulasi";
  qrUrl?: string;
  bank?: BankVa;
  nomorVa?: string;
};
export type StatusGateway = "LUNAS" | "MENUNGGU" | "GAGAL" | "TIDAK_ADA";

const kunci = () => process.env.MIDTRANS_SERVER_KEY?.trim() ?? "";

export function modeGateway(): Tagihan["mode"] | null {
  if (kunci()) return "midtrans";
  // Di server publik, simulasi berarti pembeli bisa menandai tagihannya sendiri lunas.
  return process.env.PEMBAYARAN_SIMULASI === "true" && process.env.NODE_ENV !== "production" ? "simulasi" : null;
}

const alamat = () =>
  process.env.MIDTRANS_URL ??
  (process.env.MIDTRANS_PRODUCTION === "true" ? "https://api.midtrans.com" : "https://api.sandbox.midtrans.com");

async function midtrans(path: string, body?: unknown) {
  const res = await fetch(alamat() + path, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: "Basic " + Buffer.from(kunci() + ":").toString("base64"),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  return (await res.json()) as Record<string, any>;
}

/** Buat tagihan baru. `ref` menjadi order_id di Midtrans dan nomorReferensi di Komisio. */
export async function buatTagihan(input: {
  ref: string;
  nominal: number;
  cara: "QRIS" | "VA";
  bank?: BankVa;
  menit: number;
}): Promise<Tagihan> {
  const { ref, nominal, cara, bank, menit } = input;
  if (modeGateway() === "simulasi") {
    if (cara === "VA") return { mode: "simulasi", bank, nomorVa: "00000" + ref.replace(/\D/g, "").slice(-10).padStart(10, "0") };
    // Isi QR sengaja bukan payload QRIS, supaya e-wallet sungguhan menolaknya.
    const qrUrl = await QRCode.toDataURL(`SIMULASI KOMISIO ${ref} Rp${nominal}. Bukan QRIS asli.`, { margin: 1, width: 480 });
    return { mode: "simulasi", qrUrl };
  }

  const hasil = await midtrans("/v2/charge", {
    payment_type: cara === "QRIS" ? "qris" : "bank_transfer",
    transaction_details: { order_id: ref, gross_amount: nominal },
    custom_expiry: { expiry_duration: menit, unit: "minute" },
    ...(cara === "QRIS" ? { qris: { acquirer: "gopay" } } : { bank_transfer: { bank } }),
  }).catch(() => null);

  const qrUrl = hasil?.actions?.find((a: { name: string }) => a.name === "generate-qr-code")?.url;
  const nomorVa = hasil?.va_numbers?.[0]?.va_number;
  if (hasil?.status_code !== "201" || !(cara === "QRIS" ? qrUrl : nomorVa)) {
    console.error("Midtrans charge gagal:", hasil?.status_code, hasil?.status_message);
    throw new HttpError(502, "Tagihan belum bisa dibuat. Coba lagi atau pilih metode lain.");
  }
  return cara === "QRIS" ? { mode: "midtrans", qrUrl } : { mode: "midtrans", bank, nomorVa };
}

/** Status dari server Midtrans. Ini satu-satunya sumber yang dipercaya untuk menandai lunas. */
export async function cekStatus(ref: string, nominal: number): Promise<StatusGateway> {
  const data = await midtrans(`/v2/${encodeURIComponent(ref)}/status`);
  if (data.status_code === "404") return "TIDAK_ADA";
  const status = data.transaction_status;
  if (status === "settlement" || status === "capture") {
    if (data.fraud_status && data.fraud_status !== "accept") return "MENUNGGU";
    if (data.order_id !== ref || Number(data.gross_amount) !== nominal) {
      console.error("Midtrans: nominal tidak cocok untuk", ref, data.gross_amount, nominal);
      return "MENUNGGU";
    }
    return "LUNAS";
  }
  if (["deny", "cancel", "expire", "failure"].includes(status)) return "GAGAL";
  if (status === "pending") return "MENUNGGU";
  throw new Error("Status Midtrans tidak dikenal: " + (status ?? data.status_code));
}

/** Tutup tagihan yang belum dibayar supaya tidak bisa dibayar belakangan. */
export async function tutupTagihan(ref: string) {
  const batal = await midtrans(`/v2/${encodeURIComponent(ref)}/cancel`, {}).catch(() => null);
  if (batal?.status_code !== "200") await midtrans(`/v2/${encodeURIComponent(ref)}/expire`, {}).catch(() => null);
}

/** signature_key = SHA512(order_id + status_code + gross_amount + ServerKey) */
export function tandaTanganSah(body: Record<string, unknown>) {
  if (!kunci() || typeof body?.signature_key !== "string") return false;
  const benar = createHash("sha512")
    .update(`${body.order_id}${body.status_code}${body.gross_amount}${kunci()}`)
    .digest();
  const kiriman = Buffer.from(body.signature_key, "hex");
  return kiriman.length === benar.length && timingSafeEqual(kiriman, benar);
}
