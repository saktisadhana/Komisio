import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

// "npm run demo": situs lokal dengan server dev di Neon (data contoh, Midtrans sandbox).
const DEV = "https://br-wild-moon-bipjc4bv-api.compute.c-5.ap-southeast-1.aws.neon.tech";
const proxyKe = (mode) => ({ "/api": { target: process.env.KOMISIO_API || (mode === "demo" ? DEV : "http://127.0.0.1:3000"), changeOrigin: mode === "demo" } });
// Kode profil artis berjalan di iframe sandbox. frame-src mencegah iframe itu membuka situs lain.
// Mode firebase (studio cloud) tidak memakainya karena login Google membutuhkan iframe.
const csp = {
  name: "komisio-csp",
  transformIndexHtml: () => [
    {
      tag: "meta",
      attrs: {
        "http-equiv": "Content-Security-Policy",
        // firebaseapp.com: jendela masuk Google memakai iframe dari domain proyek Firebase.
        content: "frame-src 'self' https://komisio-its.firebaseapp.com; object-src 'none'; base-uri 'self'",
      },
      injectTo: "head-prepend",
    },
  ],
};
export default defineConfig(({ mode, command }) => {
  // Situs publik wajib punya kontak yang benar: syarat penyedia pembayaran.
  if (command === "build" && mode === "marketplace") {
    const env = loadEnv(mode, fileURLToPath(new URL(".", import.meta.url)));
    for (const key of ["VITE_KONTAK_NAMA", "VITE_KONTAK_EMAIL"])
      if (!env[key]) throw new Error(`Isi ${key} di frontend/.env.marketplace.local sebelum menayangkan situs.`);
  }
  // Studio cloud di /awan/ memakai server marketplace untuk memeriksa akun yang ditutup.
  const { VITE_API = "" } = mode === "firebase" && command === "build" ? loadEnv("marketplace", fileURLToPath(new URL(".", import.meta.url))) : {};
  return {
  ...(VITE_API && { define: { "import.meta.env.VITE_API": JSON.stringify(VITE_API) } }),
  publicDir: mode === "firebase" ? false : "public", // studio cloud memakai berkas milik marketplace
  plugins: [react(), tailwind(), mode !== "firebase" && csp],
  resolve: {
    alias: {
      lucide: fileURLToPath(new URL("./node_modules/lucide", import.meta.url)),
      three: fileURLToPath(new URL("./node_modules/three", import.meta.url)),
    },
  },
  server: {
    fs: { allow: [fileURLToPath(new URL("..", import.meta.url))] },
    proxy: proxyKe(mode),
  },
  preview: { proxy: proxyKe(mode) },
  };
});
