/**
 * despesas.data.js — Camada de dados: SQL da tabela `despesas`.
 *
 * Todas as leituras/alterações de uma despesa específica filtram também por
 * `usuario_id`: usar só o id da URL permitiria ler ou apagar a despesa
 * de outra pessoa trocando o número (IDOR).
 */
const db = require('../db/conexao');
const { intervaloDoMes } = require('./periodo');

const inserirUma = db.prepare(
  'INSERT INTO despesas (usuario_id, categoria_id, descricao, valor_centavos, data) VALUES (?, ?, ?, ?, ?)'
);
const porId = db.prepare(`
  SELECT d.id, d.categoria_id, c.nome AS categoria, d.descricao, d.valor_centavos, d.data
  FROM despesas d JOIN categorias c ON c.id = d.categoria_id
  WHERE d.id = ? AND d.usuario_id = ?
`);
const atualizarUma = db.prepare(
  'UPDATE despesas SET categoria_id = ?, descricao = ?, valor_centavos = ?, data = ? WHERE id = ? AND usuario_id = ?'
);
const apagarUma = db.prepare('DELETE FROM despesas WHERE id = ? AND usuario_id = ?');
// JOIN com categorias para devolver o nome da categoria junto com cada despesa.
const listarMes = db.prepare(`
  SELECT d.id, d.categoria_id, c.nome AS categoria, d.descricao, d.valor_centavos, d.data
  FROM despesas d JOIN categorias c ON c.id = d.categoria_id
  WHERE d.usuario_id = ? AND d.data BETWEEN ? AND ?
  ORDER BY d.data DESC, d.id DESC
`);
// Agregação (SUM) usada pela regra do limite. `id <> ?` permite ignorar a
// própria despesa quando ela está sendo editada (senão contaria duas vezes).
const somarMes = db.prepare(`
  SELECT COALESCE(SUM(valor_centavos), 0) AS total
  FROM despesas
  WHERE categoria_id = ? AND data BETWEEN ? AND ? AND id <> ?
`);

/**
 * @param {{usuarioId: number, categoriaId: number, descricao: string, valorCentavos: number, data: string}} d
 * @returns {number} id da despesa criada
 */
function inserir({ usuarioId, categoriaId, descricao, valorCentavos, data }) {
  return Number(inserirUma.run(usuarioId, categoriaId, descricao, valorCentavos, data).lastInsertRowid);
}

/**
 * @param {number} id
 * @param {number} usuarioId
 * @returns {{id: number, categoria_id: number, categoria: string, descricao: string, valor_centavos: number, data: string} | undefined}
 *   undefined se não existe OU pertence a outro usuário
 */
function buscarDoUsuario(id, usuarioId) {
  return porId.get(id, usuarioId);
}

/**
 * @param {number} id
 * @param {number} usuarioId
 * @param {{categoriaId: number, descricao: string, valorCentavos: number, data: string}} d
 * @returns {boolean} true se alterou alguma linha
 */
function atualizar(id, usuarioId, { categoriaId, descricao, valorCentavos, data }) {
  return atualizarUma.run(categoriaId, descricao, valorCentavos, data, id, usuarioId).changes > 0;
}

/**
 * @param {number} id
 * @param {number} usuarioId
 * @returns {boolean} true se apagou
 */
function excluir(id, usuarioId) {
  return apagarUma.run(id, usuarioId).changes > 0;
}

/**
 * @param {number} usuarioId
 * @param {string} mes AAAA-MM
 * @returns {object[]} despesas do usuário no mês, da mais recente para a mais antiga
 */
function listarDoMes(usuarioId, mes) {
  const { inicio, fim } = intervaloDoMes(mes);
  return listarMes.all(usuarioId, inicio, fim);
}

/**
 * Soma, em centavos, o que a categoria já gastou no mês.
 *
 * @param {number} categoriaId
 * @param {string} mes AAAA-MM
 * @param {number} [ignorarDespesaId=0] despesa a desconsiderar (a que está sendo editada)
 * @returns {number}
 */
function somarGastoDoMes(categoriaId, mes, ignorarDespesaId = 0) {
  const { inicio, fim } = intervaloDoMes(mes);
  return somarMes.get(categoriaId, inicio, fim, ignorarDespesaId).total;
}

module.exports = { inserir, buscarDoUsuario, atualizar, excluir, listarDoMes, somarGastoDoMes };
