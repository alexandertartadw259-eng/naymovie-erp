# Naymovie ERP

Controle de locação de equipamentos (migração do protótipo para Supabase + GitHub Pages).

## Rodar em desenvolvimento
1. `npm install`
2. Coloque o protótipo em `referencia/expedicao-app.html` (pasta fora do Git: contém dados de clientes).
3. `npm run extract` → gera `scripts/import/out/data.json` (também fora do Git).
4. `npm run dev` → abre em http://localhost:5173 com login por perfil de teste.

## Testes
- `npm test` — regras de domínio, extração e checagem de que o `dist/` não leva dados (rode `npm run build` antes).
- `npm run e2e` — Playwright (desktop e celular). Na primeira vez: `npx playwright install chromium`.

## Estrutura
- `app/src/domain/` — regras de negócio puras (estoque, status da RM, urgência, prazos de compra).
- `app/src/legacy/app.js` — telas migradas do protótipo; sai por área nas etapas 4–6.
- `app/src/ui/` — download, bibliotecas carregadas sob demanda.
- `docs/superpowers/` — design e planos.
