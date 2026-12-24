import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
export default defineConfig(({ mode }) => {
  const target = loadEnv(mode, ".", "").VITE_SERVER_URL || "http://localhost:3000";
  return {
    plugins: [react(), tailwind()],
    build: { outDir: "../server/public", emptyOutDir: true },
    server: { proxy: { "/api": target, "/socket.io": { target, ws: true } } },
  };
});
