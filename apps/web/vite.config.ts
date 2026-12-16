import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Keeps the address the browser used, which the API checks against where a change came from.
    proxy: { "/api": { target: "http://localhost:8787", changeOrigin: false } },
  },
});
