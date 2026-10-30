// Aviso de falha pro usuário, disparado de qualquer lugar (inclusive fora de
// componente). Quem mostra é AvisoGlobal.jsx. Sem isso, falha de rede virava tela
// vazia: "Nenhum frete" no lugar de "não consegui carregar seus fretes".
const INTERVALO_REPETICAO_MS = 30000;
const ultimoEnvio = new Map();
let ouvinte = null;

export function registrarOuvinteAvisos(fn) { ouvinte = fn; }

export function avisar(mensagem) {
  const agora = Date.now();
  if (agora - (ultimoEnvio.get(mensagem) || 0) < INTERVALO_REPETICAO_MS) return;
  ultimoEnvio.set(mensagem, agora);
  ouvinte?.(mensagem);
}

// Pra usar em .catch(). 401 não avisa: sessão vencida já leva pro login.
export function avisarFalha(mensagem, depois) {
  return (err) => {
    depois?.(err);
    if (err?.status !== 401) avisar(mensagem);
  };
}
