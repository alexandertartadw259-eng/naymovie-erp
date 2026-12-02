import { defineConfig } from 'vite';

export default defineConfig(({ command }) => ({
  root: 'app',
  envDir: '..',                 // .env* ficam na raiz do projeto (fora do Git)
  base: './',
  publicDir: command === 'serve' ? '../scripts/import/out' : false,
  build: { outDir: '../dist', emptyOutDir: true },
  server: { port: 5173, strictPort: true },
}));
