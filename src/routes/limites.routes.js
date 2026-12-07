/**
 * limites.routes.js — Camada HTTP: /categorias/:categoriaId/limites (papel: usuario).
 * Limite é um recurso próprio (tabela `limites`), por isso tem seu arquivo,
 * montado em app.js sob o caminho da categoria.
 */
const express = require('express');
const limitesService = require('../services/limites.service');
const { autenticar } = require('../middleware/autenticar');
const { exigirPapel } = require('../middleware/exigirPapel');

// mergeParams: permite ler :categoriaId, que está no caminho onde o router é montado.
const router = express.Router({ mergeParams: true });
router.use(autenticar, exigirPapel('usuario'));

// PUT /categorias/:categoriaId/limites/:mes -> 200 | 400 | 401 | 403 | 404 | 409
router.put('/:mes', (req, res) => {
  res.json(limitesService.definir(req.usuario.id, req.params.categoriaId, req.params.mes, req.body));
});

module.exports = router;
