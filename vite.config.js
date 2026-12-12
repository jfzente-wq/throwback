import { defineConfig } from 'vite';

// Served from https://jfzente-wq.github.io/throwback/ on GitHub Pages.
export default defineConfig({
  base: '/throwback/',
  define: { __BUILD__: JSON.stringify(new Date().toISOString().slice(0, 16)) },
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 }, // TIDAL player bundles Shaka (~840 kB)
});
