import { defineConfig } from 'vite';

export default defineConfig(({ command }) => ({
  root: 'app',
  base: './',
  publicDir: command === 'serve' ? '../scripts/import/out' : false,
  build: { outDir: '../dist', emptyOutDir: true },
  server: { port: 5173, strictPort: true },
}));
