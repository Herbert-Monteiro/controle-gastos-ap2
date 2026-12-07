/**
 * transacao.js — Camada de dados: execução de várias operações como uma só.
 *
 * Existe para que a camada de serviço controle a transação (ela decide o que
 * precisa ser atômico) sem importar a conexão do banco nem escrever SQL.
 */
const db = require('../db/conexao');

/**
 * Executa `fn` dentro de uma transação. Se `fn` lançar erro, TUDO é desfeito
 * (rollback) e o erro segue adiante; se terminar bem, tudo é confirmado.
 *
 * Usa BEGIN IMMEDIATE: o banco reserva a escrita desde o início da
 * transação, então nenhum outro processo consegue gravar entre a nossa leitura
 * (somar o gasto) e a nossa gravação (inserir a despesa).
 *
 * @template T
 * @param {() => T} fn operação síncrona que lê e grava via camada de dados
 * @returns {T} o valor retornado por `fn`
 */
function emTransacao(fn) {
  return db.transaction(fn).immediate();
}

module.exports = { emTransacao };
