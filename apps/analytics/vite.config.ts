import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The analytics' front, served by its Worker under /analytics/ of the demo's address (docs/v2/architecture.md
// § 5). The JSX runtime puts the French no-break spaces into every text (`@popilot/ui/french`).
export default defineConfig({
  base: '/analytics/',
  plugins: [react({ jsxImportSource: '@popilot/ui/french' }), tailwindcss()],
  resolve: { dedupe: ['react', 'react-dom'] },
  // No asset inlined as a data: URI: the page's security policy allows fonts and images from the site only.
  build: { outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 1200, assetsInlineLimit: 0 },
});
