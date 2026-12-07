/**
 * admin.routes.js — Camada HTTP: rotas de /admin (papel: admin).
 * Um token de 'usuario' recebe 403 em qualquer rota daqui.
 */
const express = require('express');
const adminService = require('../services/admin.service');
const { autenticar } = require('../middleware/autenticar');
const { exigirPapel } = require('../middleware/exigirPapel');

const router = express.Router();
router.use(autenticar, exigirPapel('admin'));

// GET /admin/usuarios -> 200 | 401 | 403
router.get('/usuarios', (_req, res) => {
  res.json(adminService.listarUsuarios());
});

// GET /admin/estatisticas -> 200 | 401 | 403
router.get('/estatisticas', (_req, res) => {
  res.json(adminService.estatisticas());
});

module.exports = router;
