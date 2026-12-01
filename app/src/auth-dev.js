// Perfis de teste do modo desenvolvimento (um por setor). Substituídos pelo Supabase Auth na etapa 3.
export const DEV_PROFILES = [
  { u: 'admin', n: 'Admin Teste', f: 'Gestão', admin: true },
  { u: 'gestao', n: 'Gestão Teste', f: 'Gestão', admin: false },
  { u: 'locacao', n: 'Locação Teste', f: 'Locação', admin: false },
  { u: 'expedicao', n: 'Expedição Teste', f: 'Expedição', admin: false },
  { u: 'estoque', n: 'Estoque Teste', f: 'Estoque', admin: false },
  { u: 'manutencao', n: 'Manutenção Teste', f: 'Manutenção', admin: false },
  { u: 'compras', n: 'Compras Teste', f: 'Compras', admin: false },
  { u: 'diretoria', n: 'Diretoria Teste', f: 'Diretoria', admin: false },
];
