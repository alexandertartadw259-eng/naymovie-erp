// Carrega sob demanda as bibliotecas pesadas (empacotadas pelo Vite, sem CDN externo)
// e as publica com os nomes globais que as telas do protótipo usam.
const loaders = {
  qr: async () => { globalThis.qrcode = (await import('qrcode-generator')).default; },
  jsqr: async () => { globalThis.jsQR = (await import('jsqr')).default; },
  xlsx: async () => { globalThis.XLSX = await import('xlsx'); },
  'pdf-lib': async () => { globalThis.PDFLib = await import('pdf-lib'); },
};
const done = {};
export function lib(name) {
  if (!loaders[name]) return Promise.reject(new Error('biblioteca desconhecida: ' + name));
  return done[name] || (done[name] = loaders[name]().catch(e => { delete done[name]; throw e; }));
}
