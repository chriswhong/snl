import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';
// @ts-expect-error plain JS build helper
import seo from './scripts/seo.mjs';

const page = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  // Relative base so the build works on GitHub Pages project URLs (/repo-name/).
  base: './',
  plugins: [react(), tailwindcss(), seo({ dataFile: page('public/snl.json') })],
  build: {
    // Minification strips the license headers of bundled packages (React, Radix, Font Awesome…);
    // this collects them into one file, linked from /credits/.
    license: { fileName: 'third-party-licenses.md' },
    // One HTML file per view, so each has a real path: /, /musical-guests/, /cast/
    rollupOptions: {
      input: {
        hosts: page('index.html'),
        guests: page('musical-guests/index.html'),
        cast: page('cast/index.html'),
        credits: page('credits/index.html'),
      },
    },
  },
});
