/**
 * resumo.routes.js — Camada HTTP: GET /resumo (papel: usuario).
 */
const express = require('express');
const resumoService = require('../services/resumo.service');
const { autenticar } = require('../middleware/autenticar');
const { exigirPapel } = require('../middleware/exigirPapel');

const router = express.Router();
router.use(autenticar, exigirPapel('usuario'));

// GET /resumo?mes=AAAA-MM -> 200 | 400 | 401 | 403
router.get('/', (req, res) => {
  res.json(resumoService.obter(req.usuario.id, req.query.mes));
});

module.exports = router;
