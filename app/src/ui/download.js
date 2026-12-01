// Download de arquivos pelo próprio navegador (substitui claude.use('downloads') do protótipo).
export function saveFile(name, data, mime = 'application/octet-stream') {
  const blob = data instanceof Blob ? data : new Blob([data], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; a.style.display = 'none';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const MIME = { pdf: 'application/pdf', json: 'application/json', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };

// Mesma interface usada pelas telas do protótipo: await DL.save({ filename, data }).
export const DL = {
  async save({ filename, data }) {
    const ext = String(filename).split('.').pop().toLowerCase();
    saveFile(filename, data, MIME[ext]);
  },
};
