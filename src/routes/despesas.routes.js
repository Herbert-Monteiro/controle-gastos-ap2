/**
 * despesas.routes.js — Camada HTTP: rotas de /despesas (papel: usuario).
 * O id do usuário vem sempre de `req.usuario` (token), nunca da URL ou do corpo.
 */
const express = require('express');
const despesasService = require('../services/despesas.service');
const { autenticar } = require('../middleware/autenticar');
const { exigirPapel } = require('../middleware/exigirPapel');

const router = express.Router();
router.use(autenticar, exigirPapel('usuario'));

// GET /despesas?mes=AAAA-MM -> 200 | 400 | 401 | 403
router.get('/', (req, res) => {
  res.json(despesasService.listar(req.usuario.id, req.query.mes));
});

// POST /despesas -> 201 | 400 | 401 | 403 | 404 | 409
router.post('/', (req, res) => {
  res.status(201).json(despesasService.criar(req.usuario.id, req.body));
});

// PUT /despesas/:id -> 200 | 400 | 401 | 403 | 404 | 409
router.put('/:id', (req, res) => {
  res.json(despesasService.atualizar(req.usuario.id, req.params.id, req.body));
});

// DELETE /despesas/:id -> 204 | 400 | 401 | 403 | 404
router.delete('/:id', (req, res) => {
  despesasService.excluir(req.usuario.id, req.params.id);
  res.status(204).end();
});

module.exports = router;
