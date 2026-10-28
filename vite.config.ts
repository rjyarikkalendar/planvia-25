
/// <reference types="vitest" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react-swc'
import path from "path"
import { componentTagger } from "lovable-tagger";
import { seoStaticHeads } from "./scripts/seo-static-heads";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
    // Serve Lovable CDN assets locally in dev (they are relative URLs in prod/preview).
    proxy: {
      "/__l5e": {
        target: "https://goplanvia.com",
        changeOrigin: true,
      },
    },
  },
  plugins: [
    react(),
    seoStaticHeads(),
    mode === 'development' && componentTagger(),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/tests/setup.ts'],
  },
}))
