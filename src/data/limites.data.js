/**
 * limites.data.js — Camada de dados: SQL da tabela `limites`
 * (um limite em centavos por categoria por mês).
 * A checagem de dono da categoria é feita antes, na camada de serviço.
 */
const db = require('../db/conexao');

const buscarUm = db.prepare('SELECT valor_centavos FROM limites WHERE categoria_id = ? AND mes = ?');
// UPSERT: o UNIQUE (categoria_id, mes) do schema decide se insere ou atualiza,
// sem "SELECT para ver se existe e depois INSERT" (que falharia com duas requisições juntas).
const gravarUm = db.prepare(`
  INSERT INTO limites (categoria_id, mes, valor_centavos) VALUES (?, ?, ?)
  ON CONFLICT (categoria_id, mes) DO UPDATE SET valor_centavos = excluded.valor_centavos
`);

/**
 * @param {number} categoriaId
 * @param {string} mes AAAA-MM
 * @returns {number | null} limite em centavos, ou null se o mês não tem limite definido
 */
function buscarValor(categoriaId, mes) {
  const linha = buscarUm.get(categoriaId, mes);
  return linha ? linha.valor_centavos : null;
}

/**
 * Cria ou substitui o limite da categoria no mês.
 *
 * @param {number} categoriaId
 * @param {string} mes AAAA-MM
 * @param {number} valorCentavos
 * @returns {void}
 */
function gravar(categoriaId, mes, valorCentavos) {
  gravarUm.run(categoriaId, mes, valorCentavos);
}

module.exports = { buscarValor, gravar };
