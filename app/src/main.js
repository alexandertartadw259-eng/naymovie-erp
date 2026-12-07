import './styles.css';
import { st, loadCatalog, catalogoVazio } from './state.js';
import { criarAuth } from './auth.js';

// As telas usam o nome global S; ele aponta para st.S, que o domínio lê.
Object.defineProperty(globalThis, 'S', { configurable: true, get: () => st.S, set: v => { st.S = v; } });

const aviso = html => { document.getElementById('v').innerHTML = `<div class="card" style="margin:40px">${html}</div>`; };

async function loadDevData() {
  const r = await fetch('./data.json');
  if (!r.ok) throw new Error('data.json ausente');
  return r.json();
}

async function boot() {
  try {
    st.auth = await criarAuth();
  } catch (e) {
    aviso('Login não configurado. Fale com o administrador.');
    return;
  }
  if (st.auth.modo === 'supabase') {
    // Dados vêm do banco depois do login (legacy/app.js → start).
    loadCatalog(catalogoVazio());
    const { criarStore } = await import('./store/index.js');
    st.store = criarStore({
      client: st.auth.client,
      aviso: m => globalThis.say?.(m),
      status: t => globalThis.setSync?.(t),
    });
    const { criarChat } = await import('./store/chat.js');
    st.chat = criarChat({ client: st.auth.client, aviso: m => globalThis.say?.(m) });
    const { criarFotos } = await import('./store/fotos.js');
    st.fotos = criarFotos({ client: st.auth.client, aviso: m => globalThis.say?.(m) });
  } else {
    try {
      loadCatalog(await loadDevData());
    } catch (e) {
      aviso('Dados de desenvolvimento não encontrados. Rode <b>npm run extract</b> e recarregue.');
      return;
    }
  }
  await import('./legacy/app.js');
}

boot();
