import './styles.css';
import { st, loadCatalog } from './state.js';
import { criarAuth } from './auth.js';

// As telas usam o nome global S; ele aponta para st.S, que o domínio lê.
Object.defineProperty(globalThis, 'S', { configurable: true, get: () => st.S, set: v => { st.S = v; } });

async function loadDevData() {
  const r = await fetch('./data.json');
  if (!r.ok) throw new Error('data.json ausente');
  return r.json();
}

async function boot() {
  try {
    loadCatalog(await loadDevData());
  } catch (e) {
    document.getElementById('v').innerHTML = '<div class="card" style="margin:40px">Dados de desenvolvimento não encontrados. Rode <b>npm run extract</b> e recarregue.</div>';
    return;
  }
  try {
    st.auth = await criarAuth();
  } catch (e) {
    document.getElementById('v').innerHTML = '<div class="card" style="margin:40px">Login não configurado. Fale com o administrador.</div>';
    return;
  }
  await import('./legacy/app.js');
}

boot();
