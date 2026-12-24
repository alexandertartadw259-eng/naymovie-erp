// Só para os testes: a Edge Function usa o SDK da Anthropic no servidor; aqui a chamada real nunca acontece.
export default class Anthropic { constructor() { throw new Error('SDK da Anthropic não roda nos testes'); } }
