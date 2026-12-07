/**
 * utilitarios.js — Camada de serviço: funções pequenas de apoio.
 */

/**
 * Formata centavos como moeda brasileira, para mensagens de erro legíveis.
 *
 * @param {number} centavos
 * @returns {string} ex.: 'R$ 1.234,56'
 */
function formatarReais(centavos) {
  return (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

/**
 * @returns {string} mês corrente no formato AAAA-MM (horário local do servidor)
 */
function mesAtual() {
  const agora = new Date();
  return `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}`;
}

module.exports = { formatarReais, mesAtual };
