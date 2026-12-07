import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const SERVER = process.env.VITE_DEV_SERVER ?? "http://localhost:8787";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: true,
    port: 5173,
    // Allow tunnel hostnames (cloudflared trycloudflare.com, ngrok, etc.)
    allowedHosts: true,
    proxy: {
      "/api": { target: SERVER, changeOrigin: true },
      "/g": { target: SERVER, changeOrigin: true },
      "/cards": { target: SERVER, changeOrigin: true },
      "/healthz": { target: SERVER, changeOrigin: true },
    },
  },
});
