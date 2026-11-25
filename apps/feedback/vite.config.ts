import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The feedback tool's front, served by its Worker under /feedback/ of the gateway
// (docs/v2/architecture.md § 5). `pnpm dev` serves it alone on 5293 and passes the API and the live
// channel to a running `pnpm v2:dev` (port 8787, the world cookie of localhost goes along).
export default defineConfig({
  base: '/feedback/',
  plugins: [react({ jsxImportSource: '@popilot/ui/french' }), tailwindcss()],
  resolve: { dedupe: ['react', 'react-dom'] },
  server: {
    port: 5293,
    strictPort: true,
    proxy: {
      '/feedback/api': 'http://localhost:8787',
      '/feedback/ws': { target: 'ws://localhost:8787', ws: true },
    },
  },
  build: { outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 900 },
});
