/**
 * resumo.service.js — Camada de serviço: painel do mês (limite x gasto por categoria).
 */
const resumoData = require('../data/resumo.data');
const v = require('../validation/validadores');
const { mesAtual } = require('./utilitarios');

/** A partir de quantos % do limite a categoria entra em "atenção". */
const PERCENTUAL_ATENCAO = 80;

/**
 * Monta o resumo do mês com situação de cada categoria e totais.
 *
 * `situacao`: 'sem_limite' | 'ok' | 'atencao' (>= 80% do limite) | 'esgotado' (100%).
 * Os cálculos usam só inteiros (centavos); o front só desenha.
 *
 * @param {number} usuarioId id vindo do token
 * @param {unknown} mesBruto query `?mes=AAAA-MM`; se ausente, usa o mês atual
 * @returns {{mes: string, categorias: object[], total_gasto_centavos: number, total_limites_centavos: number}}
 * @throws {ErroValidacao} 400 se o mês for inválido
 */
function obter(usuarioId, mesBruto) {
  const mes = mesBruto === undefined ? mesAtual() : v.mes(mesBruto);

  const categorias = resumoData.resumoDoMes(usuarioId, mes).map((linha) => {
    const { limite_centavos: limite, gasto_centavos: gasto } = linha;
    if (limite === null) {
      return { ...linha, disponivel_centavos: null, percentual_usado: null, situacao: 'sem_limite' };
    }
    let situacao = 'ok';
    if (gasto >= limite) situacao = 'esgotado';
    else if (gasto * 100 >= limite * PERCENTUAL_ATENCAO) situacao = 'atencao';
    return {
      ...linha,
      disponivel_centavos: Math.max(limite - gasto, 0),
      percentual_usado: Math.min(Math.round((gasto * 100) / limite), 100),
      situacao,
    };
  });

  const total_gasto_centavos = categorias.reduce((soma, c) => soma + c.gasto_centavos, 0);
  const total_limites_centavos = categorias.reduce((soma, c) => soma + (c.limite_centavos ?? 0), 0);
  return { mes, categorias, total_gasto_centavos, total_limites_centavos };
}

module.exports = { obter };
