import { readFile } from 'node:fs/promises';
import { relative, resolve, sep } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { publicText } from './src/docs/public-text.ts';

const here = import.meta.dirname;
const repo = resolve(here, '../..');

/**
 * `import page from '…/x.md?doc'`: a repository Markdown file as the doc tab may publish it
 * (`publicText`: no notes for the agents, no personal address, no local path), at build time, so
 * that nothing else ships in the built JavaScript.
 */
function publicDocs(): Plugin {
  return {
    name: 'popilot-public-docs',
    enforce: 'pre',
    async load(id) {
      const [file, query] = id.split('?');
      if (query !== 'doc' || !file?.endsWith('.md')) return null;
      this.addWatchFile(file);
      const path = relative(repo, file).split(sep).join('/');
      return `export default ${JSON.stringify(publicText(path, await readFile(file, 'utf8')))};`;
    },
  };
}

// POpilot's front, served by its Worker (`popilot-agent`) under `/popilot/` through the gateway:
// the app (index.html) and the doc tab (docs/index.html, `/popilot/docs/`). The API client is
// chosen at build time: HTTP (the default, the only one for production) or the demo dataset
// (`VITE_POPILOT_API=demo`, `@popilot/popilot-api/demo`). The JSX runtime puts the French
// no-break spaces into every text (`@popilot/ui/french`).
export default defineConfig({
  base: '/popilot/',
  plugins: [publicDocs(), react({ jsxImportSource: '@popilot/ui/french' }), tailwindcss()],
  resolve: { dedupe: ['react', 'react-dom'] },
  server: {
    port: 5290,
    strictPort: true,
    // The repository's docs, rendered by the doc tab (read at build time with `?doc`).
    fs: { allow: [resolve(here, '../..')] },
  },
  preview: { port: 5293, strictPort: true },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 1600,
    // No file inlined as `data:` (a small font would be, and the pages' policy allows fonts from
    // the app only: `font-src 'self'`).
    assetsInlineLimit: 0,
    rollupOptions: {
      input: {
        app: resolve(here, 'index.html'),
        docs: resolve(here, 'docs/index.html'),
      },
    },
  },
});
