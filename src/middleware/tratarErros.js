/**
 * tratarErros.js — Middleware (camada HTTP): tratamento CENTRALIZADO de erros.
 *
 * Toda falha do sistema termina aqui e vira JSON no formato
 * { "erro": "mensagem", "codigo": "CODIGO_ESTAVEL", "detalhes"?: {...} }.
 */
const { ErroApp, ErroNaoEncontrado } = require('../errors/erros');

/**
 * Última rota registrada: pega o que nenhuma rota atendeu.
 * @returns {void}
 */
function rotaNaoEncontrada(_req, _res, next) {
  next(new ErroNaoEncontrado('Rota não encontrada.'));
}

/**
 * Traduz o erro em resposta HTTP. (O Express só reconhece como tratador de erros
 * a função com 4 parâmetros, por isso `_next` precisa existir.)
 *
 * SEGURANÇA: erros inesperados são registrados no servidor, mas o cliente recebe só uma
 * mensagem genérica. Stack trace ou mensagem do banco ajudariam quem ataca.
 *
 * @param {Error} erro
 * @param {import('express').Request} _req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} _next
 * @returns {void}
 */
function tratarErros(erro, _req, res, _next) {
  if (erro instanceof ErroApp) {
    const corpo = { erro: erro.message, codigo: erro.codigo };
    if (erro.detalhes) corpo.detalhes = erro.detalhes;
    return res.status(erro.status).json(corpo);
  }
  if (erro.type === 'entity.parse.failed') {
    return res.status(400).json({ erro: 'JSON malformado no corpo da requisição.', codigo: 'JSON_INVALIDO' });
  }
  if (erro.type === 'entity.too.large') {
    return res.status(413).json({ erro: 'Corpo da requisição grande demais.', codigo: 'CORPO_GRANDE' });
  }
  console.error('[erro inesperado]', erro);
  return res.status(500).json({ erro: 'Erro interno do servidor.', codigo: 'ERRO_INTERNO' });
}

module.exports = { rotaNaoEncontrada, tratarErros };
