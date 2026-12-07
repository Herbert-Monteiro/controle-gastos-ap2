/**
 * admin.service.js — Camada de serviço: visão administrativa (somente totais).
 */
const adminData = require('../data/admin.data');

/**
 * @returns {object[]} usuários com quantidade e total gasto (sem detalhes de despesas)
 */
function listarUsuarios() {
  return adminData.listarUsuariosComTotais();
}

/**
 * @returns {{total_usuarios: number, total_despesas: number, total_gasto_centavos: number, por_categoria: object[]}}
 */
function estatisticas() {
  return { ...adminData.totaisGerais(), por_categoria: adminData.totaisPorCategoria() };
}

module.exports = { listarUsuarios, estatisticas };
