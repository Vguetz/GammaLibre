import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// La landing (GitHub Pages) usa los mismos componentes que la app.
export default defineConfig({
  root: "landing",
  base: "./",
  plugins: [react()],
  publicDir: "public",
  build: { outDir: "../../site", emptyOutDir: true, target: "es2022" },
});
