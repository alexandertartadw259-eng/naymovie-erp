# Janela do item na Disponibilidade — design curto

**Por quê:** a janela que abre ao tocar num equipamento em Disponibilidade (botão "Reservar para…") misturava resultado, estoque e manutenção numa linha de etiquetas; "Onde está hoje" era um texto corrido; os conflitos eram texto corrido com "RM" vazio e pré-reservas misturadas. O dono quer entender de relance se dá para reservar e por quê.

**Aprovado pelo dono (03/12/2026), com o ajuste "Hoje organizado como os conflitos":**

1. Título + patrimônio/tipo (como hoje).
2. Caixa de resposta colorida: verde "✔ Dá para reservar N un" ou vermelha "✖ Faltam N un", com o período.
3. "Conta do período": Estoque total, − Reservado / na rua, − Manutenção / indisp., = Livre. Linhas com zero somem (Estoque e Livre sempre aparecem).
4. "Quem está usando no período": uma linha por reserva/expedição — RM · job, N un, datas, situação ("Reservado" / "Na rua"). "RM" só aparece quando existe. Subseção "Pré-reservas (não descontam do estoque)" separada; some se não houver. "Nenhum" se não houver nada.
5. "Hoje": lista no mesmo formato — "Na rua" (job, RM, un, até data), "Em manutenção", "Indisponível", "No estoque", "Próxima pré-reserva". Linhas zeradas somem.
6. Botões como hoje: Fechar, Registrar pedido não atendido (se falta), Reservar N para Fulano (se atende e há nome e datas).
7. No celular, as colunas de cada linha quebram em duas linhas.

**Abordagens consideradas:** (a) só reescrever o HTML do avDlg usando use()/where(); (b) uma função de domínio `hojeLista(n)` em stock.js que devolve as linhas de "Hoje" estruturadas (testável em Vitest) + avDlg só desenha. Escolhida (b): a lógica fica testável e `where()` (usado em outras telas) não muda.

**Plano (mudança pequena, dispensa plano separado):** teste Vitest de `hojeLista` → implementar; teste E2E da janela (caixa de resposta, conta, pré-reservas separadas, sem "RM" vazio, "Hoje" em linhas) → reescrever avDlg + CSS; regenerar a ponte; suíte completa; commit.
