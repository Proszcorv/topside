import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative base: the same build works at the root (Cloudflare Pages) and
  // under a sub-path (GitHub Pages).
  base: './',
  build: {
    rollupOptions: {
      // the data browser is public too, so players can check an answer
      input: { main: 'index.html', db: 'db.html' },
    },
  },
  test: {
    include: ['src/**/*.test.ts'],
  },
});
