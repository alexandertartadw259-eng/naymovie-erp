import { defineConfig } from 'vite';

export default defineConfig(({ command, mode }) => ({
  root: 'app',
  envDir: '..',                 // .env* ficam na raiz do projeto (fora do Git)
  base: './',
  publicDir: command === 'serve' ? '../scripts/import/out' : false,
  build: { outDir: '../dist', emptyOutDir: true },
  server: { port: 5173, strictPort: true, ...(mode === 'servidor' ? { fs: { allow: ['..'] } } : {}) },
  // modo servidor local (testes): Postgres no navegador
  optimizeDeps: mode === 'servidor' ? { exclude: ['@electric-sql/pglite'] } : {},
}));
