/**
 * server.js — Ponto de entrada: abre a porta HTTP. (`npm start`)
 */
const config = require('./config');
const { criarApp } = require('./app');

const app = criarApp();
app.listen(config.porta, () => {
  console.log(`Controle de gastos rodando em http://localhost:${config.porta}`);
});
