// Comissão do TRUKER: SEMPRE 3% (decisão do Mateus, 03/12/2026). Espelha
// services/comissao.js do servidor, que é quem garante a regra de verdade (inclusive
// que o motorista nunca recebe abaixo do piso ANTT); aqui é só pra mostrar os valores.
export const COMISSAO_TRUKER_PERCENTUAL = 3;

const centavos = (v) => Math.round(v * 100) / 100;

/** Quanto o motorista recebe de um frete de `valorFrete` (o que o contratante paga). */
export function liquidoMotorista(valorFrete) {
  const v = Number(valorFrete) || 0;
  return centavos(v - centavos(v * COMISSAO_TRUKER_PERCENTUAL / 100));
}

/** Valor do frete (o que o contratante paga) pra o motorista receber `liquido`. */
export function valorFreteParaLiquido(liquido) {
  const bruto = Math.ceil(Math.round((Number(liquido) || 0) / (1 - COMISSAO_TRUKER_PERCENTUAL / 100) * 1e4) / 100) / 100;
  return liquidoMotorista(bruto) >= liquido ? bruto : centavos(bruto + 0.01);
}
