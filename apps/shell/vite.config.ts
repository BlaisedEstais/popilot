import { resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const here = import.meta.dirname;

// The fake browser (index.html), the style guide (guide.html) and, until the real apps exist,
// the maquettes shown in its tabs (maquettes/*.html). The JSX runtime puts the French no-break
// spaces into every text (`@popilot/ui/french`, taken from the V1).
export default defineConfig({
  plugins: [react({ jsxImportSource: '@popilot/ui/french' }), tailwindcss()],
  resolve: { dedupe: ['react', 'react-dom'] },
  server: { port: 5288, strictPort: true },
  preview: { port: 5289, strictPort: true },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        browser: resolve(here, 'index.html'),
        guide: resolve(here, 'guide.html'),
        popilot: resolve(here, 'maquettes/popilot.html'),
        outil: resolve(here, 'maquettes/outil.html'),
      },
    },
  },
});
