import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';

// Idioma da leitura de fotos (OCR): a biblioteca pede um endereço fixo, ocr/por.traineddata.gz, servido pelo próprio site
const POR = 'node_modules/@tesseract.js-data/por/4.0.0_best_int/por.traineddata.gz', OCR = 'ocr/por.traineddata.gz';
const ocrPor = () => ({
  name: 'ocr-por',
  configureServer(s) { s.middlewares.use('/' + OCR, (q, r) => { r.setHeader('Content-Type', 'application/octet-stream'); r.end(readFileSync(POR)); }); },
  generateBundle() { this.emitFile({ type: 'asset', fileName: OCR, source: readFileSync(POR) }); },
});

export default defineConfig(({ command, mode }) => ({
  root: 'app',
  envDir: '..',                 // .env* ficam na raiz do projeto (fora do Git)
  base: './',
  plugins: [ocrPor()],
  publicDir: command === 'serve' ? '../scripts/import/out' : false,
  build: { outDir: '../dist', emptyOutDir: true },
  server: { port: 5173, strictPort: true, ...(mode === 'servidor' ? { fs: { allow: ['..'] } } : {}) },
  // modo servidor local (testes): Postgres no navegador
  optimizeDeps: {
    // já preparadas: achar uma delas só no primeiro uso faz o servidor de desenvolvimento recarregar a página
    include: ['xlsx', 'tesseract.js', 'mammoth/mammoth.browser.min.js', 'pdfjs-dist/legacy/build/pdf.min.mjs'],
    ...(mode === 'servidor' ? { exclude: ['@electric-sql/pglite'] } : {}),
  },
}));
