import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { boussoleApi } from './src/server/vite-plugin.ts';

export default defineConfig({
  // The JSX runtime of the app puts the French no-break spaces into every text it shows
  // (`src/web/lib/french/`): a « ? » never starts a line on its own.
  plugins: [react({ jsxImportSource: '@/lib/french' }), tailwindcss(), boussoleApi()],
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, 'src/web') },
  },
  server: { port: 5173, strictPort: true },
  build: {
    outDir: 'dist/web',
    emptyOutDir: true,
    // The shared chunk holds React, React Router, Radix, zod and TanStack Query (~180 kB gzip,
    // measured 18/11/2026); the pages are loaded on demand. Warn only above that.
    chunkSizeWarningLimit: 700,
  },
});
