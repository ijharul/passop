import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(({ command }) => ({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      "/api": "http://127.0.0.1:3000",
      "/health": "http://127.0.0.1:3000",
    },
  },
  esbuild: {
    drop: command === "build" ? ["debugger"] : [],
  },
  test: {
    environment: "jsdom",
    globals: false,
    include: ["src/tests/**/*.test.{js,jsx}"],
  },
}));
