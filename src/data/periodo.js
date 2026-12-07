/**
 * periodo.js — Camada de dados: auxiliar para consultas por mês.
 */

/**
 * Converte 'AAAA-MM' no intervalo [início, fim] de datas ISO do mês.
 * Datas ISO (AAAA-MM-DD) comparam corretamente como texto, então
 * `data BETWEEN inicio AND fim` usa o índice. O dia 31 serve como teto
 * para qualquer mês: nenhuma data válida passa de 31.
 *
 * @param {string} mes mês já validado (AAAA-MM)
 * @returns {{inicio: string, fim: string}}
 */
function intervaloDoMes(mes) {
  return { inicio: `${mes}-01`, fim: `${mes}-31` };
}

module.exports = { intervaloDoMes };
