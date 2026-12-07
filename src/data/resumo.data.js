/**
 * resumo.data.js — Camada de dados: consulta do painel mensal.
 */
const db = require('../db/conexao');
const { intervaloDoMes } = require('./periodo');

// JOIN + agregação: uma linha por categoria com o limite do mês e o total gasto.
// O LEFT JOIN em `limites` traz no máximo 1 linha por categoria (UNIQUE categoria+mês),
// por isso o SUM de despesas não é multiplicado. LEFT JOIN mantém categorias sem limite
// ou sem despesas na lista.
const consulta = db.prepare(`
  SELECT c.id AS categoria_id,
         c.nome AS categoria,
         l.valor_centavos AS limite_centavos,
         COALESCE(SUM(d.valor_centavos), 0) AS gasto_centavos
  FROM categorias c
  LEFT JOIN limites l  ON l.categoria_id = c.id AND l.mes = ?
  LEFT JOIN despesas d ON d.categoria_id = c.id AND d.data BETWEEN ? AND ?
  WHERE c.usuario_id = ?
  GROUP BY c.id, c.nome, l.valor_centavos
  ORDER BY c.nome
`);

/**
 * @param {number} usuarioId
 * @param {string} mes AAAA-MM
 * @returns {{categoria_id: number, categoria: string, limite_centavos: number | null, gasto_centavos: number}[]}
 */
function resumoDoMes(usuarioId, mes) {
  const { inicio, fim } = intervaloDoMes(mes);
  return consulta.all(mes, inicio, fim, usuarioId);
}

module.exports = { resumoDoMes };
