// Listas fixas da tela Checklists (as mesmas do protótipo). No modo local elas vêm do data.json; no modo Supabase, daqui.
export const CHECKLISTS = {
  "Diário": [
    "Abrir planilha",
    "Verificar ALERTAS",
    "Confirmar retiradas do dia",
    "Confirmar devoluções do dia",
    "Atualizar status das reservas",
    "Registrar B.O. se houver",
    "Fazer backup se for sexta"
  ],
  Semanal: [
    "Revisar reservas da próxima semana",
    "Revisar equipamentos em manutenção",
    "Revisar inadimplência",
    "Revisar ocupação",
    "Fazer backup",
    "Reunião de operação"
  ],
  Mensal: [
    "Fechar financeiro do mês",
    "Emitir relatório de ocupação",
    "Emitir relatório de manutenção",
    "Emitir relatório de inadimplência",
    "Revisar preços",
    "Revisar contratos vencendo",
    "Revisar seguro",
    "Fazer backup"
  ]
};
