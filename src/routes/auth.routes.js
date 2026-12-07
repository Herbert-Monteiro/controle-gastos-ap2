/**
 * auth.routes.js — Camada HTTP: rotas de /auth (públicas).
 * Rota fina: só traduz HTTP <-> serviço. Regras ficam em services/auth.service.js.
 */
const express = require('express');
const authService = require('../services/auth.service');
const { limitarLogin } = require('../middleware/limitarLogin');

const router = express.Router();

// POST /auth/cadastro -> 201 | 400 | 409
router.post('/cadastro', async (req, res) => {
  res.status(201).json(await authService.cadastrar(req.body));
});

// POST /auth/login -> 200 | 400 | 401 | 429  (com freio de tentativas)
router.post('/login', limitarLogin, async (req, res) => {
  res.json(await authService.entrar(req.body));
});

module.exports = router;
