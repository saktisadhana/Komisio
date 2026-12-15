import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

const target = process.env.KOMISIO_API || "http://127.0.0.1:3000";
const proxy = { "/api": target };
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
      if (!env[key]) throw new Error(`Isi ${key} di frontend/.env.marketplace sebelum menayangkan situs.`);
  }
  return {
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
    proxy,
  },
  preview: { proxy },
  };
});
