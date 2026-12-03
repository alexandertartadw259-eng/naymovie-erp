# Tela da Expedição mais limpa — design curto

**Por quê:** a tela de uma expedição estava poluída. Cada equipamento e cada acessório tinham 4 botões escritos (um equipamento com 5 acessórios somava 24 botões), os acessórios ficavam todos abertos, havia 3 fileiras de etiquetas, e o itinerário e os dados da entrega ocupavam metade da tela. O dono quer uma estrutura moderna e minimalista, e um pop-up para os acessórios.

**Aprovado pelo dono em 03/12/2026 (tela inteira):**

1. **Ícones no lugar dos botões escritos**, no equipamento e nos acessórios:
   - ✓ confirmado · ± alterar quantidade · ✕ cancelar · 💬 observação, e 📷 estado e fotos (só no equipamento).
   - O ícone escolhido fica colorido. O nome aparece ao passar o mouse e para leitores de tela.
   - No celular, a área de toque é grande.
2. **Acessórios num pop-up:** o equipamento mostra "Acessórios 3/5 ›". O pop-up lista cada acessório com os mesmos ícones e tem "Confirmar todos".
   - Ao alterar quantidade, cancelar ou observar um acessório, a janelinha da pergunta abre e, ao fechar, o pop-up de acessórios volta.
3. **Menos etiquetas:**
   - os 5 contadores viram "N de M decididos" com uma barra de progresso, e só aparecem os números diferentes de zero (cancelados, qtd alterada, observações);
   - "Pendente · Pendente · 0 fotos" sai da linha; o estado de saída/retorno só aparece quando não é "OK", e a contagem de fotos só aparece quando há fotos.
4. **Itinerário fechado por padrão:** a escolha de abrir ou fechar continua gravada. Fechado, o cabeçalho mostra o resumo e o botão "Marcar agora" do próximo trecho.
5. **"Dados da entrega" fechado por padrão**, com "N de M preenchidos".
6. **Não muda:** regras das fases, quem pode conferir, histórico, avisos e classes usadas pela lógica (.li, .sub, .b-conf/.b-qtd/.b-canc/.b-obs).

**Abordagens consideradas:**
- (a) Reescrever o `lnRow` base e o card da conferência, mantendo a estrutura `.li > .lh` que as camadas seguintes usam para inserir faltas conhecidas, "Devolvido" e o rastro de fases.
- (b) Criar uma tela nova do zero.

Escolhida a (a): menor risco, porque as camadas de regras posteriores continuam funcionando.

**Testes:**
- novo E2E `tests/e2e/expedicao-visual.spec.js`;
- os E2E antigos que tocavam acessórios na tela passam a abri-los pelo pop-up;
- o teste do itinerário passa a começar fechado.
