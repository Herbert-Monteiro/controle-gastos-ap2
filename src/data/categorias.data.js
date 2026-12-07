/**
 * categorias.data.js — Camada de dados: SQL da tabela `categorias`.
 *
 * Toda consulta recebe `usuarioId` e filtra por ele: é isso que impede um
 * usuário de enxergar ou mexer na categoria de outro (IDOR) mesmo que
 * ele troque o id na URL. Consultas 100% parametrizadas.
 */
const db = require('../db/conexao');

const listar = db.prepare('SELECT id, nome FROM categorias WHERE usuario_id = ? ORDER BY nome');
const porId = db.prepare('SELECT id, nome FROM categorias WHERE id = ? AND usuario_id = ?');
const inserir = db.prepare('INSERT INTO categorias (usuario_id, nome) VALUES (?, ?)');
const contar = db.prepare('SELECT COUNT(*) AS total FROM despesas WHERE categoria_id = ?');
const apagar = db.prepare('DELETE FROM categorias WHERE id = ? AND usuario_id = ?');

/**
 * @param {number} usuarioId
 * @returns {{id: number, nome: string}[]} categorias do usuário, em ordem alfabética
 */
function listarDoUsuario(usuarioId) {
  return listar.all(usuarioId);
}

/**
 * Busca uma categoria SÓ se ela pertencer ao usuário.
 *
 * @param {number} id
 * @param {number} usuarioId
 * @returns {{id: number, nome: string} | undefined} undefined se não existe ou é de outra pessoa
 */
function buscarDoUsuario(id, usuarioId) {
  return porId.get(id, usuarioId);
}

/**
 * @param {number} usuarioId
 * @param {string} nome
 * @returns {{id: number, nome: string}}
 * @throws {Error} code 'SQLITE_CONSTRAINT_UNIQUE' se o usuário já tem categoria com esse nome
 */
function criar(usuarioId, nome) {
  const { lastInsertRowid } = inserir.run(usuarioId, nome);
  return { id: Number(lastInsertRowid), nome };
}

/**
 * @param {number} categoriaId
 * @returns {number} quantas despesas usam a categoria
 */
function contarDespesas(categoriaId) {
  return contar.get(categoriaId).total;
}

/**
 * @param {number} id
 * @param {number} usuarioId
 * @returns {boolean} true se apagou
 */
function excluir(id, usuarioId) {
  return apagar.run(id, usuarioId).changes > 0;
}

module.exports = { listarDoUsuario, buscarDoUsuario, criar, contarDespesas, excluir };
