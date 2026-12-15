import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// Served from https://jfzente-wq.github.io/throwback/ on GitHub Pages.
// Two pages: the game (/) and the TIDAL test page (/test/).
export default defineConfig({
  base: '/throwback/',
  define: { __DEMO__: 'false', __BUILD__: JSON.stringify(new Date().toISOString().slice(0, 16)) },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1500, // TIDAL player bundles Shaka (~840 kB)
    rollupOptions: {
      input: { main: resolve(import.meta.dirname, 'index.html'), test: resolve(import.meta.dirname, 'test/index.html'), posterwar: resolve(import.meta.dirname, 'designs/posterwar.html') },
    },
  },
});
