import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Запросы к API проксируются на сервер, поэтому cookie сессии работает без CORS
    proxy: { "/api": "http://localhost:3000" },
  },
});
