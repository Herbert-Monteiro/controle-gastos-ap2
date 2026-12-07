/**
 * autenticar.js — Middleware (camada HTTP): exige um JWT válido.
 *
 * Coloca em `req.usuario` { id, papel } tirados do TOKEN. Todo o resto do sistema usa
 * esse id (nunca um id vindo do corpo ou da URL) para saber "quem está pedindo".
 */
const jwt = require('jsonwebtoken');
const config = require('../config');
const { ErroNaoAutenticado } = require('../errors/erros');

const PAPEIS_VALIDOS = ['usuario', 'admin'];

/**
 * @param {import('express').Request} req
 * @param {import('express').Response} _res
 * @param {import('express').NextFunction} next
 * @throws {ErroNaoAutenticado} 401 se faltar token ou ele for inválido/expirado
 */
function autenticar(req, _res, next) {
  const [tipo, token] = (req.get('Authorization') || '').split(' ');
  if (tipo !== 'Bearer' || !token) {
    throw new ErroNaoAutenticado('Envie o token no cabeçalho "Authorization: Bearer <token>".');
  }

  let payload;
  try {
    // SEGURANÇA: `algorithms` fixo impede o ataque em que o token declara "alg: none"
    // (ou outro algoritmo) para escapar da verificação da assinatura.
    payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
  } catch {
    // Mesma resposta para assinatura errada, token adulterado ou expirado: não ajuda quem ataca.
    throw new ErroNaoAutenticado('Token inválido ou expirado.');
  }

  const id = Number(payload.sub);
  if (!Number.isInteger(id) || !PAPEIS_VALIDOS.includes(payload.papel)) {
    throw new ErroNaoAutenticado('Token inválido ou expirado.');
  }
  req.usuario = { id, papel: payload.papel };
  next();
}

module.exports = { autenticar };
