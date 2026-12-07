/**
 * exigirPapel.js — Middleware (camada HTTP): autorização por papel.
 * Deve vir DEPOIS de `autenticar`, que preenche `req.usuario`.
 */
const { ErroProibido } = require('../errors/erros');

/**
 * Cria um middleware que só deixa passar os papéis informados.
 * Diferença entre os códigos: sem token => 401 (quem é você?);
 * token válido com papel errado => 403 (sei quem é, mas não pode).
 *
 * @param {...string} papeisPermitidos ex.: exigirPapel('admin')
 * @returns {import('express').RequestHandler}
 */
function exigirPapel(...papeisPermitidos) {
  return (req, _res, next) => {
    if (!papeisPermitidos.includes(req.usuario.papel)) throw new ErroProibido();
    next();
  };
}

module.exports = { exigirPapel };
