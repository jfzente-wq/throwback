import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// Served from https://jfzente-wq.github.io/throwback/ on GitHub Pages.
// Two pages: the game (/) and the TIDAL test page (/test/).
// Only the game's own script files may run: text that slips into a page can never become code.
const CSP = "script-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'";
const csp = { name: 'csp', apply: 'build', transformIndexHtml: (html) => html.replace(/<meta charset=[^>]*>/i, (m) => `${m}<meta http-equiv="Content-Security-Policy" content="${CSP}"><meta name="referrer" content="strict-origin-when-cross-origin">`) };

export default defineConfig({
  plugins: [csp],
  base: '/throwback/',
  define: { __DEMO__: 'false', __BUILD__: JSON.stringify(new Date().toISOString().slice(0, 16)) },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1500, // TIDAL player bundles Shaka (~840 kB)
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        test: resolve(import.meta.dirname, 'test/index.html'),
        posterwar: resolve(import.meta.dirname, 'designs/posterwar.html'),
        'pw-night': resolve(import.meta.dirname, 'designs/pw-night.html'),
        'pw-woodtype': resolve(import.meta.dirname, 'designs/pw-woodtype.html'),
        'pw-cutout': resolve(import.meta.dirname, 'designs/pw-cutout.html'),
        'pw-swiss': resolve(import.meta.dirname, 'designs/pw-swiss.html'),
        'pw-riso': resolve(import.meta.dirname, 'designs/pw-riso.html'),
        turntable: resolve(import.meta.dirname, 'designs/turntable.html'),
        mixtape: resolve(import.meta.dirname, 'designs/mixtape.html'),
        festival: resolve(import.meta.dirname, 'designs/festival.html'),
        departures: resolve(import.meta.dirname, 'designs/departures.html'),
        classic: resolve(import.meta.dirname, 'designs/classic.html'),
      },
    },
  },
});
