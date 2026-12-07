/**
 * limitarLogin.js — Middleware (camada HTTP): freio contra adivinhar senhas.
 */
const { rateLimit } = require('express-rate-limit');
const config = require('../config');
const { ErroApp } = require('../errors/erros');

// SEGURANÇA: sem limite, um script tentaria milhares de senhas por minuto no /login.
// `skipSuccessfulRequests`: só tentativas que FALHAM contam, então um usuário legítimo
// que entra de primeira não é penalizado.
const limitarLogin = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: config.loginMaxTentativas,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  // Em vez de responder aqui, delega ao tratamento centralizado de erros (mesmo formato JSON).
  handler: (_req, _res, next) =>
    next(new ErroApp(429, 'Muitas tentativas de login. Aguarde alguns minutos e tente de novo.', 'MUITAS_TENTATIVAS')),
});

module.exports = { limitarLogin };
