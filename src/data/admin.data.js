/**
 * admin.data.js — Camada de dados: consultas agregadas do perfil admin.
 *
 * PRIVACIDADE: o admin só recebe totais e contagens. Nenhuma consulta
 * aqui devolve descrição ou valor de despesa individual, nem senha_hash.
 */
const db = require('../db/conexao');

// Lista de colunas explícita (nada de SELECT *): senha_hash nunca sai do banco por aqui.
const usuariosComTotais = db.prepare(`
  SELECT u.id, u.nome, u.email, u.papel,
         COUNT(d.id) AS total_despesas,
         COALESCE(SUM(d.valor_centavos), 0) AS total_gasto_centavos
  FROM usuarios u
  LEFT JOIN despesas d ON d.usuario_id = u.id
  GROUP BY u.id, u.nome, u.email, u.papel
  ORDER BY u.nome
`);
const totais = db.prepare(`
  SELECT (SELECT COUNT(*) FROM usuarios) AS total_usuarios,
         (SELECT COUNT(*) FROM despesas) AS total_despesas,
         (SELECT COALESCE(SUM(valor_centavos), 0) FROM despesas) AS total_gasto_centavos
`);
const porCategoria = db.prepare(`
  SELECT c.nome AS categoria,
         COUNT(d.id) AS total_despesas,
         COALESCE(SUM(d.valor_centavos), 0) AS total_gasto_centavos
  FROM categorias c
  LEFT JOIN despesas d ON d.categoria_id = c.id
  GROUP BY c.nome COLLATE NOCASE
  ORDER BY total_gasto_centavos DESC, c.nome
  LIMIT 10
`);

/** @returns {object[]} cada usuário com a quantidade e o total gasto em despesas */
function listarUsuariosComTotais() {
  return usuariosComTotais.all();
}

/** @returns {{total_usuarios: number, total_despesas: number, total_gasto_centavos: number}} */
function totaisGerais() {
  return totais.get();
}

/** @returns {object[]} as 10 categorias (por nome) com maior gasto somado de todos os usuários */
function totaisPorCategoria() {
  return porCategoria.all();
}

module.exports = { listarUsuariosComTotais, totaisGerais, totaisPorCategoria };
