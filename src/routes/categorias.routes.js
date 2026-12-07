/**
 * categorias.routes.js — Camada HTTP: rotas de /categorias (papel: usuario).
 */
const express = require('express');
const categoriasService = require('../services/categorias.service');
const { autenticar } = require('../middleware/autenticar');
const { exigirPapel } = require('../middleware/exigirPapel');

const router = express.Router();
router.use(autenticar, exigirPapel('usuario'));

// GET /categorias -> 200 | 401 | 403
router.get('/', (req, res) => {
  res.json(categoriasService.listar(req.usuario.id));
});

// POST /categorias -> 201 | 400 | 401 | 403 | 409
router.post('/', (req, res) => {
  res.status(201).json(categoriasService.criar(req.usuario.id, req.body));
});

// DELETE /categorias/:id -> 204 | 400 | 401 | 403 | 404 | 409
router.delete('/:id', (req, res) => {
  categoriasService.excluir(req.usuario.id, req.params.id);
  res.status(204).end();
});

module.exports = router;
