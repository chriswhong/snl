import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

const page = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  // Relative base so the build works on GitHub Pages project URLs (/repo-name/).
  base: './',
  plugins: [react(), tailwindcss()],
  build: {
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
