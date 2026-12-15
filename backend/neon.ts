import { defineConfig } from "@neon/config/v1";

// Layanan Neon untuk Komisio. Cara memasang: docs/deploy-neon.md
export default defineConfig({
  auth: false, // login lewat Firebase Authentication, sesi API memakai JWT sendiri
  buckets: {
    uploads: { access: "private" },
  },
  functions: {
    api: {
      name: "Komisio API",
      source: "src/function.ts",
      env: {
        JWT_SECRET: { value: process.env.JWT_SECRET, required: true },
        FRONTEND_URL: { value: process.env.FRONTEND_URL, required: true },
        NODE_ENV: process.env.NODE_ENV || "production",
        PEMBAYARAN_SIMULASI: { value: process.env.PEMBAYARAN_SIMULASI, required: false },
        MIDTRANS_SERVER_KEY: { value: process.env.MIDTRANS_SERVER_KEY, required: false },
        MIDTRANS_PRODUCTION: { value: process.env.MIDTRANS_PRODUCTION, required: false },
        VAPID_PUBLIC_KEY: { value: process.env.VAPID_PUBLIC_KEY, required: false },
        VAPID_PRIVATE_KEY: { value: process.env.VAPID_PRIVATE_KEY, required: false },
        BREVO_API_KEY: { value: process.env.BREVO_API_KEY, required: false },
        EMAIL_PENGIRIM: { value: process.env.EMAIL_PENGIRIM, required: false },
      },
    },
  },
  triggers: {
    // Pengingat tenggat DP dan tinjauan. Tiga jam sekali supaya jatah komputasi paket gratis tidak terkuras.
    pengingat: { type: "schedule", function: "api", cron: "0 */3 * * *", functionPath: "/tugas/pengingat" },
  },
  branch: (branch) =>
    // Branch percobaan terhapus sendiri setelah 7 hari, kecuali dev yang dipakai sehari-hari.
    branch.exists || branch.isDefault || branch.name === "dev" ? {} : { ttl: "7d" },
});
