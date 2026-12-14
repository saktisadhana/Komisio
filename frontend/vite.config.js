import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

const target = process.env.KOMISIO_API || "http://127.0.0.1:3000";
const proxy = { "/api": target };
export default defineConfig({
  plugins: [react(), tailwind()],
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
});
